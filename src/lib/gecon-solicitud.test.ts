import { describe, expect, it } from "vitest";
import type { RolContratacion } from "@/generated/prisma/client";
import * as P from "@/lib/permisos";
import { PERFILES_SEMILLA, matrizSemilla, permisosDeReferencia } from "@/lib/perfiles-equivalencia";
import type { Matriz } from "@/lib/perfiles-catalogo";
import { dependenciaQueAprueba, oficinaDe, type NodoDependencia } from "@/lib/gecon-alcance";
import { construirWhereExpedienteContractual } from "@/lib/contratacion";
import {
  RANURAS_SOLICITUD,
  estadoRanura,
  formatoProfesion,
  profesionSugerida,
  titulosDelDiploma,
  faltantesParaRadicar,
  numeroProvisionalSolicitud,
  participaEnSolicitudes,
  puedeCargarEnRanura,
  puedeCrearSolicitudContrato,
  puedeGestionarSolicitud,
  puedeQuitarDocumentoSolicitud,
  puedeRecibirSolicitud,
  ranuraDeDocumento,
  ranuraPorClave,
  ranuraVisibleEnParcial,
  ranurasQueAplican,
  secuenciaFirmasCoordinadorTh,
  secuenciaFirmasJefe,
  veTodasLasSolicitudes,
  requisitoAdmiteVariosArchivos,
  faltanParaAceptar,
  motivoDeDevolucion,
  revisionDelServidor,
  RANURAS_REVISION_SERVIDOR,
  vistaDeSolicitud,
  type DocumentoDeRanura,
  type SolicitudParaPermisos,
} from "@/lib/gecon-solicitud";

const ARBOL: NodoDependencia[] = [
  { id: "DG", parentId: null, nivel: 0 },
  { id: "ADEI", parentId: "DG", nivel: 1 },
  { id: "SEYCA", parentId: "DG", nivel: 1 },
  { id: "SEYCA-G1", parentId: "SEYCA", nivel: 2 },
  { id: "SAF", parentId: "DG", nivel: 1 },
  { id: "SAF-PRES", parentId: "SAF", nivel: 2 },
];

describe("GECON · quién firma el RT", () => {
  it("un grupo va con su subdirección; la Dirección General es ella misma", () => {
    expect(oficinaDe(ARBOL, "SEYCA-G1")).toBe("SEYCA");
    expect(oficinaDe(ARBOL, "SEYCA")).toBe("SEYCA");
    expect(oficinaDe(ARBOL, "DG")).toBe("DG");
  });

  it("sin configurar, cada oficina aprueba los suyos; con «Dependencias que aprueban», la SAF los de ADEI", () => {
    expect(dependenciaQueAprueba(ARBOL, [], "SEYCA-G1")).toBe("SEYCA");
    expect(dependenciaQueAprueba(ARBOL, [], "ADEI")).toBe("ADEI");
    expect(dependenciaQueAprueba(ARBOL, [{ dependenciaId: "ADEI", apruebaId: "SAF" }], "ADEI")).toBe("SAF");
  });

  it("certificación de Talento Humano: Proyectó quien la carga y firma el coordinador; si la carga el coordinador, solo él", () => {
    expect(secuenciaFirmasCoordinadorTh({ cargaId: "aux", coordinadorId: "coord", cargaEsCoordinador: false })).toEqual([
      { usuarioId: "aux", calidad: "PROYECTO", orden: 1 },
      { usuarioId: "coord", calidad: "PRINCIPAL", orden: 2 },
    ]);
    expect(secuenciaFirmasCoordinadorTh({ cargaId: "coord", coordinadorId: null, cargaEsCoordinador: true })).toEqual([
      { usuarioId: "coord", calidad: "PRINCIPAL", orden: 1 },
    ]);
  });

  it("si aprueba la misma oficina, solo firma su jefe (como antes)", () => {
    expect(secuenciaFirmasJefe({ cargaId: "ug", firmanteId: "jefe", revisorId: null, otraDependenciaAprueba: false })).toEqual([
      { usuarioId: "jefe", calidad: "PRINCIPAL", orden: 1 },
    ]);
  });

  it("ADEI → SAF: Proyectó la Unidad Gestora, Revisó el jefe de ADEI y firma la Subdirectora de la SAF, en ese orden", () => {
    expect(secuenciaFirmasJefe({ cargaId: "ug", firmanteId: "saf", revisorId: "adei", otraDependenciaAprueba: true })).toEqual([
      { usuarioId: "ug", calidad: "PROYECTO", orden: 1 },
      { usuarioId: "adei", calidad: "REVISO", orden: 2 },
      { usuarioId: "saf", calidad: "PRINCIPAL", orden: 3 },
    ]);
  });

  it("nadie firma dos veces: si carga el jefe de la oficina firma solo como Revisó; sin jefe en la oficina no hay Revisó", () => {
    expect(secuenciaFirmasJefe({ cargaId: "adei", firmanteId: "saf", revisorId: "adei", otraDependenciaAprueba: true }).map((p) => p.calidad)).toEqual([
      "REVISO",
      "PRINCIPAL",
    ]);
    expect(secuenciaFirmasJefe({ cargaId: "ug", firmanteId: "saf", revisorId: null, otraDependenciaAprueba: true }).map((p) => p.calidad)).toEqual([
      "PROYECTO",
      "PRINCIPAL",
    ]);
    expect(secuenciaFirmasJefe({ cargaId: "saf", firmanteId: "saf", revisorId: "adei", otraDependenciaAprueba: true }).map((p) => p.usuarioId)).toEqual([
      "adei",
      "saf",
    ]);
  });
});

