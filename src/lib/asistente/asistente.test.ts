import { describe, expect, it } from "vitest";
import { anonimizar, normalizar, raiz, tokens } from "@/lib/asistente/texto";
import { responder } from "@/lib/asistente/buscador";
import { GUIAS, moduloDeRuta, NOMBRE_MODULO, SUGERENCIAS_POR_MODULO, type ModuloAyuda } from "@/lib/asistente/guias";
import { prepararEntrada } from "@/lib/asistente/registro";

const todo = () => true;
const guiaDe = (pregunta: string, puede: (m: ModuloAyuda) => boolean = todo, moduloActual?: ModuloAyuda) => {
  const r = responder(pregunta, { puede, moduloActual });
  return r.tipo === "guia" ? r.guia.id : r.tipo;
};

describe("texto", () => {
  it("normaliza tildes, signos y mayúsculas", () => {
    expect(normalizar("¿Cómo ENVÍO un Memorándum?")).toBe("como envio un memorandum");
  });
  it("lleva sinónimos y conjugaciones a la misma raíz", () => {
    expect(tokens("redactar memos")).toEqual(tokens("crear memorandos"));
    expect(raiz("firmando")).toBe(raiz("firmar"));
  });
  it("quita cédulas, radicados y correos antes de guardar", () => {
    const t = anonimizar("radicado 2026-00123 de la cédula 1.098.765.432 y correo pepe@cdmb.gov.co");
    expect(t).not.toMatch(/\d{3}/);
    expect(t).not.toContain("pepe@");
  });
});

describe("responde en lenguaje natural", () => {
  const casos: [string, string][] = [
    ["cómo hago un memo", "memorando-crear"],
    ["quiero mandar un memorando a todos", "memorando-masivo"],
    ["¿cómo respondo un memo?", "memorando-responder"],
    ["me pidieron firmar un memorando", "memorando-proyecto-reviso"],
    ["yo ya firmé y el otro no ha firmado", "firmas-en-espera"],
    ["como radico un tramite", "tramite-radicar"],
    ["como asigno un expediente", "tramite-asignar"],
    ["como programo una vista", "visita-programar"], // con error de digitación
    ["la visita sin internet", "visita-hoja"],
    ["donde veo el mapa", "visor-tramites"],
    ["como creo un contrato en gecon", "gecon-nuevo-expediente"],
    ["como subo el informe mensual", "gecon-documentos-informes"],
    ["como registro un contratista", "gecon-contratista"],
    ["radicar una carta que llegó", "sgdea-radicar-recibida"],
    ["necesito mandarle un oficio a la alcaldía", "sgdea-radicar-enviada"],
    ["cambiar mi clave", "mi-cuenta-contrasena"],
    ["cuánto pesa máximo un archivo", "tamano-archivos"],
    ["cómo saco un reporte en excel", "exportar-excel"],
    ["dónde está el manual", "manuales"],
    ["convertir solicitud vital", "vital-convertir"],
    ["qué es el SIC", "que-es-sic"],
    ["me sale un error", "soporte-errores"],
    ["cómo cierro sesión", "sesion"],
    ["dónde llegan las PQRSD", "pqrsd"],
    ["soy supervisor qué debo hacer", "gecon-supervisor"],
    ["cargar una prórroga", "gecon-modificaciones"],
    ["quién hizo un cambio", "admin-auditoria"],
    ["la firma electrónica es válida legalmente", "firma-electronica-validez"],
    ["qué datos puedes buscar", "buscar-datos-asistente"],
  ];
  it.each(casos)("«%s» → %s", (pregunta, esperada) => {
    expect(guiaDe(pregunta)).toBe(esperada);
  });

  it("charla: saludo, agradecimiento y quién es", () => {
    expect(responder("hola", { puede: todo }).tipo).toBe("charla");
    expect(responder("muchas gracias", { puede: todo }).tipo).toBe("charla");
    expect(responder("¿qué puedes hacer?", { puede: todo }).tipo).toBe("charla");
  });

  it("no inventa cuando no sabe, pero ofrece por dónde seguir", () => {
    const r = responder("receta de arepas de choclo", { puede: todo });
    expect(r.tipo).toBe("sin-respuesta");
    if (r.tipo === "sin-respuesta") expect(r.opciones.length).toBeGreaterThan(0);
  });

  it("pregunta «¿se refiere a…?» cuando hay varias opciones", () => {
    const r = responder("borrador", { puede: todo });
    expect(r.tipo).toBe("aclarar");
    if (r.tipo === "aclarar") expect(r.opciones.length).toBeGreaterThan(1);
  });

  it("entiende un seguimiento corto con la pregunta anterior", () => {
    const r = responder("¿y para responderlo?", { puede: todo, anterior: "cómo hago un memorando" });
    expect(r.tipo === "guia" && r.guia.id).toBe("memorando-responder");
  });

  it("no muestra pasos de un módulo que la persona no tiene", () => {
    const r = responder("como creo un contrato en gecon", { puede: (m) => m !== "GECON" });
    expect(r.tipo).toBe("guia");
    if (r.tipo === "guia") {
      expect(r.sinAcceso).toBe(true);
      expect(r.relacionadas).toEqual([]);
    }
  });

  it("prefiere la guía del módulo donde está la persona", () => {
    expect(guiaDe("donde esta el buzon de firmas", todo, "GECON")).toBe("gecon-firmar");
    expect(guiaDe("donde esta el buzon de firmas", todo, "SGDEA")).toBe("sgdea-firmas");
  });
});

