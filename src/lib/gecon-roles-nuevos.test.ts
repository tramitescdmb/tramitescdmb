import { describe, expect, it } from "vitest";
import type { EtapaContratacion, Prisma, RolContratacion } from "@/generated/prisma/client";
import * as P from "@/lib/permisos";
import { PERFILES_SEMILLA, MATRIZ_GECON_PROPIA, matrizSemilla, permisosDeReferencia } from "@/lib/perfiles-equivalencia";
import type { Matriz } from "@/lib/perfiles-catalogo";
import { FUNCIONALIDAD_POR_CLAVE } from "@/lib/perfiles-catalogo";
import { dependenciaYGrupos, dependenciasDelJefe, type NodoDependencia } from "@/lib/gecon-alcance";
import { construirWhereExpedienteContractual } from "@/lib/contratacion";

// Árbol como el de la CDMB: la Dirección General (nivel 0) es la raíz; oficinas y subdirecciones en nivel 1; grupos en nivel 2.
const ARBOL: NodoDependencia[] = [
  { id: "DG", parentId: null, nivel: 0 },
  { id: "ADEI", parentId: "DG", nivel: 1 },
  { id: "OCI", parentId: "DG", nivel: 1 },
  { id: "CDI", parentId: "DG", nivel: 1 },
  { id: "SG", parentId: "DG", nivel: 1 },
  { id: "SG-TH", parentId: "SG", nivel: 2 },
  { id: "SEYCA", parentId: "DG", nivel: 1 },
  { id: "SEYCA-G1", parentId: "SEYCA", nivel: 2 },
  { id: "SAF", parentId: "DG", nivel: 1 },
  { id: "SAF-PRES", parentId: "SAF", nivel: 2 },
];
const REGLA_MANUAL = ["DG", "OCI", "ADEI", "CDI"].map((dependenciaId) => ({ dependenciaId, apruebaId: "SAF" }));

