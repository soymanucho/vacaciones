# Vacaciones en familia

App web para organizar el día a día de las vacaciones de una familia: qué hacer a la mañana, a la tarde y a la
noche según el clima, las comidas, las tareas de la casa, los retos del día y las visitas. Pensada para verse de
un pantallazo en una tablet o un monitor de la casa, y para usarse también desde el celular.

Cada familia tiene su propio tablero, con sus datos separados de los de las demás.

## Con qué está hecha

- **Next.js** (App Router), desplegada en **Vercel**.
- **Supabase**: base de datos, cuentas (ingreso con Google) y seguridad por fila para aislar a cada familia.
- CSS propio, sin librerías de estilos.

## Decisiones de diseño

- **Todo se arma en el servidor.** Las páginas llegan como HTML completo y las acciones son formularios y
  enlaces comunes, así que la app funciona aunque el navegador sea viejo y no corra nada de JavaScript.
- **La pantalla se actualiza sola** cada pocos minutos y al cambiar de franja (`<meta http-equiv="refresh">`).
- **Las claves de Supabase viven solo en el servidor.** No hay clientes de Supabase en el navegador.
- **Zona horaria:** America/Argentina/Buenos_Aires para todo.

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # pruebas de la lógica (vitest)
npm run build
```

Sin variables de entorno, la app muestra una vista de ejemplo. Para conectarla a Supabase hacen falta, como
variables de entorno del servidor (en Vercel o en `.env.local`, que no se sube al repositorio):

| Variable | Para qué |
|---|---|
| `SUPABASE_URL` | Dirección del proyecto de Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | Clave pública; solo permite lo que deja la seguridad por fila |
| `SUPABASE_SECRET_KEY` | Clave secreta; solo para cachés compartidas, altas y administración |
| `APP_URL` | Opcional: dirección pública de la app, si no es la del pedido |
| `OPEN_METEO_URL`, `OPEN_METEO_GEO_URL`, `EVANGELIZO_URL` | Opcionales: otra dirección para el pronóstico, el buscador de localidades y el Evangelio (para pruebas) |

El pronóstico sale de [Open-Meteo](https://open-meteo.com/) con la ubicación redondeada a una décima de
grado, y se guarda unos 45 minutos en la caché de datos de la app. El Evangelio del día sale del feed de
[Evangelizo](https://evangeliodeldia.org/), se guarda por fecha y es el mismo para todas las familias.

## Base de datos

Las migraciones están en `supabase/migrations`:

- `0001_esquema.sql`: tablas. Todo dato de una familia lleva `familia_id`.
- `0002_seguridad.sql`: funciones, permisos y seguridad por fila. Cada familia solo lee y escribe lo suyo;
  los adultos editan el catálogo y la tablet de la casa solo marca, elige y usa el cambio aleatorio.
- `0003_catalogo_base.sql`: el catálogo que recibe precargado cada familia nueva.
- `0004_tablero.sql`: las funciones que usa la pantalla de inicio (leer el tablero, guardar el plan,
  cambio aleatorio, marcar tareas y retos). Corren con los permisos de quien llama.
- `0005_visitas.sql`: los lugares y las visitas en el tablero, y las funciones para proponer, agregar,
  confirmar y descartar visitas.

Las pruebas de aislamiento corren contra un Postgres local, sin tocar el proyecto real: dan de alta dos
familias, una tablet y una cuenta sin familia, y verifican que ninguna vea ni modifique lo de otra.

```bash
supabase/pruebas/probar.sh
```
