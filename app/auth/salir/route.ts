import { NextResponse, type NextRequest } from "next/server";
import { baseConfigurada, urlDeLaApp } from "@/lib/entorno";
import { clienteDeSesion } from "@/lib/supabase/servidor";

export async function POST(request: NextRequest) {
  const origen = urlDeLaApp(request.nextUrl.origin);
  if (baseConfigurada()) {
    const supabase = await clienteDeSesion();
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(`${origen}/entrar`, 303);
}