const roles = (claves: string[]) => claves.map((c) => PERFILES_SEMILLA.find((s) => s.claveOrigen === c)!);
const filas = (m: Matriz) => Object.entries(m).map(([funcionalidad, acciones]) => ({ funcionalidad, acciones }));

function usuario(claves: string[], extra: Partial<P.PermisosUsuario> = {}): P.PermisosUsuario {
  const base = permisosDeReferencia({ tipo: "CONTRATACION", rol: "CONTRATISTA" });
  return {
    ...base,
    porPerfil: new Set(["GECON"]),
    rolesContratacion: new Set(claves.map((c) => c.slice(6) as RolContratacion)),
    matriz: P.construirMatriz(roles(claves).flatMap((s) => filas(matrizSemilla(s))), []),
    contratistaId: null,
    propiosExpedientes: new Set(),
    asignadoExpedientes: new Set(),
    supervisaExpedientes: new Set(),
    dependenciaId: "SEYCA",
    ...extra,
  };
}

const UNIDAD = usuario(["GECON:UNIDAD_GESTORA"], { geconDependenciasUnidad: new Set(["SEYCA", "SEYCA-G1"]) });
const UNIDAD_OTRA = usuario(["GECON:UNIDAD_GESTORA"], { dependenciaId: "ADEI", geconDependenciasUnidad: new Set(["ADEI"]) });
const JEFE = usuario(["GECON:JEFE_DEPENDENCIA"], { geconDependenciasJefe: new Set(["SEYCA", "SEYCA-G1"]) });
const TH = usuario(["GECON:TALENTO_HUMANO"], { dependenciaId: "SG-TH" });
const BANCO = usuario(["GECON:BANCO_PROYECTOS"], { dependenciaId: "ADEI" });
const SERVIDOR = usuario(["GECON:SERVIDOR_DESIGNADO"], { dependenciaId: "OC" });
const CONSULTA = usuario(["GECON:CONSULTA"], { dependenciaId: "DG" });
const ADMIN = { ...usuario([]), esAdmin: true };
const JEFE_CONTR = usuario(["GECON:JEFE_CONTRATACION"], { dependenciaId: "OC" });

const sol = (estado: SolicitudParaPermisos["estado"] = "BORRADOR", aplicaBancoProyectos = false): SolicitudParaPermisos => ({
  dependenciaId: "SEYCA-G1",
  estado,
  aplicaBancoProyectos,
});
const r = (clave: string) => ranuraPorClave(clave)!;

