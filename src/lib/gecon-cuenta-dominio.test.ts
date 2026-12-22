import { describe, expect, it } from "vitest";
import { CLAVES_MATRIZ, definicionAviso } from "@/lib/avisos-correo";
import { plantillaDeEvento } from "@/lib/plantillas-correo-base";
import { correoOferenteValido, faltantesDeDatos, finEstimado, leerPlazo, plazoDelRt } from "@/lib/gecon-solicitud";
import { contenidoCasoCuenta, correoMesaAyuda, esPasoDeInvitacion, fechasDelCaso, mensajeCuentaDominio, mensajeInvitacionOferente, PREFIJO_CASO_CUENTA, tituloCasoCuenta, type DatosCuentaDominio } from "@/lib/gecon-cuenta-dominio";

const DATOS: DatosCuentaDominio = {
  nombre: "Ana <Pérez>",
  documento: "1098765432",
  correo: "ana.perez@gmail.com",
  dependencia: "SEYCA",
  fechaInicio: new Date(Date.UTC(2026, 11, 6)),
  fechaFin: new Date(Date.UTC(2027, 5, 6)),
  fechasEstimadas: true,
  plazo: "6 meses",
  cuentaExistente: null,
  expediente: "CDMB-CTO-2026-000007",
  codigoProceso: "CD-CPS-0007-2026",
  objeto: "Apoyo profesional en evaluación",
  profesional: "Carlos Méndez",
  enlace: "https://sic.cdmb.gov.co/contratacion/expedientes/abc",
};

describe("caso de cuenta de dominio en la Mesa de Ayuda", () => {
  it("el título empieza como lo espera la regla de GLPI que lo asigna a Soporte TI", () => {
    expect(PREFIJO_CASO_CUENTA).toBe("[SIC] Cuenta de dominio");
    expect(tituloCasoCuenta(DATOS)).toBe("[SIC] Cuenta de dominio para contratista: Ana <Pérez> (1098765432)");
  });

  it("el contenido lleva nombre, documento, correo, dependencia, fechas y expiración, escapados", () => {
    const html = contenidoCasoCuenta(DATOS);
    expect(html).toContain("solicita crear la cuenta de dominio");
    expect(html).toContain("<strong>Nombre completo:</strong> Ana &lt;Pérez&gt;<br><strong>Documento:</strong> 1098765432<br><strong>Correo personal:</strong> ana.perez@gmail.com<br><strong>Dependencia:</strong> SEYCA");
    expect(html).toContain("<strong>Fecha de inicio:</strong> 06 de diciembre de 2026 (estimada con el plazo del RT)");
    expect(html).toContain("<strong>Fecha de finalización:</strong> 06 de junio de 2027 (estimada con el plazo del RT)<br><strong>Plazo del RT:</strong> 6 meses");
    expect(html).toContain("Ponga a la cuenta fecha de expiración el 06 de junio de 2027.");
    expect(html).toContain("«ID de empleado» (employeeID)");
    expect(html).toContain("<strong>Expediente:</strong> CDMB-CTO-2026-000007 · <strong>Proceso:</strong> CD-CPS-0007-2026<br><strong>Objeto:</strong> Apoyo profesional en evaluación<br><strong>Profesional líder (Oficina de Contratación):</strong> Carlos Méndez");
    expect(html).toContain('<a href="https://sic.cdmb.gov.co/contratacion/expedientes/abc">');
    const conCuenta = contenidoCasoCuenta({ ...DATOS, cuentaExistente: "aperez@cdmb.gov.co", fechasEstimadas: false, correo: null });
    expect(conCuenta).toContain("solicita reactivar la cuenta de dominio");
    expect(conCuenta).toContain("Ya tiene cuenta en el SIC (aperez@cdmb.gov.co)");
    expect(conCuenta).toContain("<strong>Correo personal:</strong> no registrado");
    expect(conCuenta).not.toContain("estimada");
    expect(contenidoCasoCuenta({ ...DATOS, fechaFin: null })).toContain("<strong>Fecha de finalización:</strong> por definir");
  });

  it("fechas del caso: las del contrato si están; si no, el día del pedido más el plazo del RT", () => {
    const reales = { fechaInicio: new Date(Date.UTC(2027, 0, 15)), fechaFinEstimada: new Date(Date.UTC(2027, 6, 14)) };
    expect(fechasDelCaso(reales, "6 meses")).toEqual({ fechaInicio: reales.fechaInicio, fechaFin: reales.fechaFinEstimada, fechasEstimadas: false });
    // Pedida el 6-dic-2026 a las 9 p. m. en Bogotá (7-dic en UTC): cuenta el día en Colombia.
    const aceptada = new Date("2026-12-07T02:00:00Z");
    expect(fechasDelCaso({ fechaInicio: null, fechaFinEstimada: null }, "seis (6) meses", aceptada)).toEqual({
      fechaInicio: new Date(Date.UTC(2026, 11, 6)),
      fechaFin: new Date(Date.UTC(2027, 5, 6)),
      fechasEstimadas: true,
    });
    expect(fechasDelCaso({ fechaInicio: null, fechaFinEstimada: null }, "no sé", aceptada).fechaFin).toBeNull();
  });

  it("el respaldo por correo es un aviso de GECON con su plantilla", () => {
    expect(CLAVES_MATRIZ.filter((c) => c.endsWith(".CUENTA_DOMINIO_SOLICITADA"))).toEqual(["GECON.CUENTA_DOMINIO_SOLICITADA"]);
    expect(definicionAviso("CUENTA_DOMINIO_SOLICITADA").categoria).toBe("SOLICITUDES");
    expect(plantillaDeEvento("CUENTA_DOMINIO_SOLICITADA", "GECON")).toBe("CUENTA_DOMINIO_SOLICITADA");
    const m = mensajeCuentaDominio(DATOS, "/contratacion/expedientes/abc");
    expect(m.asunto).toBe("Cuenta de dominio para contratista: Ana <Pérez> (1098765432) · SIC");
    expect(m.cuerpoHtml).toContain("<strong>Nombre completo:</strong> Ana &lt;Pérez&gt;<br><strong>Documento:</strong> 1098765432<br><strong>Correo personal:</strong> ana.perez@gmail.com");
    expect(m.cuerpoHtml).toContain("<strong>Fecha de finalización:</strong> 06 de junio de 2027 (estimada)<br><strong>Plazo del RT:</strong> 6 meses");
    expect(m.cuerpoHtml).toContain("Ponga a la cuenta fecha de expiración el 06 de junio de 2027.");
    expect(m.cuerpoHtml).toContain("Profesional líder: Carlos Méndez.");
    expect(m.cuerpoHtml).not.toContain("Ya tiene cuenta");
    expect(m.enlace).toEqual({ texto: "Abrir el expediente", ruta: "/contratacion/expedientes/abc" });
  });

  it("se pide al publicar la invitación (paso del flujo CD-CPS), no al elaborar el anexo a la invitación", () => {
    expect(esPasoDeInvitacion("Crear el proceso y publicar la invitación en SECOP II", "Invitación publicada")).toBe(true);
    expect(esPasoDeInvitacion("Paso renombrado", "Invitación publicada")).toBe(true);
    expect(esPasoDeInvitacion("Elaborar estudio previo y anexo a la invitación", "Enviar a revisión del Jefe")).toBe(false);
    expect(esPasoDeInvitacion("Revisar y aprobar análisis del sector, estudio previo y anexo", "Aprobar")).toBe(false);
  });

  it("toma el correo de la Mesa de Ayuda del entorno, solo si es válido", () => {
    expect(correoMesaAyuda({})).toBeNull();
    expect(correoMesaAyuda({ MESA_AYUDA_CORREO: "no es correo" })).toBeNull();
    expect(correoMesaAyuda({ MESA_AYUDA_CORREO: " MesaDeAyuda@cdmb.gov.co " })).toBe("mesadeayuda@cdmb.gov.co");
  });
});

