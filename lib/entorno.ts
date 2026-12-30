// Variables de entorno del servidor. Nada de esto llega al navegador:
// la app no usa variables NEXT_PUBLIC_ propias ni clientes de Supabase en el cliente.

export const NOMBRE_APP = "Vacaciones en familia";

function leer(...nombres: string[]): string | undefined {
  for (const n of nombres) {
    const v = process.env[n];
    if (v && v.trim() !== "") return v.trim();
  }
  return undefined;
}

export function supabaseUrl(): string | undefined {
  return leer("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
}

/** Clave pública (publishable / anon): solo permite lo que la seguridad por fila deja. */
export function supabaseClavePublica(): string | undefined {
  return leer(
    "SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_ANON_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  );
}

/** Clave secreta (secret / service_role): saltea la seguridad por fila. Solo en el servidor. */
export function supabaseClaveSecreta(): string | undefined {
  return leer("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
}

export function baseConfigurada(): boolean {
  return Boolean(supabaseUrl() && supabaseClavePublica());
}

/** Dirección pública de la app, para armar los enlaces de vuelta del ingreso. */
export function urlDeLaApp(origenDelPedido?: string): string {
  const fija = leer("APP_URL");
  if (fija) return fija.replace(/\/$/, "");
  if (origenDelPedido) return origenDelPedido.replace(/\/$/, "");
  const vercel = leer("VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_URL");
  return vercel ? `https://${vercel}` : "http://localhost:3000";
}