describe("GECON · solicitud de prestación de servicios: qué se carga", () => {
  it("la del Banco de Proyectos solo aplica a proyectos de inversión", () => {
    expect(ranurasQueAplican({ aplicaBancoProyectos: false }).some((x) => x.clave === "banco")).toBe(false);
    expect(ranurasQueAplican({ aplicaBancoProyectos: true }).some((x) => x.clave === "banco")).toBe(true);
  });

  it("las claves son únicas; el RT y el FO86 los carga la dependencia y los firma el jefe; la certificación, Talento Humano (la firma su coordinador)", () => {
    expect(new Set(RANURAS_SOLICITUD.map((x) => x.clave)).size).toBe(RANURAS_SOLICITUD.length);
    expect(r("rt")).toMatchObject({ responsable: "UNIDAD_GESTORA", firma: "JEFE" });
    // A-BS-PR29, act. 1 y 2: la dependencia solicita con el FO86 y Talento Humano expide la certificación (A-BS-FO80, n.º 5 y 6).
    expect(r("fo86")).toMatchObject({ responsable: "UNIDAD_GESTORA", firma: "JEFE", obligatoria: "siempre" });
    expect(r("cert_personal")).toMatchObject({ responsable: "TALENTO_HUMANO", firma: "COORDINADOR_TH", obligatoria: "siempre" });
  });

  it("reconoce la ranura por el requisito del catálogo o por la categoría", () => {
    expect(ranuraDeDocumento({ categoria: null, requisito: { codigoFormato: "A-BS-FO85", nombre: "Requerimiento técnico" } })?.clave).toBe("rt");
    expect(ranuraDeDocumento({ categoria: null, requisito: { codigoFormato: null, nombre: "Hoja de vida SIGEP" } })?.clave).toBe("sigep");
    expect(ranuraDeDocumento({ categoria: r("rut").nombre, requisito: null })?.clave).toBe("rut");
    expect(ranuraDeDocumento({ categoria: "Otra cosa", requisito: null })).toBeUndefined();
  });

  it("la hoja de vida y sus soportes van en casillas y la de la hoja de vida sigue en su requisito (13-dic-2026)", () => {
    const claves = RANURAS_SOLICITUD.map((x) => x.clave);
    expect(claves.slice(claves.indexOf("soportes"), claves.indexOf("soportes") + 5)).toEqual(["soportes", "educacion_formal", "educacion_no_formal", "idiomas", "experiencia"]);
    expect([r("educacion_formal").obligatoria, r("educacion_no_formal").obligatoria, r("experiencia").obligatoria]).toEqual(["siempre", "si-aplica", "si-aplica"]);
    expect(r("idiomas").obligatoria).toBe("si-aplica");
    expect(r("soportes").nombre).toBe("Hoja de vida personal, actualizada, firmada y con foto");
    const viejo = "Hoja de vida con soportes de estudios y experiencia";
    expect(ranuraDeDocumento({ categoria: null, requisito: { codigoFormato: null, nombre: viejo } })?.clave).toBe("soportes");
    expect(ranuraDeDocumento({ categoria: viejo, requisito: null })?.clave).toBe("soportes");
  });
});

describe("GECON · profesión leída del diploma (13-dic-2026)", () => {
  it("lee el título de un diploma digital y propone el de pregrado", () => {
    const texto = `UNIVERSIDAD INDUSTRIAL DE SANTANDER
      Por cuanto JUAN PÉREZ GÓMEZ cumplió los requisitos, le confiere el título de MAGÍSTER EN INGENIERÍA DE SISTEMAS
      En testimonio de ello se firma en Bucaramanga.
      UNIDADES TECNOLÓGICAS DE SANTANDER otorga el título profesional de
      INGENIERO DE SISTEMAS
      Dado en Bucaramanga el día 12 de diciembre de 2020. Registro 4512, libro 3, folio 22.`;
    const titulos = titulosDelDiploma(texto);
    expect(titulos).toEqual(["Magíster en Ingeniería de Sistemas", "Ingeniero de Sistemas"]);
    expect(profesionSugerida(titulos)).toBe("Ingeniero de Sistemas");
  });

  it("también en actas de grado y con el nombre después del título", () => {
    expect(titulosDelDiploma("Acta de grado n.º 33. Se otorgó el título de Abogada a María López, según resolución 12.")).toEqual(["Abogada"]);
    expect(titulosDelDiploma("otorga el título de: ADMINISTRADOR DE EMPRESAS con registro 5")).toEqual(["Administrador de Empresas"]);
    expect(titulosDelDiploma("el título de Licenciado en Educación a Distancia dado en Bogotá")).toEqual(["Licenciado en Educación a Distancia"]);
  });

  it("sin texto (un diploma escaneado) no propone nada; si solo hay posgrado o bachiller, propone el primero", () => {
    expect(titulosDelDiploma(null)).toEqual([]);
    expect(profesionSugerida([])).toBeNull();
    expect(profesionSugerida(["Especialista en Gerencia de Proyectos", "Bachiller Académico"])).toBe("Especialista en Gerencia de Proyectos");
    expect(formatoProfesion("CONTADOR PÚBLICO")).toBe("Contador Público");
  });
});

