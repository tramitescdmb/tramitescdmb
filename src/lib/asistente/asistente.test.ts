import { describe, expect, it } from "vitest";
import { anonimizar, normalizar, raiz, tokens } from "@/lib/asistente/texto";
import { guiaEnAmbito, relacionadasDe, responder } from "@/lib/asistente/buscador";
import { DATOS_DE_MODULO } from "@/lib/asistente/consulta";
import { GUIAS_RED, TEMAS_RED } from "@/lib/asistente/guias-red-monitoreo";
import { GUIAS, moduloDeRuta, NOMBRE_MODULO, SUGERENCIAS_POR_MODULO, type ModuloAyuda } from "@/lib/asistente/guias";
import { prepararEntrada } from "@/lib/asistente/registro";

const todo = () => true;
const guiaDe = (pregunta: string, puede: (m: ModuloAyuda) => boolean = todo, moduloActual?: ModuloAyuda) => {
  const r = responder(pregunta, { puede, tiene: todo, moduloActual });
  return r.tipo === "guia" ? r.guia.id : r.tipo;
};
const moduloDe = (id: string) => GUIAS.find((g) => g.id === id)!.modulo;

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
    ["dónde veo los contratos cerrados", "gecon-archivo"],
    ["nueva solicitud de prestación de servicios", "gecon-prestacion-servicios"],
    ["quién hizo un cambio", "admin-auditoria"],
    ["la firma electrónica es válida legalmente", "firma-electronica-validez"],
    ["qué datos puedes buscar", "buscar-datos-asistente"],
    ["cómo hago el informe del mes", "gecon-informe-mes"],
    ["cómo cargo mi propuesta", "gecon-propuesta-oferente"],
    ["en qué paso va cada contrato", "gecon-seguimiento-cdcps"],
    ["qué cuentas debo pagar", "gecon-cuentas-por-pagar"],
    ["cómo apruebo el pago del contratista", "gecon-aprobar-pago"],
    ["cómo descargo todo el expediente en un solo PDF", "gecon-pdf-unico"],
    ["evaluación del proveedor", "gecon-postcontractual-cdcps"],
    ["cómo pido la cuenta de dominio del contratista", "gecon-cuenta-dominio"],
    ["asignar el abogado de la propuesta", "gecon-verificar-propuesta"],
    ["cómo pongo negrilla en el memorando", "memorando-editor-vista"],
    ["no tengo permiso para enviar memorandos", "memorando-solo-borradores"],
    ["dónde veo los trámites que están en estudio", "tramites-en-estudio"],
    ["qué son las categorías de búsqueda", "nv-categorias-busqueda"],
    ["cómo publico una noticia", "nv-noticias"],
    ["qué documentos son obligatorios para radicar concesión de aguas", "concesion-aguas-pasos"],
    ["documentos obligatorios ocupación de cauces", "ocupacion-cauces-pasos"],
    ["no me deja radicar faltan documentos", "tramite-radicar"],
    ["qué cargo necesito para avanzar", "tramite-requisitos-persona"],
    ["pueden varias personas tener el mismo cargo", "tramite-cargos-varias-personas"],
    ["el plazo de 10 días bloquea el paso", "tramite-plazos"],
    ["no me deja completar el paso falta la visita", "tramite-falta-visita"],
    ["cómo marco información adicional requerida", "tramite-estado-manual"],
    ["cómo cierro el expediente", "tramite-finalizar"],
  ];
  // Cada pregunta se hace desde el módulo de la guía esperada (las generales, desde el inicio).
  it.each(casos)("«%s» → %s", (pregunta, esperada) => {
    expect(guiaDe(pregunta, todo, moduloDe(esperada))).toBe(esperada);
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
    const r = responder("borrador", { puede: todo, tiene: todo, moduloActual: "MEMORANDOS" });
    expect(r.tipo).toBe("aclarar");
    if (r.tipo === "aclarar") expect(r.opciones.length).toBeGreaterThan(1);
  });

  it("entiende un seguimiento corto con la pregunta anterior", () => {
    const r = responder("¿y para responderlo?", { puede: todo, moduloActual: "MEMORANDOS", anterior: "cómo hago un memorando" });
    expect(r.tipo === "guia" && r.guia.id).toBe("memorando-responder");
  });

  it("no muestra pasos de un módulo que la persona no tiene", () => {
    for (const donde of ["GENERAL", "TRAMITES"] as ModuloAyuda[]) {
      const r = responder("como creo un contrato en gecon", { puede: (m) => m !== "GECON", tiene: todo, moduloActual: donde });
      expect(r.tipo === "guia" && r.guia.modulo === "GECON").toBe(false);
      expect(r.tipo).not.toBe("otro-modulo");
    }
  });
});

