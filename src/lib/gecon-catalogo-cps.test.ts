import { describe, expect, it } from "vitest";
import requisitosJson from "../../data/contratacion/requisitos.json";
import { CAUSAL_CPS, planCatalogoCps, REQUISITOS_CPS, type RequisitoExistente } from "@/lib/gecon-catalogo-cps";
import { RANURAS_SOLICITUD, ranuraDeDocumento, requisitoCatalogoDe } from "@/lib/gecon-solicitud";

const base = (r: Partial<RequisitoExistente> & { nombre: string }): RequisitoExistente => ({
  id: r.nombre,
  codigoFormato: null,
  etapa: "PRECONTRACTUAL",
  modalidadSeleccion: "CONTRATACION_DIRECTA",
  causalContratacionDirecta: null,
  ...r,
});

describe("catálogo CD-CPS (A-BS-FO80)", () => {
  it("con el catálogo de hoy agrega los 23 documentos que faltan y deja FO86 y FO100 solo para CD-CPS", () => {
    const hoy = [
      base({ nombre: "Hoja de vida SIGEP", modalidadSeleccion: null }),
      base({ nombre: "Solicitud de personal idóneo para desarrollar el objeto contractual", codigoFormato: "A-BS-FO86" }),
      base({ nombre: "Anexo complementario al contrato de prestación de servicios", codigoFormato: "A-BS-FO100" }),
      base({ nombre: "Invitación a presentar propuesta", codigoFormato: "A-BS-FO109" }),
    ];
    const plan = planCatalogoCps(hoy);
    expect(plan.crear).toHaveLength(REQUISITOS_CPS.length);
    expect(REQUISITOS_CPS).toHaveLength(23);
    expect(REQUISITOS_CPS.find((r) => r.numeroFo80 === 6)).toMatchObject({ nombre: "Certificación de personal insuficiente", quien: "Talento Humano", obligatorio: true });
    expect(plan.marcar.map((m) => m.codigoFormato).sort()).toEqual(["A-BS-FO100", "A-BS-FO86"]);
  });

  it("repetirlo no hace nada: compara por nombre sin tildes ni mayúsculas", () => {
    const yaAplicado = [
      ...REQUISITOS_CPS.map((r) => base({ nombre: r.nombre.toUpperCase().normalize("NFD").replace(/\p{Diacritic}/gu, ""), causalContratacionDirecta: CAUSAL_CPS })),
      base({ nombre: "Solicitud de personal idóneo", codigoFormato: "A-BS-FO86", causalContratacionDirecta: CAUSAL_CPS }),
    ];
    expect(planCatalogoCps(yaAplicado)).toEqual({ crear: [], marcar: [] });
  });

  it("no cuenta lo de otras etapas o modalidades", () => {
    const otro = [base({ nombre: "Documento de identidad", etapa: "CONTRACTUAL" }), base({ nombre: "Documento de identidad", modalidadSeleccion: "MINIMA_CUANTIA" })];
    expect(planCatalogoCps(otro).crear.some((r) => r.nombre === "Documento de identidad")).toBe(true);
  });

  it("la siembra (requisitos.json) ya trae todo: con ella no falta nada", () => {
    const sembrado = (requisitosJson as { nombre: string; etapa: string; modalidadSeleccion: string | null; codigoFormato: string | null; causalContratacionDirecta?: string }[]).map((r, i) =>
      base({
        id: String(i),
        nombre: r.nombre,
        etapa: r.etapa as RequisitoExistente["etapa"],
        modalidadSeleccion: r.modalidadSeleccion as RequisitoExistente["modalidadSeleccion"],
        codigoFormato: r.codigoFormato,
        causalContratacionDirecta: (r.causalContratacionDirecta ?? null) as RequisitoExistente["causalContratacionDirecta"],
      })
    );
    expect(planCatalogoCps(sembrado)).toEqual({ crear: [], marcar: [] });
  });

  it("cada casilla de la solicitud tiene su requisito en el catálogo, y el documento vuelve a su casilla", () => {
    const nombresCps = new Set(REQUISITOS_CPS.map((r) => r.nombre));
    for (const r of RANURAS_SOLICITUD) {
      const c = requisitoCatalogoDe(r);
      if (c.codigoFormato || r.clave === "sigep") continue;
      expect(nombresCps.has(c.nombre!), r.clave).toBe(true);
      expect(ranuraDeDocumento({ categoria: null, requisito: { codigoFormato: null, nombre: c.nombre! } })?.clave).toBe(r.clave);
    }
  });
});