describe("GECON: alcance por dependencia", () => {
  it("los grupos van con su oficina o subdirección; la Dirección General no abarca a las demás", () => {
    expect([...dependenciaYGrupos(ARBOL, "SEYCA")].sort()).toEqual(["SEYCA", "SEYCA-G1"]);
    expect([...dependenciaYGrupos(ARBOL, "SEYCA-G1")]).toEqual(["SEYCA-G1"]);
    expect([...dependenciaYGrupos(ARBOL, "DG")]).toEqual(["DG"]);
  });

  it("el jefe de la SAF ve además lo que el Manual le pone a cargo", () => {
    expect([...dependenciasDelJefe(ARBOL, REGLA_MANUAL, "SAF")].sort()).toEqual(["ADEI", "CDI", "DG", "OCI", "SAF", "SAF-PRES"]);
    expect([...dependenciasDelJefe(ARBOL, REGLA_MANUAL, "SG")].sort()).toEqual(["SG", "SG-TH"]);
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

const exp = (id: string, dependencia: string, etapaActual: EtapaContratacion = "PRECONTRACTUAL", contratistaId: string | null = "otro") => ({
  id,
  contratistaId,
  dependenciaSolicitanteId: dependencia,
  etapaActual,
  eliminado: false,
  cerrado: false,
});

describe("GECON: roles nuevos", () => {
  it("existen como roles base del módulo con su matriz y solo usan funcionalidades del catálogo", () => {
    for (const rol of Object.keys(MATRIZ_GECON_PROPIA)) {
      const semilla = PERFILES_SEMILLA.find((s) => s.claveOrigen === `GECON:${rol}`);
      expect(semilla?.modulo).toBe("GECON");
      for (const f of Object.keys(matrizSemilla(semilla!))) expect(FUNCIONALIDAD_POR_CLAVE.has(f)).toBe(true);
    }
  });

  it("los roles existentes llevan los nombres del Manual", () => {
    const nombre = (c: string) => PERFILES_SEMILLA.find((s) => s.claveOrigen === c)!.nombre;
    expect(nombre("GECON:FUNCIONARIO_CONTRATACION")).toBe("GECON — Profesional líder");
    expect(nombre("GECON:JEFE_CONTRATACION")).toBe("GECON — Jefe de la Oficina de Contratación");
  });

  describe("Unidad Gestora", () => {
    const ug = usuario(["GECON:UNIDAD_GESTORA"], { geconDependenciasUnidad: new Set(["SEYCA", "SEYCA-G1"]) });
    const propia = exp("de-seyca", "SEYCA-G1");
    const ajena = exp("de-saf", "SAF");

    it("ve y carga en los contratos de su dependencia y sus grupos, en las dos etapas", () => {
      expect(P.puedeVerExpedienteContractual(ug, propia)).toBe(true);
      expect(P.puedeVerDocumentoContrato(ug, propia, "PRECONTRACTUAL")).toBe(true);
      expect(P.puedeSubirDocumentoContrato(ug, propia, "PRECONTRACTUAL")).toBe(true);
      expect(P.puedeSubirDocumentoContrato(ug, propia, "CONTRACTUAL")).toBe(true);
      expect(P.puedeAsignarFirmantesDocumentoContrato(ug, propia)).toBe(true);
    });

    it("no ve los de otras dependencias", () => {
      expect(P.puedeVerExpedienteContractual(ug, ajena)).toBe(false);
      expect(P.puedeSubirDocumentoContrato(ug, ajena, "PRECONTRACTUAL")).toBe(false);
    });

    it("no valida, no edita datos, no aprueba etapas ni crea expedientes", () => {
      expect(P.puedeValidarDocumentoContrato(ug, propia, "PRECONTRACTUAL")).toBe(false);
      expect(P.puedeEditarDatosContrato(ug, propia)).toBe(false);
      expect(P.puedeAprobarEtapaContratacion(ug)).toBe(false);
      expect(P.puedeCrearExpedienteContractual(ug)).toBe(false);
      expect(P.esContratistaGecon(ug)).toBe(false);
    });

    it("sin dependencia en la ficha no ve nada", () => {
      const sinDependencia = usuario(["GECON:UNIDAD_GESTORA"], { dependenciaId: null });
      expect(P.puedeVerExpedienteContractual(sinDependencia, propia)).toBe(false);
    });

    it("un contratista que es Unidad Gestora no gestiona su propio contrato, aunque sea de su dependencia", () => {
      const p = usuario(["GECON:CONTRATISTA", "GECON:UNIDAD_GESTORA"], {
        geconDependenciasUnidad: new Set(["SEYCA", "SEYCA-G1"]),
        contratistaId: "yo",
        propiosExpedientes: new Set(["mio"]),
        matrizComoContratista: P.construirMatriz(roles(["GECON:CONTRATISTA"]).flatMap((s) => filas(matrizSemilla(s))), []),
      });
      const mio = exp("mio", "SEYCA", "PRECONTRACTUAL", "yo");
      expect(P.puedeVerExpedienteContractual(p, mio)).toBe(false);
      expect(P.puedeSubirDocumentoContrato(p, mio, "PRECONTRACTUAL")).toBe(false);
      expect(P.puedeVerExpedienteContractual(p, propia)).toBe(true);
    });
  });

  describe("Jefe de dependencia", () => {
    it("el de la SAF ve los contratos de la Dirección General que tiene a cargo", () => {
      const jefe = usuario(["GECON:JEFE_DEPENDENCIA"], { dependenciaId: "SAF", geconDependenciasJefe: dependenciasDelJefe(ARBOL, REGLA_MANUAL, "SAF") });
      expect(P.puedeVerExpedienteContractual(jefe, exp("de-dg", "DG"))).toBe(true);
      expect(P.puedeValidarDocumentoContrato(jefe, exp("de-adei", "ADEI"), "PRECONTRACTUAL")).toBe(true);
      expect(P.puedeVerExpedienteContractual(jefe, exp("de-seyca", "SEYCA"))).toBe(false);
    });
  });

  describe("Servidor designado de la Oficina de Contratación", () => {
    const sd = usuario(["GECON:SERVIDOR_DESIGNADO"], { dependenciaId: "OC" });
    const cualquiera = exp("x", "SEYCA");

    it("ve todo, numera, reparte y carga, pero no valida los documentos del expediente (A-BS-PR29, 22-dic-2026)", () => {
      expect(P.puedeVerExpedienteContractual(sd, cualquiera)).toBe(true);
      expect(P.puedeEditarDatosContrato(sd, cualquiera)).toBe(true);
      expect(P.puedeAsignarPersonalContrato(sd)).toBe(true);
      expect(P.puedeValidarDocumentoContrato(sd, cualquiera, "PRECONTRACTUAL")).toBe(false);
      expect(P.puedeSubirEnCualquierEtapaContrato(sd)).toBe(true);
      expect(P.puedeCrearExpedienteContractual(sd)).toBe(true);
    });

    it("no aprueba etapas, no corrige sin rastro ni elimina", () => {
      expect(P.puedeAprobarEtapaContratacion(sd)).toBe(false);
      expect(P.puedeEditarSinTrazaDocumentoContrato(sd)).toBe(false);
      expect(P.puedeEliminarExpedienteContractual(sd)).toBe(false);
      expect(P.puedeAdministrarCatalogoContratacion(sd)).toBe(false);
    });
  });

  describe("Roles por tarea (Talento Humano, Banco de Programas y Proyectos, Presupuesto)", () => {
    for (const clave of ["GECON:TALENTO_HUMANO", "GECON:BANCO_PROYECTOS", "GECON:PRESUPUESTO"]) {
      it(`${clave}: solo donde tiene o tuvo una tarea`, () => {
        const p = usuario([clave], { geconTareas: new Set(["con-tarea"]) });
        const conTarea = exp("con-tarea", "SEYCA");
        expect(P.puedeVerExpedienteContractual(p, conTarea)).toBe(true);
        expect(P.puedeSubirDocumentoContrato(p, conTarea, "PRECONTRACTUAL")).toBe(true);
        expect(P.puedeVerExpedienteContractual(p, exp("sin-tarea", "SEYCA"))).toBe(false);
        expect(P.puedeEditarDatosContrato(p, conTarea)).toBe(false);
        expect(P.puedeValidarDocumentoContrato(p, conTarea, "PRECONTRACTUAL")).toBe(false);
        expect(P.puedeAsignarFirmantesDocumentoContrato(p, conTarea)).toBe(false);
      });
    }
  });

  describe("Consulta", () => {
    const c = usuario(["GECON:CONSULTA"]);
    it("ve todo, incluida la etapa precontractual, sin modificar nada", () => {
      const x = exp("x", "SAF");
      expect(P.puedeVerExpedienteContractual(c, x)).toBe(true);
      expect(P.puedeVerDocumentoContrato(c, x, "PRECONTRACTUAL")).toBe(true);
      expect(P.puedeSubirDocumentoContrato(c, x, "PRECONTRACTUAL")).toBe(false);
      expect(P.puedeEditarDatosContrato(c, x)).toBe(false);
      expect(P.puedeValidarDocumentoContrato(c, x, "PRECONTRACTUAL")).toBe(false);
      expect(P.puedeAsignarFirmantesDocumentoContrato(c, x)).toBe(false);
      expect(P.puedeCrearExpedienteContractual(c)).toBe(false);
      expect(P.puedeEditarSinTrazaDocumentoContrato(c)).toBe(false);
    });
  });
});

/** Evalúa un filtro de Prisma sencillo (OR, AND, igualdad, in, not) sobre una fila. */
function cumple(fila: Record<string, unknown>, w: Prisma.ExpedienteContractualWhereInput): boolean {
  return Object.entries(w).every(([k, v]) => {
    if (k === "OR") return (v as Prisma.ExpedienteContractualWhereInput[]).some((x) => cumple(fila, x));
    if (k === "AND") return (v as Prisma.ExpedienteContractualWhereInput[]).every((x) => cumple(fila, x));
    const valor = fila[k];
    if (v !== null && typeof v === "object") {
      const c = v as { in?: unknown[]; not?: unknown };
      if (c.in) return c.in.includes(valor);
      if ("not" in c) return valor !== null && valor !== undefined && valor !== c.not;
      return true;
    }
    return valor === v;
  });
}

describe("GECON: listados con los roles nuevos", () => {
  const universo = [
    { id: "de-seyca", dependenciaSolicitanteId: "SEYCA", contratistaId: "otro", etapaActual: "PRECONTRACTUAL", eliminado: false, esSolicitud: false },
    { id: "de-grupo", dependenciaSolicitanteId: "SEYCA-G1", contratistaId: "otro", etapaActual: "PRECONTRACTUAL", eliminado: false, esSolicitud: false },
    { id: "de-saf", dependenciaSolicitanteId: "SAF", contratistaId: "otro", etapaActual: "PRECONTRACTUAL", eliminado: false, esSolicitud: false },
    { id: "de-dg", dependenciaSolicitanteId: "DG", contratistaId: "otro", etapaActual: "CONTRACTUAL", eliminado: false, esSolicitud: false },
    // Solicitud de prestación de servicios sin aceptar: todavía no es expediente y no sale para nadie.
    { id: "solicitud-seyca", dependenciaSolicitanteId: "SEYCA", contratistaId: null, etapaActual: "PRECONTRACTUAL", eliminado: false, esSolicitud: true },
  ];
  const visibles = (p: P.PermisosUsuario) => universo.filter((f) => cumple(f, construirWhereExpedienteContractual({}, p))).map((f) => f.id);

  it("Unidad Gestora: su dependencia y sus grupos", () => {
    expect(visibles(usuario(["GECON:UNIDAD_GESTORA"], { geconDependenciasUnidad: new Set(["SEYCA", "SEYCA-G1"]) }))).toEqual(["de-seyca", "de-grupo"]);
  });

  it("Jefe de la SAF: la SAF y lo que tiene a cargo", () => {
    const jefe = usuario(["GECON:JEFE_DEPENDENCIA"], { dependenciaId: "SAF", geconDependenciasJefe: dependenciasDelJefe(ARBOL, REGLA_MANUAL, "SAF") });
    expect(visibles(jefe)).toEqual(["de-saf", "de-dg"]);
  });

  it("Presupuesto: solo donde tiene una tarea", () => {
    expect(visibles(usuario(["GECON:PRESUPUESTO"], { geconTareas: new Set(["de-dg"]) }))).toEqual(["de-dg"]);
  });

  it("Consulta: todo, menos las solicitudes sin aceptar", () => {
    expect(visibles(usuario(["GECON:CONSULTA"]))).toEqual(["de-seyca", "de-grupo", "de-saf", "de-dg"]);
  });
});
