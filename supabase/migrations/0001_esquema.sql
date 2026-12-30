-- Esquema de la app, pensado para varias familias desde el primer día.
-- Toda tabla con datos de una familia lleva familia_id, y las referencias entre tablas
-- incluyen familia_id para que nada pueda apuntar a datos de otra familia.

create schema if not exists privado;

-- ---------------------------------------------------------------------------
-- Familias, configuración y cuentas
-- ---------------------------------------------------------------------------

create table public.familias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 80),
  -- La plantilla es la "familia" que guarda el catálogo base que reciben las familias nuevas.
  es_plantilla boolean not null default false,
  localidad text check (char_length(localidad) <= 80),
  latitud double precision check (latitud between -90 and 90),
  longitud double precision check (longitud between -180 and 180),
  zona_horaria text not null default 'America/Argentina/Buenos_Aires',
  secciones jsonb not null default
    '{"evangelio": true, "retos": true, "comidas": true, "tareas": true, "visitas": true}'::jsonb,
  creada_en timestamptz not null default now()
);

create unique index familias_una_sola_plantilla on public.familias (es_plantilla) where es_plantilla;

create table public.configuracion (
  familia_id uuid primary key references public.familias (id) on delete cascade,
  hora_manana smallint not null default 7,
  hora_tarde smallint not null default 13,
  hora_noche smallint not null default 20,
  hora_fin smallint not null default 24,
  umbral_lluvia smallint not null default 50 check (umbral_lluvia between 0 and 100),
  umbral_nubosidad smallint not null default 30 check (umbral_nubosidad between 0 and 100),
  umbral_calor smallint not null default 25 check (umbral_calor between 0 and 50),
  retos_por_dia smallint not null default 2 check (retos_por_dia between 0 and 5),
  dias_sin_repetir smallint not null default 3 check (dias_sin_repetir between 0 and 30),
  max_visitas_semana smallint not null default 2 check (max_visitas_semana between 0 and 14),
  radio_cercania_km smallint not null default 15 check (radio_cercania_km between 1 and 500),
  vacaciones_desde date,
  vacaciones_hasta date,
  check (0 <= hora_manana and hora_manana < hora_tarde and hora_tarde < hora_noche
         and hora_noche < hora_fin and hora_fin <= 24),
  check (vacaciones_desde is null or vacaciones_hasta is null or vacaciones_desde <= vacaciones_hasta)
);

-- Quién puede entrar a cada familia: los adultos con su cuenta y las tablets vinculadas.
create table public.usuarios (
  user_id uuid primary key references auth.users (id) on delete cascade,
  familia_id uuid not null references public.familias (id) on delete cascade,
  rol text not null default 'adulto' check (rol in ('adulto', 'tablet')),
  nombre text check (char_length(nombre) <= 60),
  creado_en timestamptz not null default now()
);

create index usuarios_familia on public.usuarios (familia_id);

create table public.administradores (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- Invitaciones: para dar de alta una familia nueva, sumar a otro adulto o vincular una tablet.
create table public.invitaciones (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (char_length(codigo) between 8 and 64),
  tipo text not null check (tipo in ('familia', 'adulto', 'tablet')),
  familia_id uuid references public.familias (id) on delete cascade,
  hace_admin boolean not null default false,
  creada_por uuid references auth.users (id) on delete set null,
  creada_en timestamptz not null default now(),
  vence_en timestamptz not null,
  usos_maximos integer not null default 1 check (usos_maximos >= 1),
  usos integer not null default 0 check (usos >= 0),
  -- Las de tipo "familia" crean una familia nueva; las otras pertenecen a una que ya existe.
  check ((tipo = 'familia') = (familia_id is null))
);

create index invitaciones_familia on public.invitaciones (familia_id);

-- ---------------------------------------------------------------------------
-- Catálogo de cada familia
-- ---------------------------------------------------------------------------

create table public.integrantes (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 40),
  orden integer not null default 0,
  activo boolean not null default true,
  unique (id, familia_id)
);

create index integrantes_familia on public.integrantes (familia_id);

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 60),
  orden integer not null default 0,
  activa boolean not null default true,
  origen_id uuid, -- id de la categoría de la plantilla de la que se copió
  unique (id, familia_id)
);

create index categorias_familia on public.categorias (familia_id);

