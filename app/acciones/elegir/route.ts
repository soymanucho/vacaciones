import type { NextRequest } from "next/server";
import { esUuid, leerCampos, rechazar, vieneDeLaApp, volverA } from "@/lib/datos/accion";
import { abrirTablero } from "@/lib/datos/sesion";

// Después del cambio aleatorio quedan dos opciones: se puede pasar de una a la otra.
export async function POST(request: NextRequest) {
  if (!vieneDeLaApp(request)) return rechazar();
  const campos = await leerCampos(request);
  const volver = campos.texto("volver") || "/";
  const itemId = campos.texto("item");
  const opcion = campos.texto("opcion");

  const entrada = await abrirTablero();
  if (entrada.estado !== "listo") return volverA(request, "/");
  if (!esUuid(itemId) || (opcion !== "original" && opcion !== "alternativa")) return volverA(request, volver);

  const { error } = await entrada.supabase.rpc("elegir_opcion", { p_item: itemId, p_opcion: opcion });
  return volverA(request, volver, error ? "error" : undefined);
}
