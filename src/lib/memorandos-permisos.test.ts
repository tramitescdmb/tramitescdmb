import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/config-sitio", () => ({ getConfiguracionSitio: async () => ({}) }));

const { WHERE_MEMORANDO_ENTREGADO } = await import("@/lib/memorandos-envio");
const { accedeMemorandos, whereGrupoMasivo, oficinaOrigenMemorando, puedeRecibirMemorando, puedeEnviarMemorando, whereMemorandos, whereVerMemorando } = await import("@/lib/memorandos");

function permisos(extra: Record<string, unknown> = {}) {
  return { esAdmin: false, dependenciaId: "dep-1", correspondencia: null, porPerfil: new Set(), matriz: new Map(), ...extra } as never;
}

describe("quién envía memorandos", () => {
  const cargo = (d: string | null, roles: string[] = []) => ({ denominacionEmpleo: d, rolesContratacion: roles });

  it("solo Director(a) General, Secretario(a) General, Subdirector(a), Jefe(a) de Oficina, Revisor(a) Fiscal y Coordinador(a) de Grupo", () => {
    for (const d of ["DIRECTOR_GENERAL", "SECRETARIO_GENERAL", "SUBDIRECTOR", "JEFE_OFICINA", "REVISOR_FISCAL", "COORDINADOR_GRUPO"]) {
      expect(puedeEnviarMemorando(permisos(), cargo(d), true)).toBe(true);
    }
    for (const d of ["SECRETARIO", "ASESOR_DIRECCION", "PROFESIONAL_ESPECIALIZADO", "CONTRATISTA", null]) {
      expect(puedeEnviarMemorando(permisos(), cargo(d), true)).toBe(false);
    }
  });

  it("el cargo de planta manda sobre un rol Contratista que quedó de antes; un contratista no envía", () => {
    expect(puedeEnviarMemorando(permisos(), cargo("JEFE_OFICINA", ["CONTRATISTA"]), true)).toBe(true);
    expect(puedeEnviarMemorando(permisos(), cargo(null, ["CONTRATISTA"]), true)).toBe(false);
    expect(puedeEnviarMemorando(permisos(), cargo("CONTRATISTA"), true)).toBe(false);
  });

  it("el rol «Memorandos» habilita el envío a quien no tiene el cargo, pero no a un contratista", () => {
    const conRol = permisos({ matriz: new Map([["memorandos.enviar", new Set(["CREAR"])]]) });
    expect(puedeEnviarMemorando(conRol, cargo("PROFESIONAL_ESPECIALIZADO"), true)).toBe(true);
    expect(puedeEnviarMemorando(conRol, cargo(null, ["CONTRATISTA"]), true)).toBe(false);
    expect(puedeEnviarMemorando(permisos({ matriz: new Map([["memorandos.enviar", new Set(["CREAR"])]]), dependenciaId: null }), cargo("PROFESIONAL_ESPECIALIZADO"), true)).toBe(false);
  });

  it("el administrador puede enviar (pruebas); un rol del SGDEA no lo habilita sin el cargo", () => {
    expect(puedeEnviarMemorando(permisos({ esAdmin: true }), cargo("PROFESIONAL_UNIVERSITARIO"), true)).toBe(true);
    expect(puedeEnviarMemorando(permisos({ esAdmin: true, dependenciaId: null }), null, false)).toBe(true);
    expect(puedeEnviarMemorando(permisos({ correspondencia: "OPERADOR_VENTANILLA" }), cargo(null), true)).toBe(false);
  });

  it("el rol «Memorandos — solo borradores» quita el envío, aunque el cargo o otro rol lo den; no aplica al administrador", () => {
    const solo = new Map([["memorandos.borradores", new Set(["CREAR"])]]);
    expect(puedeEnviarMemorando(permisos({ matriz: solo }), cargo("JEFE_OFICINA"), true)).toBe(false);
    const ambos = new Map([...solo, ["memorandos.enviar", new Set(["CREAR"])]]);
    expect(puedeEnviarMemorando(permisos({ matriz: ambos }), cargo("PROFESIONAL_ESPECIALIZADO"), true)).toBe(false);
    expect(puedeEnviarMemorando(permisos({ matriz: solo, esAdmin: true }), cargo(null), true)).toBe(true);
    expect(accedeMemorandos(permisos({ matriz: solo }), true)).toBe(true);
  });

  it("sin dependencia o con el módulo oculto no se envía", () => {
    expect(puedeEnviarMemorando(permisos({ dependenciaId: null }), cargo("JEFE_OFICINA"), true)).toBe(false);
    expect(puedeEnviarMemorando(permisos(), cargo("JEFE_OFICINA"), false)).toBe(false);
  });
});


