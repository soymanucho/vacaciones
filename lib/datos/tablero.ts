import { FRANJAS, ZONA_POR_DEFECTO, type Franja, type Horarios } from "@/lib/fecha";
import type { Umbrales } from "@/lib/motor/clima";
import type { Ajustes, ClimaGuardado, ItemPlan, Plan, TipoItem } from "@/lib/motor/plan";
import type { Ocasion, Tarea, TareaHecha } from "@/lib/motor/tareas";
import { TIPOS_DE_VISITA, type LugarDeVisita, type Visita } from "@/lib/motor/visitas";
import type { Actividad, ClimaFranja, Comida, EstadoProyecto, Lugar, Opcion, Reto, TipoComida } from "@/lib/motor/tipos";

// Lo que devuelve la función datos_del_tablero de la base, pasado a los tipos de la app.
// Todo llega como JSON suelto, así que acá se revisa cada dato antes de usarlo.

export type Integrante = { id: string; nombre: string };

export type Secciones = {
  evangelio: boolean;
  retos: boolean;
  comidas: boolean;
  tareas: boolean;
  visitas: boolean;
};

export type ComidaDelCatalogo = Comida & { ingredientes: string[] };

export type Familia = {
  id: string;
  nombre: string;
  localidad: string | null;
  latitud: number | null;
  longitud: number | null;
  zonaHoraria: string;
  secciones: Secciones;
};

export type Tablero = {
  familia: Familia;
  horarios: Horarios;
  umbrales: Umbrales;
  ajustes: Ajustes;
  integrantes: Integrante[];
  actividades: Actividad[];
  comidas: ComidaDelCatalogo[];
  retos: Reto[];
  tareas: Tarea[];
  tareasHechas: TareaHecha[];
  retosMarcados: { retoId: string; integranteId: string }[];
  planes: Plan[];
  maxVisitasSemana: number;
  lugares: LugarDeVisita[];
  visitas: Visita[];
};

type Objeto = Record<string, unknown>;

function objeto(valor: unknown): Objeto | null {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Objeto) : null;
}

function lista(valor: unknown): Objeto[] {
  return Array.isArray(valor) ? valor.map(objeto).filter((x): x is Objeto => x !== null) : [];
}

function texto(valor: unknown, porDefecto = ""): string {
  return typeof valor === "string" ? valor : porDefecto;
}

function textoONada(valor: unknown): string | null {
  return typeof valor === "string" && valor !== "" ? valor : null;
}

function numero(valor: unknown, porDefecto: number): number {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : porDefecto;
}

function numeroONada(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
}

function uno<T extends string>(valor: unknown, posibles: readonly T[], porDefecto: T): T {
  return posibles.includes(valor as T) ? (valor as T) : porDefecto;
}

function franjas(valor: unknown): Franja[] {
  const dadas = Array.isArray(valor) ? valor : [];
  return FRANJAS.filter((f) => dadas.includes(f));
}

function opcion(valor: unknown): Opcion | null {
  const o = objeto(valor);
  if (!o || typeof o.id !== "string" || typeof o.nombre !== "string") return null;
  const extra = objeto(o.extra);
  return extra && typeof extra.id === "string" && typeof extra.nombre === "string"
    ? { id: o.id, nombre: o.nombre, extra: { id: extra.id, nombre: extra.nombre } }
    : { id: o.id, nombre: o.nombre };
}

function climaFranja(valor: unknown): ClimaFranja | null {
  const c = objeto(valor);
  if (!c) return null;
  return {
    llueve: c.llueve === true,
    probLluvia: numeroONada(c.probLluvia),
    temperatura: numeroONada(c.temperatura),
    nubosidad: numeroONada(c.nubosidad),
    calor: c.calor === true,
    despejado: c.despejado === true,
    tormenta: c.tormenta === true,
  };
}

