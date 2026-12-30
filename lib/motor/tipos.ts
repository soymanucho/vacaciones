import type { Franja } from "@/lib/fecha";

// Tipos del motor de sugerencias. El motor es lógica pura: recibe el catálogo, el clima y lo
// ya planeado, y devuelve qué sugerir. No sabe nada de la base ni de la pantalla.

export type Lugar = "fuera" | "aire_libre" | "interior";
export type EstadoProyecto = "sin_empezar" | "en_curso" | "terminado";

export type Actividad = {
  id: string;
  nombre: string;
  categoriaId: string;
  lugar: Lugar;
  franjas: Franja[];
  sinLluvia: boolean;
  conCalor: boolean;
  cieloDespejado: boolean;
  mejorSinLluvia: boolean;
  dependeDe: string | null;
  esProyecto: boolean;
  estadoProyecto: EstadoProyecto;
};

/** Pronóstico resumido de una franja. */
export type ClimaFranja = {
  llueve: boolean;
  probLluvia: number | null; // máxima de la franja, en %
  temperatura: number | null; // máxima de la franja, en °C
  nubosidad: number | null; // promedio de la franja, en %
  calor: boolean;
  despejado: boolean;
  tormenta: boolean;
};

/** null quiere decir que todavía no hay pronóstico para esa franja. */
export type ClimaDia = Record<Franja, ClimaFranja | null>;

/** Lo que queda guardado en el plan por cada opción. */
export type Opcion = {
  id: string;
  nombre: string;
  extra?: { id: string; nombre: string } | null;
};

export type TipoComida = "desayuno" | "almuerzo" | "cena";
export const TIPOS_COMIDA: TipoComida[] = ["desayuno", "almuerzo", "cena"];

export type Comida = { id: string; tipo: TipoComida; nombre: string };

export type Reto = { id: string; nombre: string; parametro: number | null; sinLluvia: boolean };

/** Actividades que ya salieron o están planeadas en otros días, para no repetir. */
export type UsoDeActividad = { fecha: string; actividadId: string };
