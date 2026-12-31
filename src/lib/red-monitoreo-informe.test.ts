import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import type { EstacionRed } from "./red-monitoreo-datos";
import { atipicosCaja, icaDiario, lecturaContaminante, mismoPeriodo, nombrePeriodo, periodosInforme, representa, resumirSerie, tipoInforme, type Informe } from "./red-monitoreo-informe";
import { informeWord } from "./red-monitoreo-informe-word";

const estacion = (codigo: string, nombre: string): EstacionRed => ({ id: `AIRE:${codigo}`, red: "AIRE", codigo, nombre, tipo: "Automática", municipio: "Bucaramanga", latitud: 7.12, longitud: -73.12 });

describe("periodo del informe", () => {
  it("reconoce mes, trimestre y año calendario; lo demás es periodo libre", () => {
    expect(tipoInforme({ desde: "2024-02-01", hasta: "2024-02-29" })).toBe("mensual");
    expect(tipoInforme({ desde: "2025-10-01", hasta: "2025-12-31" })).toBe("trimestral");
    expect(tipoInforme({ desde: "2025-01-01", hasta: "2025-12-31" })).toBe("anual");
    expect(tipoInforme({ desde: "2025-02-01", hasta: "2025-04-30" })).toBeNull();
    expect(tipoInforme({ desde: "2024-02-01", hasta: "2024-02-28" })).toBeNull();
    expect(nombrePeriodo({ desde: "2025-10-01", hasta: "2025-12-31" })).toBe("Octubre a diciembre de 2025");
  });

  it("propone los últimos periodos completos según el último dato", () => {
    const r = periodosInforme("2026-10-31").map((x) => `${x.desde} ${x.hasta}`);
    expect(r).toEqual(["2026-10-01 2026-10-31", "2026-09-01 2026-09-30", "2026-07-01 2026-09-30", "2026-04-01 2026-06-30", "2025-01-01 2025-12-31", "2024-01-01 2024-12-31"]);
    expect(periodosInforme("2026-01-15")[0]).toEqual({ desde: "2025-12-01", hasta: "2025-12-31" });
    expect(periodosInforme("2026-01-15")[2]).toEqual({ desde: "2025-10-01", hasta: "2025-12-31" });
  });

  it("el mismo periodo de otro año conserva el fin de mes", () => {
    expect(mismoPeriodo({ desde: "2025-02-01", hasta: "2025-02-28" }, 1)).toEqual({ desde: "2024-02-01", hasta: "2024-02-29" });
    expect(mismoPeriodo({ desde: "2025-02-10", hasta: "2025-03-15" }, 1)).toEqual({ desde: "2024-02-10", hasta: "2024-03-15" });
  });
});

describe("cálculos del informe", () => {
  const dias = (xs: number[]) => xs.map((valor, i) => ({ fecha: `2025-10-${String(i + 1).padStart(2, "0")}`, valor }));

  it("resume máxima, media, excedencias y representatividad", () => {
    const r = resumirSerie("AIRE:1", dias([10, 80, 30]), 75, 4);
    expect(r).toMatchObject({ dias: 3, representatividad: 0.75, cumple: true, media: 40, excedencias: 1, maxima: { fecha: "2025-10-02", valor: 80 } });
    expect(resumirSerie("AIRE:1", dias([10, 75]), 75, 3)).toMatchObject({ cumple: false, excedencias: 0 });
  });

  it("no redondea hacia arriba la representatividad", () => {
    expect(representa(0.7496)).toBe("74,9 %");
    expect(representa(0.29)).toBe("29 %");
    expect(representa(1)).toBe("100 %");
  });

  it("marca atípicos con cajas y bigotes", () => {
    const c = atipicosCaja(dias([10, 11, 12, 13, 14, 15, 16, 17, 18, 60]))!;
    expect([c.bajo, c.alto]).toEqual([5.5, 23.5].map((x) => expect.closeTo(x, 5)));
    expect(c.fuera.map((d) => d.valor)).toEqual([60]);
    expect(atipicosCaja(dias([1, 2, 3]))).toBeNull();
  });
});

