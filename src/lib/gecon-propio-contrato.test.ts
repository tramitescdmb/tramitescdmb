import { describe, expect, it } from "vitest";
import type { EtapaContratacion, Prisma, RolContratacion } from "@/generated/prisma/client";
import * as P from "@/lib/permisos";
import { PERFILES_SEMILLA, matrizSemilla, permisosDeReferencia } from "@/lib/perfiles-equivalencia";
import type { Matriz } from "@/lib/perfiles-catalogo";
import { construirWhereExpedienteContractual } from "@/lib/contratacion";

// Un contratista que además tiene otro rol de GECON: en su propio contrato solo actúa como contratista.

const MI_CONTRATISTA = "contratista-yo";
const DEP = "dependencia-referencia";

const semilla = (clave: string) => PERFILES_SEMILLA.find((s) => s.claveOrigen === clave)!;
const filas = (m: Matriz) => Object.entries(m).map(([funcionalidad, acciones]) => ({ funcionalidad, acciones }));

/** Usuario en modo perfil con los roles dados; su contrato propio es «propio». */
function usuario(claves: string[], extra: Partial<P.PermisosUsuario> = {}): P.PermisosUsuario {
  const matrices = claves.map((c) => matrizSemilla(semilla(c)));
  const base = permisosDeReferencia({ tipo: "CONTRATACION", rol: "CONTRATISTA" });
  const tieneContratista = claves.includes("GECON:CONTRATISTA");
  return {
    ...base,
    porPerfil: new Set(["GECON"]),
    rolesContratacion: new Set(claves.map((c) => c.slice(6) as RolContratacion)),
    matriz: P.construirMatriz(matrices.flatMap(filas), []),
    matrizComoContratista: P.construirMatriz(
      tieneContratista
        ? filas(matrizSemilla(semilla("GECON:CONTRATISTA")))
        : [
            { funcionalidad: "gecon.acceso", acciones: ["LEER"] },
            { funcionalidad: "gecon.expedientes", acciones: ["LEER"] },
          ],
      []
    ),
    contratistaId: MI_CONTRATISTA,
    propiosExpedientes: new Set(["propio", "propio-pre"]),
    asignadoExpedientes: new Set(["asignado", "propio", "propio-pre"]),
    supervisaExpedientes: new Set(),
    dependenciaId: DEP,
    ...extra,
  };
}

const exp = (id: string, contratistaId: string | null, etapaActual: EtapaContratacion = "CONTRACTUAL", dependencia = "otra") => ({
  id,
  contratistaId,
  dependenciaSolicitanteId: dependencia,
  etapaActual,
  eliminado: false,
  cerrado: false,
});

const propio = exp("propio", MI_CONTRATISTA, "CONTRACTUAL", DEP);
const propioPre = exp("propio-pre", MI_CONTRATISTA, "PRECONTRACTUAL", DEP);
const asignado = exp("asignado", "otro", "PRECONTRACTUAL");

