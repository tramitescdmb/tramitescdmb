import { CONTAMINANTES_NIVEL, sumarDias, umbralesNivel, type Rango } from "@/lib/red-monitoreo";

export const NIVELES = [
  { nombre: "Prevención", fondo: "#ff6600", texto: "#000000" },
  { nombre: "Alerta", fondo: "#e60000", texto: "#ffffff" },
  { nombre: "Emergencia", fondo: "#7030a0", texto: "#ffffff" },
] as const;

/** Artículo 11: el nivel se declara si en las 48 horas siguientes las medias móviles siguen en él más del 75 % del tiempo. */
export const HORAS_DECLARATORIA = 48 * 0.75;

export type FilaNivel = { estacionId: string; parametro: string; fecha: string; valor: number; horas: number | null };

export type Episodio = Rango & {
  estacionId: string;
  contaminante: string;
  /** 1 prevención, 2 alerta, 3 emergencia: el más alto alcanzado. */
  nivel: number;
  horas: number;
  pico: number;
  fechaPico: string;
  /** El nivel más alto que cumplió la condición de declaratoria; 0 si ninguno. */
  declaratoria: number;
  dias: { fecha: string; nivel: number }[];
};

/** Nivel de una concentración, con el mismo redondeo del ICA. 0 si no llega a prevención. */
export function nivelDe(contaminante: string, concentracion: number): number {
  const c = CONTAMINANTES_NIVEL.find((x) => x.codigo === contaminante);
  return c ? umbralesNivel(c.ica).filter((u) => Math.round(concentracion) >= u).length : 0;
}

/** Une en un episodio los días seguidos de una estación y un contaminante con al menos una hora en prevención o más. */
export function episodios(filas: FilaNivel[]): Episodio[] {
  const porDia = new Map(filas.map((f) => [`${f.estacionId}|${f.parametro}|${f.fecha}`, f]));
  const picos = filas.filter((f) => f.parametro.startsWith("PICO")).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const abiertos = new Map<string, Episodio>();
  const salida: Episodio[] = [];
  for (const p of picos) {
    const contaminante = p.parametro.slice(4);
    const nivel = nivelDe(contaminante, p.valor);
    if (nivel === 0) continue;
    // Manda el pico: si Oracle corrige un día hacia abajo, las horas guardadas de un nivel que ya no alcanza no cuentan.
    const deNivel = (n: number) => (n <= nivel ? porDia.get(`${p.estacionId}|NIVEL${n}${contaminante}|${p.fecha}`) : undefined);
    const horas = deNivel(1)?.horas ?? 0;
    const declaratoria = [3, 2, 1].find((n) => (deNivel(n)?.valor ?? 0) > HORAS_DECLARATORIA) ?? 0;
    const clave = `${p.estacionId}|${contaminante}`;
    const e = abiertos.get(clave);
    if (e && sumarDias(e.hasta, 1) === p.fecha) {
      e.hasta = p.fecha;
      e.horas += horas;
      e.dias.push({ fecha: p.fecha, nivel });
      e.nivel = Math.max(e.nivel, nivel);
      e.declaratoria = Math.max(e.declaratoria, declaratoria);
      if (p.valor > e.pico) Object.assign(e, { pico: p.valor, fechaPico: p.fecha });
      continue;
    }
    const nuevo = { estacionId: p.estacionId, contaminante, desde: p.fecha, hasta: p.fecha, nivel, horas, pico: p.valor, fechaPico: p.fecha, declaratoria, dias: [{ fecha: p.fecha, nivel }] };
    abiertos.set(clave, nuevo);
    salida.push(nuevo);
  }
  return salida.sort((a, b) => b.desde.localeCompare(a.desde) || b.nivel - a.nivel || a.estacionId.localeCompare(b.estacionId));
}

/** Distribución de días por nivel por año: el día cuenta una vez por estación y contaminante, en el nivel más alto que alcanzó. */
export function diasPorAnio(lista: Episodio[], { desde, hasta }: Rango): { anio: string; dias: [number, number, number] }[] {
  const [a, b] = [desde, hasta].map((f) => Number(f.slice(0, 4)));
  const salida = Array.from({ length: b - a + 1 }, (_, i) => ({ anio: String(a + i), dias: [0, 0, 0] as [number, number, number] }));
  for (const d of lista.flatMap((e) => e.dias)) salida[Number(d.fecha.slice(0, 4)) - a].dias[d.nivel - 1]++;
  return salida;
}
