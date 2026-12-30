import { FRANJAS, diasEntre, type Franja } from "@/lib/fecha";
import { elegirConPeso, elegirUno, type Azar } from "./azar";
import { cumpleClima } from "./clima";
import type { Actividad, ClimaDia, ClimaFranja, Opcion, UsoDeActividad } from "./tipos";

// Sugerencias de actividades. Todo se decide por los atributos de cada actividad (lugar,
// franjas, clima, dependencias, si es proyecto), nunca por el nombre ni por la categoría:
// así lo que cada familia agrega a su catálogo entra solo en las sugerencias.

const MAXIMO_POR_CATEGORIA = 2; // nunca tres actividades de la misma categoría en un día
const DIAS_ENTRE_PROYECTO = 2; // un proyecto en curso no se propone dos días seguidos

type Contexto = {
  fecha: string;
  actividades: Actividad[];
  usos: UsoDeActividad[];
  diasSinRepetir: number;
};

/** Lo que ya está puesto en el día mientras se arma (o se cambia) el plan. */
type DelDia = {
  ids: Set<string>;
  categorias: string[];
  hayProyecto: boolean;
};

function esAfuera(a: Actividad): boolean {
  return a.lugar !== "interior";
}

function repetida(a: Actividad, c: Contexto): boolean {
  const ventana = a.esProyecto && a.estadoProyecto === "en_curso" ? DIAS_ENTRE_PROYECTO : c.diasSinRepetir;
  if (ventana <= 0) return false;
  const cerca = c.usos.filter((u) => Math.abs(diasEntre(u.fecha, c.fecha)) < ventana);
  if (cerca.some((u) => u.actividadId === a.id)) return true;
  // Un proyecto sin empezar tampoco se propone si en esos días ya se propuso otro proyecto:
  // la idea es arrancar de a uno.
  if (a.esProyecto && a.estadoProyecto === "sin_empezar") {
    const proyectos = new Set(c.actividades.filter((x) => x.esProyecto).map((x) => x.id));
    return cerca.some((u) => proyectos.has(u.actividadId));
  }
  return false;
}

/**
 * Actividades que pueden salir en una franja. Las reglas de clima, franja y dependencias son
 * firmes. Las de variedad se van aflojando por niveles si no queda ninguna candidata:
 * 0 = todas las reglas, 1 = permite repetir antes de tiempo, 2 = permite repetir categoría,
 * 3 = permite, con lluvia, las que "mejor sin lluvia".
 */
function candidatas(franja: Franja, clima: ClimaFranja | null, c: Contexto, dia: DelDia, nivel: number): Actividad[] {
  const hayProyectoEnCurso = c.actividades.some((a) => a.esProyecto && a.estadoProyecto === "en_curso");
  return c.actividades.filter((a) => {
    if (!a.franjas.includes(franja)) return false;
    if (!cumpleClima(a, clima)) return false;
    if (a.dependeDe) return false; // solo sale acompañando a la actividad de la que depende
    if (dia.ids.has(a.id)) return false;
    if (a.esProyecto) {
      if (a.estadoProyecto === "terminado") return false;
      // Si hay un proyecto en curso, se propone seguirlo en vez de empezar otro.
      if (a.estadoProyecto === "sin_empezar" && hayProyectoEnCurso) return false;
      if (dia.hayProyecto) return false;
    }
    if (nivel < 1 && repetida(a, c)) return false;
    if (nivel < 2 && dia.categorias.filter((id) => id === a.categoriaId).length >= MAXIMO_POR_CATEGORIA) return false;
    if (nivel < 3 && a.mejorSinLluvia && clima?.llueve) return false;
    return true;
  });
}

function peso(a: Actividad, clima: ClimaFranja | null): number {
  let p = 1;
  if (clima?.llueve) {
    if (a.lugar === "interior") p *= 3; // con lluvia, los juegos de interior tienen prioridad
  } else if (esAfuera(a)) {
    p *= 1.5;
  }
  if (a.esProyecto && a.estadoProyecto === "en_curso") p *= 3;
  return p;
}

function elegir(
  franja: Franja,
  clima: ClimaFranja | null,
  c: Contexto,
  dia: DelDia,
  azar: Azar,
  soloAfuera = false,
): Actividad | null {
  // Para cumplir con "al menos una afuera" no se llega a proponer algo afuera con lluvia.
  const nivelMaximo = soloAfuera ? 2 : 3;
  for (let nivel = 0; nivel <= nivelMaximo; nivel++) {
    let lista = candidatas(franja, clima, c, dia, nivel);
    if (soloAfuera) lista = lista.filter(esAfuera);
    if (lista.length > 0) return elegirConPeso(lista, (a) => peso(a, clima), azar);
  }
  return null;
}

