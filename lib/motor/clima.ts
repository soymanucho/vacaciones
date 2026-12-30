import { FRANJAS, horasDeFranja, type Franja, type Horarios } from "@/lib/fecha";
import type { Actividad, ClimaDia, ClimaFranja } from "./tipos";

export type Umbrales = {
  lluvia: number; // probabilidad de lluvia (%) a partir de la cual "llueve"
  nubosidad: number; // nubosidad (%) hasta la cual el cielo está "despejado"
  calor: number; // temperatura (°C) a partir de la cual "hace calor"
};

export const UMBRALES_POR_DEFECTO: Umbrales = { lluvia: 50, nubosidad: 30, calor: 25 };

/** Una hora del pronóstico, con la hora local de la casa ("AAAA-MM-DDTHH:00"). */
export type HoraPronostico = {
  hora: string;
  temperatura: number | null;
  probLluvia: number | null;
  nubosidad: number | null;
  codigo: number | null; // código de tiempo de la OMM
};

function numeros(valores: (number | null)[]): number[] {
  return valores.filter((v): v is number => typeof v === "number" && !Number.isNaN(v));
}

/** Agrupa el pronóstico por hora en las tres franjas de un día. */
export function resumirDia(
  horas: HoraPronostico[],
  fecha: string,
  horarios: Horarios,
  umbrales: Umbrales = UMBRALES_POR_DEFECTO,
): ClimaDia {
  const dia = {} as ClimaDia;
  for (const franja of FRANJAS) {
    const [desde, hasta] = horasDeFranja(franja, horarios);
    const deLaFranja = horas.filter((h) => {
      if (h.hora.slice(0, 10) !== fecha) return false;
      const hora = Number(h.hora.slice(11, 13));
      return hora >= desde && hora < hasta;
    });
    dia[franja] = resumirFranja(deLaFranja, umbrales);
  }
  return dia;
}

export function resumirFranja(horas: HoraPronostico[], umbrales: Umbrales): ClimaFranja | null {
  if (horas.length === 0) return null;
  const lluvias = numeros(horas.map((h) => h.probLluvia));
  const temperaturas = numeros(horas.map((h) => h.temperatura));
  const nubes = numeros(horas.map((h) => h.nubosidad));
  const codigos = numeros(horas.map((h) => h.codigo));
  if (lluvias.length === 0 && temperaturas.length === 0 && nubes.length === 0) return null;

  const probLluvia = lluvias.length ? Math.max(...lluvias) : null;
  const temperatura = temperaturas.length ? Math.round(Math.max(...temperaturas)) : null;
  const nubosidad = nubes.length ? Math.round(nubes.reduce((a, b) => a + b, 0) / nubes.length) : null;
  const llueve = probLluvia !== null && probLluvia >= umbrales.lluvia;

  return {
    llueve,
    probLluvia,
    temperatura,
    nubosidad,
    calor: temperatura !== null && temperatura >= umbrales.calor,
    despejado: !llueve && nubosidad !== null && nubosidad <= umbrales.nubosidad,
    tormenta: llueve && codigos.some((c) => c >= 95),
  };
}

/**
 * ¿Se puede hacer esta actividad con este clima? Si todavía no hay pronóstico, se supone
 * que sí: cuando llegue, el plan se corrige solo ("cambiado por el clima").
 */
export function cumpleClima(a: Pick<Actividad, "sinLluvia" | "conCalor" | "cieloDespejado">, clima: ClimaFranja | null): boolean {
  if (!clima) return true;
  if (a.sinLluvia && clima.llueve) return false;
  if (a.conCalor && clima.temperatura !== null && !clima.calor) return false;
  if (a.cieloDespejado && (clima.llueve || (clima.nubosidad !== null && !clima.despejado))) return false;
  return true;
}

export function iconoDeClima(clima: ClimaFranja | null, franja: Franja): string {
  if (!clima) return "";
  if (clima.tormenta) return "⛈️";
  if (clima.llueve) return "🌧️";
  const nubes = clima.nubosidad ?? 0;
  if (nubes <= 30) return franja === "noche" ? "🌙" : "☀️";
  if (nubes <= 70) return franja === "noche" ? "☁️" : "⛅";
  return "☁️";
}

export function textoDeClima(clima: ClimaFranja | null): string {
  if (!clima) return "Sin pronóstico todavía";
  if (clima.tormenta) return "Tormenta";
  if (clima.llueve) return "Lluvia";
  const nubes = clima.nubosidad ?? 0;
  if (nubes <= 30) return "Despejado";
  if (nubes <= 70) return "Algo nublado";
  return "Nublado";
}

/** ¿Llueve durante todo el día (mañana y tarde)? Sirve para los retos que dependen del clima. */
export function llueveDeDia(dia: ClimaDia): boolean {
  return Boolean(dia.manana?.llueve && dia.tarde?.llueve);
}
