import { describe, expect, it } from "vitest";
import { Inbox } from "lucide-react";
import { ordenarOpciones } from "./CorrespondenciaTabs";
import { agruparPorSeccion } from "./SubmenuModulo";

describe("ordenarOpciones", () => {
  it("deja arriba las principales en su orden y el resto en orden alfabético, con un separador entre ambos", () => {
    const [g] = ordenarOpciones([
      {
        label: "Ventanilla única",
        icon: Inbox,
        items: [
          { href: "/e", label: "Radicación de entrada", principal: true },
          { href: "/s", label: "Radicación de salida", principal: true },
          { href: "/d", label: "Bandeja de digitalización" },
          { href: "/r", label: "Reparto y distribución", separador: true },
          { href: "/p", label: "PQRSD recibidas" },
        ],
      },
    ]);
    expect(g!.items!.map((i) => i.label)).toEqual([
      "Radicación de entrada",
      "Radicación de salida",
      "Bandeja de digitalización",
      "PQRSD recibidas",
      "Reparto y distribución",
    ]);
    expect(g!.items!.map((i) => Boolean(i.separador))).toEqual([false, false, true, false, false]);
  });

  it("sin principales ordena todo alfabéticamente, sin tildes que alteren el orden y sin separadores", () => {
    const [g] = ordenarOpciones([
      {
        label: "Administración",
        icon: Inbox,
        items: [
          { href: "/u", label: "Usuarios y roles" },
          { href: "/a", label: "Auditoría de cuentas", separador: true },
          { href: "/e", label: "Escáneres" },
          { href: "/b", label: "Bitácora de auditoría" },
        ],
      },
    ]);
    expect(g!.items!.map((i) => i.label)).toEqual(["Auditoría de cuentas", "Bitácora de auditoría", "Escáneres", "Usuarios y roles"]);
    expect(g!.items!.some((i) => i.separador)).toBe(false);
  });

  it("no cambia el orden de los grupos ni los enlaces directos", () => {
    const grupos = ordenarOpciones([
      { label: "Panel de control", icon: Inbox, href: "/p" },
      { label: "Correspondencia", icon: Inbox, items: [{ href: "/b", label: "Bandeja" }] },
    ]);
    expect(grupos.map((g) => g.label)).toEqual(["Panel de control", "Correspondencia"]);
    expect(grupos[0]).toEqual({ label: "Panel de control", icon: Inbox, href: "/p" });
  });
});

describe("agruparPorSeccion", () => {
  it("junta los grupos seguidos de la misma sección", () => {
    const diario = { titulo: "Trabajo diario" };
    const conf = { titulo: "Configuración", plegada: true };
    const bloques = agruparPorSeccion([
      { label: "Panel", icon: Inbox, href: "/p", seccion: diario },
      { label: "Ventanilla", icon: Inbox, href: "/v", seccion: diario },
      { label: "Plantillas", icon: Inbox, href: "/t", seccion: conf },
      { label: "Administración", icon: Inbox, href: "/a", seccion: conf },
    ]);
    expect(bloques.map((b) => [b.seccion?.titulo, b.grupos.map((g) => g.label)])).toEqual([
      ["Trabajo diario", ["Panel", "Ventanilla"]],
      ["Configuración", ["Plantillas", "Administración"]],
    ]);
  });
});
