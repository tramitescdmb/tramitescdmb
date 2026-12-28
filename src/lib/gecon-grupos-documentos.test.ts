import { describe, expect, it } from "vitest";
import requisitosJson from "../../data/contratacion/requisitos.json";
import { CAUSAL_CPS } from "@/lib/gecon-catalogo-cps";
import type { RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";
import { CARGA_POR_FO80 } from "@/lib/gecon-quien-carga";
import { GRUPOS, GRUPO_POR_FO80, agruparPorResponsable, grupoDeRequisito, seAgrupaPorResponsable } from "@/lib/gecon-grupos-documentos";
import { anclaDelPaso, destinoDelPaso, pasosDelFlujo, turnosDeFirma } from "@/lib/gecon-avance-expediente";
import { PLANTILLAS_FLUJO } from "@/lib/flujos-plantillas";

type Fila = RequisitoOrdenableFo80 & { modalidadSeleccion: string | null; aplicaTipoContrato?: string };
const precontractualCps = (requisitosJson as Partial<Fila>[])
  .map((r) => ({ ...r, modalidadSeleccion: r.modalidadSeleccion ?? null, causalContratacionDirecta: r.causalContratacionDirecta ?? null }) as Fila)
  .filter(
    (r) =>
      r.etapa === "PRECONTRACTUAL" &&
      (r.modalidadSeleccion === null || r.modalidadSeleccion === "CONTRATACION_DIRECTA") &&
      (r.causalContratacionDirecta === null || r.causalContratacionDirecta === CAUSAL_CPS) &&
      r.aplicaTipoContrato !== "SOLO_OBRA"
  );
const grupo = (nombre: string) => grupoDeRequisito(precontractualCps.find((r) => r.nombre === nombre)!);

describe("grupos del checklist por quién aporta (CD-CPS precontractual)", () => {
  it("cada documento va con quien lo aporta", () => {
    expect(grupo("Requerimiento técnico")).toBe("UNIDAD_GESTORA");
    expect(grupo("Designación de supervisor")).toBe("UNIDAD_GESTORA");
    expect(grupo("Certificación de personal insuficiente")).toBe("TALENTO_HUMANO");
    expect(grupo("Hoja de vida SIGEP")).toBe("OFERENTE");
    expect(grupo("Verificación de antecedentes fiscales (Contraloría General de la República)")).toBe("OFERENTE");
    expect(grupo("Estudios y documentos previos")).toBe("CONTRATACION");
    expect(grupo("Certificado de Disponibilidad Presupuestal (CDP)")).toBe("PRESUPUESTO");
    expect(grupo("Acta de aprobación de garantías")).toBe("LEGALIZACION");
    expect(grupo("Aviso de no limitación a Mipymes")).toBe("OTROS");
  });

  it("los números del FO80 con grupo son los mismos que tienen regla de quién carga", () => {
    expect(Object.keys(GRUPO_POR_FO80).map(Number).sort((a, b) => a - b)).toEqual(Object.keys(CARGA_POR_FO80).map(Number).sort((a, b) => a - b));
  });

  it("agrupa en el orden del A-BS-PR29 y sin grupos vacíos; solo el CD-CPS precontractual", () => {
    const grupos = agruparPorResponsable(precontractualCps).map((g) => g.grupo.clave);
    expect(grupos[0]).toBe("UNIDAD_GESTORA");
    expect(grupos).toEqual([...grupos].sort((a, b) => GRUPOS.findIndex((g) => g.clave === a) - GRUPOS.findIndex((g) => g.clave === b)));
    expect(agruparPorResponsable(precontractualCps).every((g) => g.items.length > 0)).toBe(true);
    expect(seAgrupaPorResponsable({ modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: CAUSAL_CPS }, "PRECONTRACTUAL")).toBe(true);
    expect(seAgrupaPorResponsable({ modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: CAUSAL_CPS }, "CONTRACTUAL")).toBe(false);
    expect(seAgrupaPorResponsable({ modalidadSeleccion: "MINIMA_CUANTIA", causalContratacionDirecta: null }, "PRECONTRACTUAL")).toBe(false);
  });
});

describe("en qué va el expediente", () => {
  it("marca los pasos hechos, el actual y los pendientes, sin el fin", () => {
    const pasos = [
      { id: "a", orden: 1, nombre: "Recibir", tipo: "TAREA" },
      { id: "b", orden: 2, nombre: "Solicitar PAA", tipo: "TAREA" },
      { id: "c", orden: 3, nombre: "Estudios", tipo: "TAREA" },
      { id: "z", orden: 9, nombre: "Fin", tipo: "FIN" },
    ];
    expect(pasosDelFlujo(pasos, "b", ["a"]).map((p) => `${p.id}:${p.estado}`)).toEqual(["a:HECHO", "b:ACTUAL", "c:PENDIENTE"]);
  });

  it("el turno de firma es de quien no tiene una firma anterior pendiente", () => {
    const t = turnosDeFirma([
      {
        id: "d1",
        nombre: "RT",
        solicitudes: [
          { rol: "FIRMA", orden: 1, estado: "COMPLETADA", nombre: "UG" },
          { rol: "FIRMA", orden: 2, estado: "PENDIENTE", nombre: "Jefe" },
          { rol: "FIRMA", orden: 3, estado: "PENDIENTE", nombre: "Subdirectora" },
          { rol: "LECTURA", orden: 4, estado: "PENDIENTE", nombre: "Lector" },
        ],
      },
      { id: "d2", nombre: "Sin firmas", solicitudes: [] },
    ]);
    expect(t).toEqual([{ documentoId: "d1", documento: "RT", turno: [{ nombre: "Jefe", rol: "FIRMA" }], despues: ["Subdirectora"] }]);
  });

  it("cada paso lleva a su documento o grupo; los que no tienen documento van al flujo", () => {
    expect(destinoDelPaso("Solicitar certificado del PAA y CDP")).toEqual({ fo80: 7 });
    expect(destinoDelPaso("Validar la documentación de la Unidad Gestora")).toEqual({ grupo: "UNIDAD_GESTORA" });
    expect(destinoDelPaso("Asignar número y fecha del contrato")).toEqual({ ancla: "datos-contrato" });
    expect(destinoDelPaso("Generar el memorando")).toBeNull();
    const anclas = { porFo80: { 7: "requisito-r7" }, porGrupo: { UNIDAD_GESTORA: "grupo-UNIDAD_GESTORA" } };
    expect(anclaDelPaso("Solicitar certificado del PAA y CDP", anclas)).toBe("requisito-r7");
    expect(anclaDelPaso("Expedir el CDP", anclas)).toBeNull();
    // Todos los pasos de la plantilla CD-CPS con propuesta que llevan un documento lo reconocen por su nombre.
    const t = PLANTILLAS_FLUJO.find((x) => x.nombre === "Contratación directa CD-CPS con propuesta en GECON (A-BS-PR29)")!;
    const conDestino = t.pasos.filter((x) => destinoDelPaso(x.nombre)).map((x) => x.clave);
    expect(conDestino).toEqual(["validar_documentacion", "solicitud_paa_cdp", "paa", "cdp", "sector", "estudios", "revision_estudios", "invitacion", "propuesta", "verificar_propuesta", "idoneidad", "revision_acta", "numero", "contrato_secop", "rp"]);
  });
});
