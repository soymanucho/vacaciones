import type { NextRequest } from "next/server";
import { leerCampos, rechazar, vieneDeLaApp, volverA } from "@/lib/datos/accion";
import { baseConfigurada } from "@/lib/entorno";
import { clienteDeSesion } from "@/lib/supabase/servidor";

// Ingreso con correo y clave. La app no ofrece crear cuentas así: sirve solo para las cuentas
// de prueba que se dan de alta a mano en la base, mientras no esté listo el ingreso con Google.
export async function POST(request: NextRequest) {
  if (!vieneDeLaApp(request)) return rechazar();
  if (!baseConfigurada()) return volverA(request, "/entrar?error=sin-base");
  const campos = await leerCampos(request);
  const correo = campos.texto("correo").toLowerCase();
  const clave = campos.texto("clave");
  if (!correo || !clave || correo.length > 200 || clave.length > 200) return volverA(request, "/entrar?error=clave");

  const supabase = await clienteDeSesion();
  const { error } = await supabase.auth.signInWithPassword({ email: correo, password: clave });
  return volverA(request, error ? "/entrar?error=clave" : "/");
}