const listo = (ranura: string, extra: Partial<DocumentoDeRanura> = {}): DocumentoDeRanura => ({
  ranura,
  estadoValidacion: "PENDIENTE",
  firmas: ranuraPorClave(ranura)?.firma ? 1 : 0,
  firmasPendientes: 0,
  ...extra,
});

describe("GECON · qué falta para radicar", () => {
  const todo = ranurasQueAplican({ aplicaBancoProyectos: false })
    .filter((x) => x.obligatoria !== "si-aplica")
    .map((x) => listo(x.clave));

  it("con todo cargado y firmado no falta nada; los «si aplica» no bloquean", () => {
    expect(faltantesParaRadicar({ aplicaBancoProyectos: false }, todo)).toEqual([]);
    expect(estadoRanura(r("tarjeta"), todo)).toBe("OPCIONAL");
  });

  it("cada uno carga lo suyo sin esperar: falta solo lo que no está", () => {
    const sinCertificacion = todo.filter((d) => d.ranura !== "cert_personal");
    const faltan = faltantesParaRadicar({ aplicaBancoProyectos: false }, sinCertificacion);
    expect(faltan).toHaveLength(1);
    expect(faltan[0]).toContain("Certificación de personal insuficiente");
    expect(faltan[0]).toContain("Talento Humano");
  });

  it("el FO86 sin la firma del jefe no basta", () => {
    const sinFirma = todo.map((d) => (d.ranura === "fo86" ? { ...d, firmas: 0, firmasPendientes: 1 } : d));
    const faltan = faltantesParaRadicar({ aplicaBancoProyectos: false }, sinFirma);
    expect(faltan).toHaveLength(1);
    expect(faltan[0]).toContain("A-BS-FO86");
    expect(faltan[0]).toContain("faltan firmas");
  });

  it("el RT cargado sin la firma del jefe no basta", () => {
    const sinFirma = todo.map((d) => (d.ranura === "rt" ? { ...d, firmas: 0, firmasPendientes: 1 } : d));
    expect(estadoRanura(r("rt"), sinFirma)).toBe("POR_FIRMAR");
    expect(faltantesParaRadicar({ aplicaBancoProyectos: false }, sinFirma)[0]).toContain("faltan firmas");
  });

  it("una firma hecha con otra pendiente tampoco basta", () => {
    const aMedias = todo.map((d) => (d.ranura === "rt" ? { ...d, firmas: 1, firmasPendientes: 1 } : d));
    expect(estadoRanura(r("rt"), aMedias)).toBe("POR_FIRMAR");
  });

  it("en el RT cuenta la última versión cargada", () => {
    const rtFirmado = todo.find((d) => d.ranura === "rt")!;
    const nuevaSinFirma = [...todo, { ...rtFirmado, firmas: 0, firmasPendientes: 1 }];
    expect(estadoRanura(r("rt"), nuevaSinFirma)).toBe("POR_FIRMAR");
    const nuevaFirmada = [...nuevaSinFirma, { ...rtFirmado }];
    expect(estadoRanura(r("rt"), nuevaFirmada)).toBe("LISTO");
  });

  it("lo que Contratación rechazó no cuenta", () => {
    const rechazado = todo.map((d) => (d.ranura === "rut" ? { ...d, estadoValidacion: "RECHAZADO" as const } : d));
    expect(estadoRanura(r("rut"), rechazado)).toBe("FALTA");
  });

  it("si es proyecto de inversión falta la certificación del Banco de Proyectos", () => {
    expect(faltantesParaRadicar({ aplicaBancoProyectos: true }, todo)[0]).toContain("Banco de Programas y Proyectos");
  });
});

