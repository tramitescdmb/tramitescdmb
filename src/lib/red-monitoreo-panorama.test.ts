import territorio from "@/lib/red-monitoreo-territorio.json";
import { balance } from "@/lib/red-monitoreo-cargas-texto";
import { describe, expect, it } from "vitest";
import { interpretar, interpretarCarga } from "@/lib/red-monitoreo-interpretacion";
import { fechasVista } from "@/lib/red-monitoreo-panorama-cifras";
import { anioZonas, leerPeriodoPanorama, mesesEnteros, resumirCargas, type FilaMunicipio, type Panorama, type PuntoPanorama } from "@/lib/red-monitoreo-panorama";

const limites = { desde: "2016-02-01", hasta: "2026-11-20" };
const punto = (codigo: string, kg: number, admite: number | null) => ({ codigo, municipio: "Girón", carga: { kg, admite, caudal: 100, concentracion: 5, menorQue: false, fecha: "2025-10-29", corriente: "Río Frío" } }) as PuntoPanorama;

describe("periodo de Panorama", () => {
  it("sin las dos fechas muestra lo último y recorta al rango con datos", () => {
    expect(leerPeriodoPanorama({ desde: "2025-01-01" }, limites)).toBeNull();
    expect(leerPeriodoPanorama({ desde: "2025-12-31", hasta: "2010-01-01" }, limites)).toEqual({ desde: "2016-02-01", hasta: "2025-12-31" });
  });

  it("para la lluvia usa solo los meses enteros que publicó el satélite", () => {
    expect(mesesEnteros({ desde: "2025-01-01", hasta: "2025-12-31" }, "2026-10")).toEqual({ desde: "2025-01", hasta: "2025-12" });
    expect(mesesEnteros({ desde: "2025-01-15", hasta: "2025-03-20" }, "2026-10")).toEqual({ desde: "2025-02", hasta: "2025-02" });
    expect(mesesEnteros({ desde: "2025-01-15", hasta: "2025-02-10" }, "2026-10")).toBeNull();
    expect(mesesEnteros({ desde: "2026-09-01", hasta: "2026-12-31" }, "2026-10")).toEqual({ desde: "2026-09", hasta: "2026-10" });
  });
});

describe("carga de un lugar", () => {
  it("toma la mayor, no la suma, y cuenta solo los puntos con objetivo", () => {
    expect(resumirCargas([punto("A", 10, 20), punto("B", 90, 30), punto("C", 200, null)])).toMatchObject({ puntos: 3, pasan: 1, evaluados: 2, mayor: { codigo: "C", kg: 200 } });
    expect(resumirCargas([])).toBeNull();
  });

  it("interpreta la carga frente a la que admite el punto", () => {
    const c = { caudal: 50, concentracion: 40, menorQue: false };
    const sobra = interpretarCarga({ ...c, kg: 172.8, admite: 21.6 });
    expect(sobra.resultado).toContain("el exceso es de 151 kg/día, el 88 % de la carga medida.");
    expect(sobra.significado).toBe("Por lo anterior, el punto no cumple su carga máxima: la carga equivale a 8 veces ese valor.");
    expect(sobra.seguimiento).toMatch(/^En consecuencia, se recomienda verificar los vertimientos/);
    expect(interpretarCarga({ ...c, kg: 50, admite: 200 }).resultado).toContain("el 25 % de la máxima permitida");
    expect(interpretarCarga({ ...c, kg: 50, admite: 200, menorQue: true }).significado).toBe("Por lo anterior, el punto cumple su carga máxima.");
    expect([{ kg: 300, admite: 200 }, { kg: 50, admite: 200, menorQue: true }, { kg: 200, admite: 200, menorQue: true }, { kg: 200, admite: 200 }, { kg: 5, admite: null }].map(balance)).toEqual(["Exceso de 100 kg/día", "Margen de más de 150 kg/día", "No supera la máxima", "Justo en el límite", "Sin objetivo de calidad para comparar"]);
    expect(interpretarCarga({ ...c, kg: 50, admite: null }).significado).toContain("no fijan un objetivo de calidad de DBO5");
    expect(interpretarCarga({ ...c, kg: 50, admite: null, menorQue: true, concentracion: 5, objetivo: 2 }).resultado).toContain("menos de 5 mg/L y el objetivo de calidad es de 2 mg/L");
  });

  it("señala el punto con mayor exceso y no culpa a nadie", () => {
    const puntos = [punto("A", 500, 900), punto("B", 90, 30)];
    const f = { municipio: "Girón", hectareas: 100, paramo: 0, protegida: 0, conservacion: 0, baja: 1, alta: 2, aire: null, agua: null, carga: resumirCargas(puntos), lluvia: null, incendios: null } as FilaMunicipio;
    const lectura = interpretar({ puntos, prioridades: [], municipios: [f], focos: [], rangoLluvia: null, rangoIncendios: null, calor: { desde: "2022-01-01", hasta: "2026-12-31" } } as unknown as Panorama, f).carga!;
    expect(lectura.resultado).toContain("1 supera su carga máxima de DBO5. El mayor exceso está en B");
    expect(lectura.resultado).toContain("60 kg/día de más (67 % de la carga medida). Muestra del 29 de octubre de 2025.");
    expect(lectura.significado).toMatch(/^Por lo anterior, /);
    expect(lectura.seguimiento).toContain("aguas arriba de B");
  });
});

describe("fechas de cada tema", () => {
  const datos = (extra: object) => ({ periodo: null, rangoAire: { desde: "2026-02-11", hasta: "2027-02-10" }, rangoAgua: { desde: "2025-02-21", hasta: "2027-02-20" }, rangoLluvia: { desde: "2027-01", hasta: "2027-01" }, rangoIncendios: { desde: "2026-02-28", hasta: "2027-02-27" }, ...extra }) as unknown as Panorama;

  it("salen de los datos: al cargar 2027 cambian solas", () => {
    const f = fechasVista(datos({}));
    expect(f.agua).toBe("21 de febrero de 2025 a 20 de febrero de 2027");
    expect(f.lluvia).toBe("enero de 2027");
    expect(f.relieve).toContain("aire, 11 de febrero de 2026 a 10 de febrero de 2027");
    expect(Object.values(f).join()).not.toMatch(/últimos datos/i);
  });

  it("con un periodo elegido, Resumen también dice las fechas de cada tema", () => {
    const periodo = { desde: "2026-01-01", hasta: "2026-12-31" };
    expect(fechasVista(datos({ periodo })).relieve).toContain("Datos usados: aire, ");
  });

  it("si un tema no tiene datos en esas fechas, lo dice", () => {
    expect(fechasVista(datos({ rangoAire: null })).relieve).toContain("aire, sin datos");
  });
});

describe("año de las zonas por visitar", () => {
  it("usa el último año, salvo que apenas empiece", () => {
    expect(anioZonas({ "2025": 100, "2026": 90 })).toBe("2026");
    expect(anioZonas({ "2026": 100, "2027": 12 })).toBe("2026");
    expect(anioZonas({ "2026": 5 })).toBe("2026");
    expect(anioZonas({})).toBeNull();
  });
});

describe("páramo y áreas protegidas", () => {
  it("cuenta una sola vez lo que es páramo y área protegida", () => {
    for (const [municipio, t] of Object.entries(territorio.municipios)) {
      expect(t.conservacion, municipio).toBeGreaterThanOrEqual(Math.max(t.paramo, t.protegida));
      expect(t.conservacion, municipio).toBeLessThanOrEqual(t.paramo + t.protegida);
      expect(t.conservacion, municipio).toBeLessThanOrEqual(t.hectareas);
    }
  });
});
