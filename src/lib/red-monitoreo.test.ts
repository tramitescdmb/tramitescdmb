import { describe, expect, it } from "vitest";
import { agrupaPorMes, calcularIca, categoriaIca, fechaValida, leerPeriodo, restarAnios, leerExtraccion, normalizarSigla, parametroDe, ubicacion } from "@/lib/red-monitoreo";

describe("ICA de PM2.5", () => {
  it("reproduce los 28 valores del reporte semanal R239", () => {
    const concentracion = [
      16.68, 19.52, 18.83, 14.63, 11.2, 14.87, 18.86, 15.27, 15.97, 15.47, 14.29, 6.84, 11.21, 13.17, 12.94, 15.44, 15.37, 13.88, 7.88, 14.06, 14.28, 18.54, 18.33, 19.93, 13.87, 7.53, 14.86, 15.92,
    ];
    const ica = [59, 65, 63, 55, 46, 55, 63, 55, 57, 55, 53, 29, 46, 51, 51, 55, 55, 53, 33, 53, 53, 63, 61, 65, 53, 33, 55, 57];
    expect(concentracion.map((c) => calcularIca("PM25", c))).toEqual(ica);
  });

  it("ubica cada categoría y no calcula otros parámetros", () => {
    expect(categoriaIca(calcularIca("PM25", 12)!).nombre).toBe("Buena");
    expect(categoriaIca(calcularIca("PM25", 13)!).nombre).toBe("Aceptable");
    expect(calcularIca("PM25", 37)).toBe(100);
    expect(calcularIca("PM10", 155)).toBe(101);
    expect(calcularIca("PM25", 900)).toBe(500);
    expect(calcularIca("TEMP", 20)).toBeNull();
    expect(calcularIca("PM25", -998)).toBeNull();
  });
});

describe("lectura de la extracción", () => {
  const hoy = new Date("2026-12-22T00:00:00Z");

  it("normaliza siglas y rechaza códigos de dato faltante, fechas erróneas y parámetros ajenos", () => {
    const r = leerExtraccion(
      [
        "E|AIRE|44|ESTACION CLUB UNION - CABECERA|Meteorologica Automatica|1|||7?06'51.6\"N|73?06'39.5\"W",
        "D|AIRE|44|PM2.5SVCA|2026-10-31|12.303|24|0",
        "D|AIRE|44|PM2.5SVCA|2026-10-30|-998|0|0",
        "D|AIRE|44|PM10SVCA|0218-12-10|20|24|0",
        "D|AIRE|44|PM10SVCA|2027-01-01|20|24|0",
        "D|AIRE|44|DIRV|2026-10-31|80|24|0",
        "D|MDC|SA-01|O.D|2026-09-18|6.5||1",
        "ruido",
      ].join("\r\n"),
      hoy,
    );
    expect(r.estaciones[0]).toMatchObject({ id: "AIRE:44", municipio: "Bucaramanga" });
    expect(r.datos).toEqual([
      { estacionId: "AIRE:44", parametro: "PM25", fecha: "2026-10-31", valor: 12.303, horas: 24, menorQue: false },
      { estacionId: "MDC:SA-01", parametro: "OD", fecha: "2026-09-18", valor: 6.5, horas: null, menorQue: true },
    ]);
    expect(r.rechazados).toBe(5);
  });

  it("no toma un valor vacío como cero", () => {
    expect(leerExtraccion("D|AIRE|44|PM10SVCA|2026-10-31||24|0", hoy)).toMatchObject({ datos: [], rechazados: 1 });
  });

  it("carga el ICA7 y omite el índice anterior, de 0 a 100", () => {
    const { datos, rechazos } = leerExtraccion(["D|MDC|SA-01|ICA|2026-09-18|52.10||0", "D|MDC|SA-01|ICA7|2026-09-18|0.6300||0", "D|MDC|SA-01|ICA7|2026-09-19|52.10||0"].join("\n"));
    expect(datos.map((d) => [d.parametro, d.valor])).toEqual([["ICA7", 0.63]]);
    expect(rechazos.map((r) => r.motivo)).toEqual(["Valor fuera del rango de 0 a 1 ICA7"]);
  });

  it("unifica las siglas de las estaciones antiguas y actuales", () => {
    expect(["PM2.5SVCA", "PM2.5", "O3SVCA", "OZONO", "Fosforo Total", "pH"].map(normalizarSigla)).toEqual(["PM25", "PM25", "O3", "O3", "FOSFOROTOTAL", "PH"]);
  });
});

describe("ICA del aire de los gases (tabla 6 de la Resolución 2254)", () => {
  it("usa los puntos de corte de cada contaminante", () => {
    const limites: [string, number, number][] = [
      ["O38H", 106, 50], ["O38H", 107, 51], ["O38H", 138, 100], ["O38H", 167, 150], ["O38H", 207, 200], ["O38H", 393, 300], ["O38H", 394, 301], ["O38H", 600, 301],
      ["CO8H", 5094, 50], ["CO8H", 10820, 101], ["CO8H", 57703, 500],
      ["SO21H", 93, 50], ["SO21H", 487, 151], ["SO21H", 2629, 500],
      ["NO21H", 100, 50], ["NO21H", 190, 101], ["NO21H", 1221, 200],
    ];
    for (const [p, c, ica] of limites) expect([p, c, calcularIca(p, c)]).toEqual([p, c, ica]);
  });

  it("no calcula índice con promedios diarios de gases ni con el CO de 1 hora", () => {
    expect(["O3", "CO", "SO2", "NO2", "CO1H"].map((p) => calcularIca(p, 50))).toEqual(Array(5).fill(null));
  });
});

