import { describe, expect, it } from "vitest";
import base from "@/lib/red-monitoreo-satelite-base.json";
import alturas from "@/lib/red-monitoreo-alturas.json";
import { descomprimirBlosc } from "@/lib/red-monitoreo-zarr";
import { apartamiento, elegirMes, elegirMunicipio, extremo, factorEn, frenteALoNormal, mesesEntre, ponderado, puesto, rectaPorAltura, rosa, sectorDe, sumarMeses } from "@/lib/red-monitoreo-satelite-calculos";

const reales = (b: Buffer) => Array.from({ length: b.length / 4 }, (_, i) => b.readFloatLE(i * 4));

// Bloques comprimidos con la biblioteca de referencia (numcodecs, Blosc con Zstandard).
const BYTES = "AgGRBCADAAAgAwAAPwAAABQAAAAnAAAAKLUv/WAgAu0AAHgAgADAAECAenx/gIKDhEQEBCtEnPAB41OpIu4K";
const BITS = "AgGUBCADAAAgAwAAeQAAABQAAABhAAAAKLUv/WAgAr0CAHQDACgUCoVCoVBKpVKpVCqVJBKJRCKRSLVarVar1WpGo9FoNBqNh8PhcDgcDng8Ho/H4/EA/wD/AA6gMFrcB1CDeWDggxJIElV7jRz18PJ46lE9WqjjBQ==";
const VARIOS_BLOQUES = "AgGUBCwDAAAAAQAAHwEAACAAAADWAAAAaQAAALIAAABFAAAAKLUv/WAAAN0BAMQCAAghhBBCCCGE1lprrbXWWmsQQhhjjDHGGGOMAN5777333nvvAAAAAAAAAAAEAHDF58R8JsEcKMcGRQAAACi1L/1gAADdAQDEAgAhhBBCCCGEEFprrbXWWmutQghjjDHGGGOMMQB777333nvvvQAAAAAAAAAABABwxefEfCbBHCjHBiAAAAAotS/9ICy9AAB4AADAQAAAEEEAAEBBAEBAAgA3ASaAL0UAAAAotS/9YAAA3QEAxAIAEEIIIYQQQgittdZaa6211iGEMcYYY4wxxhgAvffee++9994AAAAAAAAAAAQAcMXnxHwmwRwoxwY=";

describe("lectura de los archivos de la NASA", () => {
  it("deshace el reordenamiento por bytes y por bits", () => {
    const esperado = Array.from({ length: 200 }, (_, i) => (i % 7) * 10 + 1000);
    expect(reales(descomprimirBlosc(Buffer.from(BYTES, "base64")))).toEqual(esperado);
    expect(reales(descomprimirBlosc(Buffer.from(BITS, "base64")))).toEqual(esperado);
  });

  it("une varios bloques, con los elementos que sobran al final", () => {
    expect(reales(descomprimirBlosc(Buffer.from(VARIOS_BLOQUES, "base64")))).toEqual(Array.from({ length: 203 }, (_, i) => (i % 5) * 3));
  });
});

