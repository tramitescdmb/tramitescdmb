import { describe, expect, it } from "vitest";
import { CLAVES_MATRIZ, definicionAviso } from "@/lib/avisos-correo";
import { plantillaDeEvento } from "@/lib/plantillas-correo-base";
import {
  destinatariosSinActor,
  mensajeSolicitudAceptada,
  mensajeSolicitudDevuelta,
  mensajeSolicitudRadicada,
  resumirObjeto,
  rutaExpedienteContractual,
  rutaSolicitud,
} from "@/lib/gecon-solicitudes-avisos";

describe("avisos de las solicitudes de prestación de servicios", () => {
  it("están en la matriz solo para GECON, en su propia categoría y con su plantilla", () => {
    for (const evento of ["SOLICITUD_RADICADA", "SOLICITUD_DEVUELTA", "SOLICITUD_ACEPTADA"] as const) {
      expect(CLAVES_MATRIZ.filter((c) => c.endsWith(`.${evento}`))).toEqual([`GECON.${evento}`]);
      expect(definicionAviso(evento).categoria).toBe("SOLICITUDES");
      expect(plantillaDeEvento(evento, "GECON")).toBe(evento);
    }
  });

  it("radicada: dice quién, de qué dependencia, y si es de nuevo tras una devolución", () => {
    const base = { quien: "Ana Pérez", dependencia: "SEYCA", solicitud: "SOL-2026-ABC", objeto: "Apoyo profesional", ruta: rutaSolicitud("exp1") };
    const primera = mensajeSolicitudRadicada({ ...base, deNuevo: false });
    expect(primera.asunto).toBe("Solicitud radicada · SOL-2026-ABC");
    expect(primera.cuerpoHtml).toContain("<strong>Ana Pérez</strong>, de SEYCA, radicó la solicitud <strong>SOL-2026-ABC</strong>");
    expect(primera.enlace).toEqual({ texto: "Abrir la solicitud", ruta: "/contratacion/prestacion-servicios/exp1" });
    const otraVez = mensajeSolicitudRadicada({ ...base, deNuevo: true });
    expect(otraVez.asunto).toBe("Solicitud radicada de nuevo · SOL-2026-ABC");
    expect(otraVez.cuerpoHtml).toContain("radicó de nuevo, tras la devolución, la solicitud");
  });

  it("devuelta: lleva el motivo, escapado", () => {
    const m = mensajeSolicitudDevuelta({ quien: "Carlos", solicitud: "SOL-2026-ABC", objeto: "Apoyo", motivo: "  Falta la <tarjeta> profesional ", ruta: rutaSolicitud("exp1") });
    expect(m.asunto).toBe("Solicitud devuelta · SOL-2026-ABC");
    expect(m.cuerpoHtml).toContain("Motivo: Falta la &lt;tarjeta&gt; profesional");
  });

  it("aceptada: número, código de proceso y profesional líder; enlaza al expediente", () => {
    const m = mensajeSolicitudAceptada({
      solicitud: "SOL-2026-ABC",
      objeto: "Apoyo",
      expediente: "CDMB-CTO-2026-000001",
      codigoProceso: "CD-CPS-0001-2026",
      profesional: "Laura",
      ruta: rutaExpedienteContractual("exp1"),
    });
    expect(m.asunto).toBe("Solicitud aceptada · CDMB-CTO-2026-000001");
    expect(m.cuerpoHtml).toContain("<strong>CD-CPS-0001-2026</strong>");
    expect(m.cuerpoHtml).toContain("Profesional líder: Laura.");
    expect(m.enlace?.ruta).toBe("/contratacion/expedientes/exp1");
    const sinNumeroProvisional = mensajeSolicitudAceptada({ solicitud: "", objeto: "Apoyo", expediente: "X", codigoProceso: null, profesional: "Laura", ruta: "/x" });
    expect(sinNumeroProvisional.cuerpoHtml).toContain("aceptó la solicitud: Apoyo");
    expect(sinNumeroProvisional.cuerpoHtml).not.toContain("Proceso:");
  });

  it("no le escribe a quien hizo la acción ni repite personas", () => {
    expect(destinatariosSinActor(["a", "b", "a", null, "c"], "b")).toEqual(["a", "c"]);
    expect(destinatariosSinActor(["b"], "b")).toEqual([]);
  });

  it("resume objetos largos", () => {
    expect(resumirObjeto("  Apoyo   profesional ")).toBe("Apoyo profesional");
    const largo = resumirObjeto("x".repeat(500));
    expect(largo).toHaveLength(220);
    expect(largo.endsWith("…")).toBe(true);
  });
});
