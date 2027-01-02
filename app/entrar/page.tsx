import { NOMBRE_APP, baseConfigurada } from "@/lib/entorno";

const ERRORES: Record<string, string> = {
  "sin-base": "Todavía falta conectar la base de datos. Probá más tarde.",
  google: "No pudimos completar el ingreso con Google. Probá de nuevo.",
  clave: "El correo o la clave no coinciden.",
  pantalla: "Ese enlace de pantalla ya no sirve. Pedile a un adulto de la familia que cree uno nuevo desde Ajustes.",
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

      {lista ? (
        <details className="tarjeta">
          <summary className="desplegable">Entrar con correo y clave (cuentas de prueba)</summary>
          <form method="post" action="/auth/clave">
            <label className="campo">
              Correo
              <input name="correo" type="email" required maxLength={200} autoComplete="username" />
            </label>
            <label className="campo">
              Clave
              <input name="clave" type="password" required maxLength={200} autoComplete="current-password" />
            </label>
            <button className="boton boton-claro boton-grande" type="submit">
              Entrar
            </button>
          </form>
        </details>
      ) : null}

      <p className="pie">
        <a href="/">Volver al inicio</a> · <a href="/privacidad">Privacidad</a>
      </p>
    </main>
  );
}
