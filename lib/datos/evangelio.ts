// Evangelio del día, del feed de Evangelizo (https://evangelizo.org). Se pide desde el servidor
// y queda guardado en la caché de datos de la app: una entrada por fecha, compartida entre
// todas las familias. Si la fuente falla, la pantalla ofrece un enlace a una página externa.

const HORAS_DE_CACHE = 6;
const IDIOMA = "SP";

export const PAGINA_EXTERNA = "https://evangeliodeldia.org/";

export type Evangelio = {
  /** "Evangelio según San Lucas 2,36-40." */
  cita: string | null;
  /** El día litúrgico, si la fuente lo informa. */
  liturgia: string | null;
  parrafos: string[];
  /** La mención de origen que manda la propia fuente, para mostrarla tal cual. */
  notas: string[];
};

function direccionBase(): string {
  return (process.env.EVANGELIZO_URL ?? "https://feed.evangelizo.org").replace(/\/$/, "");
}

export function urlDelFeed(fecha: string, tipo: "reading" | "reading_lt" | "liturgic_t"): string {
  const parametros = new URLSearchParams({ date: fecha.replace(/-/g, ""), type: tipo, lang: IDIOMA });
  if (tipo !== "liturgic_t") parametros.set("content", "GSP");
  return `${direccionBase()}/v2/reader.php?${parametros.toString()}`;
}

const ENTIDADES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»", ndash: "–", mdash: "—",
  hellip: "…", iexcl: "¡", iquest: "¿", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú",
  ntilde: "ñ", uuml: "ü", Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ",
  Uuml: "Ü", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’",
};

/**
 * Pasa el fragmento de HTML que manda el feed a renglones de texto plano: los saltos de línea
 * del feed se respetan y cualquier otra etiqueta se descarta (nunca se muestra HTML ajeno).
 */
export function aTextoPlano(html: string): string {
  return html
    .replace(/\r/g, "")
    .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/\n/g, " ")
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\s*\/\s*(p|div)\s*>/gi, "\n\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-zA-Z]+);/g, (todo: string, nombre: string) => ENTIDADES[nombre] ?? todo)
    .split("\n")
    .map((renglon) => renglon.replace(/[ \t\u00a0]+/g, " ").trim())
    .join("\n")
    .trim();
}

const ES_NOTA = /extra[ií]do|reg[ií]strese|evangeliodeldia|evangelizo|copyright|©|derechos reservados/i;
const ES_ERROR = /must be less than|invalid|error|not found|no disponible/i;

/** Separa el texto del Evangelio de la mención de origen que el feed agrega al final. */
export function interpretarLectura(html: string): Pick<Evangelio, "parrafos" | "notas"> | null {
  const bloques = aTextoPlano(html)
    .split(/\n{2,}/)
    .map((bloque) => bloque.trim())
    .filter((bloque) => bloque !== "");
  const parrafos: string[] = [];
  const notas: string[] = [];
  for (const bloque of bloques) {
    if (ES_NOTA.test(bloque) && bloque.length < 400) notas.push(bloque.replace(/\n/g, " "));
    else parrafos.push(...bloque.split("\n").filter((renglon) => renglon !== ""));
  }
  const largo = parrafos.join(" ").length;
  // Una respuesta muy corta no es una lectura: es un aviso de error de la fuente.
  if (largo < 60 || (largo < 200 && ES_ERROR.test(parrafos.join(" ")))) return null;
  return { parrafos, notas };
}

/** Un dato corto del feed (la cita o el día litúrgico), o null si no sirve. */
export function interpretarRenglon(html: string): string | null {
  const texto = aTextoPlano(html)
    .split(/\n{2,}/)[0]
    ?.replace(/\n/g, " ")
    .trim();
  if (!texto || texto.length > 200 || ES_ERROR.test(texto) || ES_NOTA.test(texto)) return null;
  return texto;
}

async function pedir(url: string): Promise<string | null> {
  try {
    const respuesta = await fetch(url, {
      next: { revalidate: HORAS_DE_CACHE * 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!respuesta.ok) return null;
    const bytes = await respuesta.arrayBuffer();
    const declarado = /charset=([\w-]+)/i.exec(respuesta.headers.get("content-type") ?? "")?.[1];
    try {
      const texto = new TextDecoder(declarado ?? "utf-8").decode(bytes);
      // Si no declara la codificación y no es UTF-8 válido, es la de Europa occidental.
      return !declarado && texto.includes("\ufffd") ? new TextDecoder("windows-1252").decode(bytes) : texto;
    } catch {
      return new TextDecoder("utf-8").decode(bytes);
    }
  } catch {
    return null;
  }
}

/** El Evangelio de una fecha "AAAA-MM-DD". Devuelve null si la fuente no responde o no sirve. */
export async function traerEvangelio(fecha: string): Promise<Evangelio | null> {
  const [lectura, cita, liturgia] = await Promise.all([
    pedir(urlDelFeed(fecha, "reading")),
    pedir(urlDelFeed(fecha, "reading_lt")),
    pedir(urlDelFeed(fecha, "liturgic_t")),
  ]);
  const texto = lectura ? interpretarLectura(lectura) : null;
  if (!texto) return null;
  return {
    cita: cita ? interpretarRenglon(cita) : null,
    liturgia: liturgia ? interpretarRenglon(liturgia) : null,
    ...texto,
  };
}