describe("ubicación", () => {
  it("lee planas de Bogotá, decimales en las columnas de planas y grados en texto", () => {
    const planas = ubicacion("1104165.5", "1282433.8", "7.85715", "73.8426")!;
    expect(planas.latitud).toBeCloseTo(7.15, 1);
    expect(planas.longitud).toBeCloseTo(-73.13, 1);
    expect(ubicacion("7.11888", "-73.119315", "", "")).toEqual({ latitud: 7.11888, longitud: -73.119315 });
    expect(ubicacion("", "", "6?59'06.4\"N", "73?02'55.6\"W")!.longitud).toBeCloseTo(-73.0488, 3);
  });

  it("descarta lo que cae fuera de la zona o no se puede leer", () => {
    expect(ubicacion("", "", "7,7973", "73,73772")).toBeNull();
    expect(ubicacion("0", "0", "", "")).toBeNull();
  });
});

describe("periodo", () => {
  it("valida fechas y resume por mes solo las estaciones continuas en lapsos largos", () => {
    expect(fechaValida("2026-02-30")).toBeNull();
    expect(fechaValida("2026-02-28")).toBe("2026-02-28");
    expect(agrupaPorMes("AIRE", "PM25", "2026-09-07", "2026-09-13")).toBe(false);
    expect(agrupaPorMes("AIRE", "PM25", "2025-01-01", "2026-10-31")).toBe(true);
    expect(agrupaPorMes("MDC", "ICA7", "2020-01-01", "2026-10-31")).toBe(false);
  });

  const serie = { desde: "2022-01-04", hasta: "2026-12-21" };

  it("cuenta los periodos hacia atrás desde el último dato, sin pasar del primero", () => {
    expect(leerPeriodo({}, serie, "1")).toEqual({ clave: "1", desde: "2025-12-22", hasta: "2026-12-21" });
    expect(leerPeriodo({ periodo: "10" }, serie, "1")).toEqual({ clave: "10", ...serie });
    expect(leerPeriodo({ periodo: "todo" }, serie, "1")).toEqual({ clave: "todo", ...serie });
    expect(restarAnios("2024-02-29", 1)).toBe("2023-02-28");
  });

  it("acepta fechas libres, las ordena y completa la que falte", () => {
    expect(leerPeriodo({ desde: "2024-06-30", hasta: "2024-01-01" }, serie, "1")).toEqual({ clave: null, desde: "2024-01-01", hasta: "2024-06-30" });
    expect(leerPeriodo({ desde: "2025-03-01" }, serie, "1")).toEqual({ clave: null, desde: "2025-03-01", hasta: "2026-12-21" });
    expect(leerPeriodo({ desde: "0000-01-01", hasta: "x" }, serie, "1").clave).toBe("1");
  });
});

describe("extracción", () => {
  it("lleva a hidrometeorología las estaciones automáticas y las que solo aparecen en los niveles", () => {
    const { estaciones, datos, rechazados } = leerExtraccion(
      [
        "E|RHC|2319757|||||||",
        "E|RHC|A10|BETANIA|Meteorológica Automática|1|||7 7 0|73 7 0",
        "D|RHC|A10|PRECIPITACION|2024-05-01|12.500|24|0",
        "D|RHC|A10|TEMPERATURA|2024-05-01|22.100|24|0",
        "D|MDC|7|Fósforo Total|2024-05-01|0.2000||0",
        "D|MDC|7|Sólidos Suspendidos|2024-05-01|15.0000||0",
      ].join("\n"),
      new Date("2026-12-22"),
    );
    expect(estaciones.map((e) => [e.id, e.nombre])).toEqual([["RHC:2319757", "Estación 2319757"], ["RHC:A10", "BETANIA"]]);
    expect(datos.map((d) => d.parametro)).toEqual(["PRECIPITACION", "TEMPERATURA", "FOSFOROTOTAL", "SOLIDOSSUSPENDIDOS"]);
    expect(rechazados).toBe(0);
  });

  it("dice por qué rechaza cada registro", () => {
    const motivo = (linea: string) => leerExtraccion(linea, new Date("2026-12-22")).rechazos[0]?.motivo;
    expect(motivo("D|AIRE|32|PRECIP|2024-05-01|812.000|24|0")).toBe("Valor fuera del rango de 0 a 500 mm");
    expect(motivo("D|MDC|7|pH|2024-05-01|74.0000||0")).toBe("Valor fuera del rango de 0 a 14 unidades");
    expect(motivo("D|MDC|7|pH|2027-05-01|7.0000||0")).toBe("Fecha futura");
    expect(motivo("D|MDC|7|pH|2024-02-31|||0")).toBe("Fecha no válida");
    expect(motivo("D|MDC|7|pH|2024-05-01|||0")).toBe("Valor vacío o no numérico");
    expect(motivo("D|MDC|7|Cloro|2024-05-01|1.0||0")).toBe("Parámetro no reconocido");
    expect(motivo("D|MDC|7|pH|2024-05-01|7.0000||0")).toBeUndefined();
  });

  it("los gases tienen unidad y solo llevan límite donde el promedio diario permite evaluarlo", () => {
    const gas = (c: string) => parametroDe("AIRE", c)!;
    expect(["O3", "NO2", "SO2", "CO"].map((c) => gas(c).unidad)).toEqual(Array(4).fill("µg/m³"));
    expect(gas("SO2").limite?.valor).toBe(50);
    expect(gas("NO2").limiteAnual).toBe(60);
    expect(["O3", "NO2", "CO"].map((c) => [gas(c).limite, Boolean(gas(c).nota)])).toEqual(Array(3).fill([undefined, true]));
  });
});
