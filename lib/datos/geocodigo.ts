// Ubicación aproximada de una localidad, con el buscador de Open-Meteo (gratuito, sin clave).
// Solo se manda el nombre de la localidad, nunca una dirección.

export type Ubicacion = { latitud: number; longitud: number };

function direccionBase(): string {
  return (process.env.OPEN_METEO_GEO_URL ?? "https://geocoding-api.open-meteo.com").replace(/\/$/, "");
}

export function interpretarUbicacion(respuesta: unknown): Ubicacion | null {
  if (typeof respuesta !== "object" || respuesta === null) return null;
  const resultados = (respuesta as { results?: unknown }).results;
  if (!Array.isArray(resultados) || resultados.length === 0) return null;
  const primero = resultados[0] as { latitude?: unknown; longitude?: unknown };
  const { latitude, longitude } = primero ?? {};
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  // Con una décima de grado (unos 10 km) alcanza para el clima y las distancias.
  return { latitud: Math.round(latitude * 100) / 100, longitud: Math.round(longitude * 100) / 100 };
}

/** Devuelve null si no la encuentra o el buscador no responde: se puede cargar después. */
export async function ubicarLocalidad(localidad: string): Promise<Ubicacion | null> {
  const nombre = localidad.trim();
  if (nombre.length < 2) return null;
  const parametros = new URLSearchParams({ name: nombre, count: "1", language: "es", format: "json", countryCode: "AR" });
  try {
    const respuesta = await fetch(`${direccionBase()}/v1/search?${parametros.toString()}`, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(4000),
    });
    if (!respuesta.ok) return null;
    return interpretarUbicacion(await respuesta.json());
  } catch {
    return null;
  }
}
