-- Catálogo base: lo que recibe precargado cada familia nueva, que después adapta a su gusto.
-- Vive en una "familia" plantilla, así el administrador lo edita con las mismas pantallas.
-- Las franjas, las condiciones de clima y las recurrencias son valores iniciales editables.

do $$
declare
  v_base uuid;
  c_fuera uuid;
  c_aire uuid;
  c_interior uuid;
  c_creativas uuid;
  c_cocinar uuid;
  c_proyectos uuid;
  c_orden uuid;
  v_fogon uuid;
begin
  if exists (select 1 from public.familias where es_plantilla) then
    return;
  end if;

  insert into public.familias (nombre, es_plantilla) values ('Catálogo base', true) returning id into v_base;

  insert into public.categorias (familia_id, nombre, orden) values (v_base, 'Juegos fuera de casa', 1) returning id into c_fuera;
  insert into public.categorias (familia_id, nombre, orden) values (v_base, 'Juegos al aire libre', 2) returning id into c_aire;
  insert into public.categorias (familia_id, nombre, orden) values (v_base, 'Juegos de interior', 3) returning id into c_interior;
  insert into public.categorias (familia_id, nombre, orden) values (v_base, 'Creativas', 4) returning id into c_creativas;
  insert into public.categorias (familia_id, nombre, orden) values (v_base, 'Cocinar juntos', 5) returning id into c_cocinar;
  insert into public.categorias (familia_id, nombre, orden) values (v_base, 'Proyectos', 6) returning id into c_proyectos;
  insert into public.categorias (familia_id, nombre, orden) values (v_base, 'Orden de la casa', 7) returning id into c_orden;

  -- Juegos fuera de casa
  insert into public.actividades (familia_id, categoria_id, nombre, lugar, franjas, sin_lluvia) values
    (v_base, c_fuera, 'Ir a pescar', 'fuera', '{manana,tarde}', true),
    (v_base, c_fuera, 'Salir a andar en bici', 'fuera', '{manana,tarde}', true);

  -- Juegos al aire libre
  insert into public.actividades (familia_id, categoria_id, nombre, lugar, franjas, sin_lluvia, con_calor, cielo_despejado) values
    (v_base, c_aire, 'Pileta', 'aire_libre', '{manana,tarde}', true, true, false),
    (v_base, c_aire, 'Fútbol', 'aire_libre', '{manana,tarde}', true, false, false),
    (v_base, c_aire, 'Armar la carpa', 'aire_libre', '{tarde}', true, false, false),
    (v_base, c_aire, 'Hacer camping', 'aire_libre', '{tarde,noche}', true, false, false),
    (v_base, c_aire, 'Mirar las estrellas', 'aire_libre', '{noche}', true, false, true),
    (v_base, c_aire, 'Juntar bichos o investigar el patio', 'aire_libre', '{manana,tarde}', true, false, false);

  insert into public.actividades (familia_id, categoria_id, nombre, lugar, franjas, sin_lluvia)
  values (v_base, c_aire, 'Hacer un fogón', 'aire_libre', '{noche}', true)
  returning id into v_fogon;

  -- Juegos de interior: salen con cualquier clima
  insert into public.actividades (familia_id, categoria_id, nombre, lugar, franjas) values
    (v_base, c_interior, 'Jugar con los Legos', 'interior', '{manana,tarde,noche}'),
    (v_base, c_interior, 'Jugar con Hot Wheels', 'interior', '{manana,tarde,noche}'),
    (v_base, c_interior, 'Inventar juegos', 'interior', '{manana,tarde,noche}');

  -- Creativas
  insert into public.actividades (familia_id, categoria_id, nombre, lugar, franjas) values
    (v_base, c_creativas, 'Aprender canciones nuevas en la guitarra o el piano', 'interior', '{manana,tarde,noche}'),
    (v_base, c_creativas, 'Pintar', 'interior', '{manana,tarde}'),
    (v_base, c_creativas, 'Escribir', 'interior', '{manana,tarde,noche}'),
    (v_base, c_creativas, 'Leer', 'interior', '{manana,tarde,noche}'),
    (v_base, c_creativas, 'Escuchar música', 'interior', '{manana,tarde,noche}'),
    (v_base, c_creativas, 'Artesanías', 'interior', '{manana,tarde}');

  -- Cocinar juntos
  insert into public.actividades (familia_id, categoria_id, nombre, lugar, franjas, sin_lluvia, depende_de)
  values (v_base, c_cocinar, 'Hacer pan de palo', 'aire_libre', '{noche}', true, v_fogon);

  insert into public.actividades (familia_id, categoria_id, nombre, lugar, franjas, mejor_sin_lluvia) values
    (v_base, c_cocinar, 'Cocinar algo rico', 'interior', '{manana,tarde,noche}', false),
    -- "Mediodía o noche": el del mediodía se prepara durante la mañana.
    (v_base, c_cocinar, 'Asadito', 'aire_libre', '{manana,noche}', true);

  -- Proyectos: llevan varios días y tienen estado (sin empezar, en curso, terminado)
  insert into public.actividades (familia_id, categoria_id, nombre, lugar, franjas, sin_lluvia, es_proyecto) values
    (v_base, c_proyectos, 'Armar una casa del árbol', 'aire_libre', '{manana,tarde}', true, true),
    (v_base, c_proyectos, 'Investigar cómo afinar el piano nosotros mismos', 'interior', '{manana,tarde,noche}', false, true),
    (v_base, c_proyectos, 'Investigar cómo construir un horno de barro', 'interior', '{manana,tarde,noche}', false, true);

  -- Orden de la casa
  insert into public.actividades (familia_id, categoria_id, nombre, lugar, franjas)
  values (v_base, c_orden, 'Ordenar', 'interior', '{manana,tarde,noche}');

  -- Tareas de la casa
  insert into public.tareas (familia_id, nombre, recurrencia, intervalo_dias, franjas, orden) values
    (v_base, 'Hacer la cama', 'diaria', null, '{manana}', 1),
    (v_base, 'Lavarse los dientes', 'diaria', null, '{manana,noche}', 2),
    (v_base, 'Bañarse', 'diaria', null, '{}', 3),
    (v_base, 'Poner la mesa', 'cada_comida', null, '{}', 4),
    (v_base, 'Lavar la cocina', 'diaria', null, '{}', 5),
    (v_base, 'Ordenar', 'diaria', null, '{}', 6),
    (v_base, 'Barrer el interior', 'cada_n_dias', 2, '{}', 7),
    (v_base, 'Poner cloro a la pileta', 'cada_n_dias', 3, '{}', 8),
    (v_base, 'Juntar hojas', 'cada_n_dias', 7, '{}', 9),
    (v_base, 'Barrer el exterior', 'cada_n_dias', 7, '{}', 10),
    (v_base, 'Pasar el barrefondo', 'cada_n_dias', 10, '{}', 11);

  -- Comidas: un conjunto inicial corto
  insert into public.comidas (familia_id, tipo, nombre, ingredientes) values
    (v_base, 'desayuno', 'Tostadas con queso y mermelada', E'Pan\nQueso crema\nMermelada'),
    (v_base, 'desayuno', 'Chocolatada con galletitas', E'Leche\nCacao\nGalletitas'),
    (v_base, 'desayuno', 'Yogur con cereales y fruta', E'Yogur\nCereales\nBanana\nManzana'),
    (v_base, 'desayuno', 'Panqueques con dulce de leche', E'Harina\nHuevos\nLeche\nManteca\nDulce de leche'),
    (v_base, 'desayuno', 'Licuado de banana con tostadas', E'Bananas\nLeche\nPan\nManteca'),
    (v_base, 'almuerzo', 'Milanesas con ensalada', E'Milanesas\nLechuga\nTomate\nLimón\nAceite'),
    (v_base, 'almuerzo', 'Fideos con tuco', E'Fideos\nPuré de tomate\nCebolla\nCarne picada\nQueso rallado'),
    (v_base, 'almuerzo', 'Tarta de jamón y queso', E'Tapa de tarta\nJamón\nQueso\nHuevos'),
    (v_base, 'almuerzo', 'Empanadas', E'Tapas de empanadas\nCarne picada\nCebolla\nHuevos\nAceitunas'),
    (v_base, 'almuerzo', 'Pollo al horno con papas', E'Pollo\nPapas\nLimón\nAjo'),
    (v_base, 'almuerzo', 'Ensalada de arroz', E'Arroz\nAtún\nHuevos\nTomate\nChoclo\nMayonesa'),
    (v_base, 'cena', 'Pizza casera', E'Harina\nLevadura\nPuré de tomate\nMuzzarella\nOrégano'),
    (v_base, 'cena', 'Hamburguesas caseras', E'Carne picada\nPan de hamburguesa\nQueso\nLechuga\nTomate'),
    (v_base, 'cena', 'Tortilla de papas', E'Papas\nHuevos\nCebolla\nAceite'),
    (v_base, 'cena', 'Sopa de verduras con fideos', E'Zapallo\nZanahoria\nPapa\nCebolla\nFideos para sopa'),
    (v_base, 'cena', 'Choripanes', E'Chorizos\nPan\nChimichurri'),
    (v_base, 'cena', 'Revuelto de zapallitos', E'Zapallitos\nHuevos\nCebolla\nQueso rallado');

  -- Retos del día. {X} se reemplaza por el parámetro, que cada familia puede cambiar.
  insert into public.retos (familia_id, nombre, parametro, sin_lluvia) values
    (v_base, 'No estar con el celular', null, false),
    (v_base, 'No tener cara de culo', null, false),
    (v_base, 'No interrumpir cuando la gente habla', null, false),
    (v_base, 'Salir a andar en bici', null, true),
    (v_base, 'Caminar {X} pasos', 8000, false),
    (v_base, 'Estar todo el día en patas', null, false),
    (v_base, 'Cocinar algo rico', null, false),
    (v_base, 'Rezar el rosario', null, false),
    (v_base, 'Contar un chiste', null, false);
end;
$$;
