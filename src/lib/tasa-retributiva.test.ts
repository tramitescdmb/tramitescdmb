import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  SIN_AVANCES,
  coeficienteAvance,
  coeficienteCb,
  coeficienteCica,
  coeficienteCr,
  factorRegional,
  liquidar,
  redondear,
  variableEconomica,
  type EntradaLiquidacion,
} from "@/lib/tasa-retributiva";
import { ArchivoGdError, claveNombre, claveUsuario, consolidar, leerArchivoGd, leerFacturasHtml, numeroColombiano, type ArchivoGd, type FilaLiquidacion, type FilaReporte } from "@/lib/tasa-retributiva-importar";
import { coincideUsuario, nombreCorto, nombreLugar } from "@/lib/tasa-retributiva-datos";

// Todos los datos de esta prueba son inventados.
const base: EntradaLiquidacion = {
  metodo: "CARACTERIZACION", meses: 12, dias: 30, horas: 10, caudal: 2, dbo5: 100, sst: 50, habitantes: 0, factorHabitante: 0,
  ica: 0.6, caudalVertido: 2, caudalRio: 100, dbo5Relacion: 100, dqo: 200, ccm: 4, cnbi: 5.5, prestador: false, avances: SIN_AVANCES, tarifaDbo5: 200, tarifaSst: 90,
};