describe("base de guías", () => {
  it("ids únicos, relacionadas existentes y enlaces internos", () => {
    const ids = new Set(GUIAS.map((g) => g.id));
    expect(ids.size).toBe(GUIAS.length);
    for (const g of GUIAS) {
      for (const r of g.relacionadas ?? []) expect(ids.has(r), `${g.id} → ${r}`).toBe(true);
      for (const e of g.enlaces ?? []) expect(e.href.startsWith("/"), `${g.id}: ${e.href}`).toBe(true);
      expect(g.preguntas.length).toBeGreaterThan(0);
    }
  });
  it("cada módulo tiene sugerencias y nombre", () => {
    for (const m of Object.keys(NOMBRE_MODULO) as ModuloAyuda[]) expect(SUGERENCIAS_POR_MODULO[m].length).toBeGreaterThan(0);
  });
  it("las sugerencias de cada módulo tienen respuesta", () => {
    for (const [m, sug] of Object.entries(SUGERENCIAS_POR_MODULO) as [ModuloAyuda, string[]][])
      for (const s of sug) expect(responder(s, { puede: todo, moduloActual: m }).tipo, `${m}: ${s}`).not.toBe("sin-respuesta");
  });
  it("ubica el módulo por la ruta", () => {
    expect(moduloDeRuta("/memorandos/nuevo")).toBe("MEMORANDOS");
    expect(moduloDeRuta("/contratacion/expedientes/1")).toBe("GECON");
    expect(moduloDeRuta("/expedientes")).toBe("TRAMITES");
    expect(moduloDeRuta("/tramites-ambientales")).toBe("TRAMITES");
    expect(moduloDeRuta("/")).toBe("GENERAL");
  });
});

describe("registro anónimo", () => {
  it("guarda solo pregunta limpia, módulo y motivo", () => {
    const e = prepararEntrada({ pregunta: "expediente 2026-0045 de 1098765432", modulo: "TRAMITES", motivo: "otro", guia: "x;rm" }, Object.keys(NOMBRE_MODULO));
    expect(e).not.toBeNull();
    expect(e!.pregunta).not.toMatch(/\d{3}/);
    expect(e!.motivo).toBe("sin-respuesta");
    expect(e!.guia).toBeUndefined();
    expect(Object.keys(e!).sort()).toEqual(["fecha", "modulo", "motivo", "pregunta"]);
  });
  it("descarta entradas vacías o con módulo inventado", () => {
    expect(prepararEntrada({ pregunta: "  ", modulo: "X", motivo: "" }, ["GENERAL"])).toBeNull();
    expect(prepararEntrada({ pregunta: "hola mundo", modulo: "X", motivo: "" }, ["GENERAL"])!.modulo).toBe("GENERAL");
  });
});
