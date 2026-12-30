import { redirect } from "next/navigation";
import { connection } from "next/server";
import { abrirTablero } from "@/lib/datos/sesion";
import { NOMBRE_APP } from "@/lib/entorno";

const ERRORES: Record<string, string> = {
  codigo: "Ese código no sirve o ya venció. Fijate si está bien escrito o pedí uno nuevo.",
  error: "No pudimos completar el alta. Probá de nuevo.",
};

// Primera vez que alguien entra con su cuenta: todavía no pertenece a ninguna familia.
export default async function Bienvenida({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  await connection();
  const entrada = await abrirTablero();
  if (entrada.estado === "listo") redirect("/");
  if (entrada.estado !== "sin-familia") redirect("/entrar");
  const { error } = await searchParams;

  return (
    <main className="hoja">
      <h1>{NOMBRE_APP}</h1>
      {typeof error === "string" && ERRORES[error] ? <p className="error">{ERRORES[error]}</p> : null}

      <div className="tarjeta">
        <h2 style={{ marginTop: 0 }}>Código de invitación</h2>
        <p>
          Para empezar hace falta un código: el que te pasó un adulto de tu familia para sumarte, o el que
          recibiste para dar de alta una familia nueva.
        </p>
        <form method="post" action="/bienvenida/codigo">
          <label className="campo">
            Código
            <input name="codigo" type="text" required maxLength={64} autoCapitalize="characters" autoComplete="off" />
          </label>
          <button className="boton boton-grande" type="submit">
            Continuar
          </button>
        </form>
      </div>

      <form method="post" action="/auth/salir" className="pie">
        <button className="enlace" type="submit">
          Salir y entrar con otra cuenta
        </button>
      </form>
    </main>
  );
}
