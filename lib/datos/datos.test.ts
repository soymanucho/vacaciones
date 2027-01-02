import { describe, expect, it } from "vitest";
import { HORARIOS_POR_DEFECTO } from "@/lib/fecha";
import { UMBRALES_POR_DEFECTO } from "@/lib/motor/clima";
import { etiquetas } from "@/lib/texto";
import { interpretarUbicacion } from "./geocodigo";
import { climaDelDia, interpretarOpenMeteo, urlDelPronostico } from "./pronostico";
import { interpretarPlan, interpretarTablero } from "./tablero";

function respuestaDeOpenMeteo(lluviaALaTarde: boolean) {
  const hourly = {
    time: [] as string[],
    temperature_2m: [] as number[],
    precipitation_probability: [] as (number | null)[],
    cloud_cover: [] as number[],
    weather_code: [] as number[],
  };
  for (const fecha of ["2027-01-05", "2027-01-06"]) {
    for (let h = 0; h < 24; h++) {
      const llueve = lluviaALaTarde && fecha === "2027-01-05" && h >= 13 && h < 20;
      hourly.time.push(`${fecha}T${String(h).padStart(2, "0")}:00`);
      hourly.temperature_2m.push(h < 7 ? 18.4 : 28.6);
      hourly.precipitation_probability.push(llueve ? 80 : 10);
      hourly.cloud_cover.push(llueve ? 100 : 10);
      hourly.weather_code.push(llueve ? 95 : 1);
    }
  }
  return { latitude: -34.9, longitude: -58, hourly };
}

describe("pronóstico", () => {
  it("pide el pronóstico con la ubicación redondeada y la zona de la familia", () => {
    const url = new URL(urlDelPronostico(-34.8712, -58.0489, "America/Argentina/Buenos_Aires"));
    expect(url.searchParams.get("latitude")).toBe("-34.9");
    expect(url.searchParams.get("longitude")).toBe("-58.0");
    expect(url.searchParams.get("timezone")).toBe("America/Argentina/Buenos_Aires");
    expect(url.searchParams.get("hourly")).toContain("precipitation_probability");
  });

  it("arma el clima por franja de un día", () => {
    const horas = interpretarOpenMeteo(respuestaDeOpenMeteo(true));
    const clima = climaDelDia(horas, "2027-01-05", HORARIOS_POR_DEFECTO, UMBRALES_POR_DEFECTO)!;
    expect(clima.maxima).toBe(29);
    expect(clima.minima).toBe(18);
    expect(clima.franjas.manana?.llueve).toBe(false);
    expect(clima.franjas.tarde?.llueve).toBe(true);
    expect(clima.franjas.tarde?.tormenta).toBe(true);
    expect(clima.franjas.noche?.despejado).toBe(true);
  });

  it("devuelve null si no hay datos para ese día o la respuesta no sirve", () => {
    const horas = interpretarOpenMeteo(respuestaDeOpenMeteo(false));
    expect(climaDelDia(horas, "2027-02-01", HORARIOS_POR_DEFECTO, UMBRALES_POR_DEFECTO)).toBeNull();
    expect(climaDelDia(null, "2027-01-05", HORARIOS_POR_DEFECTO, UMBRALES_POR_DEFECTO)).toBeNull();
    expect(interpretarOpenMeteo({ error: true, reason: "x" })).toBeNull();
    expect(interpretarOpenMeteo(null)).toBeNull();
    expect(interpretarOpenMeteo({ hourly: { time: [] } })).toBeNull();
  });

  it("ubica una localidad con un par de decimales, o nada", () => {
    expect(interpretarUbicacion({ results: [{ latitude: -34.87123, longitude: -58.04567 }] })).toEqual({
      latitud: -34.87,
      longitud: -58.05,
    });
    expect(interpretarUbicacion({})).toBeNull();
    expect(interpretarUbicacion({ results: [{ latitude: "x" }] })).toBeNull();
  });
});