describe("solo el módulo donde está la persona", () => {
  it("en el inicio no responde con guías de un módulo: indica a cuál ir", () => {
    const r = responder("como creo un contrato en gecon", { puede: todo, tiene: todo, moduloActual: "GENERAL" });
    expect(r.tipo).toBe("otro-modulo");
    if (r.tipo === "otro-modulo") expect(r.modulo).toBe("GECON");
  });

  it("desde otro módulo tampoco muestra pasos ajenos", () => {
    const r = responder("como creo un contrato en gecon", { puede: todo, tiene: todo, moduloActual: "TRAMITES" });
    expect(r.tipo).toBe("otro-modulo");
    expect(guiaDe("como radico una carta que llego", todo, "MEMORANDOS")).toBe("otro-modulo");
  });

  it("al cambiar de módulo responde sobre ese módulo", () => {
    expect(guiaDe("donde esta el buzon de firmas", todo, "GECON")).toBe("gecon-firmar");
    expect(guiaDe("donde esta el buzon de firmas", todo, "SGDEA")).toBe("sgdea-firmas");
  });

  it("ninguna respuesta trae guías, opciones ni relacionadas de otro módulo", () => {
    const modulos = Object.keys(NOMBRE_MODULO) as ModuloAyuda[];
    const preguntas = [...GUIAS.flatMap((g) => g.preguntas.slice(0, 2)), "borrador", "firmar", "buscar", "expediente", "informe"];
    for (const m of modulos)
      for (const q of preguntas) {
        const r = responder(q, { puede: todo, tiene: todo, moduloActual: m });
        const guias = r.tipo === "guia" ? [r.guia, ...r.relacionadas] : r.tipo === "aclarar" ? r.opciones : r.tipo === "sin-respuesta" ? r.opciones : [];
        for (const g of guias) expect(guiaEnAmbito(g, m), `${m}: «${q}» → ${g.id}`).toBe(true);
      }
    // Recorre todas las guías en todos los módulos: tarda ~4 s en local y más de 5 s en CI.
  }, 30_000);

  it("si la persona no tiene el módulo donde está, solo ayuda general", () => {
    const r = responder("como creo un contrato", { puede: (m) => m !== "GECON", tiene: todo, moduloActual: "GECON" });
    expect(r.tipo === "guia" && r.guia.modulo === "GECON").toBe(false);
  });

  it("solo busca datos dentro de un módulo con datos", () => {
    expect(DATOS_DE_MODULO.GENERAL).toEqual([]);
    expect(DATOS_DE_MODULO.ADMIN).toEqual([]);
    expect(DATOS_DE_MODULO.GECON).toEqual(["GECON", "CONTRATISTAS"]);
    expect(DATOS_DE_MODULO.TRAMITES).toEqual(["TRAMITES", "SOLICITANTES"]);
    expect(DATOS_DE_MODULO.RED_MONITOREO).toEqual(["RED_MONITOREO"]);
  });
});

