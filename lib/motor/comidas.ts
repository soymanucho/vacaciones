import { elegirUno, type Azar } from "./azar";
import type { Comida, Opcion, Reto, TipoComida } from "./tipos";

/**
 * Elige una comida de un tipo. `prohibidas` nunca salen (lo ya planeado para el día);
 * `evitar` son las de los días pegados, que solo se usan si no queda otra.
 */
export function sugerirComida(
  tipo: TipoComida,
  comidas: Comida[],
  evitar: Set<string>,
  azar: Azar,
  prohibidas: Set<string> = new Set(),
): Opcion | null {
  const delTipo = comidas.filter((c) => c.tipo === tipo && !prohibidas.has(c.id));
  const sinRepetir = delTipo.filter((c) => !evitar.has(c.id));
  const elegida = elegirUno(sinRepetir.length > 0 ? sinRepetir : delTipo, azar);
  return elegida ? { id: elegida.id, nombre: elegida.nombre } : null;
}

/** "Caminar {X} pasos" con parámetro 8000 queda "Caminar 8.000 pasos". */
export function nombreDeReto(reto: Pick<Reto, "nombre" | "parametro">): string {
  if (!reto.nombre.includes("{X}")) return reto.nombre;
  const valor = reto.parametro === null ? "" : reto.parametro.toLocaleString("es-AR");
  return reto.nombre.replace("{X}", valor).replace(/\s+/g, " ").trim();
}

/**
 * Sortea los retos del día. Los que dependen del clima no salen si llueve; los de ayer
 * (`evitar`) solo se repiten si no queda otro. `prohibidos` nunca salen.
 */
export function sugerirRetos(
  cantidad: number,
  retos: Reto[],
  evitar: Set<string>,
  llueve: boolean,
  azar: Azar,
  prohibidos: Set<string> = new Set(),
): Opcion[] {
  const posibles = retos.filter((r) => !prohibidos.has(r.id) && !(r.sinLluvia && llueve));
  const frescos = posibles.filter((r) => !evitar.has(r.id));
  const repetidos = posibles.filter((r) => evitar.has(r.id));
  const elegidos: Opcion[] = [];
  for (const grupo of [frescos, repetidos]) {
    const restantes = [...grupo];
    while (elegidos.length < cantidad && restantes.length > 0) {
      const r = elegirUno(restantes, azar)!;
      restantes.splice(restantes.indexOf(r), 1);
      elegidos.push({ id: r.id, nombre: nombreDeReto(r) });
    }
  }
  return elegidos;
}
