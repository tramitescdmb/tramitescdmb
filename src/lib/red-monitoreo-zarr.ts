/**
 * Lee celdas de los archivos Zarr abiertos que la NASA publica en la nube (proyecto POWER), sin dependencias:
 * cada bloque viene comprimido con Blosc (Zstandard) y se descomprime con la zlib de Node. La consulta no
 * lleva ningún dato de la CDMB. También lo usa scripts/red-monitoreo/satelite-base.mjs, así que no importa
 * nada con «@/».
 */
import { zstdDecompressSync } from "node:zlib";

const BASE = "https://nasa-power.s3.us-west-2.amazonaws.com/";
const ESPERA = 45_000;
/** Los archivos se actualizan una vez al día como mucho. */
const VIGENCIA = 6 * 3_600_000;
/** Bloques descomprimidos que se conservan; cada uno pesa hasta unos 8 MB. */
const MAXIMO = 14;

/** Deshace el reordenamiento de bytes (0x01) o de bits (0x04) con que Blosc mejora la compresión. */
function desbarajar(entrada: Buffer, salida: Buffer, tipo: number, banderas: number) {
  // Blosc solo reordena por bits un bloque cuyo número de elementos es múltiplo de 8; si no, lo deja como estaba.
  const n = Math.floor(entrada.length / tipo);
  if (banderas & 0x04 && n % 8 === 0) {
    const fila = n >> 3;
    for (let j = 0; j < tipo; j++) {
      for (let bit = 0; bit < 8; bit++) {
        const desde = (j * 8 + bit) * fila;
        for (let i = 0; i < fila; i++) {
          const v = entrada[desde + i];
          if (!v) continue;
          for (let e = 0; e < 8; e++) if (v & (1 << e)) salida[(i * 8 + e) * tipo + j] |= 1 << bit;
        }
      }
    }
    entrada.copy(salida, n * tipo, n * tipo);
  } else if (banderas & 0x01) {
    for (let i = 0; i < n; i++) for (let j = 0; j < tipo; j++) salida[i * tipo + j] = entrada[j * n + i];
    entrada.copy(salida, n * tipo, n * tipo);
  } else {
    entrada.copy(salida);
  }
}

/** Descomprime un bloque Blosc 1 comprimido con Zstandard. */
export function descomprimirBlosc(b: Buffer): Buffer {
  const banderas = b[2];
  const tipo = b[3];
  const total = b.readUInt32LE(4);
  const bloque = b.readUInt32LE(8);
  if (banderas & 0x02) return b.subarray(16, 16 + total);
  if (banderas >> 5 !== 4) throw new Error("El archivo de la NASA cambió de compresión");
  const salida = Buffer.alloc(total);
  for (let k = 0; k * bloque < total; k++) {
    const largo = Math.min(bloque, total - k * bloque);
    const partes = !(banderas & 0x10) && tipo <= 16 && bloque / tipo >= 128 && largo === bloque ? tipo : 1;
    const parte = largo / partes;
    const datos = Buffer.alloc(largo);
    let p = b.readUInt32LE(16 + 4 * k);
    for (let s = 0; s < partes; s++) {
      const n = b.readInt32LE(p);
      p += 4;
      const trozo = b.subarray(p, p + n);
      (n === parte ? trozo : zstdDecompressSync(trozo)).copy(datos, s * parte);
      p += n;
    }
    desbarajar(datos, salida.subarray(k * bloque, k * bloque + largo), tipo, banderas);
  }
  return salida;
}

type Guardado = { hasta: number; dato: Promise<unknown> };
// En `globalThis`: el servidor puede cargar este módulo una vez por cada pantalla.
const memoria = globalThis as typeof globalThis & { zarrNasa?: Map<string, Guardado> };

