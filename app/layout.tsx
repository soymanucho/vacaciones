import type { Metadata, Viewport } from "next";
import { NOMBRE_APP } from "@/lib/entorno";
import "./globals.css";

export const metadata: Metadata = {
  title: NOMBRE_APP,
  description: "El plan del día de la familia, de un pantallazo.",
  // Para agregarla a la pantalla de inicio de una tablet o un celular y abrirla a pantalla completa.
  appleWebApp: { capable: true, title: "Vacaciones", statusBarStyle: "default" },
  other: { "mobile-web-app-capable": "yes" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f6efe1",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR">
      <body>{children}</body>
    </html>
  );
}
