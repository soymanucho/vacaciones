import type { NextRequest } from "next/server";
import { leerCampos, rechazar, vieneDeLaApp, volverA } from "@/lib/datos/accion";
import { abrirTablero } from "@/lib/datos/sesion";

// Con un código de adulto, la cuenta se suma a esa familia. Con uno de familia nueva,
// sigue el formulario de alta (el código recién se gasta al crear la familia).
export async function POST(request: NextRequest) {
  if (!vieneDeLaApp(request)) return rechazar();
  const campos = await leerCampos(request);
  const codigo = campos.texto("codigo").toUpperCase();

  const entrada = await abrirTablero();
  if (entrada.estado === "listo") return volverA(request, "/");
  if (entrada.estado !== "sin-familia") return volverA(request, "/entrar");
  const { supabase } = entrada;

  const { data: tipo } = await supabase.rpc("tipo_de_invitacion", { p_codigo: codigo });
  if (tipo === "familia") return volverA(request, `/bienvenida/familia?codigo=${encodeURIComponent(codigo)}`);
  if (tipo !== "adulto") return volverA(request, "/bienvenida?error=codigo");

  const { error } = await supabase.rpc("canjear_invitacion", { p_codigo: codigo });
  return volverA(request, error ? "/bienvenida?error=codigo" : "/");
}