describe("lectura del tablero", () => {
  const crudo = {
    familia: { id: "f1", nombre: "Familia", localidad: null, latitud: -34.9, longitud: -58, zona_horaria: "America/Argentina/Buenos_Aires", secciones: { retos: false } },
    configuracion: { hora_manana: 8, hora_tarde: 13, hora_noche: 21, hora_fin: 24, umbral_lluvia: 60, retos_por_dia: 1, dias_sin_repetir: 4 },
    integrantes: [{ id: "i1", nombre: "Ana" }],
    actividades: [{ id: "a1", nombre: "Pileta", categoria_id: "c1", lugar: "aire_libre", franjas: ["tarde", "manana", "otra"], sin_lluvia: true, con_calor: true, depende_de: null, estado_proyecto: "raro" }],
    comidas: [{ id: "m1", tipo: "cena", nombre: "Pizza", ingredientes: "Harina\n\n Queso \n" }],
    retos: [{ id: "r1", nombre: "Caminar {X} pasos", parametro: 8000, sin_lluvia: false }],
    tareas: [{ id: "t1", nombre: "Barrefondo", recurrencia: "cada_n_dias", intervalo_dias: 10, franjas: [], responsable_id: null, orden: 3 }],
    tareas_hechas: [{ tarea_id: "t1", fecha: "2027-01-01", ocasion: "dia", integrante_id: "i1" }],
    retos_marcados: [{ reto_id: "r1", integrante_id: "i1" }],
    planes: [
      {
        id: "p1", fecha: "2027-01-05", estado: "firme", clima: null,
        items: [
          { id: "x1", tipo: "actividad", lugar_en_plan: "tarde", original: { id: "a1", nombre: "Pileta" }, alternativa: null, elegida: "alternativa", cambio_usado: false, cambiado_por_clima: true },
          { id: "x2", tipo: "rara", lugar_en_plan: "tarde", original: { id: "a1", nombre: "Pileta" } },
          { id: "x3", tipo: "comida", lugar_en_plan: "cena", original: "roto" },
        ],
      },
    ],
  };

  it("pasa los datos de la base a los tipos de la app", () => {
    const t = interpretarTablero(crudo)!;
    expect(t.familia.secciones).toEqual({ evangelio: true, retos: false, comidas: true, tareas: true, visitas: true });
    expect(t.horarios).toEqual({ manana: 8, tarde: 13, noche: 21, fin: 24 });
    expect(t.umbrales).toEqual({ lluvia: 60, nubosidad: 30, calor: 25 });
    expect(t.ajustes).toEqual({ diasSinRepetir: 4, retosPorDia: 1 });
    expect(t.actividades[0]).toMatchObject({ lugar: "aire_libre", franjas: ["manana", "tarde"], sinLluvia: true, conCalor: true, cieloDespejado: false, estadoProyecto: "sin_empezar" });
    expect(t.comidas[0].ingredientes).toEqual(["Harina", "Queso"]);
    expect(t.tareas[0]).toMatchObject({ recurrencia: "cada_n_dias", intervaloDias: 10 });
    expect(t.tareasHechas).toEqual([{ tareaId: "t1", fecha: "2027-01-01", ocasion: "dia", integranteId: "i1" }]);
    expect(t.retosMarcados).toEqual([{ retoId: "r1", integranteId: "i1" }]);
  });

  it("lee los lugares y las visitas, y sin datos quedan vacíos", () => {
    const sin = interpretarTablero(crudo)!;
    expect(sin.maxVisitasSemana).toBe(2);
    expect(sin.lugares).toEqual([]);
    expect(sin.visitas).toEqual([]);

    const t = interpretarTablero({
      ...crudo,
      configuracion: { ...crudo.configuracion, max_visitas_semana: 1 },
      lugares: [{ id: "l1", nombre: "Primos", tipo: "primos", localidad: "Villa Ejemplo", tipos_visita: ["ir", "volar", "invitar"] }],
      visitas: [
        { id: "v1", lugar_id: "l1", lugar: "Primos", fecha: "2027-01-06", franja: "noche", tipo: "ir_dormir", estado: "confirmada", motivo: null },
        { id: "v2", lugar_id: "l1", lugar: "Primos", fecha: "2027-01-07", franja: "rara", tipo: "raro", estado: "raro" },
        { id: "v3", fecha: "2027-01-08" },
      ],
    })!;
    expect(t.maxVisitasSemana).toBe(1);
    expect(t.lugares).toEqual([{ id: "l1", nombre: "Primos", localidad: "Villa Ejemplo", tiposVisita: ["invitar", "ir"] }]);
    expect(t.visitas).toHaveLength(2);
    expect(t.visitas[0]).toEqual({ id: "v1", lugarId: "l1", lugar: "Primos", fecha: "2027-01-06", franja: "noche", tipo: "ir_dormir", estado: "confirmada", motivo: null });
    expect(t.visitas[1]).toMatchObject({ franja: "tarde", tipo: "invitar", estado: "sugerida" });
  });

  it("descarta las sugerencias mal formadas y no confía en una elección sin alternativa", () => {
    const plan = interpretarTablero(crudo)!.planes[0];
    expect(plan.items.map((i) => i.id)).toEqual(["x1"]);
    expect(plan.items[0]).toMatchObject({ elegida: "original", cambiadoPorClima: true, cambioUsado: false });
    expect(interpretarPlan({ fecha: "2027-01-05" })).toBeNull();
  });

  it("sin familia devuelve null", () => {
    expect(interpretarTablero({ familia: null, planes: [] })).toBeNull();
    expect(interpretarTablero(null)).toBeNull();
  });
});

