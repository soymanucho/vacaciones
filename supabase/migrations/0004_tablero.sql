-- Funciones que usa la app para leer y escribir el tablero del día.
-- Son todas "security invoker": corren con los permisos de quien llama, así que la seguridad
-- por fila sigue decidiendo qué ve y qué toca cada familia. Juntan en un solo viaje a la base
-- lo que una pantalla necesita.

create or replace function public.quien_soy() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'user_id', (select auth.uid()),
    'familia_id', privado.mi_familia(),
    'rol', (select rol from public.usuarios where user_id = (select auth.uid())),
    'es_admin', privado.soy_admin()
  )
$$;

-- Un plan con sus sugerencias, en el formato que espera la app.
create or replace function public.plan_del_dia(p_fecha date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id,
    'fecha', p.fecha,
    'estado', p.estado,
    'clima', p.clima,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'tipo', i.tipo, 'lugar_en_plan', i.lugar_en_plan,
        'original', i.original, 'alternativa', i.alternativa, 'elegida', i.elegida,
        'cambio_usado', i.cambio_usado, 'cambiado_por_clima', i.cambiado_por_clima
      ) order by i.tipo, i.lugar_en_plan)
      from public.items_plan i where i.plan_id = p.id
    ), '[]'::jsonb)
  )
  from public.planes_dia p
  where p.familia_id = privado.mi_familia() and p.fecha = p_fecha
$$;

-- Todo lo que necesita la pantalla de inicio (y la de la semana) de una sola vez.
create or replace function public.datos_del_tablero(p_hoy date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with f as (select privado.mi_familia() as id)
  select jsonb_build_object(
    'familia', (
      select jsonb_build_object('id', fa.id, 'nombre', fa.nombre, 'localidad', fa.localidad,
        'latitud', fa.latitud, 'longitud', fa.longitud, 'zona_horaria', fa.zona_horaria,
        'secciones', fa.secciones)
      from public.familias fa, f where fa.id = f.id
    ),
    'configuracion', (select to_jsonb(c) from public.configuracion c, f where c.familia_id = f.id),
    'integrantes', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'nombre', i.nombre) order by i.orden, i.nombre)
      from public.integrantes i, f where i.familia_id = f.id and i.activo
    ), '[]'::jsonb),
    'actividades', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'nombre', a.nombre, 'categoria_id', a.categoria_id, 'lugar', a.lugar,
        'franjas', a.franjas, 'sin_lluvia', a.sin_lluvia, 'con_calor', a.con_calor,
        'cielo_despejado', a.cielo_despejado, 'mejor_sin_lluvia', a.mejor_sin_lluvia,
        'depende_de', a.depende_de, 'es_proyecto', a.es_proyecto, 'estado_proyecto', a.estado_proyecto))
      from public.actividades a
      join public.categorias c on c.id = a.categoria_id, f
      where a.familia_id = f.id and a.activa and c.activa
    ), '[]'::jsonb),
    'comidas', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'tipo', c.tipo, 'nombre', c.nombre,
        'ingredientes', c.ingredientes))
      from public.comidas c, f where c.familia_id = f.id and c.activa
    ), '[]'::jsonb),
    'retos', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'nombre', r.nombre, 'parametro', r.parametro,
        'sin_lluvia', r.sin_lluvia))
      from public.retos r, f where r.familia_id = f.id and r.activo
    ), '[]'::jsonb),
    'tareas', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre, 'recurrencia', t.recurrencia,
        'intervalo_dias', t.intervalo_dias, 'franjas', t.franjas, 'responsable_id', t.responsable_id,
        'orden', t.orden))
      from public.tareas t, f where t.familia_id = f.id and t.activa
    ), '[]'::jsonb),
    -- Las marcas de hoy y, para las tareas "cada N días", las del último año (para saber cuándo tocan).
    'tareas_hechas', coalesce((
      select jsonb_agg(jsonb_build_object('tarea_id', h.tarea_id, 'fecha', h.fecha, 'ocasion', h.ocasion,
        'integrante_id', h.integrante_id))
      from public.tareas_hechas h
      join public.tareas t on t.id = h.tarea_id, f
      where h.familia_id = f.id
        and (h.fecha = p_hoy or (t.recurrencia = 'cada_n_dias' and h.fecha >= p_hoy - 400 and h.fecha <= p_hoy + 8))
    ), '[]'::jsonb),
    'retos_marcados', coalesce((
      select jsonb_agg(jsonb_build_object('reto_id', m.reto_id, 'integrante_id', m.integrante_id))
      from public.retos_marcados m, f
      where m.familia_id = f.id and m.fecha = p_hoy and m.cumplido
    ), '[]'::jsonb),
    'planes', coalesce((
      select jsonb_agg(public.plan_del_dia(p.fecha) order by p.fecha)
      from public.planes_dia p, f
      where p.familia_id = f.id and p.fecha between p_hoy - 7 and p_hoy + 8
    ), '[]'::jsonb)
  )
$$;

