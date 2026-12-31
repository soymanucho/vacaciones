import type { SupabaseClient } from "@supabase/supabase-js";
import type { Azar } from "@/lib/motor/azar";
import { sugerirVisitas } from "@/lib/motor/visitas";
import { interpretarVisitas, type Tablero } from "./tablero";

/**
 * Propone las visitas que falten y las guarda. Deja `tablero.visitas` al día. Si algo falla
 * no se cae la pantalla: las sugerencias de visita pueden esperar a la próxima carga.
 */
export async function prepararVisitas(
  supabase: SupabaseClient,
  tablero: Tablero,
  hoy: string,
  azar: Azar = Math.random,
): Promise<void> {
  if (!tablero.familia.secciones.visitas) return;
  const propuestas = sugerirVisitas({
    hoy,
    maximo: tablero.maxVisitasSemana,
    lugares: tablero.lugares,
    visitas: tablero.visitas,
    azar,
  });
  for (const p of propuestas) {
    const { data, error } = await supabase.rpc("proponer_visitas", {
      p_desde: p.desde,
      p_hasta: p.hasta,
      p_maximo: tablero.maxVisitasSemana,
      p_visitas: p.visitas,
    });
    if (error) {
      console.error("No se pudieron proponer visitas:", error.message);
      continue;
    }
    // La base devuelve cómo quedó la semana (otra pantalla pudo haber propuesto un instante antes).
    tablero.visitas = [
      ...tablero.visitas.filter((v) => v.fecha < p.desde || v.fecha > p.hasta),
      ...interpretarVisitas(data),
    ].sort((a, b) => a.fecha.localeCompare(b.fecha));
  }
}
