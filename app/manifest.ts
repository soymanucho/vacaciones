import type { MetadataRoute } from "next";
import { NOMBRE_APP } from "@/lib/entorno";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: NOMBRE_APP,
    short_name: "Vacaciones",
    description: "El plan del día de la familia, de un pantallazo.",
    lang: "es-AR",
    start_url: "/",
    display: "standalone",
    background_color: "#f6efe1",
    theme_color: "#f6efe1",
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
