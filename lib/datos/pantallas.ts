// Pantallas de la casa: entran con un enlace, sin que nadie escriba un correo ni una clave.
// Sirve para una tablet, un monitor o una pantalla inteligente a la que se le manda la página.

export type Pantalla = { id: string; nombre: string; creadaEn: string | null };

const CLAVE = /^[A-Za-z0-9_-]{20,100}$/;

/** El correo interno de la cuenta de una pantalla (no es un correo real). */
export function correoDePantalla(id: string): string {
  return `pantalla-${id.toLowerCase()}@example.com`;
}

export function claveValida(valor: string): boolean {
  return CLAVE.test(valor);
}

/** El enlace que se abre en la pantalla. Lleva la clave: quien lo tiene, entra. */
export function enlaceDePantalla(base: string, id: string, clave: string): string {
  const parametros = new URLSearchParams({ p: id, c: clave });
  return `${base.replace(/\/$/, "")}/pantalla?${parametros.toString()}`;
}

export function interpretarPantallas(valor: unknown): Pantalla[] {
  if (!Array.isArray(valor)) return [];
  const pantallas: Pantalla[] = [];
  for (const x of valor) {
    if (typeof x !== "object" || x === null) continue;
    const p = x as Record<string, unknown>;
    if (typeof p.id !== "string") continue;
    pantallas.push({
      id: p.id,
      nombre: typeof p.nombre === "string" && p.nombre !== "" ? p.nombre : "Pantalla de la casa",
      creadaEn: typeof p.creada_en === "string" ? p.creada_en.slice(0, 10) : null,
    });
  }
  return pantallas;
}