export function interpretarClima(valor: unknown): ClimaGuardado | null {
  const c = objeto(valor);
  const f = objeto(c?.franjas);
  if (!c || !f) return null;
  return {
    franjas: { manana: climaFranja(f.manana), tarde: climaFranja(f.tarde), noche: climaFranja(f.noche) },
    maxima: numeroONada(c.maxima),
    minima: numeroONada(c.minima),
  };
}

export function interpretarVisitas(valor: unknown): Visita[] {
  return lista(valor)
    .filter((v) => typeof v.id === "string" && typeof v.lugar_id === "string" && typeof v.fecha === "string")
    .map((v) => {
      const tipo = uno(v.tipo, TIPOS_DE_VISITA, "invitar");
      return {
        id: v.id as string,
        lugarId: v.lugar_id as string,
        lugar: texto(v.lugar),
        fecha: v.fecha as string,
        franja: uno(v.franja, ["tarde", "noche"] as const, "tarde"),
        tipo,
        estado: uno(v.estado, ["sugerida", "confirmada", "descartada"] as const, "sugerida"),
        motivo: textoONada(v.motivo),
      };
    });
}

const TIPOS_ITEM: readonly TipoItem[] = ["actividad", "comida", "reto"];

export function interpretarPlan(valor: unknown): Plan | null {
  const p = objeto(valor);
  if (!p || typeof p.id !== "string" || typeof p.fecha !== "string") return null;
  const items: ItemPlan[] = [];
  for (const i of lista(p.items)) {
    const original = opcion(i.original);
    if (typeof i.id !== "string" || !original || !TIPOS_ITEM.includes(i.tipo as TipoItem)) continue;
    const alternativa = opcion(i.alternativa);
    items.push({
      id: i.id,
      tipo: i.tipo as TipoItem,
      lugarEnPlan: texto(i.lugar_en_plan),
      original,
      alternativa,
      elegida: i.elegida === "alternativa" && alternativa ? "alternativa" : "original",
      cambioUsado: i.cambio_usado === true,
      cambiadoPorClima: i.cambiado_por_clima === true,
    });
  }
  return {
    id: p.id,
    fecha: p.fecha,
    estado: p.estado === "firme" ? "firme" : "tentativo",
    clima: interpretarClima(p.clima),
    items,
  };
}

const LUGARES: readonly Lugar[] = ["fuera", "aire_libre", "interior"];
const ESTADOS: readonly EstadoProyecto[] = ["sin_empezar", "en_curso", "terminado"];
const TIPOS_DE_COMIDA: readonly TipoComida[] = ["desayuno", "almuerzo", "cena"];
const RECURRENCIAS = ["diaria", "cada_comida", "cada_n_dias"] as const;
const OCASIONES: readonly Ocasion[] = ["dia", "manana", "tarde", "noche", "desayuno", "almuerzo", "cena"];

