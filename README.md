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

## Pantallas de la casa

Una tablet, un monitor o una pantalla inteligente puede mostrar el día sin que nadie escriba un correo ni
una clave. Desde **Ajustes → Pantallas de la casa**, un adulto crea un enlace para cada pantalla. El enlace
se muestra una sola vez y lleva la clave, así que hay que tratarlo como una contraseña; se puede dar de baja
cuando se quiera. Quien entra con ese enlace puede marcar, elegir y usar «Aleatorio», pero no editar.

En una tablet o una PC alcanza con abrir el enlace una vez en el navegador. Un Google Nest Hub no tiene
navegador propio: hay que mandarle la página desde otra computadora de la misma red, por ejemplo con
[catt](https://github.com/skorokithakis/catt):

```sh
pip install catt
catt scan                                    # muestra el nombre de la pantalla
catt -d "Nombre del Nest Hub" cast_site "https://…/pantalla?p=…&c=…"
```

El Nest Hub corta solo lo que se le manda después de un rato sin que nadie lo toque. Para que quede fijo hay
que repetir el comando cada tanto (una tarea programada en una computadora que esté siempre prendida). El
inicio tiene una versión más compacta para pantallas bajas como esa (1024×600).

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
- `0006_pantallas.sql`: las pantallas de la casa. Un adulto crea un enlace para cada una; la pantalla entra
  con ese enlace y tiene el rol limitado de tablet.

Las pruebas de aislamiento corren contra un Postgres local, sin tocar el proyecto real: dan de alta dos
familias, una tablet y una cuenta sin familia, y verifican que ninguna vea ni modifique lo de otra.

```bash
supabase/pruebas/probar.sh
```
