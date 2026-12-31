import { describe, expect, it } from "vitest";
import { HORARIOS_POR_DEFECTO, sumarDias } from "@/lib/fecha";
import { azarConSemilla } from "./azar";
import { comidasBase, retosBase } from "./catalogo-de-prueba";
import { iconoDeClima, llueveDeDia, resumirDia, type HoraPronostico } from "./clima";
import { nombreDeReto, sugerirComida, sugerirRetos } from "./comidas";
import { proximaVez, tareasDelDia, tareasQueVencen, type Tarea, type TareaHecha } from "./tareas";

const SEMILLAS = Array.from({ length: 200 }, (_, i) => i + 1);

describe("clima por franja", () => {
  const hora = (h: number, cambios: Partial<HoraPronostico> = {}): HoraPronostico => ({
    hora: `2027-01-02T${String(h).padStart(2, "0")}:00`,
    temperatura: 24,
    probLluvia: 10,
    nubosidad: 20,
    codigo: 1,
    ...cambios,
  });
  const dia = (cambios: (h: number) => Partial<HoraPronostico>) =>
    Array.from({ length: 24 }, (_, h) => hora(h, cambios(h)));

  it("agrupa las horas en mañana, tarde y noche", () => {
    const resumen = resumirDia(
      dia((h) => ({ temperatura: h < 13 ? 22 : h < 20 ? 31 : 19 })),
      "2027-01-02",
      HORARIOS_POR_DEFECTO,
    );
    expect(resumen.manana!.temperatura).toBe(22);
    expect(resumen.tarde!.temperatura).toBe(31);
    expect(resumen.noche!.temperatura).toBe(19);
    expect(resumen.manana!.calor).toBe(false);
    expect(resumen.tarde!.calor).toBe(true);
  });

  it("llueve si alguna hora de la franja llega al 50% de probabilidad", () => {
    const resumen = resumirDia(
      dia((h) => ({ probLluvia: h === 15 ? 50 : h === 9 ? 49 : 10 })),
      "2027-01-02",
      HORARIOS_POR_DEFECTO,
    );
    expect(resumen.manana!.llueve).toBe(false);
    expect(resumen.tarde!.llueve).toBe(true);
    expect(resumen.noche!.llueve).toBe(false);
    expect(iconoDeClima(resumen.tarde, "tarde")).toBe("🌧️");
    expect(llueveDeDia(resumen)).toBe(false);
  });

  it("el cielo está despejado con 30% de nubosidad o menos", () => {
    const resumen = resumirDia(
      dia((h) => ({ nubosidad: h >= 20 ? 30 : 60 })),
      "2027-01-02",
      HORARIOS_POR_DEFECTO,
    );
    expect(resumen.noche!.despejado).toBe(true);
    expect(resumen.tarde!.despejado).toBe(false);
    expect(iconoDeClima(resumen.noche, "noche")).toBe("🌙");
  });

  it("un día sin datos queda sin pronóstico", () => {
    const resumen = resumirDia(dia(() => ({})), "2027-02-20", HORARIOS_POR_DEFECTO);
    expect(resumen).toEqual({ manana: null, tarde: null, noche: null });
  });

  it("respeta los horarios de franjas de cada familia", () => {
    const resumen = resumirDia(
      dia((h) => ({ probLluvia: h === 13 ? 90 : 0 })),
      "2027-01-02",
      { manana: 8, tarde: 14, noche: 21, fin: 24 },
    );
    expect(resumen.manana!.llueve).toBe(true); // con estos horarios, las 13 todavía son mañana
    expect(resumen.tarde!.llueve).toBe(false);
  });
});

