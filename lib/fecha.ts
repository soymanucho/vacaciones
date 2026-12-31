// Fechas y franjas, siempre en la zona horaria de la familia.
// Las fechas del plan son textos "AAAA-MM-DD" para no depender de la zona del servidor.

export const ZONA_POR_DEFECTO = "America/Argentina/Buenos_Aires";

export type Franja = "manana" | "tarde" | "noche";
export const FRANJAS: Franja[] = ["manana", "tarde", "noche"];

export const NOMBRE_FRANJA: Record<Franja, string> = {
  manana: "Mañana",
  tarde: "Tarde",
  noche: "Noche",
};

/** Hora de inicio de cada franja y hora de fin de la noche. Propuesta: 7, 13, 20 y 24. */
export type Horarios = { manana: number; tarde: number; noche: number; fin: number };
export const HORARIOS_POR_DEFECTO: Horarios = { manana: 7, tarde: 13, noche: 20, fin: 24 };

export type Momento = {
  fecha: string; // AAAA-MM-DD
  hora: number;
  minuto: number;
  segundo: number;
  diaSemana: number; // 0 = domingo
};

const DIAS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function momentoEnZona(instante: Date = new Date(), zona: string = ZONA_POR_DEFECTO): Momento {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(instante);
  const v: Record<string, string> = {};
  for (const p of partes) v[p.type] = p.value;
  return {
    fecha: `${v.year}-${v.month}-${v.day}`,
    hora: Number(v.hour) % 24,
    minuto: Number(v.minute),
    segundo: Number(v.second),
    diaSemana: DIAS[v.weekday],
  };
}

export function franjaDeHora(hora: number, h: Horarios = HORARIOS_POR_DEFECTO): Franja | null {
  if (hora >= h.manana && hora < h.tarde) return "manana";
  if (hora >= h.tarde && hora < h.noche) return "tarde";
  if (hora >= h.noche && hora < h.fin) return "noche";
  return null; // madrugada
}

/** Horas [desde, hasta) que abarca una franja. */
export function horasDeFranja(franja: Franja, h: Horarios = HORARIOS_POR_DEFECTO): [number, number] {
  if (franja === "manana") return [h.manana, h.tarde];
  if (franja === "tarde") return [h.tarde, h.noche];
  return [h.noche, h.fin];
}

/**
 * Segundos hasta la próxima recarga automática de la pantalla: como mucho `maximo`,
 * y justo después del próximo cambio de franja o de día si cae antes.
 */
export function segundosHastaRecarga(m: Momento, h: Horarios = HORARIOS_POR_DEFECTO, maximo = 300): number {
  const ahora = m.hora * 3600 + m.minuto * 60 + m.segundo;
  const cortes = [h.manana, h.tarde, h.noche, 24].map((x) => x * 3600);
  let proximo = maximo;
  for (const corte of cortes) {
    const falta = corte - ahora;
    if (falta > 0 && falta + 5 < proximo) proximo = falta + 5;
  }
  return Math.max(15, Math.round(proximo));
}

/** Suma días a una fecha "AAAA-MM-DD" (aritmética de calendario, sin zonas). */
export function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const t = new Date(Date.UTC(a, m - 1, d + dias));
  return t.toISOString().slice(0, 10);
}

/** Días de diferencia entre dos fechas "AAAA-MM-DD" (hasta - desde). */
export function diasEntre(desde: string, hasta: string): number {
  const a = Date.parse(desde + "T00:00:00Z");
  const b = Date.parse(hasta + "T00:00:00Z");
  return Math.round((b - a) / 86400000);
}

export function diaSemanaDe(fecha: string): number {
  return new Date(fecha + "T12:00:00Z").getUTCDay();
}

/** Los domingos desde la tarde es el momento de mirar la semana que viene. */
export function esMomentoDePlanear(m: Pick<Momento, "fecha" | "hora">, h: Horarios = HORARIOS_POR_DEFECTO): boolean {
  return diaSemanaDe(m.fecha) === 0 && m.hora >= h.tarde;
}

const NOMBRES_DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const NOMBRES_MES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** "miércoles 30 de diciembre" */
export function fechaLarga(fecha: string): string {
  const [, m, d] = fecha.split("-").map(Number);
  return `${NOMBRES_DIA[diaSemanaDe(fecha)]} ${d} de ${NOMBRES_MES[m - 1]}`;
}

/** "mié 30" */
export function fechaCorta(fecha: string): string {
  const d = Number(fecha.slice(8, 10));
  return `${NOMBRES_DIA[diaSemanaDe(fecha)].slice(0, 3)} ${d}`;
}

/**
 * Instante (UTC) que corresponde a una fecha y hora locales de la zona.
 * Se resuelve probando el desfase de la zona en ese momento.
 */
export function instanteDe(fecha: string, hora: number, zona: string = ZONA_POR_DEFECTO): Date {
  const [a, m, d] = fecha.split("-").map(Number);
  const supuesto = Date.UTC(a, m - 1, d, hora);
  const visto = momentoEnZona(new Date(supuesto), zona);
  const vistoUtc = Date.parse(`${visto.fecha}T00:00:00Z`) + visto.hora * 3600000 + visto.minuto * 60000;
  return new Date(supuesto - (vistoUtc - supuesto));
}