describe("según el rol", () => {
  const nada = () => false;
  it("no muestra los pasos de una acción que su rol no hace", () => {
    const r = responder("convertir solicitud vital", { puede: todo, tiene: nada, moduloActual: "VITAL" });
    expect(r.tipo === "guia" && r.guia.id === "vital-convertir" ? r.sinAcceso : true).toBe(true);
    const ok = responder("convertir solicitud vital", { puede: todo, tiene: (c) => c === "VITAL_CONVERTIR", moduloActual: "VITAL" });
    expect(ok.tipo === "guia" && ok.guia.id === "vital-convertir" && !ok.sinAcceso).toBe(true);
  });

  it("no ofrece como opción ni relacionada una guía de otro rol", () => {
    for (const g of GUIAS) for (const r of relacionadasDe(g, g.modulo, { puede: todo, tiene: nada })) expect(r.requiere, `${g.id} → ${r.id}`).toBeUndefined();
    const r = responder("expedientes", { puede: todo, tiene: nada, moduloActual: "TRAMITES" });
    if (r.tipo === "aclarar" || r.tipo === "sin-respuesta") for (const g of r.opciones) expect(g.requiere).toBeUndefined();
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
      for (const s of sug) expect(responder(s, { puede: todo, tiene: todo, moduloActual: m }).tipo, `${m}: ${s}`).toMatch(/^(guia|aclarar)$/);
  });
  it("ubica el módulo por la ruta", () => {
    expect(moduloDeRuta("/memorandos/nuevo")).toBe("MEMORANDOS");
    expect(moduloDeRuta("/contratacion/expedientes/1")).toBe("GECON");
    expect(moduloDeRuta("/expedientes")).toBe("TRAMITES");
    expect(moduloDeRuta("/tramites-ambientales")).toBe("TRAMITES");
    expect(moduloDeRuta("/tramites-ambientales/en-estudio")).toBe("TRAMITES");
    expect(moduloDeRuta("/negocios-verdes/admin/noticias")).toBe("NEGOCIOS_VERDES");
    expect(moduloDeRuta("/red-monitoreo/tablero")).toBe("RED_MONITOREO");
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

describe("archivo físico, correo y copias en el SGDEA", () => {
  const casos: [string, string][] = [
    ["en que caja esta el expediente", "archivo-fisico-donde-esta"],
    ["como asigno un expediente a una caja", "archivo-fisico-ubicar"],
    ["como registro un expediente que solo esta en papel", "archivo-fisico-abrir"],
    ["ya digitalice el expediente como doy de baja la caja", "archivo-fisico-digitalizar"],
    ["como creo un armario con estantes y cajas", "archivo-fisico-armar"],
    ["imprimir el rotulo de la caja", "archivo-fisico-rotulo"],
    ["como radico un correo electronico", "sgdea-captura-correo"],
    ["como conecto un buzon de correo para radicar", "sgdea-buzon-correo"],
    ["donde esta la matriz moreq", "sgdea-matriz-manual"],
    ["donde veo las copias de seguridad", "sgdea-copias-indicadores"],
    ["que es pdf/a", "sgdea-formatos-preservacion"],
    ["donde veo las copias pdf/a", "sgdea-formatos-preservacion"],
    ["que es oai-pmh", "sgdea-interoperabilidad"],
    ["direccion del servicio cmis", "sgdea-interoperabilidad"],
    ["como exporto un expediente completo", "sgdea-exportar-expediente"],
    ["migrar un expediente a otro sistema", "sgdea-exportar-expediente"],
    ["como conecto un escaner al sgdea", "sgdea-escaneres"],
    ["un documento escaneado quedo sin asignar", "sgdea-escaneres"],
    ["que es el ocr", "sgdea-reconocimiento-texto"],
    ["como activo o desactivo el ocr", "sgdea-complementos"],
    ["un documento en varias subseries sin duplicarlo", "sgdea-clasificacion-adicional"],
    ["que es el tomo 2 de 3", "sgdea-tomos"],
    ["cuanto espacio ocupa el sgdea", "sgdea-almacenamiento"],
  ];
  it.each(casos)("«%s» → %s", (pregunta, id) => {
    expect(guiaDe(pregunta, todo, "SGDEA")).toBe(id);
  });
});

describe("Red de monitoreo", () => {
  it.each([
    ["por qué toda la serie empieza en 2022", "red-periodo"],
    ["como bajo los datos a excel", "red-descargar"],
    ["cual es el limite de pm2.5", "red-limites-aire"],
    ["que es el ica7", "red-ica7"],
    ["que significa eutrofico", "red-indices-contaminacion"],
    ["que es el icomo", "red-indices-contaminacion"],
    ["como genero el informe mensual del aire", "red-informes"],
    ["cuando se declara alerta por contaminacion", "red-niveles"],
    ["que estaciones dejaron de reportar", "red-estado"],
    ["por que no salen datos", "red-sin-datos"],
    ["como veo el rio de oro", "red-rios"],
    ["donde esta el visor del mapa", "red-visor"],
    ["como saco el reporte de una zona", "red-visor"],
    ["con que norma se evalua el agua", "red-normativa"],
    ["que es la dbo5", "red-parametros"],
    ["que son los coliformes fecales", "red-parametros"],
    ["que articulo aplica", "red-normativa"],
    ["que resolucion aplica al rio frio", "red-normativa"],
    ["que estaciones cumplen la norma", "red-limites-aire"],
    ["que algoritmos usa la mineria de datos", "red-algoritmos"],
    ["que algoritmo usa el comportamiento semanal", "red-alg-semanal"],
    ["comportamiento semanal de que", "red-alg-semanal"],
    ["que mide el calendario del ica del aire", "red-alg-calendario"],
    ["que demuestra la evolucion anual", "red-alg-anual"],
    ["que algoritmo usa el comportamiento mensual", "red-alg-mensual"],
    ["que es la prueba de mann-whitney", "red-alg-lluvia"],
    ["que mide las excedencias del limite", "red-alg-excedencias"],
    ["que mide la proporcion de pm2.5 en el pm10", "red-alg-proporcion"],
    ["que es un valor atipico", "red-alg-atipicos"],
    ["que es la correlacion de spearman", "red-alg-asociacion"],
    ["que es k-medias", "red-alg-comparacion"],
    ["que efecto tiene el fenomeno de el nino", "red-alg-enso"],
    ["como veo la grafica de un parametro", "red-consultar"],
    ["como armo un informe personalizado", "red-constructor"],
    ["como cambio las fechas", "red-periodo"],
    ["como veo la lluvia de un municipio", "red-satelitales"],
    ["filtrar los datos satelitales por municipio", "red-satelitales"],
    ["cuanto llovio en giron", "red-satelitales"],
    ["que temperatura hubo en vetas", "red-satelitales"],
    ["bucaramanga estuvo mas caliente de lo normal", "red-satelitales"],
    ["como esta cada municipio", "red-panorama"],
    ["ficha ambiental de un municipio", "red-municipio"],
    ["como se calcula la carga contaminante", "red-cargas"],
  ])("«%s» → %s", (pregunta, id) => {
    expect(guiaDe(pregunta, todo, "RED_MONITOREO")).toBe(id);
  });

  it("la página de ayuda muestra todas las guías, una vez cada una", () => {
    expect(TEMAS_RED.flatMap((t) => t.guias).sort()).toEqual(GUIAS_RED.map((g) => g.id).sort());
  });
});
