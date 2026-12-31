import { parametroDe, type Parametro, type Red } from "@/lib/red-monitoreo";
import type { Mineria } from "@/lib/red-monitoreo-analisis";
import { numero } from "@/lib/red-monitoreo-estadistica";

export const porcentaje = (n: number) => `${numero(Math.round(Math.abs(n) * 100))} %`;
export const valorP = (p: number) => (p < 0.001 ? "p < 0,001" : `p = ${p.toLocaleString("es-CO", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`);
export const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;
export const fechaTexto = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const intervalo = (desde: string, hasta: string) => (desde === hasta ? fechaTexto(desde) : `${fechaTexto(desde)} a ${fechaTexto(hasta)}`);
/** De cuándo es un resultado: la fecha de la única muestra o las fechas entre las que se tomaron las que resume la mediana. */
export function cuandoMuestra(fechas: string[]): string {
  const [primera, ultima] = [...fechas].sort().filter((_, i, f) => i === 0 || i === f.length - 1);
  if (fechas.length === 1) return `Muestra del ${fechaTexto(primera)}`;
  return `Mediana de ${fechas.length} muestras ${primera === ultima ? `del ${fechaTexto(primera)}` : `tomadas entre el ${fechaTexto(primera)} y el ${fechaTexto(ultima)}`}`;
}
/** Por qué un periodo no tiene puntos de calor: es anterior al archivo o posterior al último día recibido. */
export const textoSinCalor = (desde: string | undefined, calor: { desde: string; hasta: string }) =>
  desde && desde > calor.hasta ? `El último registro de puntos de calor del satélite es del ${fechaTexto(calor.hasta)}, antes del periodo elegido.` : `El archivo de puntos de calor de la NASA inicia en ${calor.desde.slice(0, 4)}.`;

/** Lo que comparten las lecturas de una misma pantalla. `nombre` traduce el código de una estación. */
/** «El dato de 2026 es parcial…», cuando el último año del periodo no llega a diciembre. */
export function notaAnioParcial(anios: { anio: number }[], hasta: string | null): string {
  const ultimo = anios.at(-1)?.anio;
  return ultimo !== undefined && hasta?.startsWith(String(ultimo)) && hasta.slice(5, 7) !== "12" ? `El año ${ultimo} es parcial: tiene datos hasta el ${fechaTexto(hasta)}.` : "";
}

export type Contexto = { p: Parametro; unidad: string; continua: boolean; nombre: (estacionId: string) => string };

export const decimales = (n: number, d = 2) => n.toLocaleString("es-CO", { minimumFractionDigits: d, maximumFractionDigits: d });
export const signo = (n: number, texto: string) => `${n === 0 || /^0(,0+)?( |$)/.test(texto) ? "" : n < 0 ? "−" : "+"}${texto}`;
export const lista = (xs: string[]) => new Intl.ListFormat("es", { type: "conjunction" }).format(xs);
/** «Bucaramanga, »: el nombre de la estación solo hace falta cuando hay varias. */
export const enEstacion = (m: Mineria, id: string, c: Contexto) => (m.conjunto ? `, en ${c.nombre(id)}` : "");

export const mayuscula = (t: string) => (t.startsWith("pH") ? t : t[0].toUpperCase() + t.slice(1));

/** Nombre de un parámetro dentro de una frase: «PM2.5», «DQO», «conductividad». */
export function nombreCorto(red: Red, codigo: string): string {
  const nombre = parametroDe(red, codigo)?.nombre ?? codigo;
  const sigla = nombre.match(/PM[\d.]+|DBO5|DQO|^pH/)?.[0];
  return sigla ?? nombre[0].toLowerCase() + nombre.slice(1);
}

/** El nombre corto que va después de «de» en una frase: «PM2.5», «ozono», «DBO5», «coliformes fecales», «ICA7». */
export const deNombre = (p: { nombre: string }) => {
  const sigla = p.nombre.match(/\(([A-Z0-9]+)\)$/)?.[1];
  if (sigla) return sigla;
  const n = p.nombre.replace(/^Material particulado /, "").replace(/,.*$/, "");
  return /^([A-Z]{2}|pH)/.test(n) ? n : n[0].toLowerCase() + n.slice(1);
};
/** Los índices y el pH llevan artículo («del ICA7») y sus valores no llevan unidad («0,70», no «0,70 ICA7»). */
export const pulirIndices = (texto: string) =>
  texto.replace(/(\d) (ICA7|ICOMI|ICOMO|ICOSUS)\b/g, "$1").replace(/\bde (ICA7|ICOMI|ICOMO|ICOSUS|pH)\b/g, "del $1").replace(/\bentre (ICA7|ICOMI|ICOMO|ICOSUS)\b/g, "entre el $1");

/** Un nombre propio de la tabla puesto en medio de una frase: «Coliformes fecales» → «coliformes fecales»; «pH» se conserva. */
export const enMinuscula = (nombre: string) => nombre.replace(/^[A-ZÁÉÍÓÚ](?=[a-záéíóú])/, (c) => c.toLocaleLowerCase("es"));
