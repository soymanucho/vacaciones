import { describe, expect, it } from "vitest";
import { FRANJAS, sumarDias, type Franja } from "@/lib/fecha";
import { alternativaDeActividad, siguePosible, sugerirActividades, type EntradaDelDia } from "./actividades";
import { azarConSemilla } from "./azar";
import { FRESCO, LLUVIA, NUBLADO, catalogoBase, clima, diaLindo } from "./catalogo-de-prueba";
import type { Actividad, Opcion, UsoDeActividad } from "./tipos";

const SEMILLAS = Array.from({ length: 300 }, (_, i) => i + 1);

function entrada(cambios: Partial<EntradaDelDia> = {}, semilla = 1): EntradaDelDia {
  return {
    fecha: "2027-01-10",
    actividades: catalogoBase(),
    clima: diaLindo(),
    franjasOcupadas: [],
    usos: [],
    diasSinRepetir: 3,
    azar: azarConSemilla(semilla),
    ...cambios,
  };
}

function porNombre(actividades: Actividad[]) {
  return new Map(actividades.map((a) => [a.id, a]));
}

describe("sugerencias de actividades", () => {
  it("propone una actividad para cada franja libre", () => {
    for (const semilla of SEMILLAS) {
      const plan = sugerirActividades(entrada({}, semilla));
      for (const f of FRANJAS) expect(plan[f]).not.toBeNull();
    }
  });

  it("con lluvia en una franja, esa franja solo sugiere actividades de interior", () => {
    const catalogo = porNombre(catalogoBase());
    for (const semilla of SEMILLAS) {
      const plan = sugerirActividades(entrada({ clima: { ...diaLindo(), tarde: LLUVIA } }, semilla));
      expect(catalogo.get(plan.tarde!.id)!.lugar).toBe("interior");
    }
  });

  it("con lluvia todo el día no sale nada al aire libre ni fuera de casa", () => {
    const catalogo = porNombre(catalogoBase());
    for (const semilla of SEMILLAS) {
      const plan = sugerirActividades(entrada({ clima: { manana: LLUVIA, tarde: LLUVIA, noche: LLUVIA } }, semilla));
      for (const f of FRANJAS) expect(catalogo.get(plan[f]!.id)!.lugar).toBe("interior");
    }
  });

  it("mirar las estrellas y el fogón solo salen de noche", () => {
    let estrellas = 0;
    let fogones = 0;
    for (const semilla of SEMILLAS) {
      const plan = sugerirActividades(entrada({}, semilla));
      for (const f of ["manana", "tarde"] as Franja[]) {
        expect(plan[f]!.id).not.toBe("Mirar las estrellas");
        expect(plan[f]!.id).not.toBe("Hacer un fogón");
      }
      if (plan.noche!.id === "Mirar las estrellas") estrellas++;
      if (plan.noche!.id === "Hacer un fogón") fogones++;
    }
    expect(estrellas).toBeGreaterThan(0);
    expect(fogones).toBeGreaterThan(0);
  });

  it("mirar las estrellas no sale con la noche nublada", () => {
    for (const semilla of SEMILLAS) {
      const plan = sugerirActividades(entrada({ clima: { ...diaLindo(), noche: NUBLADO } }, semilla));
      expect(plan.noche!.id).not.toBe("Mirar las estrellas");
    }
  });

  it("la pileta solo sale si hace calor", () => {
    let conCalor = 0;
    for (const semilla of SEMILLAS) {
      const fresco = sugerirActividades(entrada({ clima: { manana: FRESCO, tarde: FRESCO, noche: FRESCO } }, semilla));
      for (const f of FRANJAS) expect(fresco[f]!.id).not.toBe("Pileta");
      const lindo = sugerirActividades(entrada({}, semilla));
      if (FRANJAS.some((f) => lindo[f]!.id === "Pileta")) conCalor++;
    }
    expect(conCalor).toBeGreaterThan(0);
  });

  it("el pan de palo solo sale acompañando al fogón", () => {
    let conPan = 0;
    for (const semilla of SEMILLAS) {
      const plan = sugerirActividades(entrada({}, semilla));
      for (const f of FRANJAS) {
        const opcion = plan[f]!;
        expect(opcion.id).not.toBe("Hacer pan de palo");
        if (opcion.extra) {
          expect(opcion.extra.id).toBe("Hacer pan de palo");
          expect(opcion.id).toBe("Hacer un fogón");
          expect(f).toBe("noche");
          conPan++;
        }
      }
    }
    expect(conPan).toBeGreaterThan(0);
  });

  it("no repite una actividad en menos de 3 días", () => {
    for (const semilla of SEMILLAS.slice(0, 40)) {
      const azar = azarConSemilla(semilla);
      const usos: UsoDeActividad[] = [];
      let fecha = "2027-01-02";
      for (let dia = 0; dia < 14; dia++) {
        const plan = sugerirActividades(entrada({ fecha, usos, azar }));
        for (const f of FRANJAS) {
          const id = plan[f]!.id;
          const repetida = usos.some((u) => u.actividadId === id && u.fecha >= sumarDias(fecha, -2));
          expect(repetida, `${id} repetida el ${fecha}`).toBe(false);
          usos.push({ fecha, actividadId: id });
        }
        fecha = sumarDias(fecha, 1);
      }
    }
  });

  it("nunca pone tres actividades de la misma categoría el mismo día", () => {
    const catalogo = porNombre(catalogoBase());
    for (const semilla of SEMILLAS) {
      const plan = sugerirActividades(entrada({}, semilla));
      const categorias = FRANJAS.map((f) => catalogo.get(plan[f]!.id)!.categoriaId);
      expect(new Set(categorias).size).toBeGreaterThan(1);
    }
  });

  it("si el clima lo permite, al menos una actividad es al aire libre o fuera de casa", () => {
    const catalogo = porNombre(catalogoBase());
    const climas = [diaLindo(), { ...diaLindo(), manana: LLUVIA }, { manana: LLUVIA, tarde: LLUVIA, noche: clima() }];
    for (const c of climas) {
      for (const semilla of SEMILLAS) {
        const plan = sugerirActividades(entrada({ clima: c }, semilla));
        const afuera = FRANJAS.filter((f) => catalogo.get(plan[f]!.id)!.lugar !== "interior");
        expect(afuera.length).toBeGreaterThan(0);
      }
    }
  });

  it("una franja ocupada por un evento o una visita no recibe sugerencia", () => {
    for (const semilla of SEMILLAS.slice(0, 30)) {
      const plan = sugerirActividades(entrada({ franjasOcupadas: ["tarde"] }, semilla));
      expect(plan.tarde).toBeNull();
      expect(plan.manana).not.toBeNull();
      expect(plan.noche).not.toBeNull();
    }
  });

  it("sin pronóstico todavía, igual propone (después se corrige por el clima)", () => {
    const plan = sugerirActividades(entrada({ clima: { manana: null, tarde: null, noche: null } }));
    for (const f of FRANJAS) expect(plan[f]).not.toBeNull();
  });

  it("una categoría y una actividad nuevas entran solas en las sugerencias", () => {
    const actividades = [
      ...catalogoBase(),
      {
        id: "Jugar al truco",
        nombre: "Jugar al truco",
        categoriaId: "una-categoria-nueva",
        lugar: "interior" as const,
        franjas: ["tarde", "noche"] as Franja[],
        sinLluvia: false,
        conCalor: false,
        cieloDespejado: false,
        mejorSinLluvia: false,
        dependeDe: null,
        esProyecto: false,
        estadoProyecto: "sin_empezar" as const,
      },
    ];
    let veces = 0;
    for (const semilla of SEMILLAS) {
      const plan = sugerirActividades(entrada({ actividades }, semilla));
      expect(plan.manana!.id).not.toBe("Jugar al truco");
      if (plan.tarde!.id === "Jugar al truco" || plan.noche!.id === "Jugar al truco") veces++;
    }
    expect(veces).toBeGreaterThan(0);
  });
});