describe("cálculo de la tasa retributiva", () => {
  it("aplica los cortes de cada coeficiente en el límite", () => {
    expect([0.25, 0.26, 0.5, 0.7, 0.9, 0.91].map(coeficienteCica)).toEqual([5.5, 4, 4, 2.8, 1.6, 1]);
    expect([20, 40, 60, 80, 81].map((q) => coeficienteCr(q, 100))).toEqual([1, 2.12, 3.25, 4.37, 5.5]);
    expect([61, 60, 40, 20].map((d) => coeficienteCb(d, 100))).toEqual([1, 2.5, 4, 5.5]);
    expect([20, 40, 60, 80, 81].map(coeficienteAvance)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });

  it("redondea al centavo sin el error binario", () => {
    expect(redondear(1.005)).toBe(1.01);
    expect(redondear(-1.005)).toBe(-1.01);
  });

  it("mantiene el factor regional entre 1,00 y 5,50", () => {
    expect(factorRegional(1, 0.2, 1)).toBe(1);
    expect(factorRegional(5, 1.1, 0)).toBe(5.5);
    expect(variableEconomica({ cci: 1, cev: 1, cds: 1, ccs: 1 })).toBe(1);
  });

  it("liquida un punto con medición", () => {
    // 2 × 100 × 0,0036 × 10 × 360 = 2.592 kg; Fr = 0,448 + 0,16 + 1,2 + 0,4 + 0,55 = 2,758
    const r = liquidar(base);
    expect(r).toMatchObject({ cargaDbo5: 2592, cargaSst: 1296, factor: 2.76 });
    expect(r.valorDbo5).toBe(redondear(2592 * 552));
    expect(r.valorSst).toBe(redondear(1296 * 248.4));
    expect(r.valor).toBe(redondear(r.valorDbo5 + r.valorSst));
  });

  it("liquida por habitantes y resta el avance del prestador", () => {
    const r = liquidar({ ...base, metodo: "FACTOR", habitantes: 1000, factorHabitante: 50, prestador: true, avances: { cci: 50, cev: 0, cds: 100, ccs: 0 } });
    expect(r.cargaDbo5).toBe(18000);
    expect(r.ve).toBeCloseTo(0.225);
    expect(r.factor).toBe(2.53);
    expect(liquidar({ ...base, avances: { cci: 100, cev: 100, cds: 100, ccs: 100 } }).ve).toBe(0);
  });
});

function punto(n: number, nit: string, usuario: string, cambios: Partial<EntradaLiquidacion> = {}): { l: FilaLiquidacion; r: FilaReporte } {
  const e = { ...base, ...cambios };
  const x = liquidar(e);
  const comun = { usuario, establecimiento: `SEDE ${n}`, caudal: e.caudal, dbo5: e.dbo5, sst: e.sst, cargaDbo5: x.cargaDbo5, cargaSst: x.cargaSst, factor: x.factor, tarifaDbo5: e.tarifaDbo5, tarifaSst: e.tarifaSst, valorDbo5: x.valorDbo5, valorSst: x.valorSst };
  return {
    l: { ...comun, liquidacion: String(n), nit, punto: "1", descripcion: "DESCARGA", metodo: "CARACTERIZACION", meses: e.meses, dias: e.dias, horas: e.horas, habitantes: 0, factorHabitante: 0 },
    r: {
      ...comun, tipoUsuario: "Persona jurídica", municipio: "GIRON", autodeclaracion: true, aceptada: false, ciiu: "", fuente: "RIO DE PRUEBA", puntoMonitoreo: "X-1",
      ica: e.ica, cica: x.cica, caudalVertido: e.caudalVertido, caudalRio: e.caudalRio, cr: x.cr, dbo5Relacion: e.dbo5Relacion, dqo: e.dqo, cb: x.cb, va: x.va, ccm: e.ccm, cnbi: e.cnbi, vs: x.vs,
      avanceCci: 0, avanceCev: 0, avanceCds: 0, avanceCcs: 0, ve: 0, valor: x.valor,
    },
  };
}
const facturas = (filas: { l: FilaLiquidacion }[]): ArchivoGd => ({
  tipo: "FACTURAS",
  filas: filas.map(({ l }) => ({ nit: l.nit, usuario: l.usuario, liquidacion: l.liquidacion, factura: `FE ${l.liquidacion}`, valor: redondear(l.valorDbo5 + l.valorSst) })),
});
const lote = (nit: string, valores: [number, number][]): ArchivoGd => ({
  tipo: "FACTURAS",
  filas: valores.map(([n, valor]) => ({ nit, usuario: "X", liquidacion: String(n), factura: `FE ${n}`, valor })),
});
const total = (p: { l: FilaLiquidacion }) => redondear(p.l.valorDbo5 + p.l.valorSst);

describe("consolidación de los informes", () => {
  const a = punto(1, "900000001", "EMPRESA UNO");
  const b = punto(2, "900000002", "EMPRESA DOS", { caudal: 3 });
  const c = punto(3, "900000002", "EMPRESA DOS", { caudal: 1 });
  const informes = (extra: FilaReporte[] = []): ArchivoGd[] => [
    { tipo: "LIQUIDACIONES", filas: [a.l, b.l, c.l] },
    { tipo: "REPORTE", filas: [c.r, a.r, b.r, ...extra] },
    facturas([a, b, c]),
  ];

  it("une los tres informes sin cambiar ningún valor", () => {
    const r = consolidar(informes());
    expect(r).toMatchObject({ usuarios: 2, corregidos: 0, sinDetalle: 0, total: redondear(total(a) + total(b) + total(c)) });
    expect(r.puntos.map((p) => [p.liquidacion, p.valor, p.municipio, p.valorInicial])).toEqual([
      ["1", total(a), "GIRON", null],
      ["2", total(b), "GIRON", null],
      ["3", total(c), "GIRON", null],
    ]);
  });

  it("la última factura reemplaza a la anterior y deduce la categoría corregida", () => {
    const corregido = punto(5, "900000002", "EMPRESA DOS", { caudal: 3, ccm: 3.25 });
    const r = consolidar([...informes(), lote("900000002", [[6, total(corregido)], [7, total(c)]])]);
    const p = r.puntos.find((x) => x.liquidacion === "2")!;
    expect(p).toMatchObject({ valor: total(corregido), valorInicial: total(b), factura: "FE 6", ccm: 3.25, factor: corregido.l.factor, cargaDbo5: b.l.cargaDbo5 });
    expect(r.puntos.find((x) => x.liquidacion === "3")).toMatchObject({ valor: total(c), valorInicial: null, factura: "FE 7", liquidacionFinal: "7" });
    expect(r).toMatchObject({ corregidos: 1, sinDetalle: 0 });
  });

  it("aplica los lotes en orden aunque los archivos lleguen desordenados", () => {
    const r = consolidar([...informes(), lote("900000001", [[9, 900]]), lote("900000001", [[8, 800]])]);
    expect(r.puntos[0]).toMatchObject({ valor: 900, valorInicial: total(a), factura: "FE 9" });
  });

  it("no supone la carga cuando el nuevo valor no se explica", () => {
    const r = consolidar([...informes(), lote("900000001", [[8, 12345.67]])]);
    expect(r.puntos[0]).toMatchObject({ valor: 12345.67, factor: null, cargaDbo5: null, valorDbo5: null });
    expect(r.sinDetalle).toBe(1);
  });

  it("toma del reporte el detalle de la corrección si viene", () => {
    const nuevo = punto(8, "900000001", "EMPRESA UNO", { caudal: 1.5 });
    const r = consolidar([...informes([nuevo.r]), lote("900000001", [[8, total(nuevo)]])]);
    expect(r.puntos[0]).toMatchObject({ valor: total(nuevo), caudal: 1.5, cargaDbo5: nuevo.l.cargaDbo5 });
  });

  it("rechaza informes incompletos o que no cuadran", () => {
    const [li, re, fa] = informes() as [ArchivoGd, ArchivoGd, ArchivoGd];
    for (const mal of [[li, fa], [re, fa], [li, re], [li, li, re, fa], [li, re, facturas([a, b])], [li, re, fa, lote("900000002", [[8, 1]])]]) {
      expect(() => consolidar(mal)).toThrow(ArchivoGdError);
    }
  });
});

describe("lectura de archivos", () => {
  const fila = (n: string, valor: string) => `<tr><td style='x'>00900000001</td><td>EMPRESA &amp; UNO</td><td>1</td><td>${n}</td><td>${valor}</td><td>FE</td><td>00000${n}</td><td>${valor}</td><td>Emitida</td></tr>`;

  it("lee la relación de facturas y descarta encabezados y totales", async () => {
    const html = `<table><tr><th>Nit</th></tr>${fila("12", "1.234.567,89")}<tr><td colspan='8'>Total</td></tr></table>`;
    expect(leerFacturasHtml(html)).toEqual([{ nit: "900000001", usuario: "EMPRESA & UNO", liquidacion: "12", factura: "FE 12", valor: 1234567.89 }]);
    expect((await leerArchivoGd("a.xls", Buffer.from(html, "latin1"))).tipo).toBe("FACTURAS");
    await expect(leerArchivoGd("a.xls", Buffer.from("hola"))).rejects.toThrow(ArchivoGdError);
  });

  it("lee las liquidaciones por el nombre de la columna", async () => {
    const libro = new ExcelJS.Workbook();
    const hoja = libro.addWorksheet("X");
    hoja.addRow(["LIQUIDACIONES GENERADAS"]);
    hoja.addRow([]);
    hoja.addRow(["Liquidación", "Nit", "Nombre", "Establecimiento", "Punto descarga", "Descripción", "Tipo formato", "Meses", "Dias", "Horas", "Efluente", "No habitantes", "Parámetro", "Conce. Efluente", "Factor carga habitante", "Carga período", "Factor regional", "Tarifa mínima", "Valor"]);
    const f = (p: string, conc: number, valor: number) => ["12", "00900000001", "EMPRESA UNO", "SEDE", "1", "D", "CARACTERIZACIÓN", 12, 30, 10, 2, 0, p, conc, 0, 10, 2, 200, valor];
    hoja.addRow(f("SST", 50, 20));
    hoja.addRow(f("DBO5", 100, 40));
    const datos = Buffer.from(await libro.xlsx.writeBuffer());
    const r = await leerArchivoGd("a.xlsx", datos);
    expect(r.tipo).toBe("LIQUIDACIONES");
    expect(r.filas).toEqual([expect.objectContaining({ liquidacion: "12", nit: "900000001", dbo5: 100, sst: 50, valorDbo5: 40, valorSst: 20 })]);
  });

  it("normaliza números, nombres y lugares", () => {
    expect(numeroColombiano("2.092.670.043,17")).toBe(2092670043.17);
    expect(claveNombre("PEÑA S.A.")).toBe(claveNombre("PE?A SA"));
    expect(nombreLugar("RIO DE ORO")).toBe("Río de Oro");
    expect(nombreCorto("EMPRESA DE SERVICIOS PUBLICOS DE PRUEBA - ESPRUEBA S.A.")).toBe("ESPRUEBA S.A., EMPRESA DE SERVICIOS PUBLICOS DE PRUEBA");
    expect(nombreCorto("PRUEBA - UNO")).toBe("PRUEBA - UNO");
    expect(nombreLugar("RIO SURATá")).toBe(nombreLugar("RIO SURATA"));
    expect(nombreLugar("EL PLAYON")).toBe("El Playón");
    expect(claveUsuario("900000001")).not.toContain("900000001");
    expect(coincideUsuario({ etiqueta: "PEÑA E HIJOS", nit: "900000001" }, "pena hijos")).toBe(true);
    expect(coincideUsuario({ etiqueta: "PEÑA E HIJOS", nit: "900000001" }, "900.000.001")).toBe(true);
    expect(coincideUsuario({ etiqueta: "PEÑA E HIJOS", nit: "900000001" }, "otra")).toBe(false);
  });
});
