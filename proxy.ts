import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseClavePublica, supabaseUrl } from "@/lib/entorno";

// Renueva la sesión de Supabase en cada pedido, para que la tablet de la casa
// quede recordada sin que nadie tenga que volver a entrar.
export async function proxy(request: NextRequest) {
  let respuesta = NextResponse.next({ request });
  const url = supabaseUrl();
  const clave = supabaseClavePublica();
  if (!url || !clave) return respuesta;

  const supabase = createServerClient(url, clave, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(nuevas) {
        for (const { name, value } of nuevas) request.cookies.set(name, value);
        respuesta = NextResponse.next({ request });
        for (const { name, value, options } of nuevas) respuesta.cookies.set(name, value, options);
      },
    },
  });

  // Valida el token y, si venció, lo renueva y deja las cookies nuevas en la respuesta.
  await supabase.auth.getUser();
  return respuesta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icono|manifest.webmanifest|.*\\.(?:png|svg|ico|css|js)$).*)"],
};