/** Guarda en memoria lo leído; una lectura que falla no se guarda. */
function conMemoria<T>(clave: string, leer: () => Promise<T>): Promise<T> {
  const mapa = (memoria.zarrNasa ??= new Map());
  const previo = mapa.get(clave);
  mapa.delete(clave);
  if (previo && previo.hasta > Date.now()) {
    mapa.set(clave, previo);
    return previo.dato as Promise<T>;
  }
  const dato = leer();
  mapa.set(clave, { hasta: Date.now() + VIGENCIA, dato });
  dato.catch(() => mapa.delete(clave));
  while (mapa.size > MAXIMO) mapa.delete(mapa.keys().next().value!);
  return dato;
}

async function pedir(ruta: string): Promise<Response> {
  return fetch(BASE + ruta, { cache: "no-store", signal: AbortSignal.timeout(ESPERA) });
}

type Arreglo = { bloques: [number, number, number]; escala: number; desplazamiento: number };
type Metadatos = Record<string, { chunks: number[]; filters: { id: string; scale: number; offset: number }[] | null }>;

async function arreglo(almacen: string, variable: string): Promise<Arreglo> {
  const metadatos = await conMemoria(`${almacen}/.zmetadata`, async () => {
    const r = await pedir(`${almacen}/.zmetadata`);
    if (!r.ok) throw new Error(`La NASA respondió ${r.status}`);
    return ((await r.json()) as { metadata: Metadatos }).metadata;
  });
  const a = metadatos[`${variable}/.zarray`];
  if (!a) throw new Error(`La NASA ya no publica ${variable}`);
  const filtro = a.filters?.find((f) => f.id === "fixedscaleoffset");
  return { bloques: a.chunks as [number, number, number], escala: filtro?.scale ?? 1, desplazamiento: filtro?.offset ?? 0 };
}

/** Un bloque ya descomprimido; null si no existe, que en Zarr significa sin datos. */
function bloque(ruta: string): Promise<Float32Array | null> {
  return conMemoria(ruta, async () => {
    const r = await pedir(ruta);
    if (r.status === 404 || r.status === 403) return null;
    if (!r.ok) throw new Error(`La NASA respondió ${r.status}`);
    const b = descomprimirBlosc(Buffer.from(await r.arrayBuffer()));
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  });
}

/** Celda de la malla: índice de latitud e índice de longitud. */
export type Celda = [number, number];

/** La serie de cada celda entre los índices de tiempo `desde` y `hasta`, incluidos. NaN donde no hay dato. */
export async function leerCeldas(almacen: string, variable: string, celdas: Celda[], desde: number, hasta: number): Promise<number[][]> {
  const { bloques: [ct, cla, clo], escala, desplazamiento } = await arreglo(almacen, variable);
  const ruta = (t: number, [la, lo]: Celda) => `${almacen}/${variable}/${Math.floor(t / ct)}.${Math.floor(la / cla)}.${Math.floor(lo / clo)}`;
  const rutas = new Set<string>();
  for (const c of celdas) for (let t = desde - (desde % ct); t <= hasta; t += ct) rutas.add(ruta(t, c));
  const leidos = new Map(await Promise.all([...rutas].map(async (r) => [r, await bloque(r)] as const)));
  return celdas.map((c) =>
    Array.from({ length: hasta - desde + 1 }, (_, i) => {
      const t = desde + i;
      const datos = leidos.get(ruta(t, c));
      const crudo = datos ? datos[((t % ct) * cla + (c[0] % cla)) * clo + (c[1] % clo)] : NaN;
      return crudo / escala + desplazamiento;
    }),
  );
}

/** Hasta qué día llega cada producto, según la NASA («2026-11-30»). */
export function disponibleHasta(): Promise<Record<string, { temporal?: Record<string, string | Record<string, string>> }>> {
  return conMemoria("last_available.json", async () => {
    const r = await pedir("last_available.json");
    if (!r.ok) throw new Error(`La NASA respondió ${r.status}`);
    return r.json();
  });
}
