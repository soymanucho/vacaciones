import { describe, expect, it } from "vitest";
import { azarConSemilla } from "./azar";
import { LLUVIA, catalogoBase, comidasBase, diaLindo, retosBase } from "./catalogo-de-prueba";
import {
  alternativaPara,
  generarItems,
  opcionElegida,
  otraOpcion,
  reemplazosPorClima,
  usosDeActividades,
  type ItemNuevo,
  type ItemPlan,
  type Plan,
} from "./plan";
import type { ClimaDia } from "./tipos";

const catalogo = { actividades: catalogoBase(), comidas: comidasBase(), retos: retosBase() };
const ajustes = { diasSinRepetir: 3, retosPorDia: 2 };

function planDe(fecha: string, nuevos: ItemNuevo[], clima: ClimaDia = diaLindo()): Plan {
  return {
    id: `plan-${fecha}`,
    fecha,
    estado: "firme",
    clima: { franjas: clima, maxima: 30, minima: 19 },
    items: nuevos.map((n, i) => ({
      id: `${fecha}-${i}`,
      tipo: n.tipo,
      lugarEnPlan: n.lugar_en_plan,
      original: n.original,
      alternativa: null,
      elegida: "original",
      cambioUsado: false,
      cambiadoPorClima: false,
    })),
  };
}

function generar(fecha: string, planes: Plan[], semilla: number, clima: ClimaDia = diaLindo()): Plan {
  const items = generarItems({ fecha, catalogo, ajustes, clima, planes, franjasOcupadas: [], azar: azarConSemilla(semilla) });
  return planDe(fecha, items, clima);
}

describe("armado del plan de un día", () => {
  it("trae una actividad por franja, las tres comidas y los retos pedidos", () => {
    for (let semilla = 1; semilla <= 30; semilla++) {
      const plan = generar("2027-01-05", [], semilla);
      const lugares = (tipo: string) => plan.items.filter((i) => i.tipo === tipo).map((i) => i.lugarEnPlan);
      expect(lugares("actividad")).toEqual(["manana", "tarde", "noche"]);
      expect(lugares("comida")).toEqual(["desayuno", "almuerzo", "cena"]);
      expect(lugares("reto")).toEqual(["reto1", "reto2"]);
    }
  });

  it("no repite comidas ni retos del día anterior, ni actividades de los últimos días", () => {
    for (let semilla = 1; semilla <= 30; semilla++) {
      const ayer = generar("2027-01-04", [], semilla);
      const hoy = generar("2027-01-05", [ayer], semilla + 100);
      const ids = (plan: Plan, tipo: string) => plan.items.filter((i) => i.tipo === tipo).map((i) => i.original.id);
      for (const tipo of ["comida", "reto", "actividad"]) {
        expect(ids(hoy, tipo).filter((id) => ids(ayer, tipo).includes(id))).toEqual([]);
      }
    }
  });

  it("cuenta como usada la opción elegida, con su acompañante", () => {
    const plan = planDe("2027-01-04", [
      { tipo: "actividad", lugar_en_plan: "noche", original: { id: "Leer", nombre: "Leer" } },
    ]);
    plan.items[0].alternativa = {
      id: "Hacer un fogón",
      nombre: "Hacer un fogón",
      extra: { id: "Hacer pan de palo", nombre: "Hacer pan de palo" },
    };
    plan.items[0].elegida = "alternativa";
    plan.items[0].cambioUsado = true;
    expect(usosDeActividades([plan], "2027-01-05").map((u) => u.actividadId)).toEqual([
      "Hacer un fogón",
      "Hacer pan de palo",
    ]);
    expect(usosDeActividades([plan], "2027-01-04")).toEqual([]);
  });

  it("no propone empezar dos proyectos distintos en días seguidos", () => {
    for (let semilla = 1; semilla <= 60; semilla++) {
      const ayer = generar("2027-01-04", [], semilla);
      const hoy = generar("2027-01-05", [ayer], semilla + 500);
      const proyectos = (plan: Plan) =>
        plan.items.filter((i) => catalogo.actividades.find((a) => a.id === i.original.id)?.esProyecto);
      if (proyectos(ayer).length > 0) expect(proyectos(hoy)).toEqual([]);
    }
  });
});