describe("comidas", () => {
  it("no repite la misma comida en días seguidos", () => {
    for (const semilla of SEMILLAS.slice(0, 30)) {
      const azar = azarConSemilla(semilla);
      let ayer = new Set<string>();
      for (let dia = 0; dia < 20; dia++) {
        const hoy = new Set<string>();
        for (const tipo of ["desayuno", "almuerzo", "cena"] as const) {
          const comida = sugerirComida(tipo, comidasBase(), ayer, azar)!;
          expect(ayer.has(comida.id)).toBe(false);
          hoy.add(comida.id);
        }
        ayer = hoy;
      }
    }
  });

  it("si hay una sola comida de ese tipo, la repite antes que dejar el día sin comida", () => {
    const unica = [{ id: "Mate", tipo: "desayuno" as const, nombre: "Mate" }];
    expect(sugerirComida("desayuno", unica, new Set(["Mate"]), azarConSemilla(1))!.id).toBe("Mate");
    expect(sugerirComida("cena", unica, new Set(), azarConSemilla(1))).toBeNull();
  });

  it("la alternativa de una comida nunca es la que ya estaba", () => {
    for (const semilla of SEMILLAS) {
      const otra = sugerirComida("cena", comidasBase(), new Set(), azarConSemilla(semilla), new Set(["Pizza"]))!;
      expect(otra.id).not.toBe("Pizza");
    }
  });
});

describe("retos del día", () => {
  it("sortea la cantidad pedida, sin repetir entre sí ni con los de ayer", () => {
    for (const semilla of SEMILLAS) {
      const ayer = new Set(["Contar un chiste", "Rezar el rosario"]);
      const retos = sugerirRetos(2, retosBase(), ayer, false, azarConSemilla(semilla));
      expect(retos).toHaveLength(2);
      expect(retos[0].id).not.toBe(retos[1].id);
      for (const r of retos) expect(ayer.has(r.id)).toBe(false);
    }
  });

  it("los retos que dependen del clima no salen si llueve", () => {
    let conSol = 0;
    for (const semilla of SEMILLAS) {
      const conLluvia = sugerirRetos(2, retosBase(), new Set(), true, azarConSemilla(semilla));
      expect(conLluvia.map((r) => r.id)).not.toContain("Salir a andar en bici");
      const sinLluvia = sugerirRetos(2, retosBase(), new Set(), false, azarConSemilla(semilla));
      if (sinLluvia.some((r) => r.id === "Salir a andar en bici")) conSol++;
    }
    expect(conSol).toBeGreaterThan(0);
  });

  it("escribe la cantidad de pasos configurada", () => {
    expect(nombreDeReto({ nombre: "Caminar {X} pasos", parametro: 8000 })).toBe("Caminar 8.000 pasos");
    expect(nombreDeReto({ nombre: "Contar un chiste", parametro: null })).toBe("Contar un chiste");
  });
});

