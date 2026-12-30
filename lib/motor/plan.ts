import { FRANJAS, sumarDias, type Franja } from "@/lib/fecha";
import { alternativaDeActividad, siguePosible, sugerirActividades } from "./actividades";
import type { Azar } from "./azar";
import { llueveDeDia } from "./clima";
import { sugerirComida, sugerirRetos } from "./comidas";
import {
  TIPOS_COMIDA,
  type Actividad,
  type ClimaDia,
  type Comida,
  type Opcion,
  type Reto,
  type TipoComida,
  type UsoDeActividad,
} from "./tipos";

// El plan de un día: qué se guarda, cómo se arma la primera vez y cómo se cambia después.
// Sigue siendo lógica pura: quien la llama se ocupa de leer y escribir en la base.

export type TipoItem = "actividad" | "comida" | "reto";

export type ItemPlan = {
  id: string;
  tipo: TipoItem;
  /** La franja (actividad), la comida (comida) o "reto1", "reto2"... (reto). */
  lugarEnPlan: string;
  original: Opcion;
  alternativa: Opcion | null;
  elegida: "original" | "alternativa";
  cambioUsado: boolean;
  cambiadoPorClima: boolean;
};

/** El pronóstico con el que se armó (o se corrigió) el plan. */
export type ClimaGuardado = {
  franjas: ClimaDia;
  maxima: number | null;
  minima: number | null;
};

export type Plan = {
  id: string;
  fecha: string;
  estado: "tentativo" | "firme";
  clima: ClimaGuardado | null;
  items: ItemPlan[];
};

/** Una sugerencia recién armada, todavía sin guardar. */
export type ItemNuevo = { tipo: TipoItem; lugar_en_plan: string; original: Opcion };

export type Catalogo = { actividades: Actividad[]; comidas: Comida[]; retos: Reto[] };
export type Ajustes = { diasSinRepetir: number; retosPorDia: number };

export const SIN_CLIMA: ClimaDia = { manana: null, tarde: null, noche: null };

export function opcionElegida(item: ItemPlan): Opcion {
  return item.elegida === "alternativa" && item.alternativa ? item.alternativa : item.original;
}

export function otraOpcion(item: ItemPlan): Opcion | null {
  if (!item.alternativa) return null;
  return item.elegida === "alternativa" ? item.original : item.alternativa;
}

function opcionesDe(item: ItemPlan): Opcion[] {
  return item.alternativa ? [item.original, item.alternativa] : [item.original];
}

function esFranja(texto: string): texto is Franja {
  return (FRANJAS as string[]).includes(texto);
}

function esComida(texto: string): texto is TipoComida {
  return (TIPOS_COMIDA as string[]).includes(texto);
}

/** Actividades ya elegidas en los otros días, para no repetirlas antes de tiempo. */
export function usosDeActividades(planes: Plan[], salvoFecha: string): UsoDeActividad[] {
  const usos: UsoDeActividad[] = [];
  for (const plan of planes) {
    if (plan.fecha === salvoFecha) continue;
    for (const item of plan.items) {
      if (item.tipo !== "actividad") continue;
      const opcion = opcionElegida(item);
      usos.push({ fecha: plan.fecha, actividadId: opcion.id });
      if (opcion.extra) usos.push({ fecha: plan.fecha, actividadId: opcion.extra.id });
    }
  }
  return usos;
}

/** Lo elegido (comidas o retos) en los días pegados a una fecha, para no repetirlo. */
function elegidosCerca(planes: Plan[], fecha: string, tipo: TipoItem): Set<string> {
  const cerca = new Set([sumarDias(fecha, -1), sumarDias(fecha, 1)]);
  const ids = new Set<string>();
  for (const plan of planes) {
    if (!cerca.has(plan.fecha)) continue;
    for (const item of plan.items) if (item.tipo === tipo) ids.add(opcionElegida(item).id);
  }
  return ids;
}

function idsDelDia(plan: Plan, tipo: TipoItem): Set<string> {
  const ids = new Set<string>();
  for (const item of plan.items) {
    if (item.tipo !== tipo) continue;
    for (const o of opcionesDe(item)) ids.add(o.id);
  }
  return ids;
}

export type EntradaDelPlan = {
  fecha: string;
  catalogo: Catalogo;
  ajustes: Ajustes;
  clima: ClimaDia;
  /** Los planes de los otros días (los pasados y los ya armados), para dar variedad. */
  planes: Plan[];
  franjasOcupadas: Franja[];
  azar: Azar;
};