describe("plazo del RT y datos del oferente", () => {
  it("lee el plazo como lo escriben en el RT", () => {
    expect(leerPlazo("6 meses")).toEqual({ meses: 6, dias: 0 });
    expect(leerPlazo("seis (6) meses contados a partir del acta de inicio")).toEqual({ meses: 6, dias: 0 });
    expect(leerPlazo("180 días calendario")).toEqual({ meses: 0, dias: 180 });
    expect(leerPlazo("5 meses y 15 días")).toEqual({ meses: 5, dias: 15 });
    expect(leerPlazo("1 año")).toEqual({ meses: 12, dias: 0 });
    expect(leerPlazo("Hasta el 31 de diciembre de 2026")).toEqual({ hasta: { anio: 2026, mes: 12, dia: 31 } });
    expect(leerPlazo("hasta el 30/06/2027")).toEqual({ hasta: { anio: 2027, mes: 6, dia: 30 } });
    expect(leerPlazo("hasta el 15 de marzo")).toEqual({ hasta: { anio: null, mes: 3, dia: 15 } });
    expect(leerPlazo("el que se requiera")).toBeNull();
    expect(leerPlazo("")).toBeNull();
  });

  it("calcula el fin estimado sin pasarse de fin de mes", () => {
    const d = (y: number, m: number, dia: number) => new Date(Date.UTC(y, m - 1, dia));
    expect(finEstimado(d(2026, 12, 6), { meses: 6, dias: 0 })).toEqual(d(2027, 6, 6));
    expect(finEstimado(d(2026, 8, 31), { meses: 6, dias: 0 })).toEqual(d(2027, 2, 28));
    expect(finEstimado(d(2026, 12, 6), { meses: 0, dias: 180 })).toEqual(d(2027, 6, 4));
    expect(finEstimado(d(2026, 12, 6), { hasta: { anio: 2027, mes: 6, dia: 30 } })).toEqual(d(2027, 6, 30));
    expect(finEstimado(d(2026, 12, 6), { hasta: { anio: null, mes: 3, dia: 15 } })).toEqual(d(2027, 3, 15));
  });

  it("para radicar exige nombre, documento, correo personal, profesión y un plazo legible", () => {
    const completo = { oferenteNombre: "Ana Pérez", oferenteDocumento: "1098765432", oferenteCorreo: "ana@gmail.com", oferenteProfesion: "Ingeniera de Sistemas", plazo: "6 meses" };
    expect(faltantesDeDatos(completo)).toEqual([]);
    expect(faltantesDeDatos({ oferenteNombre: null, oferenteDocumento: " ", oferenteCorreo: "ana@", oferenteProfesion: " ", plazo: null })).toEqual([
      "Falta el nombre completo del oferente.",
      "Falta el documento del oferente.",
      "Falta el correo personal del oferente.",
      "Falta confirmar la profesión del oferente (según su título).",
      "Falta el plazo estimado del RT.",
    ]);
    expect(faltantesDeDatos({ ...completo, plazo: "lo que dure" })[0]).toMatch(/^No se entiende el plazo «lo que dure»/);
    expect(correoOferenteValido("Ana.Perez@Gmail.com")).toBe(true);
    expect(correoOferenteValido("ana perez@gmail.com")).toBe(false);
  });
});

