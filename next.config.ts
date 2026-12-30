import type { NextConfig } from "next";

// Sin Cache Components: cada página se arma entera en el servidor y llega como HTML completo.
// Así la app funciona en navegadores viejos aunque no corra nada de JavaScript.
const nextConfig: NextConfig = {
  poweredByHeader: false,
};

export default nextConfig;