describe("cálculos de los datos satelitales", () => {
  it("recorre meses y elige el pedido solo si hay datos", () => {
    expect(sumarMeses("2026-01", -1)).toBe("2025-12");
    expect(mesesEntre("2025-11", "2026-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
    expect(elegirMes("2026-03", "2001-01", "2026-11")).toBe("2026-03");
    expect(elegirMes("2027-01", "2001-01", "2026-11")).toBe("2026-11");
    expect(elegirMes("x", "2001-01", "2026-11")).toBe("2026-11");
  });

  it("estima la temperatura según la altura y no se deja mover por un sensor malo", () => {
    const estaciones = [500, 1000, 1500, 2000, 3000].map((altura) => ({ altura, media: 29 - 0.0058 * altura }));
    expect(rectaPorAltura(estaciones)!(690)).toBeCloseTo(24.998, 3);
    expect(rectaPorAltura([...estaciones, { altura: 900, media: 5 }])!(690)).toBeCloseTo(24.998, 3);
    expect(rectaPorAltura(estaciones.slice(0, 4))).toBeNull();
  });

  it("resume la diferencia frente a lo normal como un rango de las fuentes", () => {
    expect(apartamiento([2.13, 1.8, 0.8])).toEqual({ tono: "más cálido de lo normal", cuanto: "entre 0,8 y 2,1 °C por encima" });
    expect(apartamiento([-1.18, -0.7, -1.2])).toEqual({ tono: "más frío de lo normal", cuanto: "entre 0,7 y 1,2 °C por debajo" });
    expect(apartamiento([2.3])).toEqual({ tono: "más cálido de lo normal", cuanto: "cerca de 2,3 °C por encima" });
    expect(apartamiento([0.4, -0.3])).toEqual({ tono: "cercano a lo normal", cuanto: "entre −0,3 y +0,4 °C, según la fuente" });
  });

  it("acepta solo un municipio de la jurisdicción", () => {
    expect(elegirMunicipio("Girón", base.municipios)).toBe("Girón");
    expect(elegirMunicipio(["Vetas", "Tona"], base.municipios)).toBe("Vetas");
    expect(elegirMunicipio("Cúcuta", base.municipios)).toBeUndefined();
    expect(elegirMunicipio("", base.municipios)).toBeUndefined();
  });

  it("los municipios más pequeños que una celda del satélite son los que dice la ficha", () => {
    const celdas = (m: string) => base.lluvia.reduce((t, c) => t + ((c.municipios as Record<string, number | undefined>)[m] ?? 0), 0);
    expect(base.municipios.filter((m) => celdas(m) < 1)).toEqual(["California", "Floridablanca", "Vetas"]);
  });

  it("promedia sin los datos que faltan", () => {
    expect(ponderado([[10, 1], [NaN, 5], [20, 3]])).toBe(17.5);
    expect(ponderado([[NaN, 1]])).toBeNaN();
  });

  it("ajusta la lluvia con más peso de la estación cercana", () => {
    const normales = [
      { lat: 7, lon: -73, factor: [0.5] },
      { lat: 8, lon: -73, factor: [1] },
    ];
    expect(factorEn(normales, 7, -73, 0)).toBeCloseTo(0.5, 3);
    expect(factorEn(normales, 7.5, -73, 0)).toBeCloseTo(0.75, 3);
  });

  it("describe el mes frente a lo normal y su lugar entre los años", () => {
    expect(frenteALoNormal(100, 176)).toBe("43 % menos que lo normal");
    expect(frenteALoNormal(105, 100)).toBe("cerca de lo normal");
    const p = puesto([1, 2, 3, 4, 5, 6].map((v) => ({ anio: 2000 + v, valor: v })), 2002);
    expect(p).toEqual({ menor: 2, mayor: 5, de: 6 });
    expect(extremo(p, "2002-11", "seco", "lluvioso")).toBe("el segundo noviembre más seco de 6");
  });

  it("agrupa la dirección del viento en ocho sectores", () => {
    expect([0, 22, 23, 90, 359].map(sectorDe)).toEqual([0, 0, 1, 2, 0]);
    expect(rosa([1, 0, 3, 0, 0, 0, 0, 0])).toMatchObject({ dominante: 2, total: 4 });
  });
});

describe("base de la jurisdicción", () => {
  it("tiene la altura de los 13 municipios y de cada estación", () => {
    expect(Object.keys(alturas.municipios).sort()).toEqual([...base.municipios].sort());
    for (const m of Object.values(alturas.municipios)) expect(m.baja).toBeLessThan(m.alta);
    for (const e of base.estaciones) expect((alturas.estaciones as Record<string, number | null>)[e.codigo]).not.toBeNull();
  });

  it("cubre los 13 municipios y trae doce meses de cada celda", () => {
    expect(base.municipios).toHaveLength(13);
    for (const m of base.municipios) expect(base.lluvia.some((c) => ((c.municipios as Record<string, number | undefined>)[m] ?? 0) > 0)).toBe(true);
    for (const c of base.lluvia) {
      expect(c.normal).toHaveLength(12);
      expect(c.factor.every((f) => f > 0 && f < 2)).toBe(true);
    }
  });
});
