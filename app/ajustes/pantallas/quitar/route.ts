import type { NextRequest } from "next/server";
import { esUuid, leerCampos, rechazar, vieneDeLaApp, volverA } from "@/lib/datos/accion";
import { abrirTablero } from "@/lib/datos/sesion";

// Da de baja una pantalla de la casa: su enlace deja de servir.
export async function POST(request: NextRequest) {
  if (!vieneDeLaApp(request)) return rechazar();
  const campos = await leerCampos(request);
  const pantalla = campos.texto("pantalla");

  const entrada = await abrirTablero();
  if (entrada.estado !== "listo") return volverA(request, "/");
  if (!esUuid(pantalla)) return volverA(request, "/ajustes");

  const { data, error } = await entrada.supabase.rpc("quitar_pantalla", { p_pantalla: pantalla });
  return volverA(request, "/ajustes", error || data !== true ? "error" : undefined);
}
