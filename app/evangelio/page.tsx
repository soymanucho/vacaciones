import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PAGINA_EXTERNA, traerEvangelio } from "@/lib/datos/evangelio";
import { abrirTablero } from "@/lib/datos/sesion";
import { fechaLarga } from "@/lib/fecha";

// El Evangelio del día, en una pantalla cómoda para leer. Es una sección opcional de cada familia.
export default async function EvangelioDelDia() {
  await connection();
  const entrada = await abrirTablero();
  if (entrada.estado === "sin-familia") redirect("/bienvenida");
  if (entrada.estado !== "listo") redirect("/entrar");
  if (!entrada.tablero.familia.secciones.evangelio) redirect("/");

  const fecha = entrada.momento.fecha;
  const evangelio = await traerEvangelio(fecha);

  return (
    <main className="hoja lectura">
      <p>
        <a className="boton boton-claro" href="/">
          ← Volver al día
        </a>
      </p>
      <p className="suave lectura-fecha">
        {fechaLarga(fecha)}
        {evangelio?.liturgia ? ` · ${evangelio.liturgia}` : ""}
      </p>
      <h1>Evangelio del día</h1>

      {evangelio ? (
        <>
          {evangelio.cita ? <h2 className="lectura-cita">{evangelio.cita}</h2> : null}
          {evangelio.parrafos.map((parrafo, i) => (
            <p className="lectura-texto" key={i}>
              {parrafo}
            </p>
          ))}
          <p className="pie">
            {evangelio.notas.map((nota, i) => (
              <span key={i}>{nota} </span>
            ))}
            Fuente: <a href={PAGINA_EXTERNA}>Evangelizo</a>.
          </p>
        </>
      ) : (
        <div className="tarjeta">
          <p>No pudimos traer la lectura de hoy.</p>
          <p>
            <a className="boton" href={PAGINA_EXTERNA}>
              Leer el Evangelio del día en Evangelizo
            </a>
          </p>
        </div>
      )}
    </main>
  );
}
