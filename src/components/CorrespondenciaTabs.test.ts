import { describe, expect, it } from "vitest";
import { Inbox } from "lucide-react";
import { ordenarOpcionesAlfabeticamente } from "./CorrespondenciaTabs";

describe("ordenarOpcionesAlfabeticamente", () => {
  it("ordena las opciones de cada grupo sin tildes que alteren el orden y quita los separadores", () => {
    const [g] = ordenarOpcionesAlfabeticamente([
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
    const grupos = ordenarOpcionesAlfabeticamente([
      { label: "Panel de control", icon: Inbox, href: "/p" },
      { label: "Correspondencia", icon: Inbox, items: [{ href: "/b", label: "Bandeja" }] },
    ]);
    expect(grupos.map((g) => g.label)).toEqual(["Panel de control", "Correspondencia"]);
    expect(grupos[0]).toEqual({ label: "Panel de control", icon: Inbox, href: "/p" });
  });
});
