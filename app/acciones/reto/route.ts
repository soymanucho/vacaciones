import type { NextRequest } from "next/server";
import { esUuid, leerCampos, rechazar, vieneDeLaApp, volverA } from "@/lib/datos/accion";
import { abrirTablero } from "@/lib/datos/sesion";
import { sumarDias } from "@/lib/fecha";

// Cada integrante marca a mano si cumplió el reto. "marca" viene como "<integrante>:1" o ":0".
export async function POST(request: NextRequest) {
  if (!vieneDeLaApp(request)) return rechazar();
  const campos = await leerCampos(request);
  const volver = campos.texto("volver") || "/";
  const reto = campos.texto("reto");
  const fecha = campos.texto("fecha");
  const [quien, cumplido] = campos.texto("marca").split(":");

  const entrada = await abrirTablero();
  if (entrada.estado !== "listo") return volverA(request, "/");
  const { supabase, momento } = entrada;

  const fechaValida = fecha === momento.fecha || fecha === sumarDias(momento.fecha, -1);
  if (!esUuid(reto) || !esUuid(quien) || !fechaValida) return volverA(request, volver);

  const { error } = await supabase.rpc("marcar_reto", {
    p_reto: reto,
    p_fecha: fecha,
    p_integrante: quien,
    p_cumplido: cumplido === "1",
  });
  return volverA(request, volver, error ? "error" : undefined);
}