describe("GECON · solicitud: quién ve y quién hace qué", () => {
  it("crea la Unidad Gestora con dependencia en la ficha", () => {
    expect(puedeCrearSolicitudContrato(UNIDAD)).toBe(true);
    expect(puedeCrearSolicitudContrato({ ...UNIDAD, dependenciaId: null })).toBe(false);
    for (const p of [JEFE, TH, BANCO, SERVIDOR, CONSULTA]) expect(puedeCrearSolicitudContrato(p)).toBe(false);
  });

  it("la ven completa la Unidad Gestora y el jefe de la dependencia; la de otra dependencia, no", () => {
    expect(vistaDeSolicitud(UNIDAD, sol())).toBe("COMPLETA");
    expect(vistaDeSolicitud(JEFE, sol())).toBe("COMPLETA");
    expect(vistaDeSolicitud(UNIDAD_OTRA, sol())).toBeNull();
    expect(vistaDeSolicitud(CONSULTA, sol())).toBeNull();
  });

  it("el Servidor designado la ve radicada y, en consulta, devuelta; no en preparación", () => {
    expect(vistaDeSolicitud(SERVIDOR, sol("BORRADOR"))).toBeNull();
    expect(vistaDeSolicitud(SERVIDOR, sol("RADICADA"))).toBe("COMPLETA");
    expect(vistaDeSolicitud(SERVIDOR, sol("DEVUELTA"))).toBe("COMPLETA");
    expect(puedeRecibirSolicitud(SERVIDOR, sol("DEVUELTA"))).toBe(false);
    expect(puedeGestionarSolicitud(SERVIDOR, sol("DEVUELTA"))).toBe(false);
    expect(puedeCargarEnRanura(SERVIDOR, sol("DEVUELTA"), r("rut"))).toBe(false);
  });

  it("Talento Humano y Banco de Proyectos la ven a medias: el RT y lo suyo, no los documentos del oferente", () => {
    expect(vistaDeSolicitud(TH, sol())).toBe("PARCIAL");
    expect(vistaDeSolicitud(BANCO, sol("BORRADOR", false))).toBeNull();
    expect(vistaDeSolicitud(BANCO, sol("BORRADOR", true))).toBe("PARCIAL");
    expect(ranuraVisibleEnParcial(TH, r("rt"))).toBe(true);
    expect(ranuraVisibleEnParcial(TH, r("fo86"))).toBe(true);
    expect(ranuraVisibleEnParcial(TH, r("cert_personal"))).toBe(true);
    expect(ranuraVisibleEnParcial(TH, r("identidad"))).toBe(false);
    expect(ranuraVisibleEnParcial(TH, r("banco"))).toBe(false);
    expect(ranuraVisibleEnParcial(BANCO, r("fo86"))).toBe(false);
  });

  it("cada rol carga solo lo suyo y solo mientras está en preparación o devuelta", () => {
    expect(puedeCargarEnRanura(UNIDAD, sol(), r("rt"))).toBe(true);
    expect(puedeCargarEnRanura(UNIDAD, sol(), r("fo86"))).toBe(true);
    expect(puedeCargarEnRanura(UNIDAD, sol(), r("cert_personal"))).toBe(false);
    expect(puedeCargarEnRanura(TH, sol(), r("cert_personal"))).toBe(true);
    expect(puedeCargarEnRanura(TH, sol(), r("fo86"))).toBe(false);
    expect(puedeCargarEnRanura(TH, sol(), r("rt"))).toBe(false);
    expect(puedeCargarEnRanura(BANCO, sol("BORRADOR", true), r("banco"))).toBe(true);
    expect(puedeCargarEnRanura(BANCO, sol("BORRADOR", false), r("banco"))).toBe(false);
    expect(puedeCargarEnRanura(UNIDAD_OTRA, sol(), r("rt"))).toBe(false);
    expect(puedeCargarEnRanura(JEFE, sol(), r("rt"))).toBe(false);
    expect(puedeCargarEnRanura(UNIDAD, sol("DEVUELTA"), r("rt"))).toBe(true);
    expect(puedeCargarEnRanura(UNIDAD, sol("RADICADA"), r("rt"))).toBe(false);
    expect(puedeCargarEnRanura(TH, sol("RADICADA"), r("cert_personal"))).toBe(false);
  });

  it("radica la Unidad Gestora; acepta o devuelve el Servidor designado lo radicado", () => {
    expect(puedeGestionarSolicitud(UNIDAD, sol())).toBe(true);
    expect(puedeGestionarSolicitud(JEFE, sol())).toBe(false);
    expect(puedeGestionarSolicitud(UNIDAD, sol("RADICADA"))).toBe(false);
    expect(puedeRecibirSolicitud(SERVIDOR, sol("RADICADA"))).toBe(true);
    expect(puedeRecibirSolicitud(SERVIDOR, sol("BORRADOR"))).toBe(false);
    expect(puedeRecibirSolicitud(UNIDAD, sol("RADICADA"))).toBe(false);
    expect(puedeRecibirSolicitud(ADMIN, sol("RADICADA"))).toBe(true);
  });

  it("solo quien lo cargó quita un documento, sin firmas y antes de radicar", () => {
    expect(puedeQuitarDocumentoSolicitud(UNIDAD, "u1", sol(), { subidoPorId: "u1", firmas: 0 })).toBe(true);
    expect(puedeQuitarDocumentoSolicitud(UNIDAD, "u1", sol(), { subidoPorId: "u2", firmas: 0 })).toBe(false);
    expect(puedeQuitarDocumentoSolicitud(UNIDAD, "u1", sol(), { subidoPorId: "u1", firmas: 1 })).toBe(false);
    expect(puedeQuitarDocumentoSolicitud(UNIDAD, "u1", sol("RADICADA"), { subidoPorId: "u1", firmas: 0 })).toBe(false);
  });

  it("el menú «Prestación de servicios» sale a quien participa", () => {
    for (const p of [UNIDAD, JEFE, TH, BANCO, SERVIDOR, ADMIN, JEFE_CONTR]) expect(participaEnSolicitudes(p)).toBe(true);
    expect(participaEnSolicitudes(CONSULTA)).toBe(false);
  });

  it("el Jefe de contratación consulta todas las solicitudes en trámite para poder eliminarlas, sin gestionarlas", () => {
    expect(veTodasLasSolicitudes(JEFE_CONTR)).toBe(true);
    expect(veTodasLasSolicitudes(ADMIN)).toBe(true);
    for (const p of [UNIDAD, JEFE, TH, BANCO, CONSULTA]) expect(veTodasLasSolicitudes(p)).toBe(false);
    for (const estado of ["BORRADOR", "RADICADA", "DEVUELTA"] as const) expect(vistaDeSolicitud(JEFE_CONTR, sol(estado))).toBe("COMPLETA");
    expect(puedeGestionarSolicitud(JEFE_CONTR, sol())).toBe(false);
    expect(puedeCargarEnRanura(JEFE_CONTR, sol(), ranuraPorClave("rt")!)).toBe(false);
    expect(puedeRecibirSolicitud(JEFE_CONTR, sol("RADICADA"))).toBe(false);
  });
});

