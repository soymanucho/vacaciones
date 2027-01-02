import type { NextRequest } from "next/server";
import { esUuid, leerCampos, rechazar, vieneDeLaApp, volverA } from "@/lib/datos/accion";
import { claveValida } from "@/lib/datos/pantallas";
import { abrirTablero } from "@/lib/datos/sesion";

// Un adulto crea el enlace de una pantalla de la casa. La clave se muestra una sola vez.
export async function POST(request: NextRequest) {
  if (!vieneDeLaApp(request)) return rechazar();
  const campos = await leerCampos(request);
  const nombre = campos.texto("nombre").slice(0, 60);

  const entrada = await abrirTablero();
  if (entrada.estado !== "listo") return volverA(request, "/");

  const { data, error } = await entrada.supabase.rpc("crear_pantalla", { p_nombre: nombre });
  const creada = data as { id?: unknown; clave?: unknown } | null;
  if (error || !creada || !esUuid(creada.id) || typeof creada.clave !== "string" || !claveValida(creada.clave)) {
    const motivo = error?.message.includes("demasiadas_pantallas") ? "pantallas-tope" : "error";
    return volverA(request, "/ajustes", motivo);
  }
  const parametros = new URLSearchParams({ pantalla: creada.id, clave: creada.clave });
  return volverA(request, `/ajustes?${parametros.toString()}#pantallas`);
}
