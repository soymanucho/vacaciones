import { NextResponse, type NextRequest } from "next/server";
import { esUuid } from "@/lib/datos/accion";
import { claveValida, correoDePantalla } from "@/lib/datos/pantallas";
import { baseConfigurada, urlDeLaApp } from "@/lib/entorno";
import { clienteDeSesion } from "@/lib/supabase/servidor";

// El enlace de una pantalla de la casa: inicia la sesión de esa pantalla y la lleva al día.
// Es un GET porque a una pantalla sin teclado solo se le puede pasar una dirección.
export async function GET(request: NextRequest) {
  const origen = urlDeLaApp(request.nextUrl.origin);
  const ir = (ruta: string) => {
    const respuesta = NextResponse.redirect(`${origen}${ruta}`, 303);
    // El enlace lleva la clave: que no quede guardado ni viaje a otros sitios.
    respuesta.headers.set("Cache-Control", "no-store");
    respuesta.headers.set("Referrer-Policy", "no-referrer");
    return respuesta;
  };

  const pantalla = request.nextUrl.searchParams.get("p") ?? "";
  const clave = request.nextUrl.searchParams.get("c") ?? "";
  if (!baseConfigurada() || !esUuid(pantalla) || !claveValida(clave)) return ir("/entrar?error=pantalla");

  const supabase = await clienteDeSesion();
  const { error } = await supabase.auth.signInWithPassword({ email: correoDePantalla(pantalla), password: clave });
  if (error) return ir("/entrar?error=pantalla");

  // Cada vez que se abre el enlace se cierran las sesiones anteriores de esa pantalla, para que no se acumulen.
  await supabase.auth.signOut({ scope: "others" }).catch(() => undefined);
  return ir("/");
}