create table public.actividades (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  categoria_id uuid not null,
  nombre text not null check (char_length(nombre) between 1 and 120),
  -- Atributos con los que decide el motor de sugerencias (nunca el nombre de la categoría):
  lugar text not null default 'interior' check (lugar in ('fuera', 'aire_libre', 'interior')),
  franjas text[] not null default '{manana,tarde,noche}'
    check (franjas <@ array['manana', 'tarde', 'noche'] and cardinality(franjas) >= 1),
  sin_lluvia boolean not null default false,       -- solo sale si no llueve
  con_calor boolean not null default false,        -- solo sale si hace calor
  cielo_despejado boolean not null default false,  -- solo sale con cielo despejado
  mejor_sin_lluvia boolean not null default false, -- puede salir con lluvia, pero se prefiere sin
  depende_de uuid,                                 -- solo sale acompañando a esta otra actividad
  es_proyecto boolean not null default false,
  estado_proyecto text not null default 'sin_empezar'
    check (estado_proyecto in ('sin_empezar', 'en_curso', 'terminado')),
  activa boolean not null default true,
  origen_id uuid,
  unique (id, familia_id),
  check (depende_de is null or depende_de <> id),
  foreign key (categoria_id, familia_id) references public.categorias (id, familia_id) on delete cascade,
  foreign key (depende_de, familia_id) references public.actividades (id, familia_id)
);

create index actividades_familia on public.actividades (familia_id);
create index actividades_categoria on public.actividades (categoria_id);
create index actividades_depende_de on public.actividades (depende_de);

create table public.tareas (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 120),
  recurrencia text not null check (recurrencia in ('diaria', 'cada_comida', 'cada_n_dias')),
  intervalo_dias smallint check (intervalo_dias between 1 and 365),
  -- Para las diarias: en qué franjas aparece. Vacío quiere decir una sola vez en el día.
  franjas text[] not null default '{}' check (franjas <@ array['manana', 'tarde', 'noche']),
  responsable_id uuid,
  orden integer not null default 0,
  activa boolean not null default true,
  origen_id uuid,
  unique (id, familia_id),
  check ((recurrencia = 'cada_n_dias') = (intervalo_dias is not null)),
  foreign key (responsable_id, familia_id) references public.integrantes (id, familia_id)
    on delete set null (responsable_id)
);

create index tareas_familia on public.tareas (familia_id);
create index tareas_responsable on public.tareas (responsable_id);

create table public.comidas (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  tipo text not null check (tipo in ('desayuno', 'almuerzo', 'cena')),
  nombre text not null check (char_length(nombre) between 1 and 120),
  ingredientes text not null default '' check (char_length(ingredientes) <= 2000), -- uno por renglón
  activa boolean not null default true,
  origen_id uuid,
  unique (id, familia_id)
);

create index comidas_familia on public.comidas (familia_id);

create table public.retos (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 120), -- puede llevar {X}
  parametro integer,                                                  -- el valor de {X}
  sin_lluvia boolean not null default false,
  activo boolean not null default true,
  origen_id uuid,
  unique (id, familia_id)
);

create index retos_familia on public.retos (familia_id);

-- Personas o grupos a los que se puede visitar o invitar.
create table public.lugares (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  tipo text not null default 'otros' check (tipo in ('amigos', 'primos', 'tios', 'abuelos', 'otros')),
  localidad text check (char_length(localidad) <= 80),
  latitud double precision check (latitud between -90 and 90),
  longitud double precision check (longitud between -180 and 180),
  tipos_visita text[] not null default '{invitar,ir,invitar_dormir,ir_dormir}'
    check (tipos_visita <@ array['invitar', 'ir', 'invitar_dormir', 'ir_dormir']),
  activo boolean not null default true,
  unique (id, familia_id)
);

create index lugares_familia on public.lugares (familia_id);

-- Calendarios de Google conectados por su dirección secreta iCal. Solo los ven los adultos.
create table public.calendarios (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  nombre text not null default 'Calendario' check (char_length(nombre) between 1 and 80),
  ical_url text not null check (ical_url ~ '^https://' and char_length(ical_url) <= 1000),
  activo boolean not null default true,
  sincronizado_en timestamptz,
  unique (id, familia_id)
);

create index calendarios_familia on public.calendarios (familia_id);

-- ---------------------------------------------------------------------------
-- El día a día
-- ---------------------------------------------------------------------------

create table public.tareas_hechas (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  tarea_id uuid not null,
  fecha date not null,
  -- En qué momento del día se hizo: la franja, la comida, o 'dia' si es una sola vez.
  ocasion text not null default 'dia'
    check (ocasion in ('dia', 'manana', 'tarde', 'noche', 'desayuno', 'almuerzo', 'cena')),
  integrante_id uuid,
  hecha_en timestamptz not null default now(),
  marcada_por uuid default auth.uid() references auth.users (id) on delete set null,
  unique (tarea_id, fecha, ocasion),
  foreign key (tarea_id, familia_id) references public.tareas (id, familia_id) on delete cascade,
  foreign key (integrante_id, familia_id) references public.integrantes (id, familia_id)
    on delete set null (integrante_id)
);

