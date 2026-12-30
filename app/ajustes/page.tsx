import { redirect } from "next/navigation";
import { connection } from "next/server";
import { abrirTablero } from "@/lib/datos/sesion";

// Ajustes de la familia. Por ahora muestra los datos básicos y la salida;
// acá van a ir el catálogo y la configuración.
export default async function Ajustes() {
  await connection();
  const entrada = await abrirTablero();
  if (entrada.estado === "sin-familia") redirect("/bienvenida");
  if (entrada.estado !== "listo") redirect("/entrar");
  const { familia, integrantes } = entrada.tablero;

  return (
    <main className="hoja">
      <p>
        <a className="boton boton-claro" href="/">
          ← Volver al día
        </a>
      </p>
      <h1>{familia.nombre}</h1>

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
