import { diaSemanaDe, sumarDias } from "@/lib/fecha";
import { elegirUno, type Azar } from "./azar";

// Visitas: dependen de otras personas, así que nunca se proponen para el mismo día y
// quedan como "sugeridas" hasta que la familia las confirma o las descarta.

export type TipoDeVisita = "invitar" | "ir" | "invitar_dormir" | "ir_dormir";
export type FranjaDeVisita = "tarde" | "noche";
export type EstadoDeVisita = "sugerida" | "confirmada" | "descartada";

export const TIPOS_DE_VISITA: readonly TipoDeVisita[] = ["invitar", "ir", "invitar_dormir", "ir_dormir"];

export const NOMBRE_DE_VISITA: Record<TipoDeVisita, string> = {
  invitar: "Invitar a casa",
  ir: "Ir a visitar",
  invitar_dormir: "Invitar a dormir",
  ir_dormir: "Ir a dormir",
};

export type LugarDeVisita = {
  id: string;
  nombre: string;
  localidad: string | null;
  tiposVisita: TipoDeVisita[];
};

export type Visita = {
  id: string;
  lugarId: string;
  lugar: string;
  fecha: string;
  franja: FranjaDeVisita;
  tipo: TipoDeVisita;
  estado: EstadoDeVisita;
  motivo: string | null;
};

/** Lo que se le manda a la base para proponer una visita. */
export type VisitaNueva = { lugar_id: string; fecha: string; franja: FranjaDeVisita; tipo: TipoDeVisita };

export type PropuestaDeSemana = { desde: string; hasta: string; visitas: VisitaNueva[] };

export function esDeDormir(tipo: TipoDeVisita): boolean {
  return tipo === "invitar_dormir" || tipo === "ir_dormir";
}

/** "Ir a visitar: Primos" */
export function textoDeVisita(v: Pick<Visita, "tipo" | "lugar">): string {
  return `${NOMBRE_DE_VISITA[v.tipo]}: ${v.lugar}`;
}

/** El lunes de la semana de una fecha (las semanas van de lunes a domingo). */
export function lunesDe(fecha: string): string {
  return sumarDias(fecha, -((diaSemanaDe(fecha) + 6) % 7));
}

type Entrada = {
  hoy: string;
  /** Máximo de visitas por semana, contando también las descartadas. */
  maximo: number;
  lugares: LugarDeVisita[];
  visitas: Visita[];
  azar: Azar;
};

function mezclar<T>(lista: T[], azar: Azar): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(azar() * (i + 1)));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

/**
 * Qué visitas proponer para una semana (de lunes a domingo): en días que todavía no llegaron
 * y no tienen visita, sin pasar el máximo, variando a quién se visita.
 */
function proponerParaSemana(lunes: string, e: Entrada): VisitaNueva[] {
  const domingo = sumarDias(lunes, 6);
  const deLaSemana = e.visitas.filter((v) => v.fecha >= lunes && v.fecha <= domingo);
  let faltan = e.maximo - deLaSemana.length;
  const lugares = e.lugares.filter((l) => l.tiposVisita.length > 0);
  if (faltan <= 0 || lugares.length === 0) return [];

  const ocupados = new Set(deLaSemana.map((v) => v.fecha));
  const libres: string[] = [];
  for (let i = 0; i < 7; i++) {
    const dia = sumarDias(lunes, i);
    if (dia > e.hoy && !ocupados.has(dia)) libres.push(dia);
  }

  // A quién le toca: primero a quien hace más que no se ve (o nunca), y sin repetir en la semana.
  const ultima = new Map<string, string>();
  for (const v of e.visitas) {
    if (v.estado === "descartada") continue;
    if ((ultima.get(v.lugarId) ?? "") < v.fecha) ultima.set(v.lugarId, v.fecha);
  }
  const enLaSemana = new Set(deLaSemana.map((v) => v.lugarId));
  const cola = mezclar(lugares, e.azar).sort(
    (a, b) =>
      Number(enLaSemana.has(a.id)) - Number(enLaSemana.has(b.id)) ||
      (ultima.get(a.id) ?? "").localeCompare(ultima.get(b.id) ?? ""),
  );

  let hayDeDormir = deLaSemana.some((v) => esDeDormir(v.tipo));
  const nuevas: VisitaNueva[] = [];
  for (const dia of mezclar(libres, e.azar)) {
    if (faltan <= 0 || cola.length === 0) break;
    // Mejor dejar un día de por medio entre dos visitas.
    const pegado = [...ocupados].some((otro) => otro === sumarDias(dia, 1) || otro === sumarDias(dia, -1));
    if (pegado && libres.length - nuevas.length > faltan) continue;
    const lugar = cola.shift()!;
    // Como mucho una visita de dormir por semana.
    const sinDormir = lugar.tiposVisita.filter((t) => !esDeDormir(t));
    const posibles = hayDeDormir && sinDormir.length > 0 ? sinDormir : lugar.tiposVisita;
    const tipo = elegirUno(posibles, e.azar)!;
    hayDeDormir = hayDeDormir || esDeDormir(tipo);
    nuevas.push({ lugar_id: lugar.id, fecha: dia, franja: esDeDormir(tipo) ? "noche" : "tarde", tipo });
    ocupados.add(dia);
    faltan--;
  }
  return nuevas.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/**
 * Las visitas que conviene proponer ahora. La semana en curso se completa cualquier día; la
 * que viene se propone recién el domingo, cuando ya se ve entera, para repartir bien los días.
 */
export function sugerirVisitas(e: Entrada): PropuestaDeSemana[] {
  const estaSemana = lunesDe(e.hoy);
  const semanas = diaSemanaDe(e.hoy) === 0 ? [sumarDias(estaSemana, 7)] : [estaSemana];
  return semanas
    .map((lunes) => ({ desde: lunes, hasta: sumarDias(lunes, 6), visitas: proponerParaSemana(lunes, e) }))
    .filter((p) => p.visitas.length > 0);
}

/** Las visitas en pie (no descartadas) de un día, primero las de la tarde. */
export function visitasDelDia(visitas: Visita[], fecha: string): Visita[] {
  return visitas
    .filter((v) => v.fecha === fecha && v.estado !== "descartada")
    .sort((a, b) => b.franja.localeCompare(a.franja));
}