describe("cambio aleatorio", () => {
  it("da una alternativa distinta de todo lo del día, para cada tipo de sugerencia", () => {
    for (let semilla = 1; semilla <= 30; semilla++) {
      const plan = generar("2027-01-05", [], semilla);
      for (const item of plan.items) {
        const alternativa = alternativaPara(item, plan, { catalogo, ajustes, planes: [plan], azar: azarConSemilla(semilla) });
        expect(alternativa).not.toBeNull();
        const delDia = plan.items.filter((i) => i.tipo === item.tipo).map((i) => i.original.id);
        expect(delDia).not.toContain(alternativa!.id);
      }
    }
  });

  it("la alternativa de una comida es del mismo tipo de comida", () => {
    const plan = generar("2027-01-05", [], 7);
    const cena = plan.items.find((i) => i.lugarEnPlan === "cena")!;
    for (let semilla = 1; semilla <= 20; semilla++) {
      const alternativa = alternativaPara(cena, plan, { catalogo, ajustes, planes: [plan], azar: azarConSemilla(semilla) })!;
      expect(catalogo.comidas.find((c) => c.id === alternativa.id)?.tipo).toBe("cena");
    }
  });

  it("con lluvia, la alternativa de una actividad no es al aire libre", () => {
    const lluvia: ClimaDia = { manana: LLUVIA, tarde: LLUVIA, noche: LLUVIA };
    const plan = generar("2027-01-05", [], 3, lluvia);
    const tarde = plan.items.find((i) => i.tipo === "actividad" && i.lugarEnPlan === "tarde")!;
    for (let semilla = 1; semilla <= 20; semilla++) {
      const alternativa = alternativaPara(tarde, plan, { catalogo, ajustes, planes: [plan], azar: azarConSemilla(semilla) })!;
      expect(catalogo.actividades.find((a) => a.id === alternativa.id)?.sinLluvia).toBe(false);
    }
  });

  it("elegida y la otra opción", () => {
    const item: ItemPlan = {
      id: "x",
      tipo: "comida",
      lugarEnPlan: "cena",
      original: { id: "a", nombre: "A" },
      alternativa: null,
      elegida: "original",
      cambioUsado: false,
      cambiadoPorClima: false,
    };
    expect(opcionElegida(item).id).toBe("a");
    expect(otraOpcion(item)).toBeNull();
    const cambiado: ItemPlan = { ...item, alternativa: { id: "b", nombre: "B" }, elegida: "alternativa", cambioUsado: true };
    expect(opcionElegida(cambiado).id).toBe("b");
    expect(otraOpcion(cambiado)?.id).toBe("a");
  });
});

describe("cambio del pronóstico", () => {
  const conFutbol = () =>
    planDe("2027-01-05", [
      { tipo: "actividad", lugar_en_plan: "manana", original: { id: "Leer", nombre: "Leer" } },
      { tipo: "actividad", lugar_en_plan: "tarde", original: { id: "Fútbol", nombre: "Fútbol" } },
      { tipo: "actividad", lugar_en_plan: "noche", original: { id: "Hacer un fogón", nombre: "Hacer un fogón" } },
    ]);
  const lluviaALaTarde: ClimaDia = { ...diaLindo(), tarde: LLUVIA };
  const entrada = (plan: Plan, semilla = 1) => ({ catalogo, ajustes, planes: [plan], azar: azarConSemilla(semilla) });

  it("reemplaza solo lo que dejó de ser posible, por algo que sí se puede", () => {
    for (let semilla = 1; semilla <= 30; semilla++) {
      const plan = conFutbol();
      const reemplazos = reemplazosPorClima(plan, lluviaALaTarde, [], entrada(plan, semilla));
      expect(reemplazos.map((r) => r.itemId)).toEqual([plan.items[1].id]);
      const nueva = catalogo.actividades.find((a) => a.id === reemplazos[0].nueva.id)!;
      expect(nueva.sinLluvia).toBe(false);
      expect(nueva.franjas).toContain("tarde");
      expect(["Leer", "Fútbol", "Hacer un fogón"]).not.toContain(nueva.id);
    }
  });

  it("no toca lo que la familia ya cambió ni las franjas que ya pasaron", () => {
    const cambiado = conFutbol();
    cambiado.items[1].cambioUsado = true;
    cambiado.items[1].alternativa = { id: "Pileta", nombre: "Pileta" };
    expect(reemplazosPorClima(cambiado, lluviaALaTarde, [], entrada(cambiado))).toEqual([]);

    const pasado = conFutbol();
    expect(reemplazosPorClima(pasado, lluviaALaTarde, ["manana", "tarde"], entrada(pasado))).toEqual([]);
  });

  it("si el pronóstico no cambia nada, no reemplaza nada", () => {
    const plan = conFutbol();
    expect(reemplazosPorClima(plan, diaLindo(), [], entrada(plan))).toEqual([]);
    expect(reemplazosPorClima(plan, { manana: null, tarde: null, noche: null }, [], entrada(plan))).toEqual([]);
  });
});