describe("etiquetas de los integrantes", () => {
  it("usa la inicial, o más letras si hay dos con la misma", () => {
    const e = etiquetas([
      { id: "1", nombre: "Ana" },
      { id: "2", nombre: "Beto" },
      { id: "3", nombre: "bruno" },
    ]);
    expect([e.get("1"), e.get("2"), e.get("3")]).toEqual(["A", "Be", "Br"]);
  });
});

describe("Evangelio del día", () => {
  const lectura =
    "En aquel tiempo, Jes&uacute;s dijo a sus disc&iacute;pulos: <br />&laquo;Vengan a m&iacute; todos los que est&aacute;n cansados y agobiados, y yo los aliviar&eacute;.<br />" +
    "Carguen con mi yugo y aprendan de m&iacute;, que soy manso y humilde de coraz&oacute;n.&raquo;<br /><br />" +
    'Extra&iacute;do de la Biblia: Libro del Pueblo de Dios. <br /><br />Para recibir cada ma&ntilde;ana el Evangelio por correo electr&oacute;nico, reg&iacute;strese: <a href="http://evangeliodeldia.org" target="_blank">evangeliodeldia.org</a>';

  it("pide el Evangelio en español para la fecha, sin guiones", async () => {
    const { urlDelFeed } = await import("./evangelio");
    const url = new URL(urlDelFeed("2027-01-05", "reading"));
    expect(url.pathname).toBe("/v2/reader.php");
    expect(Object.fromEntries(url.searchParams)).toEqual({ date: "20270105", type: "reading", lang: "SP", content: "GSP" });
    expect(new URL(urlDelFeed("2027-01-05", "liturgic_t")).searchParams.has("content")).toBe(false);
  });

  it("separa el texto de la mención de origen y no deja pasar HTML", async () => {
    const { interpretarLectura } = await import("./evangelio");
    const r = interpretarLectura(lectura + "<script>alert(1)</script><img src=x onerror=alert(1)>")!;
    expect(r.parrafos).toHaveLength(3);
    expect(r.parrafos[0]).toBe("En aquel tiempo, Jesús dijo a sus discípulos:");
    expect(r.parrafos[2]).toBe("Carguen con mi yugo y aprendan de mí, que soy manso y humilde de corazón.»");
    expect(r.notas).toEqual([
      "Extraído de la Biblia: Libro del Pueblo de Dios.",
      "Para recibir cada mañana el Evangelio por correo electrónico, regístrese: evangeliodeldia.org",
    ]);
    expect(JSON.stringify(r)).not.toMatch(/<|alert/);
  });

  it("una respuesta vacía o de error no cuenta como lectura", async () => {
    const { interpretarLectura, interpretarRenglon } = await import("./evangelio");
    expect(interpretarLectura("")).toBeNull();
    expect(interpretarLectura("Must be less than 30 days from today<br /><br />")).toBeNull();
    expect(interpretarRenglon("Must be less than 30 days from today")).toBeNull();
    expect(interpretarRenglon("Evangelio seg&uacute;n San Lucas 2,36-40.<br /><br />")).toBe("Evangelio según San Lucas 2,36-40.");
    expect(interpretarRenglon("")).toBeNull();
  });
});

describe("pantallas de la casa", () => {
  it("arma el enlace y valida la clave", async () => {
    const { claveValida, correoDePantalla, enlaceDePantalla, interpretarPantallas } = await import("./pantallas");
    const id = "0F0E0D0C-0000-4000-8000-000000000001";
    expect(correoDePantalla(id)).toBe("pantalla-0f0e0d0c-0000-4000-8000-000000000001@example.com");
    const enlace = new URL(enlaceDePantalla("https://app.example/", id, "abc-DEF_123abc-DEF_123abc"));
    expect(enlace.origin + enlace.pathname).toBe("https://app.example/pantalla");
    expect(enlace.searchParams.get("p")).toBe(id);
    expect(enlace.searchParams.get("c")).toBe("abc-DEF_123abc-DEF_123abc");
    expect(claveValida("abc-DEF_123abc-DEF_123abc")).toBe(true);
    expect(claveValida("corta")).toBe(false);
    expect(claveValida("con espacios y signos raros !!!!!!!")).toBe(false);
    expect(interpretarPantallas([{ id: "p1", nombre: "", creada_en: "2027-01-06T12:00:00+00:00" }, { nombre: "sin id" }, null])).toEqual([
      { id: "p1", nombre: "Pantalla de la casa", creadaEn: "2027-01-06" },
    ]);
    expect(interpretarPantallas(null)).toEqual([]);
  });
});
