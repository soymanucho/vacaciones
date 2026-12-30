import type { Franja } from "@/lib/fecha";
import type { Actividad, ClimaDia, ClimaFranja, Comida, Reto } from "./tipos";

// Catálogo de prueba, calcado del catálogo base (supabase/migrations/0003_catalogo_base.sql).

const TODAS: Franja[] = ["manana", "tarde", "noche"];
const DE_DIA: Franja[] = ["manana", "tarde"];

function actividad(nombre: string, categoriaId: string, cambios: Partial<Actividad> = {}): Actividad {
  return {
    id: nombre,
    nombre,
    categoriaId,
    lugar: "interior",
    franjas: TODAS,
    sinLluvia: false,
    conCalor: false,
    cieloDespejado: false,
    mejorSinLluvia: false,
    dependeDe: null,
    esProyecto: false,
    estadoProyecto: "sin_empezar",
    ...cambios,
  };
}

export function catalogoBase(): Actividad[] {
  return [
    actividad("Ir a pescar", "fuera", { lugar: "fuera", franjas: DE_DIA, sinLluvia: true }),
    actividad("Salir a andar en bici", "fuera", { lugar: "fuera", franjas: DE_DIA, sinLluvia: true }),
    actividad("Pileta", "aire", { lugar: "aire_libre", franjas: DE_DIA, sinLluvia: true, conCalor: true }),
    actividad("Fútbol", "aire", { lugar: "aire_libre", franjas: DE_DIA, sinLluvia: true }),
    actividad("Armar la carpa", "aire", { lugar: "aire_libre", franjas: ["tarde"], sinLluvia: true }),
    actividad("Hacer camping", "aire", { lugar: "aire_libre", franjas: ["tarde", "noche"], sinLluvia: true }),
    actividad("Mirar las estrellas", "aire", {
      lugar: "aire_libre",
      franjas: ["noche"],
      sinLluvia: true,
      cieloDespejado: true,
    }),
    actividad("Hacer un fogón", "aire", { lugar: "aire_libre", franjas: ["noche"], sinLluvia: true }),
    actividad("Juntar bichos o investigar el patio", "aire", { lugar: "aire_libre", franjas: DE_DIA, sinLluvia: true }),
    actividad("Jugar con los Legos", "interior"),
    actividad("Jugar con Hot Wheels", "interior"),
    actividad("Inventar juegos", "interior"),
    actividad("Aprender canciones nuevas en la guitarra o el piano", "creativas"),
    actividad("Pintar", "creativas", { franjas: DE_DIA }),
    actividad("Escribir", "creativas"),
    actividad("Leer", "creativas"),
    actividad("Escuchar música", "creativas"),
    actividad("Artesanías", "creativas", { franjas: DE_DIA }),
    actividad("Hacer pan de palo", "cocinar", {
      lugar: "aire_libre",
      franjas: ["noche"],
      sinLluvia: true,
      dependeDe: "Hacer un fogón",
    }),
    actividad("Cocinar algo rico", "cocinar"),
    actividad("Asadito", "cocinar", { lugar: "aire_libre", franjas: ["manana", "noche"], mejorSinLluvia: true }),
    actividad("Armar una casa del árbol", "proyectos", {
      lugar: "aire_libre",
      franjas: DE_DIA,
      sinLluvia: true,
      esProyecto: true,
    }),
    actividad("Investigar cómo afinar el piano nosotros mismos", "proyectos", { esProyecto: true }),
    actividad("Investigar cómo construir un horno de barro", "proyectos", { esProyecto: true }),
    actividad("Ordenar", "orden"),
  ];
}

export function clima(cambios: Partial<ClimaFranja> = {}): ClimaFranja {
  return {
    llueve: false,
    probLluvia: 5,
    temperatura: 28,
    nubosidad: 10,
    calor: true,
    despejado: true,
    tormenta: false,
    ...cambios,
  };
}

export const LLUVIA: ClimaFranja = clima({ llueve: true, probLluvia: 90, nubosidad: 100, despejado: false, temperatura: 20, calor: false });
export const NUBLADO: ClimaFranja = clima({ nubosidad: 85, despejado: false });
export const FRESCO: ClimaFranja = clima({ temperatura: 18, calor: false });

export function diaLindo(): ClimaDia {
  return { manana: clima(), tarde: clima(), noche: clima({ temperatura: 21, calor: false }) };
}

export function comidasBase(): Comida[] {
  const nombres: Record<string, string[]> = {
    desayuno: ["Tostadas", "Chocolatada", "Yogur", "Panqueques", "Licuado"],
    almuerzo: ["Milanesas", "Fideos", "Tarta", "Empanadas", "Pollo", "Ensalada de arroz"],
    cena: ["Pizza", "Hamburguesas", "Tortilla", "Sopa", "Choripanes", "Revuelto"],
  };
  return Object.entries(nombres).flatMap(([tipo, lista]) =>
    lista.map((nombre) => ({ id: nombre, tipo: tipo as Comida["tipo"], nombre })),
  );
}

export function retosBase(): Reto[] {
  const reto = (nombre: string, cambios: Partial<Reto> = {}): Reto => ({
    id: nombre,
    nombre,
    parametro: null,
    sinLluvia: false,
    ...cambios,
  });
  return [
    reto("No estar con el celular"),
    reto("No tener cara de culo"),
    reto("No interrumpir cuando la gente habla"),
    reto("Salir a andar en bici", { sinLluvia: true }),
    reto("Caminar {X} pasos", { parametro: 8000 }),
    reto("Estar todo el día en patas"),
    reto("Cocinar algo rico"),
    reto("Rezar el rosario"),
    reto("Contar un chiste"),
  ];
}
