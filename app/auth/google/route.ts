import { NextResponse, type NextRequest } from "next/server";
import { baseConfigurada, urlDeLaApp } from "@/lib/entorno";
import { clienteDeSesion } from "@/lib/supabase/servidor";

// Arranca el ingreso con Google. Es un formulario común: no necesita JavaScript.
export async function POST(request: NextRequest) {
  const origen = urlDeLaApp(request.nextUrl.origin);
  if (!baseConfigurada()) return NextResponse.redirect(`${origen}/entrar?error=sin-base`, 303);

  const supabase = await clienteDeSesion();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origen}/auth/callback` },
  });
  if (error || !data.url) return NextResponse.redirect(`${origen}/entrar?error=google`, 303);
  return NextResponse.redirect(data.url, 303);
}
