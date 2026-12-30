-- Funciones, disparadores y seguridad por fila.
-- Regla general: cada familia solo lee y escribe lo suyo. Los adultos editan el catálogo y la
-- configuración; la tablet de la casa solo marca, elige y usa el cambio aleatorio.

-- ---------------------------------------------------------------------------
-- Funciones de apoyo (esquema privado: no se exponen por la API)
-- ---------------------------------------------------------------------------

create or replace function privado.mi_familia() returns uuid
language sql stable security definer set search_path = '' as $$
  select familia_id from public.usuarios where user_id = (select auth.uid())
$$;

create or replace function privado.soy_adulto() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.usuarios where user_id = (select auth.uid()) and rol = 'adulto'
  )
$$;

create or replace function privado.soy_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.administradores where user_id = (select auth.uid()))
$$;

create or replace function privado.familia_plantilla() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.familias where es_plantilla
$$;

-- Copia el catálogo base (el de la plantilla) a una familia nueva.
create or replace function privado.copiar_catalogo_base(p_familia uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_plantilla uuid := privado.familia_plantilla();
begin
  if v_plantilla is null or v_plantilla = p_familia then
    return;
  end if;

  insert into public.categorias (familia_id, nombre, orden, activa, origen_id)
  select p_familia, nombre, orden, activa, id
  from public.categorias where familia_id = v_plantilla;

  insert into public.actividades (
    familia_id, categoria_id, nombre, lugar, franjas, sin_lluvia, con_calor, cielo_despejado,
    mejor_sin_lluvia, es_proyecto, activa, origen_id)
  select p_familia, c.id, a.nombre, a.lugar, a.franjas, a.sin_lluvia, a.con_calor, a.cielo_despejado,
    a.mejor_sin_lluvia, a.es_proyecto, a.activa, a.id
  from public.actividades a
  join public.categorias c on c.familia_id = p_familia and c.origen_id = a.categoria_id
  where a.familia_id = v_plantilla;

  -- Las dependencias (el pan de palo con el fogón) se rearman entre las copias.
  update public.actividades copia
  set depende_de = base_copia.id
  from public.actividades original
  join public.actividades base_copia
    on base_copia.familia_id = p_familia and base_copia.origen_id = original.depende_de
  where copia.familia_id = p_familia
    and copia.origen_id = original.id
    and original.familia_id = v_plantilla
    and original.depende_de is not null;

  insert into public.tareas (familia_id, nombre, recurrencia, intervalo_dias, franjas, orden, activa, origen_id)
  select p_familia, nombre, recurrencia, intervalo_dias, franjas, orden, activa, id
  from public.tareas where familia_id = v_plantilla;

  insert into public.comidas (familia_id, tipo, nombre, ingredientes, activa, origen_id)
  select p_familia, tipo, nombre, ingredientes, activa, id
  from public.comidas where familia_id = v_plantilla;

  insert into public.retos (familia_id, nombre, parametro, sin_lluvia, activo, origen_id)
  select p_familia, nombre, parametro, sin_lluvia, activo, id
  from public.retos where familia_id = v_plantilla;
end;
$$;

-- Busca una invitación vigente y la bloquea para que no se use dos veces a la vez.
create or replace function privado.tomar_invitacion(p_codigo text, p_tipo text)
returns public.invitaciones
language plpgsql security definer set search_path = '' as $$
declare
  v public.invitaciones;
begin
  select * into v from public.invitaciones
  where codigo = upper(btrim(p_codigo)) and tipo = p_tipo
  for update;

  if not found or v.vence_en < now() or v.usos >= v.usos_maximos then
    raise exception 'invitacion_invalida' using errcode = 'P0001';
  end if;

  update public.invitaciones set usos = usos + 1 where id = v.id;
  return v;
end;
$$;

-- ---------------------------------------------------------------------------
-- Disparadores
-- ---------------------------------------------------------------------------

-- Toda familia nace con su fila de configuración.
create or replace function privado.crear_configuracion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.configuracion (familia_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger familias_crear_configuracion
after insert on public.familias
for each row execute function privado.crear_configuracion();

-- El cambio aleatorio es de una sola vez: una vez usado, las dos opciones quedan fijas para siempre.
-- Lo garantiza la base, no solo la pantalla.
create or replace function privado.proteger_item_plan() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.plan_id <> old.plan_id or new.familia_id <> old.familia_id
     or new.tipo <> old.tipo or new.lugar_en_plan <> old.lugar_en_plan then
    raise exception 'item_fijo' using errcode = 'P0001';
  end if;

  if old.cambio_usado then
    if new.original is distinct from old.original
       or new.alternativa is distinct from old.alternativa
       or not new.cambio_usado then
      raise exception 'cambio_ya_usado' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger items_plan_proteger
before update on public.items_plan
for each row execute function privado.proteger_item_plan();

-- ---------------------------------------------------------------------------
-- Funciones que llama la app
-- ---------------------------------------------------------------------------

-- Un adulto se suma a una familia que ya existe con el código que le pasaron.
create or replace function public.canjear_invitacion(p_codigo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_usuario uuid := (select auth.uid());
  v public.invitaciones;
begin
  if v_usuario is null then
    raise exception 'sin_sesion' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.usuarios where user_id = v_usuario) then
    raise exception 'ya_tiene_familia' using errcode = 'P0001';
  end if;

  v := privado.tomar_invitacion(p_codigo, 'adulto');

  insert into public.usuarios (user_id, familia_id, rol) values (v_usuario, v.familia_id, 'adulto');
  if v.hace_admin then
    insert into public.administradores (user_id) values (v_usuario) on conflict do nothing;
  end if;
  return v.familia_id;
end;
$$;

-- Da de alta una familia nueva con el catálogo base precargado.
create or replace function public.crear_familia(
  p_codigo text,
  p_nombre text,
  p_localidad text,
  p_latitud double precision,
  p_longitud double precision,
  p_integrantes text[]
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_usuario uuid := (select auth.uid());
  v public.invitaciones;
  v_familia uuid;
  v_nombre text;
  v_orden integer := 0;
begin
  if v_usuario is null then
    raise exception 'sin_sesion' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.usuarios where user_id = v_usuario) then
    raise exception 'ya_tiene_familia' using errcode = 'P0001';
  end if;
  if coalesce(cardinality(p_integrantes), 0) > 20 then
    raise exception 'demasiados_integrantes' using errcode = 'P0001';
  end if;

  v := privado.tomar_invitacion(p_codigo, 'familia');

  insert into public.familias (nombre, localidad, latitud, longitud)
  values (btrim(p_nombre), nullif(btrim(p_localidad), ''), p_latitud, p_longitud)
  returning id into v_familia;

  foreach v_nombre in array coalesce(p_integrantes, '{}') loop
    if btrim(v_nombre) <> '' then
      v_orden := v_orden + 1;
      insert into public.integrantes (familia_id, nombre, orden) values (v_familia, btrim(v_nombre), v_orden);
    end if;
  end loop;

  perform privado.copiar_catalogo_base(v_familia);

  insert into public.usuarios (user_id, familia_id, rol) values (v_usuario, v_familia, 'adulto');
  if v.hace_admin then
    insert into public.administradores (user_id) values (v_usuario) on conflict do nothing;
  end if;
  return v_familia;
end;
$$;

-- Guarda el plan de un día de una sola vez. Si otro dispositivo ya lo generó, no cambia nada
-- y devuelve false: así la tablet y los celulares ven siempre el mismo plan.
create or replace function public.guardar_plan(
  p_fecha date,
  p_estado text,
  p_clima jsonb,
  p_items jsonb
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_familia uuid := privado.mi_familia();
  v_plan uuid;
begin
  if v_familia is null then
    raise exception 'sin_familia' using errcode = 'P0001';
  end if;

  insert into public.planes_dia (familia_id, fecha, estado, clima)
  values (v_familia, p_fecha, p_estado, p_clima)
  on conflict (familia_id, fecha) do nothing
  returning id into v_plan;

  if v_plan is null then
    return false;
  end if;

  insert into public.items_plan (familia_id, plan_id, tipo, lugar_en_plan, original)
  select v_familia, v_plan, i ->> 'tipo', i ->> 'lugar_en_plan', i -> 'original'
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as i;

  return true;
end;
$$;

-- Borra la familia de quien llama, con todos sus datos. Es definitivo.
create or replace function public.borrar_mi_familia() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_familia uuid := privado.mi_familia();
begin
  if v_familia is null or not privado.soy_adulto() then
    raise exception 'no_autorizado' using errcode = 'P0001';
  end if;
  if v_familia = privado.familia_plantilla() then
    raise exception 'no_autorizado' using errcode = 'P0001';
  end if;
  delete from public.familias where id = v_familia;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema privado from public, anon, authenticated;

grant usage on schema privado to authenticated, service_role;
grant execute on function privado.mi_familia(), privado.soy_adulto(), privado.soy_admin(),
  privado.familia_plantilla() to authenticated, service_role;
grant execute on all functions in schema privado to service_role;

grant execute on function public.canjear_invitacion(text) to authenticated;
grant execute on function public.crear_familia(text, text, text, double precision, double precision, text[])
  to authenticated;
grant execute on function public.guardar_plan(date, text, jsonb, jsonb) to authenticated;
grant execute on function public.borrar_mi_familia() to authenticated;

grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

grant select on public.familias, public.usuarios, public.administradores to authenticated;
-- De su familia, un adulto solo puede cambiar estos datos (nunca es_plantilla).
grant update (nombre, localidad, latitud, longitud, secciones) on public.familias to authenticated;
grant select, update on public.configuracion to authenticated;
grant select, insert, delete on public.invitaciones to authenticated;

grant select, insert, update, delete on
  public.integrantes, public.categorias, public.actividades, public.tareas, public.comidas,
  public.retos, public.lugares, public.calendarios,
  public.tareas_hechas, public.planes_dia, public.items_plan, public.retos_marcados,
  public.eventos, public.visitas
to authenticated;

-- ---------------------------------------------------------------------------
-- Seguridad por fila
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'familias', 'configuracion', 'usuarios', 'administradores', 'invitaciones',
    'integrantes', 'categorias', 'actividades', 'tareas', 'comidas', 'retos', 'lugares', 'calendarios',
    'tareas_hechas', 'planes_dia', 'items_plan', 'retos_marcados', 'eventos', 'visitas',
    'clima_cache', 'evangelio_cache', 'geocodigo_cache'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- Catálogo: lo ve toda la familia (también la tablet) y lo editan solo los adultos.
  -- El administrador, además, puede ver y editar el catálogo base (la plantilla).
  foreach t in array array['integrantes', 'categorias', 'actividades', 'tareas', 'comidas', 'retos', 'lugares'] loop
    execute format($f$
      create policy %1$s_ver on public.%1$I for select to authenticated using (
        familia_id = (select privado.mi_familia())
        or ((select privado.soy_admin()) and familia_id = (select privado.familia_plantilla()))
      )$f$, t);
    execute format($f$
      create policy %1$s_editar on public.%1$I for all to authenticated using (
        (familia_id = (select privado.mi_familia()) and (select privado.soy_adulto()))
        or ((select privado.soy_admin()) and familia_id = (select privado.familia_plantilla()))
      ) with check (
        (familia_id = (select privado.mi_familia()) and (select privado.soy_adulto()))
        or ((select privado.soy_admin()) and familia_id = (select privado.familia_plantilla()))
      )$f$, t);
  end loop;

  -- El día a día: lo lee y lo escribe cualquier integrante de la familia, también la tablet.
  foreach t in array array['tareas_hechas', 'planes_dia', 'items_plan', 'retos_marcados', 'eventos', 'visitas'] loop
    execute format($f$
      create policy %1$s_familia on public.%1$I for all to authenticated
      using (familia_id = (select privado.mi_familia()))
      with check (familia_id = (select privado.mi_familia()))$f$, t);
  end loop;
end;
$$;

create policy familias_ver on public.familias for select to authenticated using (
  id = (select privado.mi_familia()) or (select privado.soy_admin())
);

create policy familias_editar on public.familias for update to authenticated using (
  (id = (select privado.mi_familia()) and (select privado.soy_adulto()))
  or ((select privado.soy_admin()) and es_plantilla)
) with check (
  (id = (select privado.mi_familia()) and (select privado.soy_adulto()))
  or ((select privado.soy_admin()) and es_plantilla)
);

create policy configuracion_ver on public.configuracion for select to authenticated using (
  familia_id = (select privado.mi_familia())
);

create policy configuracion_editar on public.configuracion for update to authenticated using (
  familia_id = (select privado.mi_familia()) and (select privado.soy_adulto())
) with check (
  familia_id = (select privado.mi_familia()) and (select privado.soy_adulto())
);

create policy usuarios_ver on public.usuarios for select to authenticated using (
  familia_id = (select privado.mi_familia())
);

create policy administradores_ver on public.administradores for select to authenticated using (
  user_id = (select auth.uid())
);

-- Los adultos manejan las invitaciones de su familia (otro adulto o una tablet).
-- Las invitaciones para familias nuevas las crea solo el administrador, desde el servidor.
create policy invitaciones_ver on public.invitaciones for select to authenticated using (
  familia_id = (select privado.mi_familia()) and (select privado.soy_adulto())
);

create policy invitaciones_crear on public.invitaciones for insert to authenticated with check (
  familia_id = (select privado.mi_familia()) and (select privado.soy_adulto())
  and tipo in ('adulto', 'tablet') and not hace_admin
  and creada_por = (select auth.uid())
  and usos = 0 and usos_maximos = 1
  and vence_en <= now() + interval '8 days'
);

create policy invitaciones_borrar on public.invitaciones for delete to authenticated using (
  familia_id = (select privado.mi_familia()) and (select privado.soy_adulto())
);

-- La dirección secreta del calendario la ven y la cambian solo los adultos.
create policy calendarios_adultos on public.calendarios for all to authenticated using (
  familia_id = (select privado.mi_familia()) and (select privado.soy_adulto())
) with check (
  familia_id = (select privado.mi_familia()) and (select privado.soy_adulto())
);

-- Las cachés compartidas no tienen políticas: solo las toca el servidor con la clave secreta.
