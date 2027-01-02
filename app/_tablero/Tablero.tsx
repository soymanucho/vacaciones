import type { ReactNode } from "react";
import type { ComidaDelCatalogo, Integrante, Tablero } from "@/lib/datos/tablero";
import { FRANJAS, NOMBRE_FRANJA, esMomentoDePlanear, fechaCorta, fechaLarga, type Franja, type Momento } from "@/lib/fecha";
import { iconoDeClima, textoDeClima } from "@/lib/motor/clima";
import { opcionElegida, otraOpcion, type ClimaGuardado, type ItemPlan, type Plan } from "@/lib/motor/plan";
import { tareasDelDia, type Ocasion, type TareaDelDia } from "@/lib/motor/tareas";
import type { TipoComida } from "@/lib/motor/tipos";
import { textoDeVisita, visitasDelDia } from "@/lib/motor/visitas";
import { etiquetas } from "@/lib/texto";

// La pantalla de inicio: todo el día de hoy de un pantallazo. Se arma entera en el servidor
// y cada botón es un formulario común, así que funciona igual sin JavaScript.

const COMIDA_DE_FRANJA: Record<Franja, TipoComida> = { manana: "desayuno", tarde: "almuerzo", noche: "cena" };
const NOMBRE_COMIDA: Record<TipoComida, string> = { desayuno: "Desayuno", almuerzo: "Almuerzo", cena: "Cena" };

/** En qué columna se muestra cada tarea; las de "una vez en el día" van al panel de abajo. */
const FRANJA_DE_OCASION: Record<Ocasion, Franja | null> = {
  dia: null,
  manana: "manana",
  desayuno: "manana",
  almuerzo: "tarde",
  tarde: "tarde",
  cena: "noche",
  noche: "noche",
};

const AVISOS: Record<string, string> = {
  "sin-otra": "No hay otra opción posible para cambiar esa sugerencia.",
  error: "No se pudo guardar el cambio. Probá de nuevo.",
};

function temperatura(valor: number | null): string {
  return valor === null ? "" : `${valor}°`;
}

function climaGeneral(clima: ClimaGuardado | null): string {
  if (!clima) return "";
  const f = clima.franjas;
  const referencia = [f.manana, f.tarde].find((c) => c?.llueve) ?? f.tarde ?? f.manana ?? f.noche;
  const partes = [iconoDeClima(referencia, "tarde")];
  if (clima.maxima !== null && clima.minima !== null) partes.push(`${clima.maxima}° / ${clima.minima}°`);
  return partes.join(" ").trim();
}

function buscar(plan: Plan, tipo: ItemPlan["tipo"], lugar: string): ItemPlan | null {
  return plan.items.find((i) => i.tipo === tipo && i.lugarEnPlan === lugar) ?? null;
}

/** Una sugerencia con su botón "Aleatorio" o, si ya se usó, con la otra opción para elegir. */
function Sugerencia({
  item,
  clase,
  editable,
  children,
}: {
  item: ItemPlan;
  clase: string;
  editable: boolean;
  children?: ReactNode;
}) {
  const elegida = opcionElegida(item);
  const otra = otraOpcion(item);
  return (
    <div className="fila">
      <div className={`${clase} crece`}>
        {children ?? elegida.nombre}
        {elegida.extra ? <span className="extra">y además: {elegida.extra.nombre}</span> : null}
        {item.cambiadoPorClima && !item.cambioUsado ? <span className="nota">cambiado por el clima</span> : null}
      </div>
      {editable && !item.cambioUsado ? (
        <form method="post" action="/acciones/aleatorio">
          <input type="hidden" name="item" value={item.id} />
          <button className="boton boton-claro boton-chico" type="submit">
            Aleatorio
          </button>
        </form>
      ) : null}
      {editable && otra ? (
        <form method="post" action="/acciones/elegir" className="otra-opcion">
          <input type="hidden" name="item" value={item.id} />
          <input type="hidden" name="opcion" value={item.elegida === "original" ? "alternativa" : "original"} />
          <button className="boton boton-claro boton-chico" type="submit">
            <span className="o-si-no">o si no:</span>
            {otra.nombre}
            {otra.extra ? ` + ${otra.extra.nombre}` : ""}
          </button>
        </form>
      ) : null}
    </div>
  );
}

/** `rotulo` solo se ve en pantallas bajas, donde no entra el rótulo en un renglón aparte. */
function Comida({ rotulo, nombre, comida }: { rotulo: string; nombre: string; comida: ComidaDelCatalogo | undefined }) {
  const texto = (
    <>
      <span className="rotulo-corto">{rotulo}: </span>
      {nombre}
    </>
  );
  if (!comida || comida.ingredientes.length === 0) return texto;
  return (
    <details>
      <summary>{texto}</summary>
      <p className="ingredientes">{comida.ingredientes.join(" · ")}</p>
    </details>
  );
}

