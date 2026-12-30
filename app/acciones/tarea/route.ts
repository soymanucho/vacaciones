import type { NextRequest } from "next/server";
import { esUuid, leerCampos, rechazar, vieneDeLaApp, volverA } from "@/lib/datos/accion";
import { abrirTablero } from "@/lib/datos/sesion";
import { sumarDias } from "@/lib/fecha";

const OCASIONES = ["dia", "manana", "tarde", "noche", "desayuno", "almuerzo", "cena"];

// Marca una tarea de la casa como hecha, o la desmarca. El botón que se tocó dice quién la
// hizo: "marca" viene como "<integrante>:1" para marcar y ":0" para desmarcar.
export async function POST(request: NextRequest) {
  if (!vieneDeLaApp(request)) return rechazar();
  const campos = await leerCampos(request);
  const volver = campos.texto("volver") || "/";
  const tarea = campos.texto("tarea");
  const ocasion = campos.texto("ocasion");
  const fecha = campos.texto("fecha");
  const [quien, hecha] = campos.texto("marca").split(":");

  const entrada = await abrirTablero();
  if (entrada.estado !== "listo") return volverA(request, "/");
  const { supabase, momento } = entrada;

  // Solo se marca lo de hoy (o lo de ayer, si la pantalla quedó abierta al cambiar el día).
  const fechaValida = fecha === momento.fecha || fecha === sumarDias(momento.fecha, -1);
  if (!esUuid(tarea) || !OCASIONES.includes(ocasion) || !fechaValida) return volverA(request, volver);

  const { error } =
    hecha === "1"
      ? await supabase.rpc("marcar_tarea", {
          p_tarea: tarea,
          p_fecha: fecha,
          p_ocasion: ocasion,
          p_integrante: esUuid(quien) ? quien : null,
        })
      : await supabase.rpc("desmarcar_tarea", { p_tarea: tarea, p_fecha: fecha, p_ocasion: ocasion });
  return volverA(request, volver, error ? "error" : undefined);
}