describe("plazo tomado del RT (A-BS-FO85)", () => {
  // Texto como lo extrae el SIC del RT en PDF (formato oficial, casilla «Plazo» de «Condiciones del contrato»).
  const rt = (plazo: string) =>
    `ESPECIFICACIONES TÉCNICAS … CONDICIONES DEL CONTRATO Plazo ${plazo} Valor Precios unitarios Forma en que se calculó_: CORPORACIÓN AUTÓNOMA REGIONAL`;

  it("lee la casilla «Plazo» de «Condiciones del contrato»", () => {
    expect(plazoDelRt(rt("Seis (6) meses contados a partir de la suscripción del acta de inicio"))).toBe("Seis (6) meses contados a partir de la suscripción del acta de inicio");
    expect(plazoDelRt(rt("Hasta el 31 de diciembre de 2026"))).toBe("Hasta el 31 de diciembre de 2026");
    expect(leerPlazo(plazoDelRt(rt("Seis (6) meses contados a partir de la suscripción del acta de inicio")))).toEqual({ meses: 6, dias: 0 });
  });

  it("si la casilla está vacía o el RT no tiene texto (escaneado), no inventa un plazo", () => {
    expect(plazoDelRt(rt(""))).toBeNull();
    expect(plazoDelRt(rt("________"))).toBeNull();
    expect(plazoDelRt("")).toBeNull();
    expect(plazoDelRt(null)).toBeNull();
  });
});

describe("aviso de la invitación al oferente", () => {
  it("está en la matriz de GECON, con su plantilla, y dice que TI entrega la cuenta sin enviar contraseñas", () => {
    expect(CLAVES_MATRIZ.filter((c) => c.endsWith(".INVITACION_OFERENTE"))).toEqual(["GECON.INVITACION_OFERENTE"]);
    expect(plantillaDeEvento("INVITACION_OFERENTE", "GECON")).toBe("INVITACION_OFERENTE");
    const m = mensajeInvitacionOferente(
      { nombre: "Ana <Pérez>", codigoProceso: "CD-CPS-0007-2026", objeto: "Apoyo profesional", dependencia: "SEYCA", profesional: "Carlos Méndez" },
      "/contratacion/expedientes/abc"
    );
    expect(m.asunto).toBe("Invitación a presentar propuesta · CD-CPS-0007-2026");
    expect(m.cuerpoHtml).toContain("Señor(a) <strong>Ana &lt;Pérez&gt;</strong>:");
    // Hasta el número de contrato todo va en GECON: en SECOP II aún no hay nada.
    expect(m.cuerpoHtml).toContain("La invitación y los documentos del proceso están en la plataforma SIC de la CDMB, módulo GECON");
    expect(m.cuerpoHtml).not.toContain("SECOP");
    expect(m.cuerpoHtml).toContain("la Mesa de Ayuda de TI de la CDMB le entregará el usuario y la contraseña");
    expect(m.cuerpoHtml).toContain("nunca le enviará ni le pedirá su contraseña");
    expect(m.enlace).toEqual({ texto: "Ver la invitación en GECON", ruta: "/contratacion/expedientes/abc" });
  });
});
