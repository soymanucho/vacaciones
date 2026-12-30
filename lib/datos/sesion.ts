import type { SupabaseClient } from "@supabase/supabase-js";
import { baseConfigurada } from "@/lib/entorno";
import { momentoEnZona, type Momento } from "@/lib/fecha";
import { clienteDeSesion } from "@/lib/supabase/servidor";
import { interpretarTablero, type Tablero } from "./tablero";

// Punto de entrada de las pantallas y acciones de una familia: quién está entrando y qué ve.
// Los datos se leen siempre con la sesión de quien entra, así que la base decide qué le toca.

export type Entrada =
  | { estado: "sin-base" }
  | { estado: "sin-sesion" }
  | { estado: "sin-familia"; supabase: SupabaseClient }
  | { estado: "listo"; supabase: SupabaseClient; tablero: Tablero; momento: Momento };

async function leerTablero(supabase: SupabaseClient, hoy: string): Promise<Tablero | "sin-sesion" | null> {
  const { data, error, status } = await supabase.rpc("datos_del_tablero", { p_hoy: hoy });
  if (error) {
    // La sesión venció o no vale: hay que volver a entrar.
    if (status === 401 || status === 403) return "sin-sesion";
    throw new Error(`No se pudo leer el tablero: ${error.message}`);
  }
  return interpretarTablero(data);
}

export async function abrirTablero(instante: Date = new Date()): Promise<Entrada> {
  if (!baseConfigurada()) return { estado: "sin-base" };
  const supabase = await clienteDeSesion();
  // Acá solo importa si hay una sesión guardada: quién es y qué puede ver lo decide la base,
  // que valida el token en cada consulta.
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { estado: "sin-sesion" };

  let momento = momentoEnZona(instante);
  let tablero = await leerTablero(supabase, momento.fecha);
  if (tablero === "sin-sesion") return { estado: "sin-sesion" };
  if (!tablero) return { estado: "sin-familia", supabase };

  // El día es el de la zona horaria de la familia, que puede no ser la de por defecto.
  const enSuZona = momentoEnZona(instante, tablero.familia.zonaHoraria);
  if (enSuZona.fecha !== momento.fecha) {
    const otra = await leerTablero(supabase, enSuZona.fecha);
    if (otra === "sin-sesion") return { estado: "sin-sesion" };
    if (!otra) return { estado: "sin-familia", supabase };
    tablero = otra;
  }
  momento = enSuZona;
  return { estado: "listo", supabase, tablero, momento };
}