/** Arma todas las sugerencias de un día: actividades por franja, comidas y retos. */
export function generarItems(e: EntradaDelPlan): ItemNuevo[] {
  const items: ItemNuevo[] = [];

  const actividades = sugerirActividades({
    fecha: e.fecha,
    actividades: e.catalogo.actividades,
    usos: usosDeActividades(e.planes, e.fecha),
    diasSinRepetir: e.ajustes.diasSinRepetir,
    clima: e.clima,
    franjasOcupadas: e.franjasOcupadas,
    azar: e.azar,
  });
  for (const franja of FRANJAS) {
    const opcion = actividades[franja];
    if (opcion) items.push({ tipo: "actividad", lugar_en_plan: franja, original: opcion });
  }

  const comidasCerca = elegidosCerca(e.planes, e.fecha, "comida");
  const comidasDelDia = new Set<string>();
  for (const tipo of TIPOS_COMIDA) {
    const opcion = sugerirComida(tipo, e.catalogo.comidas, comidasCerca, e.azar, comidasDelDia);
    if (!opcion) continue;
    comidasDelDia.add(opcion.id);
    items.push({ tipo: "comida", lugar_en_plan: tipo, original: opcion });
  }

  const retos = sugerirRetos(
    e.ajustes.retosPorDia,
    e.catalogo.retos,
    elegidosCerca(e.planes, e.fecha, "reto"),
    llueveDeDia(e.clima),
    e.azar,
  );
  retos.forEach((opcion, i) => items.push({ tipo: "reto", lugar_en_plan: `reto${i + 1}`, original: opcion }));

  return items;
}

export type EntradaDeCambio = {
  catalogo: Catalogo;
  ajustes: Ajustes;
  /** Todos los planes conocidos, incluido el del item. */
  planes: Plan[];
  azar: Azar;
};

/**
 * La alternativa del cambio aleatorio para una sugerencia: válida para su lugar en el plan y
 * distinta de todo lo ya planeado ese día. Devuelve null si no hay ninguna otra posible.
 */
export function alternativaPara(item: ItemPlan, plan: Plan, e: EntradaDeCambio): Opcion | null {
  const clima = plan.clima?.franjas ?? SIN_CLIMA;

  if (item.tipo === "actividad") {
    if (!esFranja(item.lugarEnPlan)) return null;
    return alternativaDeActividad({
      fecha: plan.fecha,
      actividades: e.catalogo.actividades,
      usos: usosDeActividades(e.planes, plan.fecha),
      diasSinRepetir: e.ajustes.diasSinRepetir,
      franja: item.lugarEnPlan,
      clima: clima[item.lugarEnPlan],
      opcionesDelDia: plan.items.filter((i) => i.tipo === "actividad").flatMap(opcionesDe),
      azar: e.azar,
    });
  }

  if (item.tipo === "comida") {
    if (!esComida(item.lugarEnPlan)) return null;
    return sugerirComida(
      item.lugarEnPlan,
      e.catalogo.comidas,
      elegidosCerca(e.planes, plan.fecha, "comida"),
      e.azar,
      idsDelDia(plan, "comida"),
    );
  }

  const [reto] = sugerirRetos(
    1,
    e.catalogo.retos,
    elegidosCerca(e.planes, plan.fecha, "reto"),
    llueveDeDia(clima),
    e.azar,
    idsDelDia(plan, "reto"),
  );
  return reto ?? null;
}

export type Reemplazo = { itemId: string; nueva: Opcion };

/**
 * Cambio del pronóstico: las actividades sugeridas que dejaron de ser posibles y que la
 * familia todavía no cambió se reemplazan solas. No se tocan las franjas que ya pasaron.
 */
export function reemplazosPorClima(
  plan: Plan,
  climaNuevo: ClimaDia,
  franjasPasadas: Franja[],
  e: EntradaDeCambio,
): Reemplazo[] {
  const reemplazos: Reemplazo[] = [];
  const actividades = plan.items.filter((i) => i.tipo === "actividad");
  // Lo ya planeado para el día se va actualizando con cada reemplazo.
  const delDia = new Map(actividades.map((i) => [i.id, opcionesDe(i)]));

  for (const item of actividades) {
    if (item.cambioUsado || !esFranja(item.lugarEnPlan)) continue;
    const franja = item.lugarEnPlan;
    if (franjasPasadas.includes(franja)) continue;
    if (siguePosible(item.original, e.catalogo.actividades, climaNuevo[franja])) continue;

    const nueva = alternativaDeActividad({
      fecha: plan.fecha,
      actividades: e.catalogo.actividades,
      usos: usosDeActividades(e.planes, plan.fecha),
      diasSinRepetir: e.ajustes.diasSinRepetir,
      franja,
      clima: climaNuevo[franja],
      opcionesDelDia: [...delDia.values()].flat(),
      azar: e.azar,
    });
    if (!nueva) continue;
    delDia.set(item.id, [nueva]);
    reemplazos.push({ itemId: item.id, nueva });
  }
  return reemplazos;
}
