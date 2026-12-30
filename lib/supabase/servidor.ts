import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { supabaseClavePublica, supabaseClaveSecreta, supabaseUrl } from "@/lib/entorno";

/**
 * Cliente con la sesión de quien está usando la app (un adulto o la tablet vinculada).
 * Todo lo que lee y escribe pasa por la seguridad por fila de la base.
 */
export async function clienteDeSesion(): Promise<SupabaseClient> {
  const url = supabaseUrl();
  const clave = supabaseClavePublica();
  if (!url || !clave) throw new Error("Falta configurar Supabase (SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY).");
  const almacen = await cookies();
  return createServerClient(url, clave, {
    cookies: {
      getAll() {
        return almacen.getAll();
      },
      setAll(nuevas) {
        try {
          for (const { name, value, options } of nuevas) almacen.set(name, value, options);
        } catch {
          // Desde una página no se pueden escribir cookies; las renueva proxy.ts.
        }
      },
    },
  });
}

/**
 * Cliente con la clave secreta. Saltea la seguridad por fila, así que se usa solo
 * para lo que no pertenece a una familia (cachés compartidas, altas, administración).
 */
export function clienteDeServicio(): SupabaseClient {
  const url = supabaseUrl();
  const clave = supabaseClaveSecreta();
  if (!url || !clave) throw new Error("Falta configurar la clave secreta de Supabase (SUPABASE_SECRET_KEY).");
  return createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
}