describe("Word", () => {
  const a = estacion("1", "Club <Unión> & Co");
  const b = estacion("2", "Gaitán");
  const serie = (n: number, base: number) => Array.from({ length: n }, (_, i) => ({ fecha: `2025-10-${String(i + 1).padStart(2, "0")}`, valor: base + (i % 5) }));
  const series = [
    { estacion: a, dias: serie(31, 34) },
    { estacion: b, dias: serie(15, 10) },
  ];
  const contaminante: Informe["contaminantes"][number] = {
    codigo: "PM25",
    sigla: "PM2.5",
    nombre: "Material particulado PM2.5",
    tiempo: "24 horas",
    limite: 37,
    limiteAnual: 25,
    limiteAnual2030: 15,
    series,
    resumen: series.map((s) => resumirSerie(s.estacion.id, s.dias, 37, 31)),
    ica: series.map((s) => ({ estacionId: s.estacion.id, cuentas: [0, s.dias.length, 0, 0, 0, 0] })),
    atipicos: series.map((s) => ({ estacionId: s.estacion.id, datos: s.dias.length, caja: atipicosCaja(s.dias) })),
    anteriores: [{ rango: { desde: "2024-10-01", hasta: "2024-10-31" }, medias: [20, null] }],
  };
  const informe: Informe = { rango: { desde: "2025-10-01", hasta: "2025-10-31" }, total: 31, tipo: "mensual", periodo: "Octubre de 2025", estaciones: [a, b], contaminantes: [contaminante], icaDiario: icaDiario([contaminante]), clima: [] };

  it("describe excedencias y estaciones sin representatividad", () => {
    const t = lecturaContaminante(contaminante, "mensual").resultado.join(" ");
    expect(t).toContain("Superaron el nivel máximo permisible de 24 horas (37 µg/m³): Club <Unión> & Co (6 días).");
    expect(t).toContain("No alcanzaron la representatividad mínima del 75 %: Gaitán (48,3 %).");
  });

  it("el informe anual compara con el límite vigente y con el de 2030", () => {
    const anual = (media: number) => lecturaContaminante({ ...contaminante, resumen: [{ ...contaminante.resumen[0], media, cumple: true }] }, "anual").resultado.join(" ");
    expect(anual(20)).toContain("cumplieron el nivel máximo permisible anual (25 µg/m³). Están por encima del nivel anual que será obligatorio a partir del 1 de enero de 2030 (15 µg/m³): Club <Unión> & Co (20,0 µg/m³).");
    expect(anual(15)).toContain("También cumplen el nivel anual que será obligatorio a partir del 1 de enero de 2030 (15 µg/m³).");
    expect(lecturaContaminante(contaminante, "mensual").resultado.join(" ")).not.toContain("2030");
  });

  it("el ICA del día es el mayor entre los contaminantes de la estación", () => {
    const [e] = icaDiario([
      { codigo: "PM25", sigla: "PM2.5", series: [{ estacion: a, dias: [{ fecha: "2025-10-01", valor: 12 }, { fecha: "2025-10-02", valor: 37 }] }] },
      { codigo: "O38H", sigla: "O₃", series: [{ estacion: a, dias: [{ fecha: "2025-10-01", valor: 107 }] }] },
      { codigo: "CO1H", sigla: "CO", series: [{ estacion: a, dias: [{ fecha: "2025-10-03", valor: 100 }] }] },
    ]);
    expect([...e.dias]).toEqual([["2025-10-01", { ica: 51, sigla: "O₃" }], ["2025-10-02", { ica: 100, sigla: "PM2.5" }]]);
  });

  it("nombra el tiempo de exposición de los gases y no les pone límite anual", () => {
    const t = lecturaContaminante({ ...contaminante, codigo: "O38H", sigla: "O₃", tiempo: "8 horas", limiteAnual: undefined, limiteAnual2030: undefined }, "anual").resultado.join(" ");
    expect(t).toContain("La concentración máxima de 8 horas");
    expect(t).not.toContain("anual");
  });

  it("genera un documento con texto, tablas y gráfica nativa", async () => {
    const zip = await JSZip.loadAsync(await informeWord(informe));
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("Informe mensual de calidad del aire");
    expect(xml).toContain("Club &lt;Unión&gt; &amp; Co");
    expect(Object.keys(zip.files).some((f) => /^word\/charts\/chart.*\.xml$/.test(f))).toBe(true);
    expect(xml).not.toMatch(/undefined|NaN/);
  });
});
