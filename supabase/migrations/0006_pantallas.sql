-- Pantallas de la casa: una tablet, un monitor o una pantalla inteligente que muestra el día sin
-- que nadie tenga que escribir un correo ni una clave. Un adulto crea un enlace para cada pantalla;
-- quien lo abre entra con el rol "tablet": puede marcar, elegir y usar el cambio aleatorio, pero no
-- editar el catálogo ni la configuración. El enlace se puede dar de baja cuando se quiera.
--
-- Cada pantalla es una cuenta propia, sin correo real. La clave va en el enlace y en la base
-- queda solo su resumen (bcrypt), así que el enlace se muestra una única vez.

create or replace function privado.correo_de_pantalla(p_id uuid) returns text
language sql immutable set search_path = '' as $$
  select 'pantalla-' || p_id::text || '@example.com'
$$;

-- Crea la cuenta de una pantalla y devuelve su id y la clave que va en el enlace.
create or replace function public.crear_pantalla(p_nombre text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_familia uuid := privado.mi_familia();
  v_nombre text := nullif(btrim(coalesce(p_nombre, '')), '');
  v_id uuid := gen_random_uuid();
  v_clave text := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
begin
  if v_familia is null or not privado.soy_adulto() then
    raise exception 'solo_adultos' using errcode = 'P0001';
  end if;
  if char_length(coalesce(v_nombre, '')) > 60 then
    raise exception 'nombre_largo' using errcode = 'P0001';
  end if;
  if (select count(*) from public.usuarios where familia_id = v_familia and rol = 'tablet') >= 5 then
    raise exception 'demasiadas_pantallas' using errcode = 'P0001';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
    privado.correo_de_pantalla(v_id), extensions.crypt(v_clave, extensions.gen_salt('bf', 10)), now(),
    '', '', '', '',
    '{"provider": "email", "providers": ["email"]}'::jsonb, '{}'::jsonb, now(), now());

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), v_id, v_id::text, 'email',
    jsonb_build_object('sub', v_id::text, 'email', privado.correo_de_pantalla(v_id),
      'email_verified', true, 'phone_verified', false),
    now(), now(), now());

  insert into public.usuarios (user_id, familia_id, rol, nombre)
  values (v_id, v_familia, 'tablet', coalesce(v_nombre, 'Pantalla de la casa'));

  return jsonb_build_object('id', v_id, 'clave', v_clave);
end;
$$;

-- Las pantallas vinculadas a la familia. Solo las ven los adultos.
create or replace function public.pantallas() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', u.user_id, 'nombre', u.nombre, 'creada_en', u.creado_en)
    order by u.creado_en), '[]'::jsonb)
  from public.usuarios u
  where u.familia_id = privado.mi_familia() and u.rol = 'tablet' and privado.soy_adulto()
$$;

-- Da de baja una pantalla: su enlace deja de servir.
create or replace function public.quitar_pantalla(p_pantalla uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.soy_adulto() then
    raise exception 'solo_adultos' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.usuarios
    where user_id = p_pantalla and familia_id = privado.mi_familia() and rol = 'tablet'
  ) then
    return false;
  end if;
  -- Al borrar la cuenta se van también sus sesiones y su lugar en la familia.
  delete from auth.users where id = p_pantalla and email = privado.correo_de_pantalla(p_pantalla);
  return found;
end;
$$;

revoke all on function
  public.crear_pantalla(text),
  public.pantallas(),
  public.quitar_pantalla(uuid)
from public, anon;

grant execute on function
  public.crear_pantalla(text),
  public.pantallas(),
  public.quitar_pantalla(uuid)
to authenticated, service_role;