/** Devuelve null si quien pregunta no pertenece a ninguna familia. */
export function interpretarTablero(valor: unknown): Tablero | null {
  const datos = objeto(valor);
  const f = objeto(datos?.familia);
  if (!datos || !f || typeof f.id !== "string") return null;
  const c = objeto(datos.configuracion) ?? {};
  const s = objeto(f.secciones) ?? {};

  return {
    familia: {
      id: f.id,
      nombre: texto(f.nombre),
      localidad: textoONada(f.localidad),
      latitud: numeroONada(f.latitud),
      longitud: numeroONada(f.longitud),
      zonaHoraria: texto(f.zona_horaria, ZONA_POR_DEFECTO),
      // Una sección está prendida salvo que la familia la haya apagado.
      secciones: {
        evangelio: s.evangelio !== false,
        retos: s.retos !== false,
        comidas: s.comidas !== false,
        tareas: s.tareas !== false,
        visitas: s.visitas !== false,
      },
    },
    horarios: {
      manana: numero(c.hora_manana, 7),
      tarde: numero(c.hora_tarde, 13),
      noche: numero(c.hora_noche, 20),
      fin: numero(c.hora_fin, 24),
    },
    umbrales: {
      lluvia: numero(c.umbral_lluvia, 50),
      nubosidad: numero(c.umbral_nubosidad, 30),
      calor: numero(c.umbral_calor, 25),
    },
    ajustes: {
      diasSinRepetir: numero(c.dias_sin_repetir, 3),
      retosPorDia: numero(c.retos_por_dia, 2),
    },
    integrantes: lista(datos.integrantes)
      .filter((i) => typeof i.id === "string")
      .map((i) => ({ id: i.id as string, nombre: texto(i.nombre) })),
    actividades: lista(datos.actividades)
      .filter((a) => typeof a.id === "string")
      .map((a) => ({
        id: a.id as string,
        nombre: texto(a.nombre),
        categoriaId: texto(a.categoria_id),
        lugar: uno(a.lugar, LUGARES, "interior"),
        franjas: franjas(a.franjas),
        sinLluvia: a.sin_lluvia === true,
        conCalor: a.con_calor === true,
        cieloDespejado: a.cielo_despejado === true,
        mejorSinLluvia: a.mejor_sin_lluvia === true,
        dependeDe: textoONada(a.depende_de),
        esProyecto: a.es_proyecto === true,
        estadoProyecto: uno(a.estado_proyecto, ESTADOS, "sin_empezar"),
      })),
    comidas: lista(datos.comidas)
      .filter((x) => typeof x.id === "string")
      .map((x) => ({
        id: x.id as string,
        tipo: uno(x.tipo, TIPOS_DE_COMIDA, "almuerzo"),
        nombre: texto(x.nombre),
        ingredientes: texto(x.ingredientes)
          .split("\n")
          .map((renglon) => renglon.trim())
          .filter((renglon) => renglon !== ""),
      })),
    retos: lista(datos.retos)
      .filter((r) => typeof r.id === "string")
      .map((r) => ({
        id: r.id as string,
        nombre: texto(r.nombre),
        parametro: numeroONada(r.parametro),
        sinLluvia: r.sin_lluvia === true,
      })),
    tareas: lista(datos.tareas)
      .filter((t) => typeof t.id === "string")
      .map((t) => ({
        id: t.id as string,
        nombre: texto(t.nombre),
        recurrencia: uno(t.recurrencia, RECURRENCIAS, "diaria"),
        intervaloDias: numeroONada(t.intervalo_dias),
        franjas: franjas(t.franjas),
        responsableId: textoONada(t.responsable_id),
        orden: numero(t.orden, 0),
      })),
    tareasHechas: lista(datos.tareas_hechas)
      .filter((h) => typeof h.tarea_id === "string" && typeof h.fecha === "string")
      .map((h) => ({
        tareaId: h.tarea_id as string,
        fecha: h.fecha as string,
        ocasion: uno(h.ocasion, OCASIONES, "dia"),
        integranteId: textoONada(h.integrante_id),
      })),
    retosMarcados: lista(datos.retos_marcados)
      .filter((m) => typeof m.reto_id === "string" && typeof m.integrante_id === "string")
      .map((m) => ({ retoId: m.reto_id as string, integranteId: m.integrante_id as string })),
    planes: (Array.isArray(datos.planes) ? datos.planes : [])
      .map(interpretarPlan)
      .filter((p): p is Plan => p !== null),
    maxVisitasSemana: numero(c.max_visitas_semana, 2),
    lugares: lista(datos.lugares)
      .filter((l) => typeof l.id === "string")
      .map((l) => ({
        id: l.id as string,
        nombre: texto(l.nombre),
        localidad: textoONada(l.localidad),
        tiposVisita: TIPOS_DE_VISITA.filter((t) => Array.isArray(l.tipos_visita) && l.tipos_visita.includes(t)),
      })),
    visitas: interpretarVisitas(datos.visitas),
  };
}
