import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import Papa from "papaparse";
import { db } from "@/lib/db";
import { almacenLocal, rutaFisica } from "@/lib/almacen";
import { PARAMETROS, REDES, type Red } from "@/lib/red-monitoreo";
import { detalleRechazos } from "@/lib/red-monitoreo-rechazos";

export const CARPETA_RED = "RedMonitoreo";
export const CARPETAS: Record<Red, string> = { AIRE: "CalidadDelAire", MDC: "CorrientesHidricas", RHC: "Hidrometeorologia" };
const LEAME = "LEAME.txt";

const texto = (t: string | null) => (t && /^[=+\-@\t\r]/.test(t) ? `'${t}` : (t ?? ""));
const numero = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));
const dia = (d: Date) => d.toISOString().slice(0, 10);
const csv = (fields: string[], data: string[][]) => "\uFEFF" + Papa.unparse({ fields, data }, { delimiter: ";" });

/** Se escribe aparte y se renombra: quien abra la carpeta nunca encuentra un archivo a medias. */
export async function escribir(ruta: string, contenido: string) {
  await fs.mkdir(path.dirname(ruta), { recursive: true });
  const temporal = `${ruta}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporal, contenido);
    await fs.rename(temporal, ruta);
  } catch (e) {
    await fs.rm(temporal, { force: true }).catch(() => {});
    throw e;
  }
}

function leame(red: Red, cuando: Date, estaciones: number, datos: number, rechazados: number) {
  const { nombre, fuente } = REDES[red];
  return [
    `RED DE MONITOREO: ${nombre.toUpperCase()}`,
    "",
    `Fuente: ${fuente}, base de datos institucional de la CDMB.`,
    `Actualización: ${cuando.toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short", timeZone: "America/Bogota" })}`,
    `Estaciones: ${estaciones.toLocaleString("es-CO")}`,
    `Datos: ${datos.toLocaleString("es-CO")}`,
    `Registros rechazados: ${rechazados.toLocaleString("es-CO")}`,
    "",
    "CONTENIDO",
    "metadatos/estaciones.csv   Código, nombre, tipo, municipio y coordenadas (WGS84) de cada estación.",
    "metadatos/parametros.csv   Unidad, rango admitido, límite de referencia, cantidad de datos y periodo de cada parámetro.",
    "metadatos/rechazados.csv   Registros de la base institucional que no se cargaron, con el motivo.",
    "datos/<parámetro>.csv      Un valor por estación y día.",
    "",
    "COLUMNAS DE LOS DATOS",
    "horas       Horas con dato válido del día. Solo en estaciones automáticas.",
    "menor_que   «Sí» cuando el laboratorio reportó «menor que» ese valor.",
    "",
    "Los archivos CSV usan punto y coma como separador y coma decimal.",
    "La carpeta se reemplaza en cada sincronización: los cambios hechos a mano se pierden.",
    "",
  ].join("\r\n");
}

/** Copia en el NAS los datos y metadatos de las tres redes. El LEAME va al final: su fecha indica que la carpeta quedó completa. */
export async function escribirCarpetaRed(ahora = new Date()) {
  const rechazos = await detalleRechazos();
  for (const red of Object.keys(CARPETAS) as Red[]) {
    const base = rutaFisica("documentos", `${CARPETA_RED}/${CARPETAS[red]}`);
    const estaciones = await db.monitoreoEstacion.findMany({ where: { red }, orderBy: { codigo: "asc" } });
    const porId = new Map(estaciones.map((e) => [e.id, e]));
    await escribir(
      path.join(base, "metadatos", "estaciones.csv"),
      csv(
        ["codigo", "nombre", "tipo", "municipio", "latitud", "longitud"],
        estaciones.map((e) => [texto(e.codigo), texto(e.nombre), texto(e.tipo), texto(e.municipio), numero(e.latitud), numero(e.longitud)]),
      ),
    );

    const parametros: string[][] = [];
    let total = 0;
    for (const p of PARAMETROS.filter((x) => x.red === red)) {
      const datos = await db.monitoreoDato.findMany({
        where: { parametro: p.codigo, estacion: { red } },
        orderBy: [{ estacionId: "asc" }, { fecha: "asc" }],
        select: { estacionId: true, fecha: true, valor: true, horas: true, menorQue: true },
      });
      const fechas = datos.map((d) => dia(d.fecha)).sort();
      total += datos.length;
      parametros.push([
        p.codigo,
        p.nombre,
        p.unidad ?? "Sin confirmar",
        numero(p.min),
        numero(p.max),
        numero(p.limite?.valor),
        p.limite?.texto ?? "",
        String(new Set(datos.map((d) => d.estacionId)).size),
        String(datos.length),
        fechas[0] ?? "",
        fechas.at(-1) ?? "",
      ]);
      await escribir(
        path.join(base, "datos", `${p.codigo}.csv`),
        csv(
          ["codigo_estacion", "estacion", "fecha", "valor", "horas", "menor_que"],
          datos.map((d) => {
            const e = porId.get(d.estacionId);
            return [texto(e?.codigo ?? d.estacionId), texto(e?.nombre ?? ""), dia(d.fecha), numero(d.valor), numero(d.horas), d.menorQue ? "Sí" : ""];
          }),
        ),
      );
    }
    await escribir(
      path.join(base, "metadatos", "parametros.csv"),
      csv(["codigo", "parametro", "unidad", "minimo_admitido", "maximo_admitido", "limite", "norma_del_limite", "estaciones", "datos", "desde", "hasta"], parametros),
    );

    const propios = rechazos.filter((r) => r.estacionId.startsWith(`${red}:`));
    await escribir(
      path.join(base, "metadatos", "rechazados.csv"),
      csv(
        ["codigo_estacion", "estacion", "parametro", "fecha", "valor", "motivo"],
        propios.map((r) => [texto(r.estacionId.slice(red.length + 1)), texto(r.estacion), texto(r.parametro), texto(r.fecha), r.valor.replace(".", ","), r.motivo]),
      ),
    );
    await escribir(path.join(base, LEAME), leame(red, ahora, estaciones.length, total, propios.length));
  }
}

/** Fecha de la última copia completa; null si todavía no existe. */
export async function carpetaActualizada(): Promise<Date | null> {
  if (!almacenLocal()) return null;
  try {
    const fechas = await Promise.all(Object.values(CARPETAS).map(async (c) => (await fs.stat(rutaFisica("documentos", `${CARPETA_RED}/${c}/${LEAME}`))).mtime));
    return fechas.reduce((a, b) => (a < b ? a : b));
  } catch {
    return null;
  }
}