function RenglonDeTarea({
  t,
  fecha,
  integrantes,
  cortas,
}: {
  t: TareaDelDia;
  fecha: string;
  integrantes: Integrante[];
  cortas: Map<string, string>;
}) {
  const responsable = integrantes.find((i) => i.id === t.tarea.responsableId);
  const quienes = responsable ? [responsable] : integrantes;
  const esDeComida = t.ocasion === "desayuno" || t.ocasion === "almuerzo" || t.ocasion === "cena";
  return (
    <form method="post" action="/acciones/tarea" className="renglon">
      <input type="hidden" name="tarea" value={t.tarea.id} />
      <input type="hidden" name="ocasion" value={t.ocasion} />
      <input type="hidden" name="fecha" value={fecha} />
      <span className={`texto${t.hecha ? " hecho" : ""}`}>
        {t.tarea.nombre}
        {esDeComida ? ` (${NOMBRE_COMIDA[t.ocasion as TipoComida].toLowerCase()})` : ""}
        {!t.hecha && t.diasDeAtraso > 0 ? (
          <span className="atraso">
            {" "}
            · {t.diasDeAtraso === 1 ? "tocaba ayer" : `tocaba hace ${t.diasDeAtraso} días`}
          </span>
        ) : null}
      </span>
      <span className="marcas">
        {t.hecha ? (
          <button className="marca marca-si" type="submit" name="marca" value=":0" title="Desmarcar">
            ✓ {t.hecha.integranteId ? (cortas.get(t.hecha.integranteId) ?? "") : ""}
          </button>
        ) : quienes.length > 0 ? (
          quienes.map((i) => (
            <button className="marca" type="submit" name="marca" value={`${i.id}:1`} key={i.id} title={i.nombre}>
              {cortas.get(i.id)}
            </button>
          ))
        ) : (
          <button className="marca" type="submit" name="marca" value=":1">
            ✓
          </button>
        )}
      </span>
    </form>
  );
}