describe("acceso al módulo", () => {
  it("todo funcionario con dependencia entra si el módulo está visible", () => {
    expect(accedeMemorandos(permisos(), true)).toBe(true);
    expect(accedeMemorandos(permisos(), false)).toBe(false);
    expect(accedeMemorandos(permisos({ dependenciaId: null }), true)).toBe(false);
    expect(accedeMemorandos(permisos({ esAdmin: true, dependenciaId: null }), false)).toBe(true);
  });

  it("quien proyectó o revisó tiene su bandeja «Por firmar»", () => {
    expect(whereMemorandos({ id: "u1", dependenciaId: "dep-1", firmante: false, acceso: true, archivo: false }, "por-firmar")).toEqual({
      tipo: "INTERNA",
      estado: { not: "ANULADA" },
      solicitudesFirma: { some: { usuarioAsignadoId: "u1", estado: "PENDIENTE", rol: "FIRMA" } },
    });
  });

  it("cada quien ve solo los memorandos en que participa", () => {
    const w = whereVerMemorando({ id: "u1", dependenciaId: "dep-1", firmante: false, acceso: true, archivo: false });
    expect(w).toEqual({
      tipo: "INTERNA",
      OR: [
        { radicadoPorId: "u1" },
        { respuestaPorId: "u1" },
        { solicitudesFirma: { some: { usuarioAsignadoId: "u1" } } },
        { AND: [WHERE_MEMORANDO_ENTREGADO, { OR: [{ distribuciones: { some: { usuarioId: "u1" } } }] }] },
      ],
    });
    expect(whereVerMemorando({ id: "u1", dependenciaId: null, firmante: false, acceso: false, archivo: false })).toEqual({ id: "" });
    expect(whereVerMemorando({ id: "u1", dependenciaId: "d", firmante: true, acceso: true, archivo: true })).toEqual({ tipo: "INTERNA" });
  });
});

describe("oficina de origen del memorando", () => {
  it("el funcionario autorizado firma solo desde su oficina", () => {
    expect(oficinaOrigenMemorando({ dependenciaId: "dep-1", origenLibre: false }, null)).toEqual({ id: "dep-1" });
    expect(oficinaOrigenMemorando({ dependenciaId: "dep-1", origenLibre: false }, "dep-1")).toEqual({ id: "dep-1" });
    expect(oficinaOrigenMemorando({ dependenciaId: "dep-1", origenLibre: false }, "dep-2")).toEqual({ error: "Solo puede enviar memorandos desde la oficina a la que pertenece." });
    expect("error" in oficinaOrigenMemorando({ dependenciaId: null, origenLibre: false }, "dep-2")).toBe(true);
  });
  it("el administrador puede elegir cualquier oficina", () => {
    expect(oficinaOrigenMemorando({ dependenciaId: null, origenLibre: true }, "dep-2")).toEqual({ id: "dep-2" });
    expect(oficinaOrigenMemorando({ dependenciaId: "dep-1", origenLibre: true }, null)).toEqual({ id: "dep-1" });
    expect("error" in oficinaOrigenMemorando({ dependenciaId: null, origenLibre: true }, null)).toBe(true);
  });
});

describe("destinatario del memorando", () => {
  it("solo reciben los mismos cargos que envían", () => {
    for (const d of ["DIRECTOR_GENERAL", "SECRETARIO_GENERAL", "SUBDIRECTOR", "JEFE_OFICINA", "REVISOR_FISCAL", "COORDINADOR_GRUPO"]) {
      expect(puedeRecibirMemorando({ denominacionEmpleo: d, rolesContratacion: [] })).toBe(true);
    }
  });
  it("no reciben un funcionario sin esos cargos ni un contratista", () => {
    expect(puedeRecibirMemorando({ denominacionEmpleo: "PROFESIONAL_ESPECIALIZADO", rolesContratacion: [] })).toBe(false);
    expect(puedeRecibirMemorando({ denominacionEmpleo: null, rolesContratacion: [] })).toBe(false);
    expect(puedeRecibirMemorando({ denominacionEmpleo: null, rolesContratacion: ["CONTRATISTA"] })).toBe(false);
    expect(puedeRecibirMemorando({ denominacionEmpleo: "CONTRATISTA", rolesContratacion: [] })).toBe(false);
  });
  it("recibe quien tiene el permiso en su rol, y el cargo de planta manda sobre un rol Contratista viejo", () => {
    expect(puedeRecibirMemorando({ id: "u1", denominacionEmpleo: "PROFESIONAL_ESPECIALIZADO", rolesContratacion: [] }, new Set(["u1"]))).toBe(true);
    expect(puedeRecibirMemorando({ id: "u2", denominacionEmpleo: null, rolesContratacion: ["CONTRATISTA"] }, new Set(["u2"]))).toBe(false);
    expect(puedeRecibirMemorando({ denominacionEmpleo: "JEFE_OFICINA", rolesContratacion: ["CONTRATISTA"] })).toBe(true);
  });
});

