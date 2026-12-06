import { describe, expect, it } from "vitest";
import { CLAVES_MATRIZ, definicionAviso } from "@/lib/avisos-correo";
import { plantillaDeEvento } from "@/lib/plantillas-correo-base";
import { contenidoCasoCuenta, correoMesaAyuda, mensajeCuentaDominio, PREFIJO_CASO_CUENTA, tituloCasoCuenta, type DatosCuentaDominio } from "@/lib/gecon-cuenta-dominio";

const DATOS: DatosCuentaDominio = {
  nombre: "Ana <Pérez>",
  documento: "1098765432",
  expediente: "CDMB-CTO-2026-000007",
  codigoProceso: "CD-CPS-0007-2026",
  objeto: "Apoyo profesional en evaluación",
  dependencia: "SEYCA",
  profesional: "Carlos Méndez",
  enlace: "https://sic.cdmb.gov.co/contratacion/expedientes/abc",
};

describe("caso de cuenta de dominio en la Mesa de Ayuda", () => {
  it("el título empieza como lo espera la regla de GLPI que lo asigna a Soporte TI", () => {
    expect(PREFIJO_CASO_CUENTA).toBe("[SIC] Cuenta de dominio");
    expect(tituloCasoCuenta(DATOS)).toBe("[SIC] Cuenta de dominio para contratista: Ana <Pérez> (1098765432)");
  });

  it("el contenido lleva los datos escapados, el employeeID y el enlace", () => {
    const html = contenidoCasoCuenta(DATOS);
    expect(html).toContain("<strong>Ana &lt;Pérez&gt;</strong>, documento <strong>1098765432</strong>");
    expect(html).toContain("Expediente: <strong>CDMB-CTO-2026-000007</strong> · Proceso: <strong>CD-CPS-0007-2026</strong>.");
    expect(html).toContain("Profesional líder (Oficina de Contratación): Carlos Méndez.");
    expect(html).toContain("«ID de empleado» (employeeID)");
    expect(html).toContain('<a href="https://sic.cdmb.gov.co/contratacion/expedientes/abc">');
    const sinOpcionales = contenidoCasoCuenta({ ...DATOS, codigoProceso: null, dependencia: null, profesional: null, enlace: null, objeto: "" });
    expect(sinOpcionales).not.toMatch(/Proceso:|Dependencia|Profesional|Objeto|<a /);
  });

  it("el respaldo por correo es un aviso de GECON con su plantilla", () => {
    expect(CLAVES_MATRIZ.filter((c) => c.endsWith(".CUENTA_DOMINIO_SOLICITADA"))).toEqual(["GECON.CUENTA_DOMINIO_SOLICITADA"]);
    expect(definicionAviso("CUENTA_DOMINIO_SOLICITADA").categoria).toBe("SOLICITUDES");
    expect(plantillaDeEvento("CUENTA_DOMINIO_SOLICITADA", "GECON")).toBe("CUENTA_DOMINIO_SOLICITADA");
    const m = mensajeCuentaDominio(DATOS, "/contratacion/expedientes/abc");
    expect(m.asunto).toBe("Cuenta de dominio para contratista: Ana <Pérez> (1098765432) · SIC");
    expect(m.cuerpoHtml).toContain("<strong>Ana &lt;Pérez&gt;</strong>, documento <strong>1098765432</strong>");
    expect(m.cuerpoHtml).toContain("Profesional líder: Carlos Méndez.");
    expect(m.enlace).toEqual({ texto: "Abrir el expediente", ruta: "/contratacion/expedientes/abc" });
  });

  it("toma el correo de la Mesa de Ayuda del entorno, solo si es válido", () => {
    expect(correoMesaAyuda({})).toBeNull();
    expect(correoMesaAyuda({ MESA_AYUDA_CORREO: "no es correo" })).toBeNull();
    expect(correoMesaAyuda({ MESA_AYUDA_CORREO: " MesaDeAyuda@cdmb.gov.co " })).toBe("mesadeayuda@cdmb.gov.co");
  });
});
