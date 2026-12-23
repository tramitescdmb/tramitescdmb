import { afterEach, describe, expect, it, vi } from "vitest";
import { consultarAlertas, duracionSiri, fechaSiri, matriculasDesdeFilas, pepDesdeFilas, resumenAlertas, sancionesDesdeSiri, type AlertasDocumento } from "@/lib/gecon-alertas-externas";

describe("sanciones de SIRI", () => {
  const base = { numero_siri: "100", fecha_efectos_juridicos: "26/05/2017", cargo: "JUEZ", entidad_sancionado: "JUZGADO 1" };
  it("agrupa por número SIRI y no repite la sanción de cada instancia", () => {
    const r = sancionesDesdeSiri([
      { ...base, sanciones: "DESTITUCION", autoridad: "SECCIONAL" },
      { ...base, sanciones: "DESTITUCION", autoridad: "SUPERIOR" },
      { ...base, sanciones: "INHABILIDAD GENERAL", duracion_anos: "10", duracion_mes: "0", autoridad: "SUPERIOR" },
      { ...base, numero_siri: "200", sanciones: "MULTA", fecha_efectos_juridicos: "01/02/2020" },
    ]);
    expect(r.map((s) => s.numeroSiri)).toEqual(["200", "100"]);
    expect(r[1]).toMatchObject({
      fechaEfectos: "2017-05-26",
      autoridad: "SUPERIOR",
      sanciones: [
        { nombre: "DESTITUCION", duracion: null },
        { nombre: "INHABILIDAD GENERAL", duracion: "10 años" },
      ],
    });
  });
  it("lee fecha y duración", () => {
    expect(fechaSiri("22/04/2005")).toBe("2005-04-22");
    expect(fechaSiri("")).toBeNull();
    expect(duracionSiri({ duracion_anos: "1", duracion_mes: "6", duracion_dias: "" })).toBe("1 año, 6 meses");
    expect(duracionSiri({})).toBeNull();
  });
});

describe("personas expuestas políticamente", () => {
  const hoy = new Date("2026-12-23T12:00:00Z");
  const fila = (fecha_desvinculacion: string, hv = "S1-2-4") => ({
    fecha_desvinculacion,
    enlace_hoja_vida_sigep: { url: `https://www1.funcionpublica.gov.co/dafpIndexerBHV/hvSigep/detallarHV/${hv}` },
  });
  it("la condición se conserva dos años después de la desvinculación", () => {
    expect(pepDesdeFilas([fila("NODISPONIBLE EN LA FUENTE")], hoy)[0]).toMatchObject({ hasta: null, vigente: true });
    expect(pepDesdeFilas([fila("2024-12-23T00:00:00.000")], hoy)[0]!.vigente).toBe(true);
    expect(pepDesdeFilas([fila("2024-12-22T00:00:00.000")], hoy)[0]!.vigente).toBe(false);
  });
  it("no enlaza la hoja de vida de relleno ni direcciones de otro sitio", () => {
    expect(pepDesdeFilas([fila("", "0-0-0")], hoy)[0]!.hojaVidaSigep).toBeNull();
    expect(pepDesdeFilas([{ enlace_hoja_vida_sigep: { url: "javascript:alert(1)" } }], hoy)[0]!.hojaVidaSigep).toBeNull();
    expect(pepDesdeFilas([fila("")], hoy)[0]!.hojaVidaSigep).toMatch(/S1-2-4$/);
  });
});

describe("registro mercantil", () => {
  it("pone primero la matrícula activa y descarta documentos de relleno del representante", () => {
    const r = matriculasDesdeFilas([
      { razon_social: "A", estado_matricula: "CANCELADA", ultimo_ano_renovado: "2026", num_identificacion_representante_legal: "0000000000000" },
      { razon_social: "B", estado_matricula: "ACTIVA", ultimo_ano_renovado: "2020", representante_legal: "ANA", num_identificacion_representante_legal: "0091500000" },
    ]);
    expect(r.map((m) => m.razonSocial)).toEqual(["B", "A"]);
    expect(r[0]!.representante).toEqual({ nombre: "ANA", documento: "91500000" });
    expect(r[1]!.representante).toBeNull();
  });
});

describe("consulta completa", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("consulta también al representante legal y distingue la fuente caída de «sin registros»", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const pedidas: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => {
      const url = new URL(u);
      const where = url.searchParams.get("$where")!;
      pedidas.push(where);
      if (url.pathname.includes("3qxn-uc22")) return new Response("{}", { status: 503 });
      if (url.pathname.includes("c82u-588k")) return Response.json([{ estado_matricula: "ACTIVA", representante_legal: "ANA", num_identificacion_representante_legal: "91500000" }]);
      return Response.json(where.includes("91500000") ? [{ numero_siri: "1", sanciones: "MULTA" }] : []);
    });
    const r = await consultarAlertas("890200110");
    expect(r.sanciones).toEqual({ ok: true, datos: [] });
    expect(r.pep).toEqual({ ok: false });
    expect(r.representante).toMatchObject({ nombre: "ANA", documento: "91500000", sanciones: { ok: true, datos: [{ numeroSiri: "1" }] } });
    expect(pedidas).toContain("trim(numero_identificacion)='890200110'");
  });
  it("rechaza lo que no sea un documento", async () => {
    await expect(consultarAlertas("1' OR '1'='1")).rejects.toThrow();
  });
});

describe("resumen", () => {
  const nada = { ok: true as const, datos: [] };
  const sancion = { ok: true as const, datos: sancionesDesdeSiri([{ numero_siri: "1", sanciones: "MULTA" }]) };
  const base: AlertasDocumento = { documento: "91500000", sanciones: nada, pep: nada, mercantil: nada, representante: null };
  const rl = { documento: "91500000", nombre: "ANA", sanciones: nada, pep: nada };
  it("avisa que no tiene sanciones solo cuando la Procuraduría respondió", () => {
    expect(resumenAlertas(base).tono).toBe("bien");
    expect(resumenAlertas({ ...base, sanciones: { ok: false } }).tono).toBe("incompleto");
    expect(resumenAlertas({ ...base, sanciones: sancion }).tono).toBe("alerta");
    expect(resumenAlertas({ ...base, pep: { ok: false } })).toMatchObject({ tono: "bien", detalle: null });
  });
  it("con un NIT depende del representante legal", () => {
    const empresa = { ...base, documento: "890200110" };
    expect(resumenAlertas(empresa).tono).toBe("incompleto");
    expect(resumenAlertas({ ...empresa, representante: rl }).tono).toBe("bien");
    expect(resumenAlertas({ ...empresa, representante: { ...rl, sanciones: sancion } }).tono).toBe("alerta");
    expect(resumenAlertas({ ...empresa, representante: { ...rl, sanciones: { ok: false } } }).tono).toBe("incompleto");
  });
});
