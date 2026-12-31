import { describe, expect, it } from "vitest";
import {
  diasEntre,
  esMomentoDePlanear,
  fechaLarga,
  franjaDeHora,
  instanteDe,
  momentoEnZona,
  segundosHastaRecarga,
  sumarDias,
} from "./fecha";

describe("fechas en la zona de la familia", () => {
  it("el día cambia a la medianoche de Buenos Aires, no a la de UTC", () => {
    // 02:30 UTC del 2 de enero son las 23:30 del 1 de enero en Buenos Aires.
    const m = momentoEnZona(new Date("2027-01-02T02:30:00Z"));
    expect(m.fecha).toBe("2027-01-01");
    expect(m.hora).toBe(23);
    expect(m.diaSemana).toBe(5); // viernes
  });

  it("ubica cada hora en su franja", () => {
    expect(franjaDeHora(6)).toBeNull();
    expect(franjaDeHora(7)).toBe("manana");
    expect(franjaDeHora(12)).toBe("manana");
    expect(franjaDeHora(13)).toBe("tarde");
    expect(franjaDeHora(19)).toBe("tarde");
    expect(franjaDeHora(20)).toBe("noche");
    expect(franjaDeHora(23)).toBe("noche");
  });

  it("recarga justo después del cambio de franja si falta poco", () => {
    const base = { fecha: "2027-01-02", diaSemana: 6 };
    expect(segundosHastaRecarga({ ...base, hora: 12, minuto: 58, segundo: 0 })).toBe(125);
    expect(segundosHastaRecarga({ ...base, hora: 10, minuto: 0, segundo: 0 })).toBe(300);
    expect(segundosHastaRecarga({ ...base, hora: 23, minuto: 59, segundo: 30 })).toBe(35);
  });

  it("suma y resta días de calendario", () => {
    expect(sumarDias("2027-02-27", 2)).toBe("2027-03-01");
    expect(sumarDias("2027-01-01", -1)).toBe("2026-12-31");
    expect(diasEntre("2027-01-02", "2027-01-12")).toBe(10);
  });

  it("escribe la fecha en castellano", () => {
    expect(fechaLarga("2027-01-02")).toBe("sábado 2 de enero");
  });

  it("convierte una hora local en el instante correcto", () => {
    expect(instanteDe("2027-01-02", 7).toISOString()).toBe("2027-01-02T10:00:00.000Z");
  });
});

describe("acceso destacado a la semana", () => {
  it("se destaca los domingos desde la tarde", () => {
    // 2027-01-10 es domingo.
    expect(esMomentoDePlanear({ fecha: "2027-01-10", hora: 12 })).toBe(false);
    expect(esMomentoDePlanear({ fecha: "2027-01-10", hora: 13 })).toBe(true);
    expect(esMomentoDePlanear({ fecha: "2027-01-10", hora: 23 })).toBe(true);
    expect(esMomentoDePlanear({ fecha: "2027-01-09", hora: 18 })).toBe(false);
    expect(esMomentoDePlanear({ fecha: "2027-01-11", hora: 18 })).toBe(false);
    expect(esMomentoDePlanear({ fecha: "2027-01-10", hora: 14 }, { manana: 7, tarde: 15, noche: 20, fin: 24 })).toBe(false);
  });
});