describe("proyectos", () => {
  const conProyectoEnCurso = () =>
    catalogoBase().map((a) =>
      a.id === "Investigar cómo construir un horno de barro" ? { ...a, estadoProyecto: "en_curso" as const } : a,
    );

  it("si hay un proyecto en curso, no propone empezar otro", () => {
    const catalogo = porNombre(conProyectoEnCurso());
    for (const semilla of SEMILLAS) {
      const plan = sugerirActividades(entrada({ actividades: conProyectoEnCurso() }, semilla));
      for (const f of FRANJAS) {
        const a = catalogo.get(plan[f]!.id)!;
        if (a.esProyecto) expect(a.estadoProyecto).toBe("en_curso");
      }
    }
  });

  it("propone seguir el proyecto en curso algunos días de la semana, nunca dos seguidos", () => {
    let total = 0;
    const semillas = SEMILLAS.slice(0, 40);
    for (const semilla of semillas) {
      const azar = azarConSemilla(semilla);
      const usos: UsoDeActividad[] = [];
      let fecha = "2027-01-02";
      let ayer = false;
      for (let dia = 0; dia < 7; dia++) {
        const plan = sugerirActividades(entrada({ fecha, usos, azar, actividades: conProyectoEnCurso() }));
        const hoy = FRANJAS.filter((f) => plan[f]!.id === "Investigar cómo construir un horno de barro").length;
        expect(hoy).toBeLessThanOrEqual(1);
        expect(ayer && hoy > 0).toBe(false);
        ayer = hoy > 0;
        total += hoy;
        for (const f of FRANJAS) usos.push({ fecha, actividadId: plan[f]!.id });
        fecha = sumarDias(fecha, 1);
      }
    }
    const porSemana = total / semillas.length;
    expect(porSemana).toBeGreaterThan(1);
    expect(porSemana).toBeLessThanOrEqual(4);
  });

  it("un proyecto terminado no se vuelve a proponer", () => {
    const actividades = catalogoBase().map((a) => (a.esProyecto ? { ...a, estadoProyecto: "terminado" as const } : a));
    const catalogo = porNombre(actividades);
    for (const semilla of SEMILLAS) {
      const plan = sugerirActividades(entrada({ actividades }, semilla));
      for (const f of FRANJAS) expect(catalogo.get(plan[f]!.id)!.esProyecto).toBe(false);
    }
  });
});

