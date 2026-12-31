import { describe, expect, it } from "vitest";
import type { Cercano } from "@/lib/red-monitoreo-cruce";
import { fichaPunto, fichaPuntoZona, fichaTramite, htmlFicha, rotuloPuntoZona } from "@/lib/red-monitoreo-fichas-mapa";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { tramitesProximos, type PuntoZona, type Zona } from "@/lib/red-monitoreo-zonas";

const punto: PuntoZona = { id: "MDC:RV-05", codigo: "RV-05", corriente: "Río Vetas", municipio: "Vetas", vereda: "Borrero", cumplen: 7, evaluados: 10, peor: { parametro: "Oxígeno disuelto", unidad: "mg/L", valor: 3, objetivo: "mínimo 5", veces: 1.7 }, lat: 7.3, lon: -72.87, exceso: 0, fecha: null, nivel: "media" };
const tramite = (clave: string, lat: number): Cercano => ({ clave, clase: "concesion", tipo: "Concesión de aguas", numero: `Res. ${clave}`, estado: null, fecha: null, lat, lon: -72.87, enlace: "/x", visita: true, vereda: null, metros: 0 });
const zona: Zona = { n: 1, id: punto.id, nivel: "media", puntos: [punto] };

describe("fichas del mapa de Panorama", () => {
  it("dice qué es el punto, por qué tiene ese color y qué incumple", () => {
    const f = fichaPuntoZona(punto);
    expect(f.clase).toBe("Punto donde la CDMB toma muestras de agua");
    expect(f.color?.nombre).toBe("Prioridad media");
    expect(f.filas).toContainEqual(["Cumple el objetivo de calidad", "7 de 10 resultados (70 %)"]);
    expect(f.filas).toContainEqual(["Lo más alejado del objetivo", "Oxígeno disuelto: 3 mg/L, y el mínimo exigido es 5 mg/L"]);
    expect(rotuloPuntoZona(punto)).toBe("RV-05: cumplen 7 de 10");
    expect(rotuloPuntoZona({ ...punto, exceso: 12 })).toBe("RV-05: exceso de carga");
  });
  it("la estación del aire no muestra datos de agua", () => {
    const aire: PuntoPanorama = { id: "AIRE:1", codigo: "1", nombre: "Ciudadela", red: "AIRE", lat: 7, lon: -73, municipio: "Bucaramanga", valor: "42", medido: 10.04, fecha: "2025-12-01", categoria: { nombre: "Buena", fondo: "#0f0", texto: "#000" } };
    expect(fichaPunto(aire, undefined).filas.map(([k]) => k)).toEqual(["Índice de calidad del aire (ICA)", "PM2.5", "Último dato"]);
  });
  it("escapa el texto que llega de la base", () => {
    const html = htmlFicha(fichaTramite({ ...tramite("1", 7.3), tipo: "<img src=x onerror=alert(1)>" }));
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
  it("sin trámites en la zona, da los más próximos por fuera de ella", () => {
    expect(tramitesProximos(zona, [tramite("lejos", 7.6), tramite("dentro", 7.31), tramite("cerca", 7.35)]).map((t) => t.clave)).toEqual(["cerca", "lejos"]);
  });
});