describe("GECON · las solicitudes sin aceptar no son expedientes", () => {
  it("el filtro de los listados las deja por fuera para todos, administrador incluido", () => {
    for (const p of [ADMIN, SERVIDOR, UNIDAD, CONSULTA]) {
      expect(JSON.stringify(construirWhereExpedienteContractual({}, p))).toContain('"esSolicitud":false');
    }
  });

  it("número provisional legible", () => {
    expect(numeroProvisionalSolicitud(2026, "9f1c-2ab4-77")).toBe("SOL-2026-9F1C2AB4");
  });
});

describe("GECON · paso 8: verificación del Servidor designado", () => {
  const doc = (id: string, ranura: string, estadoValidacion: "PENDIENTE" | "APROBADO" | "RECHAZADO" = "PENDIENTE", comentarioValidacion: string | null = null) => ({
    id,
    ranura,
    estadoValidacion,
    comentarioValidacion,
  });

  it("verifica 1 RT, 2 A-BS-FO86, 3 certificación de Talento Humano y 4.1 hoja de vida SIGEP II", () => {
    expect([...RANURAS_REVISION_SERVIDOR]).toEqual(["rt", "fo86", "cert_personal", "sigep"]);
    expect(revisionDelServidor([]).map((r) => r.estado)).toEqual(["SIN_DOCUMENTO", "SIN_DOCUMENTO", "SIN_DOCUMENTO", "SIN_DOCUMENTO"]);
  });

  it("cuenta la última versión de cada casilla y deja aceptar solo si las cuatro cumplen", () => {
    const docs = [
      doc("rt1", "rt", "RECHAZADO", "Falta la firma"),
      doc("rt2", "rt", "APROBADO"),
      doc("fo86", "fo86", "APROBADO"),
      doc("cert", "cert_personal", "APROBADO"),
      doc("sigep", "sigep"),
      doc("rut", "rut", "RECHAZADO", "no es de aquí"),
    ];
    const rev = revisionDelServidor(docs);
    expect(rev.find((r) => r.clave === "rt")).toMatchObject({ documentoId: "rt2", estado: "CUMPLE" });
    expect(faltanParaAceptar(rev)).toEqual([rev.find((r) => r.clave === "sigep")!.nombre]);
    expect(faltanParaAceptar(revisionDelServidor([...docs.slice(0, 4), doc("sigep", "sigep", "APROBADO")]))).toEqual([]);
  });

  it("la devolución lleva las observaciones de lo que no cumple y el comentario general", () => {
    const rev = revisionDelServidor([doc("rt", "rt", "RECHAZADO", "Falta la firma del jefe"), doc("sigep", "sigep", "RECHAZADO", "Está desactualizada.")]);
    const nombreRt = rev[0]!.nombre;
    const nombreSigep = rev[3]!.nombre;
    expect(motivoDeDevolucion(rev, "")).toBe(`No cumple: ${nombreRt}: Falta la firma del jefe. ${nombreSigep}: Está desactualizada.`);
    expect(motivoDeDevolucion(rev, "Revisar antes de radicar")).toMatch(/Está desactualizada\. Revisar antes de radicar$/);
    expect(motivoDeDevolucion(revisionDelServidor([]), "ok")).toBeNull();
    expect(motivoDeDevolucion(revisionDelServidor([]), "Falta el RUT actualizado")).toBe("Falta el RUT actualizado");
  });
});

