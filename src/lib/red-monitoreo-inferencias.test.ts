import { describe, expect, it } from "vitest";
import { parametroDe, REDES, type Red } from "./red-monitoreo";
import type { Mineria } from "./red-monitoreo-analisis";
import type { Asociacion } from "./red-monitoreo-asociacion";
import { tendencia } from "./red-monitoreo-estadistica";
import { nombreCorto } from "./red-monitoreo-formato";
import * as inferir from "./red-monitoreo-inferencias";
import { marcasDe, type GraficaBarras } from "./red-monitoreo-inferencias-graficas";
import { claveMes, ensoDeRespaldo } from "./red-monitoreo-oni";

const vacia: Mineria = {
  dias: 0, desde: null, hasta: null, anios: [], tendencia: null, meses: [], mes: null, pMes: null, semana: null, pSemana: null, atipicos: [], totalAtipicos: 0,
  masLejano: null, desviaciones: [], calendario: [], excedencias: null, lluvia: null, proporcion: [], categorias: [], ultimaMuestra: null,
  aportes: null, asociaciones: [], enso: ensoDeRespaldo(), efectoEnso: null, retorno: null, diasAtipicos: { total: 0, simultaneos: 0, porMes: [] }, conjunto: null,
};
const contexto = (red: Red, codigo: string) => ({ p: parametroDe(red, codigo)!, unidad: "u", continua: red !== "MDC", nombre: (id: string) => `Estación ${id}` });
const prueba = (p: number) => ({ valor: 30, n: 60, p });
const asociacion = (parametro: string, rho: number, clara = true): Asociacion => ({ parametro, rho, n: 100, efectivos: 90, estaciones: 1, p: clara ? 0.001 : 0.5, clara, quintos: [-0.2, -0.1, 0, 0.1, 0.2] });