export function VistaTablero({
  tablero,
  momento,
  franjaActual,
  hoy,
  manana,
  aviso,
}: {
  tablero: Tablero;
  momento: Momento;
  franjaActual: Franja | null;
  hoy: Plan;
  manana: Plan | null;
  aviso?: string;
}) {
  const { familia, integrantes } = tablero;
  const secciones = familia.secciones;
  const cortas = etiquetas(integrantes);
  const comidas = new Map(tablero.comidas.map((c) => [c.id, c]));
  const tareas = secciones.tareas ? tareasDelDia(tablero.tareas, tablero.tareasHechas, momento.fecha) : [];
  const tareasDelPanel = tareas.filter((t) => FRANJA_DE_OCASION[t.ocasion] === null);
  const retos = secciones.retos ? hoy.items.filter((i) => i.tipo === "reto") : [];
  const general = climaGeneral(hoy.clima);
  const sinUbicacion = familia.latitud === null || familia.longitud === null;
  // Las visitas confirmadas de hoy ocupan su franja; las de mañana se avisan desde hoy.
  const visitasDeHoy = secciones.visitas
    ? visitasDelDia(tablero.visitas, momento.fecha).filter((v) => v.estado === "confirmada")
    : [];
  const visitasDeManana = secciones.visitas && manana ? visitasDelDia(tablero.visitas, manana.fecha) : [];
  // Los domingos desde la tarde, la semana que viene queda a mano.
  const planearSemana = esMomentoDePlanear(momento, tablero.horarios);

  return (
    <main className="inicio">
      {aviso && AVISOS[aviso] ? <p className="cartel-aviso">{AVISOS[aviso]}</p> : null}

      <header className="encabezado">
        <h1 className="fecha">{fechaLarga(momento.fecha)}</h1>
        {general ? <span className="clima-general">{general}</span> : null}
        <nav className="accesos">
          {secciones.evangelio ? (
            <a className="boton boton-claro boton-chico" href="/evangelio">
              Evangelio del día
            </a>
          ) : null}
          <a className={`boton boton-chico ${planearSemana ? "boton-destacado" : "boton-claro"}`} href="/semana">
            {planearSemana ? "Planear la semana" : "Semana"}
          </a>
          <a className="boton boton-claro boton-chico" href="/ajustes">
            Ajustes
          </a>
        </nav>
      </header>

      <section className="franjas">
        {FRANJAS.map((franja) => {
          const actual = franja === franjaActual;
          const clima = hoy.clima?.franjas[franja] ?? null;
          const actividad = buscar(hoy, "actividad", franja);
          const tipoComida = COMIDA_DE_FRANJA[franja];
          const comida = secciones.comidas ? buscar(hoy, "comida", tipoComida) : null;
          const tareasDeLaFranja = tareas.filter((t) => FRANJA_DE_OCASION[t.ocasion] === franja);
          const visita = visitasDeHoy.find((v) => v.franja === franja);
          return (
            <article key={franja} className={`franja franja-${franja}${actual ? " franja-actual" : ""}`}>
              <div className="franja-cabecera">
                <h2>{NOMBRE_FRANJA[franja]}</h2>
                {actual ? <span className="ahora">AHORA</span> : null}
                {clima ? (
                  <span className="clima" title={textoDeClima(clima)}>
                    {iconoDeClima(clima, franja)} {temperatura(clima.temperatura)}
                  </span>
                ) : null}
              </div>

              <p className="rotulo">{visita ? "Visita" : "Para hacer"}</p>
              {visita ? (
                <div className="actividad">
                  {textoDeVisita(visita)}
                  {actividad ? <span className="extra">si queda tiempo: {opcionElegida(actividad).nombre}</span> : null}
                </div>
              ) : actividad ? (
                <Sugerencia item={actividad} clase="actividad" editable />
              ) : (
                <p className="suave">Sin sugerencia para esta franja.</p>
              )}

              {comida ? (
                <>
                  <p className="rotulo">{NOMBRE_COMIDA[tipoComida]}</p>
                  <Sugerencia item={comida} clase="comida" editable>
                    <Comida
                      rotulo={NOMBRE_COMIDA[tipoComida]}
                      nombre={opcionElegida(comida).nombre}
                      comida={comidas.get(opcionElegida(comida).id)}
                    />
                  </Sugerencia>
                </>
              ) : null}

              {tareasDeLaFranja.length > 0 ? (
                <div className="tareas-de-franja">
                  {tareasDeLaFranja.map((t) => (
                    <RenglonDeTarea
                      key={`${t.tarea.id}-${t.ocasion}`}
                      t={t}
                      fecha={momento.fecha}
                      integrantes={integrantes}
                      cortas={cortas}
                    />
                  ))}
                </div>
              ) : null}
            </article>
          );
        })}
      </section>

      <section className="paneles">
        {secciones.tareas ? (
          <div className="panel panel-tareas">
            <h2>Tareas de hoy</h2>
            {tareasDelPanel.length > 0 ? (
              <div className="en-columnas">
                {tareasDelPanel.map((t) => (
                  <RenglonDeTarea
                    key={`${t.tarea.id}-${t.ocasion}`}
                    t={t}
                    fecha={momento.fecha}
                    integrantes={integrantes}
                    cortas={cortas}
                  />
                ))}
              </div>
            ) : (
              <p className="suave">Hoy no toca ninguna más.</p>
            )}
          </div>
        ) : null}

        {secciones.retos ? (
          <div className="panel panel-retos">
            <h2>Retos del día</h2>
            {retos.length === 0 ? <p className="suave">Hoy no hay retos.</p> : null}
            {retos.map((reto) => {
              const elegido = opcionElegida(reto);
              return (
                <div className="reto" key={reto.id}>
                  <Sugerencia item={reto} clase="texto" editable>
                    <span className="rotulo-corto">Reto: </span>
                    {elegido.nombre}
                  </Sugerencia>
                  {integrantes.length > 0 ? (
                    <form method="post" action="/acciones/reto" className="marcas marcas-reto">
                      <input type="hidden" name="reto" value={elegido.id} />
                      <input type="hidden" name="fecha" value={momento.fecha} />
                      {integrantes.map((i) => {
                        const cumplido = tablero.retosMarcados.some(
                          (m) => m.retoId === elegido.id && m.integranteId === i.id,
                        );
                        return (
                          <button
                            key={i.id}
                            className={`marca${cumplido ? " marca-si" : ""}`}
                            type="submit"
                            name="marca"
                            value={`${i.id}:${cumplido ? "0" : "1"}`}
                            title={i.nombre}
                          >
                            {cumplido ? "✓ " : ""}
                            {cortas.get(i.id)}
                          </button>
                        );
                      })}
                    </form>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      {manana ? (
        <p className="tira-manana">
          <strong>Mañana, {fechaCorta(manana.fecha)}:</strong>{" "}
          {visitasDeManana.map((v) => (
            <span className="aviso-visita" key={v.id}>
              {textoDeVisita(v)}, a la {v.franja}
              {v.estado === "sugerida" ? " (falta confirmar)" : ""} ·{" "}
            </span>
          ))}
          {manana.clima ? `${climaGeneral(manana.clima)} · ` : ""}
          {FRANJAS.map((franja) => buscar(manana, "actividad", franja))
            .filter((i): i is ItemPlan => i !== null)
            .map((i) => opcionElegida(i).nombre)
            .join(" · ") || "todavía sin plan"}
        </p>
      ) : null}

      {sinUbicacion ? (
        <p className="pie">Falta cargar la ubicación de la casa para ver el clima.</p>
      ) : !hoy.clima ? (
        <p className="pie">Sin pronóstico por ahora.</p>
      ) : null}
    </main>
  );
}
