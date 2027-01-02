-- Pruebas de la base con dos familias de prueba, una tablet vinculada y una cuenta sin familia.
-- Cada bloque falla con un mensaje claro si algo no se cumple.

\set ON_ERROR_STOP on

create schema pruebas;
grant usage on schema pruebas to anon, authenticated;

-- Cuentas de prueba (ids fijos para que el guion sea legible).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'adulto1@ejemplo.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'adulto2@ejemplo.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'otro-adulto1@ejemplo.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'tablet1@ejemplo.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'sin-familia@ejemplo.test'),
  ('00000000-0000-0000-0000-0000000000d1', 'admin@ejemplo.test');

insert into public.invitaciones (codigo, tipo, vence_en, hace_admin) values
  ('FAMILIA-UNO', 'familia', now() + interval '1 day', false),
  ('FAMILIA-DOS', 'familia', now() + interval '1 day', false),
  ('FAMILIA-ADMIN', 'familia', now() + interval '1 day', true),
  ('VENCIDA-123', 'familia', now() - interval '1 minute', false);

-- Guarda ids entre bloques.
create table pruebas.dato (clave text primary key, valor uuid);
grant all on pruebas.dato to authenticated;

-- Corre una sentencia y exige que falle.
create function pruebas.debe_fallar(p_sql text, p_que text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'falla esperada (%): %', p_que, sqlerrm;
    return;
  end;
  raise exception 'Tendría que haber fallado: %', p_que;
end;
$$;

-- Cuántas filas toca una sentencia de escritura.
create function pruebas.filas(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

grant execute on all functions in schema pruebas to anon, authenticated;

-- ===========================================================================
-- Alta de dos familias: cada una arranca con el catálogo base
-- ===========================================================================

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', false);

insert into pruebas.dato
select 'f1', public.crear_familia('familia-uno', 'Familia Uno', 'Villa Ejemplo', -34.9, -58.0, array['Ana', 'Beto', 'Caro']);

do $$
declare
  f1 uuid := (select valor from pruebas.dato where clave = 'f1');
begin
  assert (select count(*) from public.familias) = 1, 'la familia uno solo ve su propia familia';
  assert (select count(*) from public.integrantes) = 3, 'se crearon los tres integrantes';
  assert (select count(*) from public.categorias) = 7, 'se copiaron las 7 categorías base';
  assert (select count(*) from public.actividades) = 25, 'se copiaron las 25 actividades base';
  assert (select count(*) from public.tareas) = 11, 'se copiaron las 11 tareas base';
  assert (select count(*) from public.comidas) = 17, 'se copiaron las comidas base';
  assert (select count(*) from public.retos) = 9, 'se copiaron los 9 retos base';
  assert (select count(*) from public.configuracion where familia_id = f1) = 1, 'nace con configuración';
  assert (select count(*) from public.actividades where familia_id <> f1) = 0, 'no ve el catálogo base';
  -- El pan de palo quedó atado al fogón de la propia familia, no al de la plantilla.
  assert (
    select base.nombre = 'Hacer un fogón' and base.familia_id = f1
    from public.actividades pan join public.actividades base on base.id = pan.depende_de
    where pan.nombre = 'Hacer pan de palo'
  ), 'la dependencia del pan de palo se copió bien';
end;
$$;

select pruebas.debe_fallar(
  $$select public.crear_familia('familia-dos', 'Otra', null, null, null, '{}')$$,
  'una cuenta que ya tiene familia no puede crear otra');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2"}', false);

select pruebas.debe_fallar(
  $$select public.crear_familia('familia-uno', 'Copiona', null, null, null, '{}')$$,
  'una invitación ya usada no sirve');
select pruebas.debe_fallar(
  $$select public.crear_familia('vencida-123', 'Tarde', null, null, null, '{}')$$,
  'una invitación vencida no sirve');
select pruebas.debe_fallar(
  $$select public.crear_familia('no-existe', 'Colada', null, null, null, '{}')$$,
  'sin invitación no hay familia');

insert into pruebas.dato
select 'f2', public.crear_familia('FAMILIA-DOS', 'Familia Dos', 'Otro Pueblo', -31.4, -64.2, array['Dana', 'Eli']);

-- ===========================================================================
-- Aislamiento: la familia dos no ve ni toca nada de la familia uno
-- ===========================================================================

do $$
declare
  f1 uuid := (select valor from pruebas.dato where clave = 'f1');
  f2 uuid := (select valor from pruebas.dato where clave = 'f2');
  t text;
begin
  assert (select count(*) from public.familias) = 1 and (select id from public.familias) = f2,
    'la familia dos solo ve su propia familia';

  foreach t in array array['integrantes', 'categorias', 'actividades', 'tareas', 'comidas', 'retos', 'lugares',
    'calendarios', 'tareas_hechas', 'planes_dia', 'items_plan', 'retos_marcados', 'eventos', 'visitas',
    'configuracion', 'usuarios', 'invitaciones'] loop
    assert pruebas.filas(format('select 1 from public.%I where familia_id = %L', t, f1)) = 0,
      format('la familia dos no tiene que ver filas de la familia uno en %s', t);
  end loop;

  assert pruebas.filas(format('update public.actividades set nombre = ''pisada'' where familia_id = %L', f1)) = 0,
    'no puede modificar actividades ajenas';
  assert pruebas.filas(format('delete from public.tareas where familia_id = %L', f1)) = 0,
    'no puede borrar tareas ajenas';
  assert pruebas.filas(format('update public.configuracion set retos_por_dia = 5 where familia_id = %L', f1)) = 0,
    'no puede cambiar la configuración ajena';
  assert pruebas.filas(format('update public.familias set nombre = ''pisada'' where id = %L', f1)) = 0,
    'no puede renombrar a la otra familia';
end;
$$;

select pruebas.debe_fallar(
  format($$insert into public.categorias (familia_id, nombre) values (%L, 'intrusa')$$,
    (select valor from pruebas.dato where clave = 'f1')),
  'no puede crear categorías en otra familia');

select pruebas.debe_fallar(
  format($$insert into public.tareas_hechas (familia_id, tarea_id, fecha) values (%L, gen_random_uuid(), current_date)$$,
    (select valor from pruebas.dato where clave = 'f1')),
  'no puede marcar tareas en otra familia');

select pruebas.debe_fallar(
  $$update public.familias set es_plantilla = true$$,
  'una familia no puede convertirse en la plantilla');

select pruebas.debe_fallar($$select * from public.evangelio_cache$$, 'las cachés no se leen con la sesión de una familia');
select pruebas.debe_fallar($$select privado.copiar_catalogo_base(gen_random_uuid())$$, 'las funciones internas no se pueden llamar');

-- Una categoría y una actividad nuevas de la familia dos: quedan solo en la familia dos.
with nueva as (
  insert into public.categorias (familia_id, nombre, orden)
  select valor, 'Juegos de mesa', 8 from pruebas.dato where clave = 'f2'
  returning id, familia_id
)
insert into public.actividades (familia_id, categoria_id, nombre, lugar, franjas)
select familia_id, id, 'Jugar al truco', 'interior', '{tarde,noche}' from nueva;

-- Las referencias tampoco pueden cruzar de familia: una actividad propia en una categoría ajena.
reset role;
insert into pruebas.dato
select 'cat_f1', id from public.categorias
where familia_id = (select valor from pruebas.dato where clave = 'f1') limit 1;
set role authenticated;

select pruebas.debe_fallar(
  format($$insert into public.actividades (familia_id, categoria_id, nombre) values (%L, %L, 'cruzada')$$,
    (select valor from pruebas.dato where clave = 'f2'), (select valor from pruebas.dato where clave = 'cat_f1')),
  'una actividad no puede colgar de la categoría de otra familia');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', false);

do $$
begin
  assert (select count(*) from public.actividades) = 25, 'la familia uno no ve la actividad nueva de la familia dos';
  assert (select count(*) from public.categorias where nombre = 'Juegos de mesa') = 0,
    'la familia uno no ve la categoría nueva de la familia dos';
end;
$$;

-- ===========================================================================
-- Cuenta sin familia y visitante sin sesión
-- ===========================================================================

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', false);

do $$
declare t text;
begin
  foreach t in array array['familias', 'integrantes', 'categorias', 'actividades', 'tareas', 'comidas', 'retos',
    'lugares', 'calendarios', 'tareas_hechas', 'planes_dia', 'items_plan', 'retos_marcados', 'eventos',
    'visitas', 'configuracion', 'usuarios', 'invitaciones', 'administradores'] loop
    assert pruebas.filas(format('select 1 from public.%I', t)) = 0,
      format('una cuenta sin familia no tiene que ver nada en %s', t);
  end loop;
end;
$$;

select pruebas.debe_fallar(
  $$select public.guardar_plan(current_date, 'firme', null, '[]')$$, 'sin familia no se puede guardar un plan');

reset role;
set role anon;
select set_config('request.jwt.claims', '{}', false);
select pruebas.debe_fallar($$select * from public.familias$$, 'sin sesión no se lee nada');
select pruebas.debe_fallar($$select * from public.actividades$$, 'sin sesión no se lee el catálogo');
select pruebas.debe_fallar($$select public.canjear_invitacion('FAMILIA-UNO')$$, 'sin sesión no se canjean invitaciones');
reset role;

-- ===========================================================================
-- Segundo adulto por invitación, y tablet de la casa
-- ===========================================================================

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', false);

insert into public.invitaciones (codigo, tipo, familia_id, creada_por, vence_en)
select 'SUMATE-A-LA-UNO', 'adulto', valor, '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days'
from pruebas.dato where clave = 'f1';

select pruebas.debe_fallar(
  format($$insert into public.invitaciones (codigo, tipo, familia_id, creada_por, vence_en, hace_admin)
           values ('QUIERO-SER-ADMIN', 'adulto', %L, '00000000-0000-0000-0000-0000000000a1', now() + interval '1 day', true)$$,
    (select valor from pruebas.dato where clave = 'f1')),
  'un adulto no puede crear invitaciones que den permisos de administrador');
select pruebas.debe_fallar(
  $$insert into public.invitaciones (codigo, tipo, creada_por, vence_en)
    values ('FAMILIA-TRUCHA', 'familia', '00000000-0000-0000-0000-0000000000a1', now() + interval '1 day')$$,
  'un adulto no puede crear invitaciones para familias nuevas');
select pruebas.debe_fallar(
  format($$insert into public.invitaciones (codigo, tipo, familia_id, creada_por, vence_en)
           values ('PARA-LA-DOS-1', 'adulto', %L, '00000000-0000-0000-0000-0000000000a1', now() + interval '1 day')$$,
    (select valor from pruebas.dato where clave = 'f2')),
  'un adulto no puede invitar gente a otra familia');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3"}', false);

do $$
declare
  f1 uuid := (select valor from pruebas.dato where clave = 'f1');
begin
  assert public.canjear_invitacion(' sumate-a-la-uno ') = f1, 'el segundo adulto entra a la familia uno';
  assert (select count(*) from public.usuarios) = 2, 'ahora la familia uno tiene dos adultos';
  assert (select count(*) from public.actividades) = 25, 'el segundo adulto ve el catálogo de su familia';
  assert (select count(*) from public.administradores) = 0, 'entrar con invitación común no da permisos de administrador';
end;
$$;

-- La tablet se vincula desde el servidor (con la clave secreta).
reset role;
insert into public.usuarios (user_id, familia_id, rol, nombre)
select '00000000-0000-0000-0000-0000000000b1', valor, 'tablet', 'Tablet de la cocina'
from pruebas.dato where clave = 'f1';
insert into public.calendarios (familia_id, ical_url)
select valor, 'https://calendario.ejemplo.test/secreto.ics' from pruebas.dato where clave = 'f1';

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', false);

do $$
declare
  f1 uuid := (select valor from pruebas.dato where clave = 'f1');
begin
  assert (select count(*) from public.actividades) = 25, 'la tablet ve el catálogo';
  assert (select count(*) from public.calendarios) = 0, 'la tablet no ve la dirección secreta del calendario';
  assert (select count(*) from public.invitaciones) = 0, 'la tablet no ve invitaciones';
  assert pruebas.filas('update public.actividades set activa = false') = 0, 'la tablet no edita el catálogo';
  assert pruebas.filas('delete from public.retos') = 0, 'la tablet no borra el catálogo';
  assert pruebas.filas('update public.configuracion set retos_por_dia = 1') = 0, 'la tablet no cambia la configuración';
  assert pruebas.filas('update public.familias set nombre = ''x''') = 0, 'la tablet no renombra la familia';
end;
$$;

select pruebas.debe_fallar(
  format($$insert into public.retos (familia_id, nombre) values (%L, 'reto de la tablet')$$,
    (select valor from pruebas.dato where clave = 'f1')),
  'la tablet no agrega cosas al catálogo');
select pruebas.debe_fallar($$select public.borrar_mi_familia()$$, 'la tablet no puede borrar la familia');

-- La tablet sí puede marcar una tarea como hecha, y queda quién y cuándo.
insert into public.tareas_hechas (familia_id, tarea_id, fecha, ocasion, integrante_id)
select t.familia_id, t.id, date '2027-01-02', 'dia', (select id from public.integrantes where nombre = 'Caro')
from public.tareas t where t.nombre = 'Pasar el barrefondo';

do $$
begin
  assert (
    select i.nombre = 'Caro' and h.hecha_en is not null
      and h.marcada_por = '00000000-0000-0000-0000-0000000000b1'
    from public.tareas_hechas h join public.integrantes i on i.id = h.integrante_id
  ), 'la tarea hecha guarda quién y cuándo';
end;
$$;

select pruebas.debe_fallar(
  $$insert into public.tareas_hechas (familia_id, tarea_id, fecha, ocasion)
    select familia_id, id, date '2027-01-02', 'dia' from public.tareas where nombre = 'Pasar el barrefondo'$$,
  'una tarea no se marca dos veces para el mismo momento');

-- ===========================================================================
-- El plan se genera una sola vez, y el cambio aleatorio es de una sola vez
-- ===========================================================================

do $$
declare
  v_items jsonb := '[
    {"tipo": "actividad", "lugar_en_plan": "manana", "original": {"id": "x1", "nombre": "Fútbol"}},
    {"tipo": "actividad", "lugar_en_plan": "noche", "original": {"id": "x2", "nombre": "Hacer un fogón"}},
    {"tipo": "comida", "lugar_en_plan": "cena", "original": {"id": "x3", "nombre": "Pizza casera"}}
  ]';
  v_otros jsonb := '[{"tipo": "actividad", "lugar_en_plan": "manana", "original": {"id": "y1", "nombre": "Leer"}}]';
begin
  assert (public.guardar_plan(date '2027-01-02', 'firme', '{}', v_items) ->> 'creado')::boolean, 'la primera vez guarda el plan';
  assert not (public.guardar_plan(date '2027-01-02', 'firme', '{}', v_otros) ->> 'creado')::boolean, 'la segunda vez no lo pisa';
  assert jsonb_array_length(public.guardar_plan(date '2027-01-02', 'firme', '{}', v_otros) -> 'items') = 3,
    'y devuelve el plan que ya estaba';
  assert (select count(*) from public.items_plan) = 3, 'el plan conserva sus tres sugerencias';
  assert (select original ->> 'nombre' from public.items_plan where lugar_en_plan = 'manana') = 'Fútbol',
    'la sugerencia original no cambió';
end;
$$;

do $$
declare
  v_cambio text := $s$update public.items_plan
    set alternativa = '{"id": "x9", "nombre": "Leer"}', cambio_usado = true, elegida = 'alternativa'
    where lugar_en_plan = 'manana' and not cambio_usado$s$;
begin
  -- Antes de usar el cambio, el servidor puede reemplazar la sugerencia por el clima.
  assert pruebas.filas($s$update public.items_plan
    set original = '{"id": "x5", "nombre": "Pintar"}', cambiado_por_clima = true
    where lugar_en_plan = 'noche' and not cambio_usado$s$) = 1, 'el reemplazo por clima no gasta el cambio';

  assert pruebas.filas(v_cambio) = 1, 'el cambio aleatorio funciona la primera vez';
  assert pruebas.filas(v_cambio) = 0, 'el cambio aleatorio no funciona una segunda vez';
  assert pruebas.filas($s$update public.items_plan set elegida = 'original' where lugar_en_plan = 'manana'$s$) = 1,
    'se puede volver a la opción original';
  assert pruebas.filas($s$update public.items_plan set elegida = 'alternativa' where lugar_en_plan = 'manana'$s$) = 1,
    'y otra vez a la alternativa';
end;
$$;

select pruebas.debe_fallar(
  $$update public.items_plan set alternativa = '{"id": "z", "nombre": "Tercera opción"}' where lugar_en_plan = 'manana'$$,
  'no hay tercera opción: la alternativa queda fija');
select pruebas.debe_fallar(
  $$update public.items_plan set original = '{"id": "z", "nombre": "Otra original"}' where lugar_en_plan = 'manana'$$,
  'la original queda fija después del cambio');
select pruebas.debe_fallar(
  $$update public.items_plan set alternativa = null, cambio_usado = false, elegida = 'original' where lugar_en_plan = 'manana'$$,
  'no se puede recuperar el botón Aleatorio');
select pruebas.debe_fallar(
  $$update public.items_plan set elegida = 'alternativa' where lugar_en_plan = 'cena'$$,
  'no se puede elegir una alternativa que no existe');

-- ===========================================================================
-- Funciones del tablero: cambio aleatorio, tareas y retos, siempre dentro de la propia familia
-- ===========================================================================

do $$
declare
  v_cena uuid := (select id from public.items_plan where lugar_en_plan = 'cena');
  v_tarea uuid := (select id from public.tareas where nombre = 'Lavar la cocina');
  v_reto uuid := (select id from public.retos where nombre = 'Contar un chiste');
  v_ana uuid := (select id from public.integrantes where nombre = 'Ana');
  v_beto uuid := (select id from public.integrantes where nombre = 'Beto');
  v_tablero jsonb;
begin
  assert public.usar_aleatorio(v_cena, '{"id": "c2", "nombre": "Tortilla"}'), 'el cambio aleatorio se usa una vez';
  assert not public.usar_aleatorio(v_cena, '{"id": "c3", "nombre": "Sopa"}'), 'y no una segunda';
  assert not public.reemplazar_por_clima(v_cena, '{"id": "c4", "nombre": "Otra"}', true), 'el clima no pisa lo que la familia cambió';
  assert public.elegir_opcion(v_cena, 'original'), 'se puede volver a la original';
  assert (select alternativa ->> 'nombre' from public.items_plan where id = v_cena) = 'Tortilla', 'la alternativa quedó fija';

  perform public.marcar_tarea(v_tarea, date '2027-01-02', 'dia', v_ana);
  perform public.marcar_tarea(v_tarea, date '2027-01-02', 'dia', v_beto);
  assert (select count(*) from public.tareas_hechas where tarea_id = v_tarea) = 1, 'marcar dos veces no duplica';
  assert (select integrante_id from public.tareas_hechas where tarea_id = v_tarea) = v_beto, 'queda el último que la marcó';
  perform public.desmarcar_tarea(v_tarea, date '2027-01-02', 'dia');
  assert (select count(*) from public.tareas_hechas where tarea_id = v_tarea) = 0, 'se puede desmarcar';

  perform public.marcar_reto(v_reto, date '2027-01-02', v_ana, true);
  perform public.marcar_reto(v_reto, date '2027-01-02', v_ana, true);
  perform public.marcar_reto(v_reto, date '2027-01-02', v_beto, true);
  perform public.marcar_reto(v_reto, date '2027-01-02', v_beto, false);
  assert (select count(*) from public.retos_marcados) = 1, 'los retos se marcan por persona';

  v_tablero := public.datos_del_tablero(date '2027-01-02');
  assert v_tablero -> 'familia' ->> 'nombre' = 'Familia Uno', 'el tablero es el de la propia familia';
  assert jsonb_array_length(v_tablero -> 'integrantes') = 3, 'trae los integrantes';
  assert jsonb_array_length(v_tablero -> 'actividades') = 25, 'trae las actividades activas';
  assert jsonb_array_length(v_tablero -> 'tareas') = 11, 'trae las tareas';
  assert jsonb_array_length(v_tablero -> 'planes') = 1, 'trae el plan del día';
  assert jsonb_array_length(v_tablero -> 'planes' -> 0 -> 'items') = 3, 'con sus sugerencias';
  assert jsonb_array_length(v_tablero -> 'retos_marcados') = 1, 'y los retos marcados';
  assert jsonb_array_length(v_tablero -> 'tareas_hechas') = 1, 'y la última vez del barrefondo';
  assert public.quien_soy() ->> 'rol' = 'tablet', 'la tablet sabe quién es';
  assert public.tipo_de_invitacion('no-existe') is null, 'un código inventado no sirve';
end;
$$;

-- Visitas: se proponen sin pasarse del máximo, se confirman o descartan, y son de cada familia.
reset role;
insert into public.lugares (familia_id, nombre, tipo, localidad)
  select valor, 'Primos de prueba', 'primos', 'Villa Ejemplo' from pruebas.dato where clave = 'f1';
insert into pruebas.dato select 'lugar_f1', id from public.lugares where nombre = 'Primos de prueba';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', false);

do $$
declare
  v_lugar uuid := (select valor from pruebas.dato where clave = 'lugar_f1');
  v_propuestas jsonb := jsonb_build_array(
    jsonb_build_object('lugar_id', v_lugar, 'fecha', '2027-01-04', 'franja', 'tarde', 'tipo', 'ir'),
    jsonb_build_object('lugar_id', v_lugar, 'fecha', '2027-01-04', 'franja', 'noche', 'tipo', 'invitar'),
    jsonb_build_object('lugar_id', v_lugar, 'fecha', '2027-01-06', 'franja', 'noche', 'tipo', 'ir_dormir'),
    jsonb_build_object('lugar_id', v_lugar, 'fecha', '2027-01-07', 'franja', 'tarde', 'tipo', 'invitar'),
    jsonb_build_object('lugar_id', v_lugar, 'fecha', '2027-02-01', 'franja', 'tarde', 'tipo', 'invitar'));
  v_visitas jsonb;
  v_una uuid;
begin
  v_visitas := public.proponer_visitas(date '2027-01-03', date '2027-01-09', 2, v_propuestas);
  assert jsonb_array_length(v_visitas) = 2, 'propone hasta el máximo por semana';
  assert v_visitas -> 0 ->> 'fecha' = '2027-01-04' and v_visitas -> 1 ->> 'fecha' = '2027-01-06',
    'una sola por día, y solo dentro de la semana pedida';
  assert v_visitas -> 0 ->> 'estado' = 'sugerida' and v_visitas -> 0 ->> 'lugar' = 'Primos de prueba',
    'quedan como sugeridas, con el nombre del lugar';
  assert jsonb_array_length(public.proponer_visitas(date '2027-01-03', date '2027-01-09', 2, v_propuestas)) = 2,
    'volver a proponer no agrega más';

  v_una := (v_visitas -> 0 ->> 'id')::uuid;
  assert public.cambiar_visita(v_una, 'descartada'), 'se puede descartar';
  assert jsonb_array_length(public.proponer_visitas(date '2027-01-03', date '2027-01-09', 2, v_propuestas)) = 2,
    'descartar una no hace aparecer otra';
  assert public.cambiar_visita(v_una, 'confirmada'), 'y confirmar';

  assert public.agregar_visita(v_lugar, date '2027-01-08', 'noche', 'invitar_dormir') is not null,
    'la familia puede cargar una visita propia';
  v_visitas := public.datos_del_tablero(date '2027-01-02') -> 'visitas';
  assert jsonb_array_length(v_visitas) = 3, 'el tablero trae las visitas';
  assert v_visitas -> 2 ->> 'estado' = 'confirmada', 'la que carga la familia ya queda confirmada';
  assert jsonb_array_length(public.datos_del_tablero(date '2027-01-02') -> 'lugares') = 1, 'y los lugares';
end;
$$;

select pruebas.debe_fallar(
  format($$select public.agregar_visita(%L, date '2027-01-05', 'tarde', 'ir_dormir')$$,
    (select valor from pruebas.dato where clave = 'lugar_f1')),
  'las visitas de dormir van a la noche');

-- Otra cuenta (sin familia) no puede tocar nada de esto aunque conozca los ids.
reset role;
insert into pruebas.dato select 'item_cena', id from public.items_plan where lugar_en_plan = 'cena';
insert into pruebas.dato select 'visita_f1', id from public.visitas where fecha = date '2027-01-04';
insert into pruebas.dato select 'tarea_f1', id from public.tareas
  where nombre = 'Hacer la cama' and familia_id = (select valor from pruebas.dato where clave = 'f1');
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', false);

do $$
declare
  v_cena uuid := (select valor from pruebas.dato where clave = 'item_cena');
  v_tablero jsonb := public.datos_del_tablero(date '2027-01-02');
begin
  assert not public.elegir_opcion(v_cena, 'alternativa'), 'no puede elegir en el plan de otra familia';
  assert v_tablero -> 'familia' is null or v_tablero ->> 'familia' is null, 'sin familia, el tablero viene vacío';
  assert jsonb_array_length(v_tablero -> 'planes') = 0, 'y sin planes';
  assert jsonb_array_length(v_tablero -> 'actividades') = 0, 'y sin catálogo';
  assert public.quien_soy() ->> 'familia_id' is null, 'no tiene familia';
  assert jsonb_array_length(v_tablero -> 'visitas') = 0 and jsonb_array_length(v_tablero -> 'lugares') = 0,
    'ni ve visitas ni lugares de otra familia';
  assert not public.cambiar_visita((select valor from pruebas.dato where clave = 'visita_f1'), 'descartada'),
    'no puede descartar visitas de otra familia';
end;
$$;

select pruebas.debe_fallar(
  format($$select public.agregar_visita(%L, date '2027-01-05', 'tarde', 'ir')$$,
    (select valor from pruebas.dato where clave = 'lugar_f1')),
  'no puede cargar visitas en otra familia');
select pruebas.debe_fallar(
  $$select public.proponer_visitas(date '2027-01-03', date '2027-01-09', 2, '[]')$$,
  'sin familia no se proponen visitas');

select pruebas.debe_fallar(
  format($$select public.marcar_tarea(%L, date '2027-01-02', 'manana', null)$$,
    (select valor from pruebas.dato where clave = 'tarea_f1')),
  'no puede marcar tareas de otra familia');

-- ===========================================================================
-- Pantallas de la casa: las crea y las da de baja un adulto; entran con el rol "tablet"
-- ===========================================================================

-- a1 es adulto de la familia 1.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', false);

do $$
declare
  v jsonb := public.crear_pantalla('  Cocina  ');
  v_id uuid := (v ->> 'id')::uuid;
begin
  assert char_length(v ->> 'clave') >= 32, 'devuelve una clave larga para el enlace';
  assert (select count(*) from jsonb_array_elements(public.pantallas()) p
    where p ->> 'id' = v_id::text and p ->> 'nombre' = 'Cocina') = 1, 'el adulto ve la pantalla, con el nombre prolijo';
  -- La familia ya tenía una tablet vinculada de antes.
  assert jsonb_array_length(public.pantallas()) = 2, 'y solo las de su familia';
  insert into pruebas.dato values ('pantalla_f1', v_id);
end;
$$;

reset role;
do $$
declare
  v_id uuid := (select valor from pruebas.dato where clave = 'pantalla_f1');
  u auth.users;
begin
  select * into u from auth.users where id = v_id;
  assert u.email = 'pantalla-' || v_id || '@example.com', 'la cuenta no lleva ningún dato de la familia';
  assert u.encrypted_password like '$2%' and u.email_confirmed_at is not null, 'la clave queda resumida, no en claro';
  assert (select count(*) from auth.identities where user_id = v_id and provider = 'email') = 1, 'con su identidad';
  assert (select rol from public.usuarios where user_id = v_id) = 'tablet', 'y entra con el rol tablet';
end;
$$;
set role authenticated;

-- La pantalla ve el día de su familia, pero no crea ni da de baja pantallas ni las lista.
select set_config('request.jwt.claims',
  format('{"sub":"%s"}', (select valor from pruebas.dato where clave = 'pantalla_f1')), false);
do $$
begin
  assert public.quien_soy() ->> 'rol' = 'tablet', 'la pantalla entra como tablet';
  assert public.datos_del_tablero(date '2027-01-02') -> 'familia' ->> 'id'
    = (select valor::text from pruebas.dato where clave = 'f1'), 've el tablero de su familia';
  assert jsonb_array_length(public.pantallas()) = 0, 'no lista las pantallas';
end;
$$;
select pruebas.debe_fallar($$select public.crear_pantalla('Otra')$$, 'una pantalla no puede crear otra');
select pruebas.debe_fallar(
  format($$select public.quitar_pantalla(%L)$$, (select valor from pruebas.dato where clave = 'pantalla_f1')),
  'ni darse de baja');

-- Un adulto de otra familia no la ve ni la puede dar de baja.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2"}', false);
do $$
begin
  assert jsonb_array_length(public.pantallas()) = 0, 'otra familia no ve la pantalla';
  assert not public.quitar_pantalla((select valor from pruebas.dato where clave = 'pantalla_f1')),
    'ni la puede dar de baja';
  assert not public.quitar_pantalla('00000000-0000-0000-0000-0000000000a1'),
    'y nadie da de baja la cuenta de una persona por esta vía';
end;
$$;

-- El adulto de la familia la da de baja: se borra la cuenta entera. Y hay un tope de pantallas.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', false);
do $$
declare
  v_id uuid := (select valor from pruebas.dato where clave = 'pantalla_f1');
begin
  assert not public.quitar_pantalla('00000000-0000-0000-0000-0000000000a1'), 'no se da de baja a sí mismo';
  assert public.quitar_pantalla(v_id), 'el adulto da de baja la pantalla';
  assert jsonb_array_length(public.pantallas()) = 1, 'y deja de figurar';
  perform public.crear_pantalla(null) from generate_series(1, 4);
  assert public.pantallas() -> 4 ->> 'nombre' = 'Pantalla de la casa', 'sin nombre, lleva uno genérico';
end;
$$;
select pruebas.debe_fallar($$select public.crear_pantalla('Una más')$$, 'hay un tope de pantallas por familia');

reset role;
do $$
begin
  assert not exists (select 1 from auth.users
    where id = (select valor from pruebas.dato where clave = 'pantalla_f1')), 'la cuenta dada de baja ya no existe';
  assert exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000a1'), 'la del adulto sigue';
end;
$$;
set role authenticated;

-- ===========================================================================
-- Administrador: edita el catálogo base, no ve los datos de las familias
-- ===========================================================================

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', false);

insert into pruebas.dato
select 'f3', public.crear_familia('FAMILIA-ADMIN', 'Familia del administrador', null, null, null, array['Fran']);

do $$
declare
  f3 uuid := (select valor from pruebas.dato where clave = 'f3');
  v_base uuid := (select id from public.familias where es_plantilla);
begin
  assert (select count(*) from public.administradores) = 1, 'la invitación de administrador da ese permiso';
  assert (select count(*) from public.familias) = 4, 'el administrador ve la lista de familias (3 y la plantilla)';
  assert (select count(*) from public.actividades where familia_id not in (f3, v_base)) = 0,
    'el administrador no ve el catálogo de otras familias';
  assert (select count(*) from public.planes_dia) = 0, 'el administrador no ve los planes de otras familias';
  assert (select count(*) from public.integrantes where familia_id <> f3) = 0,
    'el administrador no ve los integrantes de otras familias';
  assert (select count(*) from public.tareas_hechas) = 0, 'el administrador no ve lo que marcan otras familias';
  assert pruebas.filas(format('update public.retos set activo = false where familia_id = %L and nombre = %L',
    v_base, 'Rezar el rosario')) = 1, 'el administrador edita el catálogo base';
end;
$$;

-- ===========================================================================
-- Borrar la familia se lleva todos sus datos, y solo los suyos
-- ===========================================================================

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2"}', false);
select public.borrar_mi_familia();
reset role;

do $$
declare
  f1 uuid := (select valor from pruebas.dato where clave = 'f1');
  f2 uuid := (select valor from pruebas.dato where clave = 'f2');
  t text;
begin
  assert not exists (select 1 from public.familias where id = f2), 'la familia dos ya no existe';
  foreach t in array array['integrantes', 'categorias', 'actividades', 'tareas', 'comidas', 'retos', 'usuarios',
    'configuracion'] loop
    assert pruebas.filas(format('select 1 from public.%I where familia_id = %L', t, f2)) = 0,
      format('no tienen que quedar datos de la familia dos en %s', t);
  end loop;
  assert (select count(*) from public.actividades where familia_id = f1) = 25, 'la familia uno sigue intacta';
  assert (select count(*) from public.items_plan where familia_id = f1) = 3, 'el plan de la familia uno sigue ahí';
  assert (select count(*) from public.retos_marcados where familia_id = f1) = 1, 'y sus retos marcados';
  assert (select count(*) from public.visitas where familia_id = f1 and estado = 'confirmada') = 2, 'y sus visitas';
  assert (select count(*) from public.familias where es_plantilla) = 1, 'la plantilla sigue ahí';
end;
$$;
