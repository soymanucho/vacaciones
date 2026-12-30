import { NOMBRE_FRANJA, fechaLarga, type Franja, type Momento } from "@/lib/fecha";

// Pantalla de inicio con datos inventados. Sirve para probar cómo se ve y cómo entra
// en la tablet o el monitor de la casa antes de conectar la base de datos.

type FranjaDeEjemplo = {
  franja: Franja;
  clima: string;
  actividad: string;
  extra?: string;
  comidaRotulo: string;
  comida: string;
  evento?: string;
};

const FRANJAS_DE_EJEMPLO: FranjaDeEjemplo[] = [
  {
    franja: "manana",
    clima: "☀️ 24°",
    actividad: "Salir a andar en bici",
    comidaRotulo: "Desayuno",
    comida: "Tostadas con mermelada",
  },
  {
    franja: "tarde",
    clima: "⛅ 31°",
    actividad: "Pileta",
    comidaRotulo: "Almuerzo",
    comida: "Milanesas con ensalada",
    evento: "17:00 · Turno con el dentista",
  },
  {
    franja: "noche",
    clima: "🌙 22°",
    actividad: "Hacer un fogón",
    extra: "con pan de palo",
    comidaRotulo: "Cena",
    comida: "Pizza casera",
  },
];

const TAREAS_DE_EJEMPLO = [
  { nombre: "Hacer la cama", hecha: true },
  { nombre: "Lavar la cocina", hecha: false },
  { nombre: "Pasar el barrefondo", hecha: false },
];

const RETOS_DE_EJEMPLO = ["No estar con el celular", "Contar un chiste"];

const INTEGRANTES_DE_EJEMPLO = ["P", "M", "H"];

export function VistaEjemplo({ momento, franjaActual }: { momento: Momento; franjaActual: Franja | null }) {
  return (
    <main className="inicio">
      <p className="cartel-ejemplo">
        Vista de ejemplo: todavía falta conectar la base de datos, así que nada de esto se guarda. Sirve para
        probar cómo se ve en la pantalla de la casa.
      </p>

      <header className="encabezado">
        <h1 className="fecha">{fechaLarga(momento.fecha)}</h1>
        <span className="clima-general">☀️ 31° / 19°</span>
        <nav className="accesos">
          <span className="boton boton-claro">Evangelio del día</span>
          <span className="boton boton-claro">Ver la semana próxima</span>
        </nav>
      </header>

      <section className="franjas">
        {FRANJAS_DE_EJEMPLO.map((f) => {
          const actual = f.franja === franjaActual;
          return (
            <article
              key={f.franja}
              className={`franja franja-${f.franja}${actual ? " franja-actual" : ""}`}
            >
              <div className="franja-cabecera">
                <h2>{NOMBRE_FRANJA[f.franja]}</h2>
                {actual ? <span className="ahora">AHORA</span> : null}
                <span className="clima">{f.clima}</span>
              </div>

              <p className="rotulo">Para hacer</p>
              <div className="fila">
                <p className="actividad crece">
                  {f.actividad}
                  {f.extra ? <span className="extra">{f.extra}</span> : null}
                </p>
                <span className="boton boton-claro boton-chico">Aleatorio</span>
              </div>

              <p className="rotulo">{f.comidaRotulo}</p>
              <div className="fila">
                <p className="comida crece">{f.comida}</p>
                <span className="boton boton-claro boton-chico">Aleatorio</span>
              </div>

              {f.evento ? <p className="evento">{f.evento}</p> : null}
            </article>
          );
        })}
      </section>

      <section className="paneles">
        <div className="panel">
          <h2>Tareas de la casa</h2>
          {TAREAS_DE_EJEMPLO.map((t) => (
            <div className="renglon" key={t.nombre}>
              <span className={`texto${t.hecha ? " hecho" : ""}`}>{t.nombre}</span>
              <span className="marcas">
                {t.hecha ? (
                  <span className="marca marca-si">✓ {INTEGRANTES_DE_EJEMPLO[2]}</span>
                ) : (
                  INTEGRANTES_DE_EJEMPLO.map((nombre) => (
                    <span className="marca" key={nombre}>
                      {nombre}
                    </span>
                  ))
                )}
              </span>
            </div>
          ))}
        </div>

        <div className="panel">
          <h2>Retos del día</h2>
          {RETOS_DE_EJEMPLO.map((reto, i) => (
            <div className="renglon" key={reto}>
              <span className="texto">{reto}</span>
              <span className="marcas">
                {INTEGRANTES_DE_EJEMPLO.map((nombre, j) => (
                  <span className={`marca${i === 0 && j === 1 ? " marca-si" : ""}`} key={nombre}>
                    {nombre}
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>

        <div className="panel panel-manana">
          <h2>Mañana</h2>
          <p className="comida">Vienen los primos a la tarde</p>
          <p className="suave">Visita confirmada. Hay que avisarles a qué hora.</p>
        </div>
      </section>

      <p className="pie">
        <a href="/entrar">Entrar</a> · <a href="/privacidad">Privacidad</a>
      </p>
    </main>
  );
}