describe("GECON · el Servidor designado en el expediente (A-BS-PR29)", () => {
  const exp = { id: "e1", dependenciaSolicitanteId: "SEYCA-G1", contratistaId: null };
  it("no valida ni actúa como la Oficina de Contratación; el Jefe de contratación sí", () => {
    expect(P.esSoloServidorDesignado(SERVIDOR)).toBe(true);
    expect(P.puedeValidarDocumentoContrato(SERVIDOR, exp, "PRECONTRACTUAL")).toBe(false);
    expect(P.actuaComoContratacion(SERVIDOR, "e1")).toBe(false);
    expect(P.esSoloServidorDesignado(JEFE_CONTR)).toBe(false);
    expect(P.puedeValidarDocumentoContrato(JEFE_CONTR, exp, "PRECONTRACTUAL")).toBe(true);
    expect(P.actuaComoContratacion(JEFE_CONTR, "e1")).toBe(true);
    expect(P.esSoloServidorDesignado(ADMIN)).toBe(false);
  });
  it("si además es el Profesional líder asignado, valida y carga en ese expediente", () => {
    const servidorAsignado = usuario(["GECON:SERVIDOR_DESIGNADO", "GECON:FUNCIONARIO_CONTRATACION"], { dependenciaId: "OC", asignadoExpedientes: new Set(["e1"]) });
    expect(P.puedeValidarDocumentoContrato(servidorAsignado, exp, "PRECONTRACTUAL")).toBe(true);
    expect(P.actuaComoContratacion(servidorAsignado, "e1")).toBe(true);
  });
});

describe("GECON · casillas del oferente con varios archivos", () => {
  it("la hoja de vida, los diplomas, los cursos y la experiencia admiten varios archivos; lo que se firma, no", () => {
    for (const clave of ["soportes", "educacion_formal", "educacion_no_formal", "idiomas", "experiencia"]) {
      const r = ranuraPorClave(clave)!;
      expect(requisitoAdmiteVariosArchivos({ nombre: r.requisitoCatalogo?.nombre ?? r.nombre, codigoFormato: r.requisitoCatalogo?.codigoFormato ?? null }), clave).toBe(true);
    }
    expect(requisitoAdmiteVariosArchivos({ nombre: "Requerimiento técnico", codigoFormato: "A-BS-FO85" })).toBe(false);
    expect(requisitoAdmiteVariosArchivos({ nombre: "Certificación de personal insuficiente", codigoFormato: null })).toBe(false);
    expect(requisitoAdmiteVariosArchivos({ nombre: "Estudios y documentos previos", codigoFormato: "A-BS-FO75" })).toBe(false);
  });
});