describe("GECON: el rol Contratista se combina con otros roles", () => {
  const p = usuario(["GECON:CONTRATISTA", "GECON:FUNCIONARIO_CONTRATACION"]);

  it("fuera de su contrato actúa con su otro rol", () => {
    expect(P.esContratistaGecon(p)).toBe(false);
    expect(P.puedeVerExpedienteContractual(p, asignado)).toBe(true);
    expect(P.puedeVerDocumentoContrato(p, asignado, "PRECONTRACTUAL")).toBe(true);
    expect(P.puedeEditarDatosContrato(p, asignado)).toBe(true);
    expect(P.puedeValidarDocumentoContrato(p, asignado, "PRECONTRACTUAL")).toBe(true);
    expect(P.puedeAsignarFirmantesDocumentoContrato(p, asignado)).toBe(true);
    expect(P.puedeSubirDocumentoContrato(p, asignado, "PRECONTRACTUAL")).toBe(true);
    expect(P.veComoContratista(p, asignado)).toBe(false);
  });

  it("en su propio contrato solo actúa como contratista, aunque esté asignado", () => {
    expect(P.esSuPropioContrato(p, propio)).toBe(true);
    expect(P.veComoContratista(p, propio)).toBe(true);
    expect(P.puedeVerExpedienteContractual(p, propio)).toBe(true);
    expect(P.puedeVerExpedienteContractual(p, propioPre)).toBe(false);
    expect(P.puedeVerDocumentoContrato(p, propio, "PRECONTRACTUAL")).toBe(false);
    expect(P.puedeVerDocumentoContrato(p, propio, "CONTRACTUAL")).toBe(true);
    expect(P.puedeSubirDocumentoContrato(p, propio, "CONTRACTUAL")).toBe(true);
    expect(P.puedeSubirDocumentoContrato(p, propio, "PRECONTRACTUAL")).toBe(false);
    expect(P.puedeEditarDatosContrato(p, propio)).toBe(false);
    expect(P.puedeValidarDocumentoContrato(p, propioPre, "PRECONTRACTUAL")).toBe(false);
    expect(P.puedeAsignarFirmantesDocumentoContrato(p, propio)).toBe(false);
    expect(P.puedeGestionarPeriodosInforme(p, propio)).toBe(false);
    expect(P.puedeEditarConTrazaDocumentoContrato(p, propio, "CONTRACTUAL")).toBe(false);
    expect(P.puedeEditarSinTrazaDocumentoContrato(p, propio)).toBe(false);
    expect(P.puedeGestionarExpedienteCompleto(p, propio)).toBe(false);
  });

  it("reconoce su contrato también cuando solo llega el id del expediente", () => {
    expect(P.esSuPropioContrato(p, { id: "propio" })).toBe(true);
    expect(P.puedeEditarDatosContrato(p, { id: "propio" })).toBe(false);
    expect(P.puedeGestionarExpedienteCompleto(p, { id: "propio" })).toBe(false);
  });

  it("con alcance total (servidor que ve todo) tampoco gestiona su propio contrato", () => {
    const jefe = usuario(["GECON:CONTRATISTA", "GECON:JEFE_CONTRATACION"]);
    expect(P.puedeVerExpedienteContractual(jefe, exp("cualquiera", "otro", "PRECONTRACTUAL"))).toBe(true);
    expect(P.puedeVerExpedienteContractual(jefe, propioPre)).toBe(false);
    expect(P.puedeEditarSinTrazaDocumentoContrato(jefe, propio)).toBe(false);
    expect(P.puedeEditarSinTrazaDocumentoContrato(jefe)).toBe(true);
  });

  it("en la pantalla de su propio contrato no le salen las acciones de su otro rol", () => {
    const jefe = usuario(["GECON:CONTRATISTA", "GECON:JEFE_CONTRATACION"]);
    const aqui = P.permisosEnExpediente(jefe, propio);
    expect(P.puedeAprobarEtapaContratacion(aqui)).toBe(false);
    expect(P.puedeGestionarContratistas(aqui)).toBe(false);
    expect(P.puedeAsignarPersonalContrato(aqui)).toBe(false);
    expect(P.puedeEliminarExpedienteContractual(aqui)).toBe(false);
    expect(P.puedeAprobarEtapaContratacion(P.permisosEnExpediente(jefe, asignado))).toBe(true);
  });

  it("el administrador del sistema no tiene la restricción", () => {
    const admin = { ...p, esAdmin: true };
    expect(P.esSuPropioContrato(admin, propio)).toBe(false);
    expect(P.puedeVerExpedienteContractual(admin, propioPre)).toBe(true);
  });
});

describe("GECON: una excepción no amplía el alcance en su propio contrato", () => {
  it("con «ver todos» por excepción sigue sin gestionar ni ver la precontractual de su contrato", () => {
    const p = usuario(["GECON:CONTRATISTA", "GECON:FUNCIONARIO_CONTRATACION"]);
    const conTodos = {
      ...p,
      matriz: P.construirMatriz([...filas(matrizSemilla(semilla("GECON:FUNCIONARIO_CONTRATACION"))), { funcionalidad: "gecon.todos", acciones: ["LEER"] }], []),
      matrizComoContratista: P.construirMatriz(filas(matrizSemilla(semilla("GECON:CONTRATISTA"))), [{ funcionalidad: "gecon.todos", tipo: "CONCEDER", acciones: ["LEER"] }]),
    };
    expect(P.puedeVerExpedienteContractual(conTodos, exp("ajeno", "otro", "PRECONTRACTUAL"))).toBe(true);
    expect(P.puedeVerExpedienteContractual(conTodos, propioPre)).toBe(false);
    expect(P.puedeAsignarFirmantesDocumentoContrato(conTodos, propio)).toBe(false);
  });
});

describe("GECON: quien dejó de ser contratista (cargo de planta) solo consulta sus contratos anteriores", () => {
  const jefe = usuario(["GECON:JEFE_DEPENDENCIA"]);

  it("los ve sin la etapa precontractual y no los valida ni asigna firmantes", () => {
    expect(P.puedeVerExpedienteContractual(jefe, propio)).toBe(true);
    expect(P.puedeVerExpedienteContractual(jefe, propioPre)).toBe(false);
    expect(P.puedeValidarDocumentoContrato(jefe, propioPre, "PRECONTRACTUAL")).toBe(false);
    expect(P.puedeAsignarFirmantesDocumentoContrato(jefe, propio)).toBe(false);
  });

  it("sigue validando los demás contratos de su dependencia", () => {
    const otro = exp("otro", "otro-contratista", "PRECONTRACTUAL", DEP);
    expect(P.puedeValidarDocumentoContrato(jefe, otro, "PRECONTRACTUAL")).toBe(true);
  });
});

