import { redirect } from "next/navigation";
import { connection } from "next/server";
import { esUuid } from "@/lib/datos/accion";
import { claveValida, enlaceDePantalla, interpretarPantallas } from "@/lib/datos/pantallas";
import { abrirTablero } from "@/lib/datos/sesion";
import { urlDeLaApp } from "@/lib/entorno";

const AVISOS: Record<string, string> = {
  error: "No se pudo guardar el cambio. Probá de nuevo.",
  "pantallas-tope": "Ya hay 5 pantallas vinculadas. Dá de baja alguna para crear otra.",
};

type Parametros = { aviso?: string | string[]; pantalla?: string | string[]; clave?: string | string[] };

// Ajustes de la familia. Por ahora muestra los datos básicos y la salida;
// acá van a ir el catálogo y la configuración.
export default async function Ajustes({ searchParams }: { searchParams: Promise<Parametros> }) {
  await connection();
  const entrada = await abrirTablero();
  if (entrada.estado === "sin-familia") redirect("/bienvenida");
  if (entrada.estado !== "listo") redirect("/entrar");
  const { familia, integrantes } = entrada.tablero;
  const { aviso, pantalla, clave } = await searchParams;

  // Las pantallas de la casa las manejan solo los adultos.
  const { data: quien } = await entrada.supabase.rpc("quien_soy");
  const esAdulto = (quien as { rol?: unknown } | null)?.rol === "adulto";
  const pantallas = esAdulto ? interpretarPantallas((await entrada.supabase.rpc("pantallas")).data) : [];
  // Recién creada: es la única vez que se puede mostrar su enlace.
  const nueva =
    esAdulto && esUuid(pantalla) && typeof clave === "string" && claveValida(clave) && pantallas.some((p) => p.id === pantalla)
      ? enlaceDePantalla(urlDeLaApp(), pantalla, clave)
      : null;

  return (
    <main className="hoja">
      <p>
        <a className="boton boton-claro" href="/">
          ← Volver al día
        </a>
      </p>
      <h1>{familia.nombre}</h1>
      {typeof aviso === "string" && AVISOS[aviso] ? <p className="cartel-aviso">{AVISOS[aviso]}</p> : null}

      <div className="tarjeta">
        <p>
          <strong>Integrantes:</strong> {integrantes.map((i) => i.nombre).join(", ") || "todavía no hay ninguno"}
        </p>
        <p>
          <strong>Localidad de la casa:</strong> {familia.localidad ?? "sin cargar"}
        </p>
        <p className="suave">
          Muy pronto vas a poder cambiar desde acá las actividades, las comidas, las tareas, los retos y la
          configuración.
        </p>
      </div>

      {esAdulto ? (
        <div className="tarjeta" id="pantallas">
          <h2>Pantallas de la casa</h2>
          <p>
            Una tablet, un monitor o una pantalla inteligente (como un Nest Hub) puede mostrar el día sin que nadie
            escriba un correo ni una clave: se le pasa un enlace. Desde una pantalla se puede marcar, elegir y usar
            «Aleatorio», pero no cambiar el catálogo ni la configuración.
          </p>

          {nueva ? (
            <div className="enlace-nuevo">
              <p>
                <strong>Este es el enlace de la pantalla nueva. Copialo ahora: no se vuelve a mostrar.</strong>
              </p>
              <textarea className="enlace-para-copiar" readOnly rows={4} defaultValue={nueva} aria-label="Enlace de la pantalla" />
              <p className="suave">
                Quien tenga este enlace entra a la app como la pantalla de la casa, así que no lo compartas. Si se
                pierde o se filtra, dalo de baja acá y creá otro.
              </p>
            </div>
          ) : null}

          {pantallas.map((p) => (
            <form method="post" action="/ajustes/pantallas/quitar" className="fila renglon-de-pantalla" key={p.id}>
              <input type="hidden" name="pantalla" value={p.id} />
              <span className="crece">
                <strong>{p.nombre}</strong>
                {p.creadaEn ? <span className="suave"> · vinculada el {p.creadaEn.split("-").reverse().join("/")}</span> : null}
              </span>
              <button className="boton boton-claro boton-chico" type="submit">
                Dar de baja
              </button>
            </form>
          ))}

          <form method="post" action="/ajustes/pantallas/crear">
            <label className="campo">
              Nombre de la pantalla nueva
              <input name="nombre" type="text" maxLength={60} placeholder="Por ejemplo: Cocina" />
            </label>
            <button className="boton" type="submit">
              Crear enlace para una pantalla
            </button>
          </form>
        </div>
      ) : null}

      <form method="post" action="/auth/salir" className="tarjeta">
        <p>Para dejar de usar la app en este dispositivo:</p>
        <button className="boton boton-claro" type="submit">
          Salir
        </button>
      </form>

      <p className="pie">
        Pronóstico del tiempo: <a href="https://open-meteo.com/">Open-Meteo</a> ·{" "}
        <a href="/privacidad">Privacidad</a>
      </p>
    </main>
  );
}
