import { describe, expect, it } from "vitest";
import { azarConSemilla } from "./azar";
import { esDeDormir, lunesDe, sugerirVisitas, visitasDelDia, type LugarDeVisita, type Visita } from "./visitas";

const lugares: LugarDeVisita[] = [
  { id: "primos", nombre: "Primos", localidad: "Villa Ejemplo", tiposVisita: ["invitar", "ir", "invitar_dormir", "ir_dormir"] },
  { id: "abuelos", nombre: "Abuelos", localidad: "Pueblo Ejemplo", tiposVisita: ["invitar", "ir"] },
  { id: "amigo", nombre: "Un amigo", localidad: null, tiposVisita: ["invitar"] },
];

function visita(datos: Partial<Visita> & { fecha: string }): Visita {
  return { id: datos.fecha, lugarId: "primos", lugar: "Primos", franja: "tarde", tipo: "ir", estado: "sugerida", motivo: null, ...datos };
}

// 2027-01-06 es miércoles; 2027-01-10, domingo.
describe("sugerencias de visitas", () => {
  it("las semanas van de lunes a domingo", () => {
    expect(lunesDe("2027-01-06")).toBe("2027-01-04");
    expect(lunesDe("2027-01-04")).toBe("2027-01-04");
    expect(lunesDe("2027-01-10")).toBe("2027-01-04");
  });

  it("nunca propone para hoy ni para atrás, y respeta el máximo por semana", () => {
    for (let semilla = 1; semilla <= 60; semilla++) {
      const [p] = sugerirVisitas({ hoy: "2027-01-06", maximo: 2, lugares, visitas: [], azar: azarConSemilla(semilla) });
      expect(p.desde).toBe("2027-01-04");
      expect(p.hasta).toBe("2027-01-10");
      expect(p.visitas).toHaveLength(2);
      for (const v of p.visitas) {
        expect(v.fecha > "2027-01-06" && v.fecha <= "2027-01-10").toBe(true);
        expect(v.franja).toBe(esDeDormir(v.tipo) ? "noche" : "tarde");
        expect(lugares.find((l) => l.id === v.lugar_id)!.tiposVisita).toContain(v.tipo);
      }
      expect(new Set(p.visitas.map((v) => v.fecha)).size).toBe(2);
      expect(new Set(p.visitas.map((v) => v.lugar_id)).size).toBe(2);
      expect(p.visitas.filter((v) => esDeDormir(v.tipo)).length).toBeLessThanOrEqual(1);
    }
  });

  it("no agrega si la semana ya llegó al máximo, aunque alguna esté descartada", () => {
    const visitas = [visita({ fecha: "2027-01-05", estado: "descartada" }), visita({ fecha: "2027-01-08", estado: "confirmada" })];
    expect(sugerirVisitas({ hoy: "2027-01-06", maximo: 2, lugares, visitas, azar: azarConSemilla(1) })).toEqual([]);
    expect(sugerirVisitas({ hoy: "2027-01-06", maximo: 0, lugares, visitas: [], azar: azarConSemilla(1) })).toEqual([]);
    expect(sugerirVisitas({ hoy: "2027-01-06", maximo: 2, lugares: [], visitas: [], azar: azarConSemilla(1) })).toEqual([]);
  });

  it("completa la semana en otro día y con otra gente", () => {
    for (let semilla = 1; semilla <= 40; semilla++) {
      const visitas = [visita({ fecha: "2027-01-08", lugarId: "primos", estado: "confirmada" })];
      const [p] = sugerirVisitas({ hoy: "2027-01-06", maximo: 2, lugares, visitas, azar: azarConSemilla(semilla) });
      expect(p.visitas).toHaveLength(1);
      expect(p.visitas[0].fecha).not.toBe("2027-01-08");
      expect(p.visitas[0].lugar_id).not.toBe("primos");
      // Con días de sobra, deja uno de por medio.
      expect(p.visitas[0].fecha).toBe("2027-01-10");
    }
  });

  it("el domingo propone la semana que viene entera; el sábado solo queda el domingo", () => {
    const [domingo] = sugerirVisitas({ hoy: "2027-01-10", maximo: 2, lugares, visitas: [], azar: azarConSemilla(3) });
    expect(domingo.desde).toBe("2027-01-11");
    expect(domingo.visitas.every((v) => v.fecha >= "2027-01-11" && v.fecha <= "2027-01-17")).toBe(true);
    const [sabado] = sugerirVisitas({ hoy: "2027-01-09", maximo: 2, lugares, visitas: [], azar: azarConSemilla(3) });
    expect(sabado.visitas.map((v) => v.fecha)).toEqual(["2027-01-10"]);
  });

  it("le toca primero a quien hace más que no se ve", () => {
    const visitas = [
      visita({ fecha: "2026-12-28", lugarId: "primos", estado: "confirmada" }),
      visita({ fecha: "2026-12-30", lugarId: "abuelos", estado: "confirmada" }),
    ];
    for (let semilla = 1; semilla <= 30; semilla++) {
      const [p] = sugerirVisitas({ hoy: "2027-01-06", maximo: 1, lugares, visitas, azar: azarConSemilla(semilla) });
      expect(p.visitas[0].lugar_id).toBe("amigo");
    }
  });

  it("las visitas del día dejan afuera las descartadas", () => {
    const visitas = [
      visita({ id: "a", fecha: "2027-01-07", franja: "noche" }),
      visita({ id: "b", fecha: "2027-01-07" }),
      visita({ id: "c", fecha: "2027-01-07", estado: "descartada" }),
      visita({ id: "d", fecha: "2027-01-08" }),
    ];
    expect(visitasDelDia(visitas, "2027-01-07").map((v) => v.id)).toEqual(["b", "a"]);
  });
});
