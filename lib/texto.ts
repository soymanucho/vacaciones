// Textos cortos para la pantalla.

/**
 * Etiqueta corta de cada integrante para los botones de marcar: la inicial, o las primeras
 * letras que hagan falta para distinguirlo de otro con la misma inicial.
 */
export function etiquetas(integrantes: { id: string; nombre: string }[]): Map<string, string> {
  const resultado = new Map<string, string>();
  const nombres = integrantes.map((i) => i.nombre.trim());
  integrantes.forEach((integrante, i) => {
    const nombre = nombres[i];
    let largo = 1;
    const choca = (n: number) =>
      nombres.some((otro, j) => j !== i && otro.slice(0, n).toLowerCase() === nombre.slice(0, n).toLowerCase());
    while (largo < 3 && largo < nombre.length && choca(largo)) largo++;
    const corta = nombre.slice(0, largo);
    resultado.set(integrante.id, corta.charAt(0).toUpperCase() + corta.slice(1).toLowerCase());
  });
  return resultado;
}
