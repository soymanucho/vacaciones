-- Visitas y vista de la semana: el tablero suma los lugares y las visitas, y hay funciones
-- para proponer, agregar y confirmar o descartar visitas. Todas "security invoker".

-- Las visitas de la familia entre dos fechas, con el nombre del lugar.
create or replace function public.visitas_entre(p_desde date, p_hasta date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v.id, 'lugar_id', v.lugar_id, 'lugar', l.nombre, 'fecha', v.fecha, 'franja', v.franja,
    'tipo', v.tipo, 'estado', v.estado, 'motivo', v.motivo
  ) order by v.fecha, v.franja desc, v.creada_en), '[]'::jsonb)
  from public.visitas v
  join public.lugares l on l.id = v.lugar_id
  where v.familia_id = privado.mi_familia() and v.fecha between p_desde and p_hasta
$$;

-- Todo lo que necesitan la pantalla de inicio y la de la semana, de una sola vez.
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
    ), '[]'::jsonb),
    'lugares', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'nombre', l.nombre, 'tipo', l.tipo,
        'localidad', l.localidad, 'tipos_visita', l.tipos_visita) order by l.nombre)
      from public.lugares l, f where l.familia_id = f.id and l.activo
    ), '[]'::jsonb),
    'visitas', public.visitas_entre(p_hoy - 14, p_hoy + 8)
  )
$$;

-- Guarda las visitas que propone la app, sin pasarse del máximo por semana. Devuelve las
-- visitas que quedaron en esos días. Si dos pantallas cargan a la vez, se atienden de a una.
create or replace function public.proponer_visitas(p_desde date, p_hasta date, p_maximo integer, p_visitas jsonb)
returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_familia uuid := privado.mi_familia();
  v_hay integer;
  v jsonb;
begin
  if v_familia is null then
    raise exception 'sin_familia' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_familia::text, 8));

  -- Cuentan todas, también las descartadas: descartar una no hace que aparezca otra enseguida.
  select count(*) into v_hay from public.visitas
  where familia_id = v_familia and fecha between p_desde and p_hasta;

  for v in select * from jsonb_array_elements(coalesce(p_visitas, '[]'::jsonb)) loop
    exit when v_hay >= p_maximo;
    continue when (v ->> 'fecha')::date not between p_desde and p_hasta;
    continue when exists (
      select 1 from public.visitas where familia_id = v_familia and fecha = (v ->> 'fecha')::date
    );
    insert into public.visitas (familia_id, lugar_id, fecha, franja, tipo, estado, motivo)
    values (v_familia, (v ->> 'lugar_id')::uuid, (v ->> 'fecha')::date, v ->> 'franja', v ->> 'tipo',
      'sugerida', v ->> 'motivo');
    v_hay := v_hay + 1;
  end loop;

  return public.visitas_entre(p_desde, p_hasta);
end;
$$;

-- Una visita que la familia carga por su cuenta: ya queda confirmada.
create or replace function public.agregar_visita(p_lugar uuid, p_fecha date, p_franja text, p_tipo text)
returns uuid
language sql security invoker set search_path = '' as $$
  insert into public.visitas (familia_id, lugar_id, fecha, franja, tipo, estado)
  values (privado.mi_familia(), p_lugar, p_fecha, p_franja, p_tipo, 'confirmada')
  returning id
$$;

-- Confirmar o descartar una visita (o volver a dejarla como sugerida).
create or replace function public.cambiar_visita(p_visita uuid, p_estado text) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.visitas set estado = p_estado where id = p_visita;
  return found;
end;
$$;

revoke all on function
  public.visitas_entre(date, date),
  public.proponer_visitas(date, date, integer, jsonb),
  public.agregar_visita(uuid, date, text, text),
  public.cambiar_visita(uuid, text)
from public, anon;

grant execute on function
  public.visitas_entre(date, date),
  public.proponer_visitas(date, date, integer, jsonb),
  public.agregar_visita(uuid, date, text, text),
  public.cambiar_visita(uuid, text)
to authenticated, service_role;
