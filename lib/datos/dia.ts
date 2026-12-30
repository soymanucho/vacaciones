import type { SupabaseClient } from "@supabase/supabase-js";
import type { Franja } from "@/lib/fecha";
import type { Azar } from "@/lib/motor/azar";
import type { HoraPronostico } from "@/lib/motor/clima";
import { SIN_CLIMA, generarItems, reemplazosPorClima, type Plan } from "@/lib/motor/plan";
import { climaDelDia } from "./pronostico";
import { interpretarPlan, type Tablero } from "./tablero";

// Deja listo el plan de un día: lo arma y lo guarda la primera vez, y después lo mantiene
// al día con el pronóstico. El plan guardado manda: recargar no cambia las sugerencias.

export type Preparacion = {
  fecha: string;
  /** El plan de hoy es firme; los de los días que vienen son tentativos. */
  firme: boolean;
  /** Franjas de ese día que ya terminaron: ahí no se cambia nada por el clima. */
  franjasPasadas: Franja[];
  horas: HoraPronostico[] | null;
  azar?: Azar;
};

function fallo(que: string, mensaje: string): Error {
  return new Error(`No se pudo ${que}: ${mensaje}`);
}

/** Devuelve el plan del día y lo deja también en `tablero.planes`. */
export async function prepararDia(supabase: SupabaseClient, tablero: Tablero, p: Preparacion): Promise<Plan> {
  const azar = p.azar ?? Math.random;
  const climaNuevo = climaDelDia(p.horas, p.fecha, tablero.horarios, tablero.umbrales);
  const catalogo = { actividades: tablero.actividades, comidas: tablero.comidas, retos: tablero.retos };
  const existente = tablero.planes.find((plan) => plan.fecha === p.fecha);

  if (!existente) {
    const items = generarItems({
      fecha: p.fecha,
      catalogo,
      ajustes: tablero.ajustes,
      clima: climaNuevo?.franjas ?? SIN_CLIMA,
      planes: tablero.planes,
      franjasOcupadas: [],
      azar,
    });
    // Si otro dispositivo lo guardó un instante antes, la base devuelve ese y descarta este.
    const { data, error } = await supabase.rpc("guardar_plan", {
      p_fecha: p.fecha,
      p_estado: p.firme ? "firme" : "tentativo",
      p_clima: climaNuevo,
      p_items: items,
    });
    if (error) throw fallo("guardar el plan", error.message);
    const plan = interpretarPlan(data);
    if (!plan) throw fallo("guardar el plan", "la base no devolvió el plan");
    tablero.planes.push(plan);
    tablero.planes.sort((a, b) => a.fecha.localeCompare(b.fecha));
    return plan;
  }

  const plan = existente;
  const avisar = plan.estado === "firme";

  if (climaNuevo) {
    const reemplazos = reemplazosPorClima(plan, climaNuevo.franjas, p.franjasPasadas, {
      catalogo,
      ajustes: tablero.ajustes,
      planes: tablero.planes,
      azar,
    });
    for (const r of reemplazos) {
      const { data, error } = await supabase.rpc("reemplazar_por_clima", {
        p_item: r.itemId,
        p_original: r.nueva,
        p_avisar: avisar,
      });
      if (error) throw fallo("actualizar el plan por el clima", error.message);
      const item = plan.items.find((i) => i.id === r.itemId);
      // false quiere decir que alguien usó el cambio aleatorio justo antes: se respeta.
      if (data === true && item) {
        item.original = r.nueva;
        item.cambiadoPorClima = item.cambiadoPorClima || avisar;
      }
    }
  }

  const estado = plan.estado === "firme" || p.firme ? "firme" : "tentativo";
  const clima = climaNuevo ?? plan.clima;
  if (estado !== plan.estado || JSON.stringify(clima) !== JSON.stringify(plan.clima)) {
    const { error } = await supabase.rpc("actualizar_plan", { p_plan: plan.id, p_estado: estado, p_clima: clima });
    if (error) throw fallo("actualizar el plan", error.message);
    plan.estado = estado;
    plan.clima = clima;
  }
  return plan;
}
