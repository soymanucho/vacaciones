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
