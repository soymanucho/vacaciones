import { NextResponse, type NextRequest } from "next/server";
import { urlDeLaApp } from "@/lib/entorno";

// Lo que comparten las acciones: son formularios comunes que el navegador manda con POST,
// y la respuesta es siempre una redirección 303 a la pantalla de la que vinieron.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function esUuid(valor: unknown): valor is string {
  return typeof valor === "string" && UUID.test(valor);
}

/** El formulario tiene que venir de una pantalla de la propia app. */
export function vieneDeLaApp(request: NextRequest): boolean {
  const origen = request.headers.get("origin");
  if (!origen) return true; // algunos navegadores viejos no lo mandan; las cookies no viajan desde otros sitios
  try {
    const anfitrion = new URL(origen).host;
    const propios = [
      request.headers.get("x-forwarded-host"),
      request.headers.get("host"),
      request.nextUrl.host,
      new URL(urlDeLaApp(request.nextUrl.origin)).host,
    ];
    return propios.includes(anfitrion);
  } catch {
    return false;
  }
}

export type Campos = { texto(nombre: string): string };

export async function leerCampos(request: NextRequest): Promise<Campos> {
  let datos: FormData | null = null;
  try {
    datos = await request.formData();
  } catch {
    datos = null;
  }
  return {
    texto(nombre) {
      const valor = datos?.get(nombre);
      return typeof valor === "string" ? valor.trim() : "";
    },
  };
}

/** Redirección 303 a una pantalla de la app. `ruta` solo puede ser una ruta interna. */
export function volverA(request: NextRequest, ruta: string, aviso?: string): NextResponse {
  const interna = ruta.startsWith("/") && !ruta.startsWith("//") && !ruta.includes("\\") ? ruta : "/";
  const destino = new URL(interna, urlDeLaApp(request.nextUrl.origin));
  if (aviso) destino.searchParams.set("aviso", aviso);
  return NextResponse.redirect(destino, 303);
}

export function rechazar(): NextResponse {
  return new NextResponse("Pedido no válido.", { status: 403 });
}
