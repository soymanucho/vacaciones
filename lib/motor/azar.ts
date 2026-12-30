// Azar inyectable: en producción es Math.random; en las pruebas, una secuencia repetible.

export type Azar = () => number;

/** Generador repetible (mulberry32) para las pruebas. */
export function azarConSemilla(semilla: number): Azar {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function elegirUno<T>(lista: T[], azar: Azar): T | null {
  if (lista.length === 0) return null;
  return lista[Math.min(lista.length - 1, Math.floor(azar() * lista.length))];
}

/** Elige uno con probabilidad proporcional a su peso. */
export function elegirConPeso<T>(lista: T[], peso: (x: T) => number, azar: Azar): T | null {
  const pesos = lista.map((x) => Math.max(0, peso(x)));
  const total = pesos.reduce((a, b) => a + b, 0);
  if (lista.length === 0 || total <= 0) return elegirUno(lista, azar);
  let punto = azar() * total;
  for (let i = 0; i < lista.length; i++) {
    punto -= pesos[i];
    if (punto < 0) return lista[i];
  }
  return lista[lista.length - 1];
}
