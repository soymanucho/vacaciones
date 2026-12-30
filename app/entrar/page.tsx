import { NOMBRE_APP, baseConfigurada } from "@/lib/entorno";

const ERRORES: Record<string, string> = {
  "sin-base": "Todavía falta conectar la base de datos. Probá más tarde.",
  google: "No pudimos completar el ingreso con Google. Probá de nuevo.",
};

export default async function Entrar({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const lista = baseConfigurada();

  return (
    <main className="hoja">
      <h1>{NOMBRE_APP}</h1>
      <p className="suave">El plan del día de la familia, de un pantallazo.</p>

      {error && ERRORES[error] ? <p className="error">{ERRORES[error]}</p> : null}

      <div className="tarjeta">
        <h2 style={{ marginTop: 0 }}>Entrar</h2>
        <p>Los adultos de la familia entran con su cuenta de Google. No hace falta contraseña.</p>
        {lista ? (
          <form method="post" action="/auth/google">
            <button className="boton boton-grande" type="submit">
              Entrar con Google
            </button>
          </form>
        ) : (
          <p className="aviso">Todavía falta conectar la base de datos, así que el ingreso no está disponible.</p>
        )}
      </div>

      <p className="pie">
        <a href="/">Volver al inicio</a> · <a href="/privacidad">Privacidad</a>
      </p>
    </main>
  );
}
