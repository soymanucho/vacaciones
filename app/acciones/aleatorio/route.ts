import type { NextRequest } from "next/server";
import { esUuid, leerCampos, rechazar, vieneDeLaApp, volverA } from "@/lib/datos/accion";
import { abrirTablero } from "@/lib/datos/sesion";
import { alternativaPara } from "@/lib/motor/plan";

// Cambio aleatorio: una sola vez por sugerencia. Arma una alternativa válida para ese lugar
// del plan y la guarda solo si el cambio todavía no se había usado (lo garantiza la base).
export async function POST(request: NextRequest) {
  if (!vieneDeLaApp(request)) return rechazar();
  const campos = await leerCampos(request);
  const volver = campos.texto("volver") || "/";
  const itemId = campos.texto("item");

  const entrada = await abrirTablero();
  if (entrada.estado !== "listo" || !esUuid(itemId)) return volverA(request, "/");
  const { supabase, tablero, momento } = entrada;

  const plan = tablero.planes.find((p) => p.items.some((i) => i.id === itemId));
  const item = plan?.items.find((i) => i.id === itemId);
  if (!plan || !item || item.cambioUsado || plan.fecha < momento.fecha) return volverA(request, volver);

  const alternativa = alternativaPara(item, plan, {
    catalogo: { actividades: tablero.actividades, comidas: tablero.comidas, retos: tablero.retos },
    ajustes: tablero.ajustes,
    planes: tablero.planes,
    azar: Math.random,
  });
  if (!alternativa) return volverA(request, volver, "sin-otra");

  const { error } = await supabase.rpc("usar_aleatorio", { p_item: item.id, p_alternativa: alternativa });
  return volverA(request, volver, error ? "error" : undefined);
}