-- Guarda el plan de un día de una sola vez y devuelve el plan que quedó guardado.
-- Si otro dispositivo ya lo había generado, no cambia nada y devuelve ese:
-- así la tablet y los celulares ven siempre el mismo plan.
drop function public.guardar_plan(date, text, jsonb, jsonb);

create function public.guardar_plan(
  p_fecha date,
  p_estado text,
  p_clima jsonb,
  p_items jsonb
) returns jsonb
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

  if v_plan is not null then
    insert into public.items_plan (familia_id, plan_id, tipo, lugar_en_plan, original)
    select v_familia, v_plan, i ->> 'tipo', i ->> 'lugar_en_plan', i -> 'original'
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as i;
  end if;

  return public.plan_del_dia(p_fecha) || jsonb_build_object('creado', v_plan is not null);
end;
$$;

-- Actualiza el pronóstico guardado en un plan y, si corresponde, lo pasa de tentativo a firme.
create or replace function public.actualizar_plan(p_plan uuid, p_estado text, p_clima jsonb) returns void
language sql security invoker set search_path = '' as $$
  update public.planes_dia set estado = p_estado, clima = p_clima where id = p_plan
$$;

-- Cambio aleatorio: guarda la alternativa solo si todavía no se usó. Devuelve si lo guardó.
create or replace function public.usar_aleatorio(p_item uuid, p_alternativa jsonb) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.items_plan
  set alternativa = p_alternativa, cambio_usado = true, elegida = 'alternativa'
  where id = p_item and not cambio_usado;
  return found;
end;
$$;

-- Pasar de una opción a la otra, entre las dos que quedaron.
create or replace function public.elegir_opcion(p_item uuid, p_opcion text) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.items_plan set elegida = p_opcion where id = p_item and cambio_usado;
  return found;
end;
$$;

-- Reemplazo por cambio del pronóstico: solo si la familia no usó el cambio aleatorio. No lo gasta.
-- p_avisar deja el cartel "cambiado por el clima" (en los planes tentativos no hace falta).
create or replace function public.reemplazar_por_clima(p_item uuid, p_original jsonb, p_avisar boolean)
returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.items_plan
  set original = p_original, cambiado_por_clima = cambiado_por_clima or p_avisar
  where id = p_item and not cambio_usado;
  return found;
end;
$$;

-- Marca una tarea como hecha (o cambia quién la hizo). Guarda quién y cuándo.
create or replace function public.marcar_tarea(
  p_tarea uuid, p_fecha date, p_ocasion text, p_integrante uuid
) returns void
language sql security invoker set search_path = '' as $$
  insert into public.tareas_hechas (familia_id, tarea_id, fecha, ocasion, integrante_id)
  values (privado.mi_familia(), p_tarea, p_fecha, p_ocasion, p_integrante)
  on conflict (tarea_id, fecha, ocasion)
  do update set integrante_id = excluded.integrante_id, hecha_en = now(), marcada_por = (select auth.uid())
$$;

create or replace function public.desmarcar_tarea(p_tarea uuid, p_fecha date, p_ocasion text) returns void
language sql security invoker set search_path = '' as $$
  delete from public.tareas_hechas where tarea_id = p_tarea and fecha = p_fecha and ocasion = p_ocasion
$$;

-- Marca o desmarca que un integrante cumplió un reto del día.
create or replace function public.marcar_reto(
  p_reto uuid, p_fecha date, p_integrante uuid, p_cumplido boolean
) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_cumplido then
    insert into public.retos_marcados (familia_id, fecha, reto_id, integrante_id)
    values (privado.mi_familia(), p_fecha, p_reto, p_integrante)
    on conflict (fecha, reto_id, integrante_id) do nothing;
  else
    delete from public.retos_marcados
    where fecha = p_fecha and reto_id = p_reto and integrante_id = p_integrante;
  end if;
end;
$$;

-- Para la pantalla de bienvenida: dice de qué tipo es un código vigente (o null si no sirve),
-- sin gastarlo. Así se sabe si hay que sumarse a una familia o crear una nueva.
create or replace function public.tipo_de_invitacion(p_codigo text) returns text
language sql stable security definer set search_path = '' as $$
  select tipo from public.invitaciones
  where codigo = upper(btrim(p_codigo)) and vence_en >= now() and usos < usos_maximos
    and (select auth.uid()) is not null
$$;

-- El pronóstico se guarda en la caché de datos de la app (una entrada por zona, compartida
-- entre familias), así que esta tabla no hace falta.
drop table public.clima_cache;

revoke all on all functions in schema public from public, anon;

grant execute on function
  public.quien_soy(),
  public.plan_del_dia(date),
  public.datos_del_tablero(date),
  public.guardar_plan(date, text, jsonb, jsonb),
  public.actualizar_plan(uuid, text, jsonb),
  public.usar_aleatorio(uuid, jsonb),
  public.elegir_opcion(uuid, text),
  public.reemplazar_por_clima(uuid, jsonb, boolean),
  public.marcar_tarea(uuid, date, text, uuid),
  public.desmarcar_tarea(uuid, date, text),
  public.marcar_reto(uuid, date, uuid, boolean),
  public.tipo_de_invitacion(text)
to authenticated, service_role;
