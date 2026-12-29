import { sumarDias, type Parametro, type Rango } from "@/lib/red-monitoreo";
import { cubierto, type Incendios } from "@/lib/red-monitoreo-incendios";
import type { Conjunto, Fila } from "@/lib/red-monitoreo-panel";

/** Lo que el Constructor de informes ofrece por municipio, sin estaciones: incendios y lluvia estimada por satélite. */
export type ParametroMunicipal = Parametro & { nota: string; /** La jurisdicción es la suma de los municipios, no su promedio. */ sumaLugares?: true; /** No trae el detalle por día. */ soloMes?: true };

export const INCENDIOS: ParametroMunicipal = { codigo: "INCENDIOS", red: "AIRE", nombre: "Incendios detectados por satélite", unidad: "detecciones", min: 0, max: 1e6, acumulado: true, mejor: "menos", sumaLugares: true, nota: "Puntos de calor que detecta el satélite NOAA-20 de la NASA dentro de cada municipio. Un mismo incendio puede dar varias detecciones. Un mes entra si hay lectura del satélite en el 75 % de sus días o más." };
export const LLUVIA_SATELITE: ParametroMunicipal = { codigo: "LLUVIASATELITE", red: "RHC", nombre: "Lluvia estimada por satélite", unidad: "mm", min: 0, max: 1e5, acumulado: true, soloMes: true, nota: "Estimación de la NASA (IMERG) para cada municipio, ajustada con las normales 1991-2020 del IDEAM. Cubre también los municipios sin estación. En el total de la jurisdicción cada municipio pesa igual; en «Datos satelitales» pesa según su área." };
export const MUNICIPALES = [INCENDIOS, LLUVIA_SATELITE];
export const municipalDe = (red: string, codigo: string) => MUNICIPALES.find((p) => p.red === red && p.codigo === codigo);

export const estacionesMunicipales = (red: string, municipios: readonly string[]) => municipios.map((m) => ({ id: `${red}:MUNICIPIO-${m}`, nombre: m, municipio: m, lat: null, lon: null }));
const diasMes = (clave: string) => new Date(Date.UTC(Number(clave.slice(0, 4)), Number(clave.slice(5, 7)), 0)).getUTCDate();

/** Detecciones por municipio y mes, o por día. Los días que el satélite no cubre no cuentan como días sin incendios. */
export function conjuntoIncendios(i: Incendios, municipios: readonly string[], { desde, hasta }: Rango, porDia: boolean): Conjunto {
  const indice = new Map(municipios.map((m, k) => [m, k]));
  const filas = new Map<string, Fila[]>();
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) {
    if (!cubierto(i, dia)) continue;
    const cuenta = municipios.map(() => 0);
    for (const p of i.dias.get(dia)?.puntos ?? []) if (indice.has(p.municipio)) cuenta[indice.get(p.municipio)!]++;
    const clave = porDia ? dia : dia.slice(0, 7);
    const grupo = filas.get(clave) ?? municipios.map((_, e): Fila => ({ e, clave, suma: 0, n: 0, max: 0, min: Infinity, sobre: 0 }));
    filas.set(clave, grupo.map((f, k) => ({ ...f, suma: f.suma + cuenta[k], n: f.n + 1, max: Math.max(f.max, cuenta[k]), min: Math.min(f.min, cuenta[k]) })));
  }
  return { estaciones: estacionesMunicipales("AIRE", municipios), filas: [...filas.values()].flat(), categorias: null };
}

export function conjuntoLluvia(meses: { mes: string; municipios: { municipio: string; mm: number }[] }[], municipios: readonly string[]): Conjunto {
  return {
    estaciones: estacionesMunicipales("RHC", municipios),
    filas: meses.flatMap(({ mes, municipios: ms }) => ms.flatMap(({ municipio, mm }): Fila[] => (municipios.includes(municipio) && Number.isFinite(mm) ? [{ e: municipios.indexOf(municipio), clave: mes, suma: mm, n: diasMes(mes), max: mm, min: mm, sobre: 0 }] : []))),
    categorias: null,
  };
}
