import { redirect } from "next/navigation";
import { connection } from "next/server";
import { prepararDia } from "@/lib/datos/dia";
import { traerPronostico } from "@/lib/datos/pronostico";
import { abrirTablero } from "@/lib/datos/sesion";
import { prepararVisitas } from "@/lib/datos/visitas";
import { FRANJAS, NOMBRE_FRANJA, diaSemanaDe, fechaLarga, sumarDias } from "@/lib/fecha";
import { iconoDeClima, textoDeClima } from "@/lib/motor/clima";
import { opcionElegida, type Plan } from "@/lib/motor/plan";
import { tareasQueVencen } from "@/lib/motor/tareas";
import { NOMBRE_DE_VISITA, TIPOS_DE_VISITA, textoDeVisita, type Visita } from "@/lib/motor/visitas";

const DIAS = 7;

function BotonDeVisita({ visita, estado, texto, clase }: { visita: Visita; estado: string; texto: string; clase: string }) {
  return (
    <form method="post" action="/acciones/visita">
      <input type="hidden" name="visita" value={visita.id} />
      <input type="hidden" name="estado" value={estado} />
      <input type="hidden" name="volver" value="/semana" />
      <button className={`boton boton-chico ${clase}`} type="submit">
        {texto}
      </button>
    </form>
  );
}

function RenglonDeVisita({ visita }: { visita: Visita }) {
  const cuando = visita.franja === "noche" ? "a la noche" : "a la tarde";
  if (visita.estado === "descartada") {
    return (
      <div className="fila visita visita-descartada">
        <span className="crece">
          <span className="tachado">{textoDeVisita(visita)}</span> · descartada
        </span>
        <BotonDeVisita visita={visita} estado="sugerida" texto="Recuperar" clase="boton-claro" />
      </div>
    );
  }
  return (
    <div className={`fila visita visita-${visita.estado}`}>
      <span className="crece">
        <strong>{textoDeVisita(visita)}</strong>, {cuando}
        <span className="nota">
          {visita.estado === "confirmada" ? "confirmada" : "sugerencia: falta arreglar con ellos"}
          {visita.motivo ? ` · ${visita.motivo}` : ""}
        </span>
      </span>
      {visita.estado === "sugerida" ? <BotonDeVisita visita={visita} estado="confirmada" texto="Confirmar" clase="" /> : null}
      <BotonDeVisita visita={visita} estado="descartada" texto="Descartar" clase="boton-claro" />
    </div>
  );
}

// La semana que viene, día por día: clima previsto, actividades tentativas, visitas y tareas que vencen.
export default async function Semana({ searchParams }: { searchParams: Promise<{ aviso?: string | string[] }> }) {
  await connection();
  const entrada = await abrirTablero();
  if (entrada.estado === "sin-familia") redirect("/bienvenida");
  if (entrada.estado !== "listo") redirect("/entrar");
  const { supabase, tablero, momento } = entrada;
  const { aviso } = await searchParams;
  const secciones = tablero.familia.secciones;

  const horas = await traerPronostico(tablero.familia.latitud, tablero.familia.longitud, tablero.familia.zonaHoraria);
  const fechas = Array.from({ length: DIAS }, (_, i) => sumarDias(momento.fecha, i + 1));
  // Los planes se arman en orden, porque cada día mira los anteriores para no repetir.
  const planes = new Map<string, Plan>();
  for (const fecha of fechas) {
    planes.set(fecha, await prepararDia(supabase, tablero, { fecha, firme: false, franjasPasadas: [], horas }));
  }
  await prepararVisitas(supabase, tablero, momento.fecha);

  const hasta = fechas[fechas.length - 1];
  const vencen = secciones.tareas ? tareasQueVencen(tablero.tareas, tablero.tareasHechas, momento.fecha, hasta) : new Map();
  const esDomingo = diaSemanaDe(momento.fecha) === 0;

  return (
    <main className="hoja semana">
      <p>
        <a className="boton boton-claro" href="/">
          ← Volver al día
        </a>
      </p>
      <h1>{esDomingo ? "La semana que viene" : "Los próximos 7 días"}</h1>
      <p className="suave">
        Las actividades son tentativas: pueden cambiar con el pronóstico, y el plan de cada día queda firme esa mañana.
      </p>
      {aviso === "error" ? <p className="cartel-aviso">No se pudo guardar el cambio. Probá de nuevo.</p> : null}

      {fechas.map((fecha) => {
        const plan = planes.get(fecha)!;
        const clima = plan.clima;
        const visitas = secciones.visitas ? tablero.visitas.filter((v) => v.fecha === fecha) : [];
        const tareas: { id: string; nombre: string }[] = vencen.get(fecha) ?? [];
        return (
          <section className="tarjeta dia-de-semana" key={fecha}>
            <div className="fila">
              <h2 className="crece">{fechaLarga(fecha)}</h2>
              {clima && clima.maxima !== null && clima.minima !== null ? (
                <span className="clima-del-dia">
                  {clima.maxima}° / {clima.minima}°
                </span>
              ) : null}
            </div>

            <div className="franjas-de-semana">
              {FRANJAS.map((franja) => {
                const item = plan.items.find((i) => i.tipo === "actividad" && i.lugarEnPlan === franja);
                const c = clima?.franjas[franja] ?? null;
                return (
                  <div className="franja-de-semana" key={franja}>
                    <span className="rotulo">
                      {NOMBRE_FRANJA[franja]}{" "}
                      {c ? (
                        <span className="clima" title={textoDeClima(c)}>
                          {iconoDeClima(c, franja)}
                          {c.llueve && c.probLluvia !== null ? ` ${c.probLluvia}%` : ""}
                        </span>
                      ) : null}
                    </span>
                    <span className="actividad-de-semana">{item ? opcionElegida(item).nombre : "—"}</span>
                  </div>
                );
              })}
            </div>

            {visitas.map((v) => (
              <RenglonDeVisita visita={v} key={v.id} />
            ))}

            {tareas.length > 0 ? (
              <p className="vencen">
                <strong>Toca:</strong> {tareas.map((t) => t.nombre).join(" · ")}
              </p>
            ) : null}
          </section>
        );
      })}

      {secciones.visitas ? (
        tablero.lugares.length > 0 ? (
          <form method="post" action="/acciones/visita/nueva" className="tarjeta">
            <h2>Agregar una visita ya arreglada</h2>
            <label className="campo">
              Con quién
              <select name="lugar" required>
                {tablero.lugares.map((l) => (
                  <option value={l.id} key={l.id}>
                    {l.nombre}
                    {l.localidad ? ` (${l.localidad})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="campo">
              Qué
              <select name="tipo" required>
                {TIPOS_DE_VISITA.map((t) => (
                  <option value={t} key={t}>
                    {NOMBRE_DE_VISITA[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="campo">
              Qué día
              <select name="fecha" required defaultValue={fechas[0]}>
                {[momento.fecha, ...fechas].map((f, i) => (
                  <option value={f} key={f}>
                    {i === 0 ? `hoy, ${fechaLarga(f)}` : fechaLarga(f)}
                  </option>
                ))}
              </select>
            </label>
            <label className="campo">
              En qué momento
              <select name="franja" required>
                <option value="tarde">A la tarde</option>
                <option value="noche">A la noche (las de dormir van siempre a la noche)</option>
              </select>
            </label>
            <button className="boton" type="submit">
              Agregar visita
            </button>
          </form>
        ) : (
          <p className="tarjeta suave">Todavía no hay personas o lugares cargados para proponer visitas.</p>
        )
      ) : null}
    </main>
  );
}