/** Si la actividad elegida tiene otra que depende de ella (el pan de palo con el fogón), la suma. */
function acompanante(
  base: Actividad,
  franja: Franja,
  clima: ClimaFranja | null,
  c: Contexto,
  dia: DelDia,
  azar: Azar,
): Actividad | null {
  const posibles = c.actividades.filter(
    (a) => a.dependeDe === base.id && a.franjas.includes(franja) && cumpleClima(a, clima) && !dia.ids.has(a.id),
  );
  return elegirUno(posibles, azar);
}

function armarOpcion(a: Actividad, extra: Actividad | null): Opcion {
  return extra ? { id: a.id, nombre: a.nombre, extra: { id: extra.id, nombre: extra.nombre } } : { id: a.id, nombre: a.nombre };
}

function anotar(dia: DelDia, a: Actividad, extra: Actividad | null) {
  dia.ids.add(a.id);
  dia.categorias.push(a.categoriaId);
  if (a.esProyecto) dia.hayProyecto = true;
  if (extra) dia.ids.add(extra.id);
}

export type EntradaDelDia = Contexto & {
  clima: ClimaDia;
  /** Franjas con un evento del calendario o una visita confirmada: no reciben sugerencia. */
  franjasOcupadas: Franja[];
  azar: Azar;
};

/** Arma las sugerencias de actividad de un día: una por franja libre. */
export function sugerirActividades(e: EntradaDelDia): Record<Franja, Opcion | null> {
  const resultado: Record<Franja, Opcion | null> = { manana: null, tarde: null, noche: null };
  const dia: DelDia = { ids: new Set(), categorias: [], hayProyecto: false };
  const libres = FRANJAS.filter((f) => !e.franjasOcupadas.includes(f));

  // Si el clima lo permite, al menos una actividad al aire libre o fuera de casa por día:
  // se reserva la última franja en la que todavía se puede salir.
  const conAfuera = libres.filter((f) => candidatas(f, e.clima[f], e, dia, 2).some(esAfuera));
  const ultimaConAfuera = conAfuera.length > 0 ? conAfuera[conAfuera.length - 1] : null;
  let salieron = false;

  for (const franja of libres) {
    const clima = e.clima[franja];
    const forzarAfuera = !salieron && franja === ultimaConAfuera;
    const elegida =
      (forzarAfuera ? elegir(franja, clima, e, dia, e.azar, true) : null) ?? elegir(franja, clima, e, dia, e.azar);
    if (!elegida) continue;
    const extra = acompanante(elegida, franja, clima, e, dia, e.azar);
    anotar(dia, elegida, extra);
    if (esAfuera(elegida)) salieron = true;
    resultado[franja] = armarOpcion(elegida, extra);
  }
  return resultado;
}

export type EntradaDeAlternativa = Contexto & {
  franja: Franja;
  clima: ClimaFranja | null;
  /** Todas las opciones que ya figuran en el plan de ese día, incluida la que se quiere cambiar. */
  opcionesDelDia: Opcion[];
  azar: Azar;
};

/**
 * Una alternativa al azar para una franja: válida para esa franja y ese clima, y distinta de
 * todo lo ya planeado para el día. Devuelve null si no hay ninguna otra posible.
 */
export function alternativaDeActividad(e: EntradaDeAlternativa): Opcion | null {
  const porId = new Map(e.actividades.map((a) => [a.id, a]));
  const dia: DelDia = { ids: new Set(), categorias: [], hayProyecto: false };
  for (const o of e.opcionesDelDia) {
    dia.ids.add(o.id);
    if (o.extra) dia.ids.add(o.extra.id);
    const a = porId.get(o.id);
    if (a) {
      dia.categorias.push(a.categoriaId);
      if (a.esProyecto) dia.hayProyecto = true;
    }
  }
  const elegida = elegir(e.franja, e.clima, e, dia, e.azar);
  if (!elegida) return null;
  return armarOpcion(elegida, acompanante(elegida, e.franja, e.clima, e, dia, e.azar));
}

/**
 * ¿La opción sigue siendo posible con el pronóstico nuevo? Si la actividad ya no está en el
 * catálogo no se toca: la familia la borró después de armado el plan.
 */
export function siguePosible(opcion: Opcion, actividades: Actividad[], clima: ClimaFranja | null): boolean {
  const a = actividades.find((x) => x.id === opcion.id);
  if (!a) return true;
  if (!cumpleClima(a, clima)) return false;
  if (opcion.extra) {
    const extra = actividades.find((x) => x.id === opcion.extra?.id);
    if (extra && !cumpleClima(extra, clima)) return false;
  }
  return true;
}