describe("inferencias de la minería de datos", () => {
  it("la tendencia estima el año del nivel de 2030 solo si baja", () => {
    const con = (valores: number[]) => {
      const anios = valores.map((valor, i) => ({ anio: 2020 + i, valor, n: 365 }));
      return inferir.deTendencia({ ...vacia, anios, tendencia: tendencia(anios) }, contexto("AIRE", "PM25"))!;
    };
    expect(con([30, 28, 26, 24, 22, 20]).texto).toContain("hacia 2028");
    expect(con([20, 22, 24, 26, 28, 30]).texto).not.toContain("2030");
    expect(con([20, 25, 19, 26, 20, 24]).sintesis).toBe("Entre 2020 y 2025 no hay un aumento ni una disminución sostenidos.");
  });

  it("reconoce el régimen bimodal y no habla de temporada si la prueba no la comprueba", () => {
    const mes = [20, 40, 80, 150, 160, 80, 60, 70, 110, 170, 140, 50];
    const c = contexto("RHC", "PRECIPITACION");
    expect(inferir.deMeses({ ...vacia, mes, pMes: prueba(0.001) }, c)!.sintesis).toBe("Dos temporadas de lluvia al año (régimen bimodal), con máximo en mayo y octubre.");
    const sin = inferir.deMeses({ ...vacia, mes, pMes: prueba(0.4) }, c)!;
    expect(sin.sintesis).toBe("No hay una temporada que se repita cada año.");
    expect(sin.texto).not.toContain("emisión");
  });

  it("la temporada del material particulado se refiere a la jurisdicción y no solo a Bucaramanga", () => {
    const mes = [15, 24, 28, 22, 14, 13, 13, 12, 13, 12, 12, 14];
    const { texto } = inferir.deMeses({ ...vacia, mes, pMes: prueba(0.001) }, contexto("AIRE", "PM25"))!;
    expect(texto).toContain("hacia la jurisdicción de la CDMB");
    expect(texto).toMatch(/cae el 6\d % de los incendios que detectó el satélite a 300 km o menos, de 2022 a 2025/);
    expect(texto).not.toContain("Bucaramanga");
  });

  it("distingue el efecto de fin de semana del ozono y del material particulado", () => {
    const de = (codigo: string, domingo: number) => inferir.deSemana({ ...vacia, semana: [20, 20, 20, 20, 20, 19, domingo], pSemana: prueba(0.001) }, contexto("AIRE", codigo)).sintesis;
    expect(de("O38H", 24)).toContain("El ozono sube 20 %");
    expect(de("PM10", 16)).toContain("baja 20 %");
    expect(de("PM10", 20)).toBe("Los siete días son similares: no se observa el efecto de los días hábiles.");
  });

  it("dice qué días compara y de qué periodo son", () => {
    const c = contexto("AIRE", "PM25");
    const m: Mineria = { ...vacia, desde: "2022-09-03", hasta: "2026-10-31" };
    const semana = inferir.deSemana({ ...m, semana: [17, 18, 19, 19.5, 20, 19, 18.4], pSemana: prueba(0.001) }, c);
    expect(semana.sintesis).toBe("Los domingos no bajan: no se observa el efecto de los días hábiles.");
    expect(semana.texto).toContain("De 2022 a 2026, el promedio de los viernes es 18 % más alto que el de los lunes.");
    const lluvia = inferir.deLluvia({ ...m, lluvia: { conLluvia: 8.1, sinLluvia: 10, diasCon: 300, diasSin: 1100, desde: "2022-09-03", hasta: "2026-10-31", p: 0.001, u: 1, z: 3, superioridad: 0.4 } }, c);
    expect(lluvia.sintesis).toBe("De 2022 a 2026, el PM2.5 es 19 % menor los días con 1 mm de lluvia o más.");
    expect(lluvia.cifras.slice(0, 2)).toEqual([
      { nombre: "Días con 1 mm o más", valor: "8,1 u (300 días)" },
      { nombre: "Días con menos de 1 mm", valor: "10 u (1.100 días)" },
    ]);
    const porMes = [2, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0];
    expect(inferir.deExcedencias({ ...m, excedencias: { anios: [{ anio: 2025, dias: 4, validos: 1300 }], racha: null, porMes, repite: { dias: 0, de: 4 } } }, c)!.sintesis).toBe("El PM2.5 superó el límite diario 4 días de 2022 a 2026, en enero, marzo y agosto: son eventos puntuales.");
  });

  it("compara la anomalía reciente con el signo que se espera bajo El Niño", () => {
    const meses = (cambio: (i: number) => number) => [5, 6, 7, 8, 9].map((mes, i) => ({ anio: 2023, mes, valor: 1, historico: 1, cambio: cambio(i) }));
    const de = (cambio: (i: number) => number) => inferir.deDesviaciones({ ...vacia, desviaciones: meses(cambio) }, contexto("RHC", "PRECIPITACION")).sintesis;
    expect(de(() => -0.3)).toBe("De junio de 2023 a octubre de 2023, el valor estuvo en promedio 30 % por debajo de lo habitual, como se espera con El Niño.");
    expect(de(() => 0.3)).toBe("De junio de 2023 a octubre de 2023, el valor estuvo en promedio 30 % por encima de lo habitual, al contrario de lo que se espera con El Niño.");
    expect(de((i) => (i % 2 ? -0.6 : 0.8))).toContain("con meses muy distintos entre sí");
  });

  it("fecha los episodios de El Niño y de La Niña y nombra los meses más altos", () => {
    const enso = ensoDeRespaldo();
    expect(inferir.episodios(enso, "nino", claveMes(2022, 8), claveMes(2026, 9))).toEqual(["mayo de 2023 a abril de 2024", "abril a octubre de 2026"]);
    expect(inferir.episodios(enso, "nina", claveMes(2022, 8), claveMes(2026, 9))).toEqual(["septiembre de 2022 a enero de 2023"]);
    const valores = [18, 25, 30, 22, 12, 11, 11, 11, 11, 11, 11, 12];
    const m: Mineria = { ...vacia, meses: [2023, 2024, 2025].map((anio) => ({ anio, valores: valores.map((v, i) => (anio === 2024 ? v + 20 : v + i / 100)) })) as Mineria["meses"] };
    const { sintesis, texto, cifras } = inferir.deHistorico(m, contexto("AIRE", "PM25"));
    expect(sintesis).toBe("Los meses más altos coinciden en su mayoría con El Niño.");
    expect(texto).toContain("Los meses más altos son marzo de 2024, febrero de 2024, abril de 2024 y enero de 2024.");
    expect(cifras).toContainEqual({ nombre: "El Niño en la serie", valor: "mayo de 2023 a abril de 2024" });
  });

  it("el texto visible no usa pruebas ni símbolos estadísticos", () => {
    const m: Mineria = { ...vacia, desde: "2022-09-03", hasta: "2026-10-31", semana: [20, 20, 20, 20, 20, 19, 16], pSemana: prueba(0.001), mes: [15, 24, 28, 22, 14, 13, 13, 12, 13, 12, 12, 14], pMes: prueba(0.001), asociaciones: [asociacion("NO2", 0.6)] };
    for (const f of inferir.inferenciasDe(m, [], contexto("AIRE", "PM25"), (k) => nombreCorto("AIRE", k))) {
      expect([f.sintesis, f.texto, ...f.cifras.flatMap((x) => [x.nombre, x.valor])].join(" ")).not.toMatch(/Kruskal|Friedman|Spearman|Mann|p [<=]|ρ|ε/);
      expect(f.pruebas!.length).toBeGreaterThan(0);
    }
  });

  it("explica solo las asociaciones significativas y según su signo", () => {
    const de = (as: Asociacion[]) => inferir.deAsociaciones(as, contexto("AIRE", "O38H"), (k) => nombreCorto("AIRE", k));
    const r = de([asociacion("NO2", -0.6), asociacion("PRECIP", -0.1, false)]);
    expect(r.texto).toContain("titulación");
    expect(r.texto).not.toContain("precipitación");
    expect(de([asociacion("NO2", 0.1, false)]).sintesis).toBe("No varía junto con ningún otro parámetro medido.");
  });

  it("identifica la huella de las aguas residuales", () => {
    const variables = (["coliformes", "dqo", "oxigeno", "sst", "ph", "conductividad", "nitrogenoFosforo"] as const).map((variable, i) => ({ variable, perdida: 0.12 - i * 0.015, parte: 0.3 - i * 0.04, subindice: 0.3, limitante: 1 }));
    const { texto } = inferir.deAportes({ ...vacia, aportes: { muestras: 7, ica7: 0.5, variables } });
    expect(texto).toContain("DQO, coliformes fecales y oxígeno disuelto son en conjunto la huella");
    expect(texto).toContain("de 0,50 a 0,62");
  });

  it("cada parámetro del módulo tiene su familia de mecanismos", () => {
    for (const red of Object.keys(REDES) as Red[])
      for (const { codigo } of [parametroDe(red, "PM25"), parametroDe(red, "O38H"), parametroDe(red, "HUMR"), parametroDe(red, "TEMPERATURAAGUA"), parametroDe(red, "ICOMI"), parametroDe(red, "NIVEL")].filter((p) => p !== undefined)) {
        const anios = [10, 11, 12, 13, 14, 15].map((valor, i) => ({ anio: 2020 + i, valor, n: 1 }));
        expect(inferir.deTendencia({ ...vacia, anios, tendencia: tendencia(anios) }, contexto(red, codigo))!.texto).toContain("compatible con");
      }
  });

  it("sin datos no hay inferencias", () => {
    expect(inferir.inferenciasDe(vacia, [], contexto("AIRE", "PM25"), String)).toEqual([]);
  });

  it("cada gráfica usa las cifras de su inferencia", () => {
    const c = contexto("AIRE", "PM25");
    const comparadas = [40, 30, 20].map((valor, i) => ({ estacionId: String(i), anios: 1, ultimo: { anio: 2025, valor, n: 365 }, tendencia: null, grupo: null }));
    const m: Mineria = { ...vacia, dias: 10, excedencias: { anios: [{ anio: 2025, dias: 9, validos: 300 }], racha: null, porMes: [1, 5, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0], repite: { dias: 0, de: 0 } }, asociaciones: [asociacion("PM10", 0.6)] };
    const filas = inferir.inferenciasDe(m, comparadas, c, (k) => nombreCorto("AIRE", k));
    // Toda conclusión lleva las cifras que la sustentan y el alcance de los datos.
    for (const f of filas) expect([f.titulo, f.cifras.length > 0, f.alcance.length > 0]).toEqual([f.titulo, true, true]);
    const de = (titulo: string) => filas.find((f) => f.titulo === titulo)!.grafica as GraficaBarras;
    expect(de("Excedencias del límite diario").barras.map((b) => b.partes[0].serie).slice(0, 4)).toEqual(["alta", "alta", "alta", "resto"]);
    // El fondo es la estación más baja y las partes suman el valor de cada una.
    expect(de("Comparación de estaciones").barras.map((b) => b.partes.map((p) => p.valor))).toEqual([[20, 20], [20, 10], [20]]);
    expect(de("Asociación con otros parámetros").barras.map((b) => Math.round(b.partes[0].valor))).toEqual([-20, -10, 0, 10, 20]);
    for (const { grafica } of filas) if (grafica?.tipo === "barras") for (const b of grafica.barras) for (const p of b.partes) expect(grafica.series).toHaveProperty(p.serie);
  });

  it("el calendario no compara un mes con pocos días medidos", () => {
    const dias = (mes: string, n: number, valor: number) => Array.from({ length: n }, (_, i) => ({ fecha: `${mes}-${String(i + 1).padStart(2, "0")}`, valor }));
    const calendario = [...dias("2026-03", 31, 20), ...dias("2026-04", 30, 12), ...dias("2026-07", 11, 90)];
    expect(inferir.deCalendario({ ...vacia, calendario }, contexto("AIRE", "PM25")).sintesis).toBe("El mes más desfavorable de los últimos doce fue marzo de 2026.");
  });

  it("el eje cubre los datos con números redondos", () => {
    // Un conteo no tiene medios.
    expect(marcasDe(0, 2, true)).toEqual([0, 1, 2]);
    expect(marcasDe(0, 27)).toEqual([0, 10, 20, 30]);
    expect(marcasDe(-16, 3)).toEqual([-20, -15, -10, -5, 0, 5]);
    expect(marcasDe(5, 5)[0]).toBeLessThanOrEqual(5);
  });
});
