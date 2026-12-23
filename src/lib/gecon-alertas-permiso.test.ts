import { expect, it } from "vitest";
import { CONSULTAS_ANTECEDENTES_ACTIVAS } from "@/lib/gecon-alertas-externas";
import { puedeConsultarAlertas } from "@/lib/gecon-alertas-permiso";
import type { PermisosUsuario } from "@/lib/permisos";

it("con las consultas en pausa nadie las ve ni las hace, tampoco el administrador", () => {
  expect(CONSULTAS_ANTECEDENTES_ACTIVAS).toBe(false);
  expect(puedeConsultarAlertas({ esAdmin: true } as PermisosUsuario)).toBe(false);
});
