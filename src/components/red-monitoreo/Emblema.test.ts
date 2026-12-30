import { describe, expect, it } from "vitest";
import { tieneEmblema } from "@/components/red-monitoreo/Emblema";
import { gruposVisibles } from "@/components/red-monitoreo/MenuRed";
import { REDES } from "@/lib/red-monitoreo";
import { FICHA_CUMPLIMIENTO } from "@/lib/red-monitoreo-fichas";
import { VISTAS_RELIEVE } from "@/lib/red-monitoreo-panorama-vistas";

describe("emblemas de los menús internos", () => {
  it("toda opción de un menú interno tiene el suyo", () => {
    const nombres = [
      ...gruposVisibles(true, true).filter((g) => g.vistas.length > 1).flatMap((g) => g.vistas.map((v) => v.nombre)),
      ...Object.values(FICHA_CUMPLIMIENTO).map((f) => f.titulo),
      ...Object.values(REDES).map((r) => r.nombre),
      ...Object.values(VISTAS_RELIEVE).map((v) => v.nombre),
    ];
    expect(nombres.filter((n) => !tieneEmblema(n))).toEqual([]);
  });
});
