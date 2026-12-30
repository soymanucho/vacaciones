import type { Horarios } from "@/lib/fecha";
import { resumirDia, type HoraPronostico, type Umbrales } from "@/lib/motor/clima";
import type { ClimaGuardado } from "@/lib/motor/plan";

// Pronóstico por hora de Open-Meteo (https://open-meteo.com), gratuito y sin clave.
// Se pide con la ubicación redondeada (unos 10 km): alcanza para el clima, no manda la
// dirección de nadie y hace que las familias de la misma zona compartan la respuesta guardada.

const MINUTOS_DE_CACHE = 45;
const DIAS_DE_PRONOSTICO = 9;

function direccionBase(): string {
  return (process.env.OPEN_METEO_URL ?? "https://api.open-meteo.com").replace(/\/$/, "");
}

export function redondearCoordenada(valor: number): number {
  return Math.round(valor * 10) / 10;
}

export function urlDelPronostico(latitud: number, longitud: number, zona: string): string {
  const parametros = new URLSearchParams({
    latitude: redondearCoordenada(latitud).toFixed(1),
    longitude: redondearCoordenada(longitud).toFixed(1),
    hourly: "temperature_2m,precipitation_probability,cloud_cover,weather_code",
    timezone: zona,
    forecast_days: String(DIAS_DE_PRONOSTICO),
  });
  return `${direccionBase()}/v1/forecast?${parametros.toString()}`;
}

function numero(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
}

/** Pasa la respuesta de Open-Meteo a una lista de horas. Devuelve null si no tiene la forma esperada. */
export function interpretarOpenMeteo(respuesta: unknown): HoraPronostico[] | null {
  if (typeof respuesta !== "object" || respuesta === null) return null;
  const porHora = (respuesta as { hourly?: Record<string, unknown> }).hourly;
  if (typeof porHora !== "object" || porHora === null) return null;
  const horas = porHora.time;
  if (!Array.isArray(horas) || horas.length === 0) return null;
  const columna = (nombre: string): unknown[] => {
    const valores = porHora[nombre];
    return Array.isArray(valores) ? valores : [];
  };
  const temperaturas = columna("temperature_2m");
  const lluvias = columna("precipitation_probability");
  const nubes = columna("cloud_cover");
  const codigos = columna("weather_code");

  const resultado: HoraPronostico[] = [];
  horas.forEach((hora, i) => {
    if (typeof hora !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(hora)) return;
    resultado.push({
      hora,
      temperatura: numero(temperaturas[i]),
      probLluvia: numero(lluvias[i]),
      nubosidad: numero(nubes[i]),
      codigo: numero(codigos[i]),
    });
  });
  return resultado.length > 0 ? resultado : null;
}

/**
 * Trae el pronóstico por hora. Devuelve null si la familia no cargó su ubicación o si el
 * servicio no responde: la app sigue andando con el último pronóstico guardado en el plan.
 */
export async function traerPronostico(
  latitud: number | null,
  longitud: number | null,
  zona: string,
): Promise<HoraPronostico[] | null> {
  if (latitud === null || longitud === null) return null;
  try {
    const respuesta = await fetch(urlDelPronostico(latitud, longitud, zona), {
      next: { revalidate: MINUTOS_DE_CACHE * 60 },
      signal: AbortSignal.timeout(4000),
    });
    if (!respuesta.ok) return null;
    return interpretarOpenMeteo(await respuesta.json());
  } catch {
    return null;
  }
}

/** El clima de un día listo para guardar en el plan. null si el pronóstico no llega a ese día. */
export function climaDelDia(
  horas: HoraPronostico[] | null,
  fecha: string,
  horarios: Horarios,
  umbrales: Umbrales,
): ClimaGuardado | null {
  if (!horas) return null;
  const delDia = horas.filter((h) => h.hora.slice(0, 10) === fecha);
  const temperaturas = delDia.map((h) => h.temperatura).filter((t): t is number => t !== null);
  if (delDia.length === 0) return null;
  const franjas = resumirDia(delDia, fecha, horarios, umbrales);
  if (!franjas.manana && !franjas.tarde && !franjas.noche) return null;
  return {
    franjas,
    maxima: temperaturas.length ? Math.round(Math.max(...temperaturas)) : null,
    minima: temperaturas.length ? Math.round(Math.min(...temperaturas)) : null,
  };
}