describe("memorandos masivos", () => {
  it("los contratistas sin dependencia entran al módulo para leerlos", () => {
    expect(accedeMemorandos(permisos({ dependenciaId: null, rolesContratacion: new Set(["CONTRATISTA"]) }), true)).toBe(true);
    expect(accedeMemorandos(permisos({ dependenciaId: null, rolesContratacion: new Set(["CONTRATISTA"]) }), false)).toBe(false);
    expect(accedeMemorandos(permisos({ dependenciaId: null, rolesContratacion: new Set() }), true)).toBe(false);
  });

  it("planta excluye contratistas; contratistas exige contrato vigente en GECON; todos une los dos; nunca quien firma", () => {
    const hoy = new Date("2026-11-30T00:00:00Z");
    const planta = JSON.stringify(whereGrupoMasivo("PLANTA", "yo", hoy));
    // Quien no tiene denominación en la ficha (NULL) también es de planta.
    expect(planta).toContain('{"OR":[{"denominacionEmpleo":null},{"denominacionEmpleo":{"not":"CONTRATISTA"}}]}');
    expect(planta).toContain('"NOT":{"rolesContratacion":{"has":"CONTRATISTA"}}');
    expect(planta).toContain('"dependenciaId":{"not":null}');
    expect(planta).toContain('"id":{"not":"yo"}');
    expect(planta).toContain('"estadoCuenta":"HABILITADA"');
    const contratistas = JSON.stringify(whereGrupoMasivo("CONTRATISTAS", null, hoy));
    expect(contratistas).toContain('"rolesContratacion":{"has":"CONTRATISTA"}');
    expect(contratistas).toContain('"etapaActual":"CONTRACTUAL"');
    expect(contratistas).toContain('"fechaInicio":{"lte":"2026-11-30T00:00:00.000Z"}');
    expect(contratistas).toContain('"fechaFinEstimada":{"gte":"2026-11-30T00:00:00.000Z"}');
    expect(contratistas).not.toContain("NOT");
    const todos = JSON.stringify(whereGrupoMasivo("TODOS", null, hoy));
    expect(todos).toContain('"OR"');
  });
});

describe("memorando con firmas de proyectó / revisó (retenido)", () => {
  const funcionario = { id: "u1", dependenciaId: "dep-1", firmante: false, acceso: true, archivo: false };
  const jefe = { id: "j1", dependenciaId: "dep-2", firmante: true, acceso: true, archivo: false };

  it("no llega a Recibidos, Sin leer ni Por responder hasta la última firma", () => {
    for (const vista of ["recibidos", "sin-leer", "por-responder", "esperando"] as const) {
      expect(JSON.stringify(whereMemorandos(funcionario, vista))).toContain(JSON.stringify(WHERE_MEMORANDO_ENTREGADO));
    }
    expect(JSON.stringify(WHERE_MEMORANDO_ENTREGADO)).toBe(
      JSON.stringify({ solicitudesFirma: { none: { rol: "FIRMA", calidad: { in: ["PROYECTO", "REVISO"] }, estado: { in: ["PENDIENTE", "RECHAZADA"] } } } })
    );
  });

  it("quien dirige la oficina destinataria solo lo ve ya entregado; la de origen, siempre", () => {
    const w = JSON.stringify(whereVerMemorando(jefe));
    expect(w).toContain('{"dependenciaOrigenId":"dep-2"}');
    expect(w).toContain(`{"AND":[${JSON.stringify(WHERE_MEMORANDO_ENTREGADO)},{"OR":[{"distribuciones":{"some":{"usuarioId":"j1"}}},{"dependenciaDestinoId":"dep-2"}]}]}`);
  });
});

describe("por responder", () => {
  it("todo memorando dirigido a una dependencia, con o sin plazo; los masivos (sin dependencia) no", () => {
    const w = JSON.stringify(whereMemorandos({ id: "u1", dependenciaId: "dep-1", firmante: true, acceso: true, archivo: false }, "por-responder"));
    expect(w).toContain('"dependenciaDestinoId":{"not":null}');
    expect(w).not.toContain("fechaVencimiento");
    expect(w).toContain('"respuestas":{"none":{"estado":{"not":"ANULADA"}}}');
  });
});