create index tareas_hechas_familia_fecha on public.tareas_hechas (familia_id, fecha);
create index tareas_hechas_integrante on public.tareas_hechas (integrante_id);

create table public.planes_dia (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  fecha date not null,
  estado text not null default 'tentativo' check (estado in ('tentativo', 'firme')),
  clima jsonb, -- pronóstico por franja con el que se armó el plan
  generado_en timestamptz not null default now(),
  unique (familia_id, fecha),
  unique (id, familia_id)
);

create table public.items_plan (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  plan_id uuid not null,
  tipo text not null check (tipo in ('actividad', 'comida', 'reto')),
  -- Lugar dentro del plan: la franja (actividad), la comida (comida) o 'reto1', 'reto2'... (reto).
  lugar_en_plan text not null check (char_length(lugar_en_plan) <= 20),
  -- Cada opción guarda el id y el nombre del catálogo: {"id", "nombre", "extra": {"id", "nombre"}}.
  original jsonb not null,
  alternativa jsonb,
  elegida text not null default 'original' check (elegida in ('original', 'alternativa')),
  cambio_usado boolean not null default false,
  cambiado_por_clima boolean not null default false,
  unique (plan_id, tipo, lugar_en_plan),
  check (cambio_usado = (alternativa is not null)),
  check (elegida = 'original' or alternativa is not null),
  foreign key (plan_id, familia_id) references public.planes_dia (id, familia_id) on delete cascade
);

create index items_plan_familia on public.items_plan (familia_id);

create table public.retos_marcados (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  fecha date not null,
  reto_id uuid not null,
  integrante_id uuid not null,
  cumplido boolean not null default true,
  marcado_en timestamptz not null default now(),
  unique (fecha, reto_id, integrante_id),
  foreign key (reto_id, familia_id) references public.retos (id, familia_id) on delete cascade,
  foreign key (integrante_id, familia_id) references public.integrantes (id, familia_id) on delete cascade
);

create index retos_marcados_familia_fecha on public.retos_marcados (familia_id, fecha);
create index retos_marcados_integrante on public.retos_marcados (integrante_id);

create table public.eventos (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  origen text not null default 'manual' check (origen in ('manual', 'google')),
  calendario_id uuid,
  uid_externo text,
  titulo text not null check (char_length(titulo) between 1 and 200),
  inicio timestamptz not null,
  fin timestamptz,
  todo_el_dia boolean not null default false,
  lugar text check (char_length(lugar) <= 300),
  localidad text check (char_length(localidad) <= 80),
  latitud double precision check (latitud between -90 and 90),
  longitud double precision check (longitud between -180 and 180),
  unique (id, familia_id),
  unique (calendario_id, uid_externo),
  check ((origen = 'google') = (calendario_id is not null)),
  foreign key (calendario_id, familia_id) references public.calendarios (id, familia_id) on delete cascade
);

create index eventos_familia_inicio on public.eventos (familia_id, inicio);

create table public.visitas (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  lugar_id uuid not null,
  fecha date not null,
  franja text not null check (franja in ('tarde', 'noche')),
  tipo text not null check (tipo in ('invitar', 'ir', 'invitar_dormir', 'ir_dormir')),
  estado text not null default 'sugerida' check (estado in ('sugerida', 'confirmada', 'descartada')),
  evento_id uuid, -- el evento que motivó la sugerencia, si vino por cercanía
  motivo text check (char_length(motivo) <= 200),
  creada_en timestamptz not null default now(),
  check (tipo not in ('invitar_dormir', 'ir_dormir') or franja = 'noche'),
  foreign key (lugar_id, familia_id) references public.lugares (id, familia_id) on delete cascade,
  foreign key (evento_id, familia_id) references public.eventos (id, familia_id)
    on delete set null (evento_id)
);

create index visitas_familia_fecha on public.visitas (familia_id, fecha);
create index visitas_lugar on public.visitas (lugar_id);
create index visitas_evento on public.visitas (evento_id);

-- ---------------------------------------------------------------------------
-- Cachés compartidas entre familias (no guardan nada de ninguna familia)
-- ---------------------------------------------------------------------------

create table public.clima_cache (
  clave text primary key, -- latitud y longitud redondeadas: las familias de la misma zona comparten
  latitud double precision not null,
  longitud double precision not null,
  datos jsonb not null,
  actualizado_en timestamptz not null default now()
);

create table public.evangelio_cache (
  fecha date primary key,
  cita text,
  titulo text,
  texto text not null,
  fuente text,
  actualizado_en timestamptz not null default now()
);

create table public.geocodigo_cache (
  consulta text primary key,
  localidad text,
  latitud double precision,
  longitud double precision,
  actualizado_en timestamptz not null default now()
);
