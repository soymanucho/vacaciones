import type { NextRequest } from "next/server";
import { esUuid, leerCampos, rechazar, vieneDeLaApp, volverA } from "@/lib/datos/accion";
import { abrirTablero } from "@/lib/datos/sesion";

const ESTADOS = ["sugerida", "confirmada", "descartada"];

// Confirmar o descartar una visita (o volver a dejarla como sugerida).
export async function POST(request: NextRequest) {
  if (!vieneDeLaApp(request)) return rechazar();
  const campos = await leerCampos(request);
  const volver = campos.texto("volver") || "/semana";
  const visita = campos.texto("visita");
  const estado = campos.texto("estado");

  const entrada = await abrirTablero();
  if (entrada.estado !== "listo") return volverA(request, "/");
  if (!esUuid(visita) || !ESTADOS.includes(estado)) return volverA(request, volver);

  const { data, error } = await entrada.supabase.rpc("cambiar_visita", { p_visita: visita, p_estado: estado });
  return volverA(request, volver, error || data !== true ? "error" : undefined);
}