describe("cambio aleatorio", () => {
  it("la alternativa es válida para la franja y el clima, y distinta de todo lo planeado", () => {
    const catalogo = porNombre(catalogoBase());
    for (const semilla of SEMILLAS) {
      const azar = azarConSemilla(semilla);
      const climaDia = { ...diaLindo(), tarde: LLUVIA };
      const plan = sugerirActividades(entrada({ clima: climaDia, azar }));
      const opcionesDelDia = FRANJAS.map((f) => plan[f]!) as Opcion[];
      for (const franja of FRANJAS) {
        const alternativa = alternativaDeActividad({
          ...entrada({ azar }),
          franja,
          clima: climaDia[franja],
          opcionesDelDia,
        })!;
        expect(alternativa).not.toBeNull();
        const a = catalogo.get(alternativa.id)!;
        expect(a.franjas).toContain(franja);
        expect(opcionesDelDia.map((o) => o.id)).not.toContain(alternativa.id);
        expect(a.dependeDe).toBeNull();
        if (franja === "tarde") expect(a.lugar).toBe("interior");
      }
    }
  });

  it("si no hay ninguna otra actividad posible, no inventa una", () => {
    const actividades = catalogoBase().filter((a) => a.id === "Leer" || a.id === "Pintar");
    const alternativa = alternativaDeActividad({
      ...entrada({ actividades }),
      franja: "noche",
      clima: clima(),
      opcionesDelDia: [{ id: "Leer", nombre: "Leer" }],
    });
    expect(alternativa).toBeNull(); // Pintar no sale de noche
  });
});

describe("cambio del pronóstico", () => {
  it("detecta cuando una actividad ya sugerida deja de ser posible", () => {
    const actividades = catalogoBase();
    expect(siguePosible({ id: "Fútbol", nombre: "Fútbol" }, actividades, clima())).toBe(true);
    expect(siguePosible({ id: "Fútbol", nombre: "Fútbol" }, actividades, LLUVIA)).toBe(false);
    expect(siguePosible({ id: "Leer", nombre: "Leer" }, actividades, LLUVIA)).toBe(true);
    expect(siguePosible({ id: "Pileta", nombre: "Pileta" }, actividades, FRESCO)).toBe(false);
    expect(siguePosible({ id: "Mirar las estrellas", nombre: "Mirar las estrellas" }, actividades, NUBLADO)).toBe(false);
    // Una actividad que la familia borró del catálogo no se toca.
    expect(siguePosible({ id: "ya-no-existe", nombre: "Algo" }, actividades, LLUVIA)).toBe(true);
  });
});
