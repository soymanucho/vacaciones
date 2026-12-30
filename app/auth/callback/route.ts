import { NextResponse, type NextRequest } from "next/server";
import { baseConfigurada, urlDeLaApp } from "@/lib/entorno";
import { clienteDeSesion } from "@/lib/supabase/servidor";

// Google vuelve acá con un código, que se cambia por la sesión.
export async function GET(request: NextRequest) {
  const origen = urlDeLaApp(request.nextUrl.origin);
  const codigo = request.nextUrl.searchParams.get("code");
  if (!baseConfigurada() || !codigo) return NextResponse.redirect(`${origen}/entrar?error=google`, 303);

  const supabase = await clienteDeSesion();
  const { error } = await supabase.auth.exchangeCodeForSession(codigo);
  if (error) return NextResponse.redirect(`${origen}/entrar?error=google`, 303);
  return NextResponse.redirect(`${origen}/`, 303);
}
