import type { NextRequest } from "next/server";
import { esUuid, leerCampos, rechazar, vieneDeLaApp, volverA } from "@/lib/datos/accion";
import { abrirTablero } from "@/lib/datos/sesion";
import { sumarDias } from "@/lib/fecha";
import { TIPOS_DE_VISITA, esDeDormir, type TipoDeVisita } from "@/lib/motor/visitas";

// Una visita que la familia ya arregló: se carga confirmada.
export async function POST(request: NextRequest) {
  if (!vieneDeLaApp(request)) return rechazar();
  const campos = await leerCampos(request);
  const lugar = campos.texto("lugar");
  const fecha = campos.texto("fecha");
  const tipo = campos.texto("tipo") as TipoDeVisita;

  const entrada = await abrirTablero();
  if (entrada.estado !== "listo") return volverA(request, "/");
  const { supabase, tablero, momento } = entrada;

  const fechaValida = /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha >= momento.fecha && fecha <= sumarDias(momento.fecha, 7);
  const lugarValido = esUuid(lugar) && tablero.lugares.some((l) => l.id === lugar);
  if (!tablero.familia.secciones.visitas || !fechaValida || !lugarValido || !TIPOS_DE_VISITA.includes(tipo)) {
    return volverA(request, "/semana", "error");
  }

  // Las de dormir van siempre a la noche.
  const franja = esDeDormir(tipo) || campos.texto("franja") === "noche" ? "noche" : "tarde";
  const { error } = await supabase.rpc("agregar_visita", { p_lugar: lugar, p_fecha: fecha, p_franja: franja, p_tipo: tipo });
  return volverA(request, "/semana", error ? "error" : undefined);
}
