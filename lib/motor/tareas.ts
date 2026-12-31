import { diasEntre, sumarDias, type Franja } from "@/lib/fecha";
import { TIPOS_COMIDA, type TipoComida } from "./tipos";

// Tareas de la casa. No son sugerencias: aparecen cuando toca, según su recurrencia.

export type Ocasion = "dia" | Franja | TipoComida;

export type Tarea = {
  id: string;
  nombre: string;
  recurrencia: "diaria" | "cada_comida" | "cada_n_dias";
  intervaloDias: number | null;
  franjas: Franja[]; // para las diarias; vacío = una vez en el día
  responsableId: string | null;
  orden: number;
};

export type TareaHecha = {
  tareaId: string;
  fecha: string;
  ocasion: Ocasion;
  integranteId: string | null;
};

export type TareaDelDia = {
  tarea: Tarea;
  ocasion: Ocasion;
  hecha: TareaHecha | null;
  /** Días de atraso de una tarea "cada N días" que no se hizo cuando tocaba. */
  diasDeAtraso: number;
};

const ORDEN_OCASION: Ocasion[] = ["manana", "desayuno", "dia", "almuerzo", "tarde", "cena", "noche"];

/** Última vez que se hizo una tarea, hasta una fecha inclusive. */
function ultimaVez(tareaId: string, hechas: TareaHecha[], hasta: string): string | null {
  let ultima: string | null = null;
  for (const h of hechas) {
    if (h.tareaId !== tareaId || h.fecha > hasta) continue;
    if (ultima === null || h.fecha > ultima) ultima = h.fecha;
  }
  return ultima;
}

/**
 * Tareas que tocan en una fecha. `hechas` tiene que incluir las marcas de ese día y, para las
 * tareas "cada N días", la última vez que se hizo cada una.
 */
export function tareasDelDia(tareas: Tarea[], hechas: TareaHecha[], fecha: string): TareaDelDia[] {
  const resultado: TareaDelDia[] = [];
  const marca = (tareaId: string, ocasion: Ocasion) =>
    hechas.find((h) => h.tareaId === tareaId && h.fecha === fecha && h.ocasion === ocasion) ?? null;

  for (const tarea of tareas) {
    if (tarea.recurrencia === "diaria") {
      const ocasiones: Ocasion[] = tarea.franjas.length > 0 ? tarea.franjas : ["dia"];
      for (const ocasion of ocasiones) resultado.push({ tarea, ocasion, hecha: marca(tarea.id, ocasion), diasDeAtraso: 0 });
    } else if (tarea.recurrencia === "cada_comida") {
      for (const ocasion of TIPOS_COMIDA) resultado.push({ tarea, ocasion, hecha: marca(tarea.id, ocasion), diasDeAtraso: 0 });
    } else {
      const intervalo = tarea.intervaloDias ?? 1;
      const hoy = marca(tarea.id, "dia");
      if (hoy) {
        resultado.push({ tarea, ocasion: "dia", hecha: hoy, diasDeAtraso: 0 });
        continue;
      }
      // Se cuenta desde la última vez que se marcó. Si no se hace el día que toca,
      // sigue pendiente hasta que alguien la marque. Si nunca se hizo, toca ya.
      const ultima = ultimaVez(tarea.id, hechas, fecha);
      const pasaron = ultima === null ? intervalo : diasEntre(ultima, fecha);
      if (pasaron >= intervalo) {
        resultado.push({ tarea, ocasion: "dia", hecha: null, diasDeAtraso: pasaron - intervalo });
      }
    }
  }

  return resultado.sort(
    (a, b) =>
      ORDEN_OCASION.indexOf(a.ocasion) - ORDEN_OCASION.indexOf(b.ocasion) ||
      a.tarea.orden - b.tarea.orden ||
      a.tarea.nombre.localeCompare(b.tarea.nombre, "es"),
  );
}

/** Próxima fecha en la que toca una tarea "cada N días" (para la vista de la semana). */
export function proximaVez(tarea: Tarea, hechas: TareaHecha[], hoy: string): string | null {
  if (tarea.recurrencia !== "cada_n_dias" || !tarea.intervaloDias) return null;
  const ultima = ultimaVez(tarea.id, hechas, "9999-12-31");
  if (ultima === null) return hoy;
  const toca = sumarDias(ultima, tarea.intervaloDias);
  return toca < hoy ? hoy : toca;
}

/**
 * Para la vista de la semana: en qué días vencen las tareas "cada N días", suponiendo que
 * cada una se hace el día que toca. Las que tocan hoy (o vienen atrasadas) se ven en el inicio.
 */
export function tareasQueVencen(tareas: Tarea[], hechas: TareaHecha[], hoy: string, hasta: string): Map<string, Tarea[]> {
  const porDia = new Map<string, Tarea[]>();
  for (const tarea of tareas) {
    let dia = proximaVez(tarea, hechas, hoy);
    while (dia !== null && dia <= hasta) {
      if (dia > hoy) porDia.set(dia, [...(porDia.get(dia) ?? []), tarea]);
      dia = sumarDias(dia, tarea.intervaloDias!);
    }
  }
  for (const lista of porDia.values()) {
    lista.sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, "es"));
  }
  return porDia;
}