describe("tareas de la casa", () => {
  const tarea = (nombre: string, cambios: Partial<Tarea>): Tarea => ({
    id: nombre,
    nombre,
    recurrencia: "diaria",
    intervaloDias: null,
    franjas: [],
    responsableId: null,
    orden: 0,
    ...cambios,
  });
  const barrefondo = tarea("Pasar el barrefondo", { recurrencia: "cada_n_dias", intervaloDias: 10 });
  const hecha = (tareaId: string, fecha: string, ocasion: TareaHecha["ocasion"] = "dia"): TareaHecha => ({
    tareaId,
    fecha,
    ocasion,
    integranteId: null,
  });
  const aparece = (hechas: TareaHecha[], fecha: string) => tareasDelDia([barrefondo], hechas, fecha);

  it("el barrefondo vuelve a aparecer 10 días después de la última vez que se marcó", () => {
    const hechas = [hecha(barrefondo.id, "2027-01-02")];
    for (let dias = 1; dias <= 9; dias++) expect(aparece(hechas, sumarDias("2027-01-02", dias))).toHaveLength(0);
    const alDecimo = aparece(hechas, "2027-01-12");
    expect(alDecimo).toHaveLength(1);
    expect(alDecimo[0].hecha).toBeNull();
    expect(alDecimo[0].diasDeAtraso).toBe(0);
  });

  it("si no se hace el día que toca, sigue pendiente hasta que alguien la marque", () => {
    const hechas = [hecha(barrefondo.id, "2027-01-02")];
    expect(aparece(hechas, "2027-01-15")[0].diasDeAtraso).toBe(3);
    // Se marca con atraso, el 15: el día que se hace se ve tildada, y se vuelve a contar desde ahí.
    const conAtraso = [...hechas, hecha(barrefondo.id, "2027-01-15")];
    expect(aparece(conAtraso, "2027-01-15")[0].hecha).not.toBeNull();
    expect(aparece(conAtraso, "2027-01-22")).toHaveLength(0);
    expect(aparece(conAtraso, "2027-01-25")).toHaveLength(1);
    expect(proximaVez(barrefondo, conAtraso, "2027-01-16")).toBe("2027-01-25");
  });

  it("la vista de la semana sabe qué día vence cada tarea", () => {
    const cada3 = tarea("Regar las plantas", { recurrencia: "cada_n_dias", intervaloDias: 3 });
    const diaria = tarea("Hacer la cama", { franjas: ["manana"] });
    const marcas = [hecha(barrefondo.id, "2027-01-05"), hecha(cada3.id, "2027-01-09")];
    const vencen = tareasQueVencen([barrefondo, cada3, diaria], marcas, "2027-01-10", "2027-01-17");
    // El barrefondo, 10 días después de la última vez; las plantas, cada 3 días; las diarias no se listan.
    expect([...vencen.keys()].sort()).toEqual(["2027-01-12", "2027-01-15"]);
    expect(vencen.get("2027-01-15")!.map((t) => t.nombre).sort()).toEqual(["Pasar el barrefondo", "Regar las plantas"]);
    // Lo que toca hoy o viene atrasado se ve en el inicio: acá aparece recién la vuelta siguiente.
    const atrasada = tareasQueVencen([cada3], [hecha(cada3.id, "2027-01-02")], "2027-01-10", "2027-01-17");
    expect([...atrasada.keys()].sort()).toEqual(["2027-01-13", "2027-01-16"]);
  });

  it("una tarea cada N días que nunca se hizo toca ya", () => {
    expect(aparece([], "2027-01-02")).toHaveLength(1);
    expect(proximaVez(barrefondo, [], "2027-01-02")).toBe("2027-01-02");
  });

  it("las diarias aparecen todos los días, en sus franjas, y las de comida en cada comida", () => {
    const tareas = [
      tarea("Hacer la cama", { franjas: ["manana"], orden: 1 }),
      tarea("Lavarse los dientes", { franjas: ["manana", "noche"], orden: 2 }),
      tarea("Bañarse", { orden: 3 }),
      tarea("Poner la mesa", { recurrencia: "cada_comida", orden: 4 }),
    ];
    const hoy = tareasDelDia(tareas, [hecha("Lavarse los dientes", "2027-01-02", "manana")], "2027-01-02");
    expect(hoy.map((t) => `${t.tarea.nombre} (${t.ocasion})`)).toEqual([
      "Hacer la cama (manana)",
      "Lavarse los dientes (manana)",
      "Poner la mesa (desayuno)",
      "Bañarse (dia)",
      "Poner la mesa (almuerzo)",
      "Poner la mesa (cena)",
      "Lavarse los dientes (noche)",
    ]);
    expect(hoy.filter((t) => t.hecha).map((t) => `${t.tarea.nombre} (${t.ocasion})`)).toEqual([
      "Lavarse los dientes (manana)",
    ]);
    // Al día siguiente vuelven todas a estar pendientes.
    const maniana = tareasDelDia(tareas, [hecha("Lavarse los dientes", "2027-01-02", "manana")], "2027-01-03");
    expect(maniana.every((t) => t.hecha === null)).toBe(true);
  });
});
