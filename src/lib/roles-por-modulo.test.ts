import { describe, expect, it } from "vitest";
import { fusionarRolesDeModulo } from "./roles-por-modulo";

const moduloDePerfil = new Map([
  ["sg1", "SGDEA"],
  ["sg2", "SGDEA"],
  ["ge1", "GECON"],
  ["adm", "GENERAL"],
]);

describe("fusionarRolesDeModulo", () => {
  it("solo cambia los perfiles y excepciones del módulo", () => {
    const r = fusionarRolesDeModulo({
      modulo: "SGDEA",
      moduloDePerfil,
      actualesIds: ["sg1", "ge1", "adm"],
      actualesExcepciones: [
        { funcionalidad: "gecon.administracion", tipo: "CONCEDER", acciones: ["LEER"], motivo: null },
        { funcionalidad: "sgdea.bandeja", tipo: "QUITAR", acciones: ["LEER"], motivo: null },
      ],
      pedidosIds: ["sg2", "ge1x", "adm"],
      pedidasExcepciones: [
        { funcionalidad: "sgdea.reparto", tipo: "CONCEDER", acciones: ["ACTUALIZAR"], motivo: "x" },
        { funcionalidad: "gecon.administracion", tipo: "QUITAR", acciones: ["LEER"], motivo: null },
      ],
    });
    expect(r.perfilIds.sort()).toEqual(["adm", "ge1", "sg2"]);
    expect(r.excepciones.map((e) => `${e.funcionalidad}|${e.tipo}`).sort()).toEqual(["gecon.administracion|CONCEDER", "sgdea.reparto|CONCEDER"]);
  });

  it("puede quitar todos los roles del módulo", () => {
    const r = fusionarRolesDeModulo({ modulo: "SGDEA", moduloDePerfil, actualesIds: ["sg1", "sg2", "ge1"], actualesExcepciones: [], pedidosIds: [], pedidasExcepciones: [] });
    expect(r.perfilIds).toEqual(["ge1"]);
  });
});
