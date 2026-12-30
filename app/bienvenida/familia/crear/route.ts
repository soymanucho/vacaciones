import type { NextRequest } from "next/server";
import { leerCampos, rechazar, vieneDeLaApp, volverA } from "@/lib/datos/accion";
import { ubicarLocalidad } from "@/lib/datos/geocodigo";
import { abrirTablero } from "@/lib/datos/sesion";

export async function POST(request: NextRequest) {
  if (!vieneDeLaApp(request)) return rechazar();
  const campos = await leerCampos(request);
  const codigo = campos.texto("codigo").toUpperCase();
  const nombre = campos.texto("nombre").slice(0, 80);
  const localidad = campos.texto("localidad").slice(0, 80);
  const integrantes = campos
    .texto("integrantes")
    .split(/\r?\n/)
    .map((renglon) => renglon.trim().slice(0, 40))
    .filter((renglon) => renglon !== "")
    .slice(0, 20);

  const entrada = await abrirTablero();
  if (entrada.estado === "listo") return volverA(request, "/");
  if (entrada.estado !== "sin-familia") return volverA(request, "/entrar");

  const formulario = `/bienvenida/familia?codigo=${encodeURIComponent(codigo)}`;
  if (nombre === "") return volverA(request, `${formulario}&error=datos`);

  const ubicacion = localidad ? await ubicarLocalidad(localidad) : null;
  const { error } = await entrada.supabase.rpc("crear_familia", {
    p_codigo: codigo,
    p_nombre: nombre,
    p_localidad: localidad,
    p_latitud: ubicacion?.latitud ?? null,
    p_longitud: ubicacion?.longitud ?? null,
    p_integrantes: integrantes,
  });
  if (!error) return volverA(request, "/");
  if (error.message.includes("invitacion_invalida")) return volverA(request, "/bienvenida?error=codigo");
  return volverA(request, `${formulario}&error=error`);
}
