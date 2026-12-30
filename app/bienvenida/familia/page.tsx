import { redirect } from "next/navigation";
import { connection } from "next/server";
import { abrirTablero } from "@/lib/datos/sesion";

const ERRORES: Record<string, string> = {
  datos: "Falta el nombre de la familia.",
  error: "No pudimos crear la familia. Probá de nuevo.",
};

// Alta de una familia nueva: arranca con el catálogo base precargado, que después se adapta.
export default async function FamiliaNueva({
  searchParams,
}: {
  searchParams: Promise<{ codigo?: string | string[]; error?: string | string[] }>;
}) {
  await connection();
  const entrada = await abrirTablero();
  if (entrada.estado === "listo") redirect("/");
  if (entrada.estado !== "sin-familia") redirect("/entrar");
  const { codigo, error } = await searchParams;
  if (typeof codigo !== "string" || codigo === "") redirect("/bienvenida");

  return (
    <main className="hoja">
      <h1>Tu familia</h1>
      <p className="suave">
        Con esto alcanza para empezar. Las actividades, comidas, tareas y retos vienen precargados y después
        los cambiás a tu gusto.
      </p>
      {typeof error === "string" && ERRORES[error] ? <p className="error">{ERRORES[error]}</p> : null}

      <form method="post" action="/bienvenida/familia/crear" className="tarjeta">
        <input type="hidden" name="codigo" value={codigo} />
        <label className="campo">
          Nombre de la familia
          <input name="nombre" type="text" required maxLength={80} autoComplete="off" />
        </label>
        <label className="campo">
          Localidad de la casa
          <input name="localidad" type="text" maxLength={80} autoComplete="off" />
          <span className="suave">Solo la localidad, para el pronóstico. No hace falta la dirección.</span>
        </label>
        <label className="campo">
          Integrantes (un nombre de pila por renglón)
          <textarea name="integrantes" rows={5} maxLength={600} />
        </label>
        <button className="boton boton-grande" type="submit">
          Crear la familia
        </button>
      </form>

      <p className="pie">
        <a href="/bienvenida">Volver</a> · <a href="/privacidad">Privacidad</a>
      </p>
    </main>
  );
}