describe("GECON: documentos visibles en listados y conteos", () => {
  it("contratista puro: sin la etapa precontractual", () => {
    const solo = usuario(["GECON:CONTRATISTA"]);
    expect(P.filtroDocumentosVisiblesContrato(solo)).toEqual({ etapa: { not: "PRECONTRACTUAL" } });
  });

  it("contratista con otro rol: sin la precontractual solo en sus propios contratos", () => {
    const p = usuario(["GECON:CONTRATISTA", "GECON:FUNCIONARIO_CONTRATACION"]);
    expect(P.filtroDocumentosVisiblesContrato(p)).toEqual({
      OR: [{ etapa: { not: "PRECONTRACTUAL" } }, { expediente: { OR: [{ contratistaId: null }, { contratistaId: { not: MI_CONTRATISTA } }] } }],
    });
  });

  it("sin contrato propio o administrador: sin filtro", () => {
    const jefe = usuario(["GECON:JEFE_CONTRATACION"], { contratistaId: null, propiosExpedientes: new Set() });
    expect(P.filtroDocumentosVisiblesContrato(jefe)).toBeUndefined();
    expect(P.filtroDocumentosVisiblesContrato({ ...jefe, esAdmin: true })).toBeUndefined();
  });
});

describe("SGDEA: quien tiene el rol Contratista sigue sin asignar firmas, aunque tenga otros roles de GECON", () => {
  it("contratista con otro rol de GECON", () => {
    const p = { ...usuario(["GECON:CONTRATISTA", "GECON:FUNCIONARIO_CONTRATACION"]), correspondencia: "FUNCIONARIO_DEPENDENCIA" as const };
    expect(P.puedeAsignarFirmantesComunicacion(p, { radicadoPorId: null }, "yo")).toBe(false);
  });
});

/** Evalúa un filtro de Prisma sencillo (OR, AND, igualdad, in, not) sobre una fila, para probar el alcance de los listados. */
function cumple(fila: Record<string, unknown>, w: Prisma.ExpedienteContractualWhereInput): boolean {
  return Object.entries(w).every(([k, v]) => {
    if (k === "OR") return (v as Prisma.ExpedienteContractualWhereInput[]).some((x) => cumple(fila, x));
    if (k === "AND") return (v as Prisma.ExpedienteContractualWhereInput[]).every((x) => cumple(fila, x));
    const valor = fila[k];
    if (v !== null && typeof v === "object") {
      const c = v as { in?: unknown[]; not?: unknown; contains?: string };
      if (c.in) return c.in.includes(valor);
      if ("not" in c) return valor !== null && valor !== undefined && valor !== c.not;
      return true;
    }
    return valor === v;
  });
}

describe("GECON: listados de expedientes", () => {
  const fila = (id: string, contratistaId: string | null, etapaActual: EtapaContratacion, dependenciaSolicitanteId = "otra") => ({
    id,
    contratistaId,
    etapaActual,
    dependenciaSolicitanteId,
    eliminado: false,
    esSolicitud: false,
  });
  const universo = [
    fila("propio", MI_CONTRATISTA, "CONTRACTUAL", DEP),
    fila("propio-pre", MI_CONTRATISTA, "PRECONTRACTUAL", DEP),
    fila("asignado", "otro", "PRECONTRACTUAL"),
    fila("ajeno", "otro", "PRECONTRACTUAL"),
    fila("sin-contratista", null, "PRECONTRACTUAL", DEP),
  ];
  const visibles = (p: P.PermisosUsuario) => universo.filter((f) => cumple(f, construirWhereExpedienteContractual({}, p))).map((f) => f.id);

  it("contratista puro: solo sus contratos, sin los que siguen en precontractual", () => {
    expect(visibles(usuario(["GECON:CONTRATISTA"], { asignadoExpedientes: new Set() }))).toEqual(["propio"]);
  });

  it("contratista y profesional asignado: sus asignados y su contrato solo como contratista", () => {
    expect(visibles(usuario(["GECON:CONTRATISTA", "GECON:FUNCIONARIO_CONTRATACION"]))).toEqual(["propio", "asignado"]);
  });

  it("contratista con alcance total: todo menos su contrato en precontractual", () => {
    expect(visibles(usuario(["GECON:CONTRATISTA", "GECON:JEFE_CONTRATACION"]))).toEqual(["propio", "asignado", "ajeno", "sin-contratista"]);
  });

  it("jefe de dependencia que fue contratista: los de su dependencia y su contrato anterior sin precontractual", () => {
    expect(visibles(usuario(["GECON:JEFE_DEPENDENCIA"], { asignadoExpedientes: new Set() }))).toEqual(["propio", "sin-contratista"]);
  });

  it("administrador del sistema: todo", () => {
    expect(visibles({ ...usuario(["GECON:CONTRATISTA"]), esAdmin: true })).toHaveLength(universo.length);
  });
});
