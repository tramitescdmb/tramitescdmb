import type { PuntoReporte } from "@/lib/geovisor-exportar";

export type PlataformaExterna = "sinca" | "sinca-visitas" | "vital";

export type PuntoExterno = {
  clave: string;
  numero: string;
  tipo: string;
  detalle: string | null;
  municipio: string | null;
  estado: string | null;
  fecha: string | null;
  lat: number;
  lon: number;
  enlace: string;
  /** Última etapa del trámite en el sistema de origen (SINCA). */
  etapa?: string | null;
  /** Fecha (texto) en que el trámite entró a esa etapa. */
  etapaFecha?: string | null;
  /** Municipio donde cae el punto en el mapa (límites municipales de la CDMB). */
  municipioMapa?: string;
  /** De dónde sale el punto cuando el sistema tiene más de una coordenada (SINCA: visita o solicitud). */
  origenCoordenada?: string | null;
};

export type CapaExterna = {
  id: PlataformaExterna;
  nombre: string;
  descripcion: string;
  puntos: PuntoExterno[];
  ordenTipos?: string[];
};

export type GrupoTipo = { clave: string; etiqueta: string; color: string; total: number };

export const PALETA_TIPOS = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948"];
export const COLOR_OTROS_TIPOS = "#898781";
export const CLAVE_OTROS_TIPOS = "__otros__";

export type FormaMarcador = "rombo" | "cuadrado" | "circulo";

export const FORMA_PLATAFORMA: Record<PlataformaExterna, FormaMarcador> = { sinca: "rombo", "sinca-visitas": "circulo", vital: "cuadrado" };

export function clasificarPorTipo(puntos: { tipo: string }[], ordenTipos?: string[]): { grupos: GrupoTipo[]; grupoDe: (tipo: string) => GrupoTipo } {
  const exactos = new Map<string, number>();
  for (const p of puntos) exactos.set(p.tipo, (exactos.get(p.tipo) ?? 0) + 1);
  const total = (t: string) => exactos.get(t) ?? 0;
  const tipos = [...new Set([...(ordenTipos ?? []), ...exactos.keys()])];
  const orden = ordenTipos
    ? tipos.sort((a, b) => {
        const ia = ordenTipos.indexOf(a);
        const ib = ordenTipos.indexOf(b);
        return (ia < 0 ? Infinity : ia) - (ib < 0 ? Infinity : ib) || a.localeCompare(b, "es");
      })
    : tipos.sort((a, b) => total(b) - total(a) || a.localeCompare(b, "es"));
  const conColor = orden.slice(0, PALETA_TIPOS.length);
  const resto = orden.slice(PALETA_TIPOS.length);
  const todos: GrupoTipo[] = conColor.map((tipo, i) => ({
    clave: tipo,
    etiqueta: tipo,
    color: PALETA_TIPOS[i]!,
    total: total(tipo),
  }));
  const restoConPuntos = resto.filter((t) => total(t) > 0);
  const otros: GrupoTipo = {
    clave: CLAVE_OTROS_TIPOS,
    etiqueta: `Otros tipos (${restoConPuntos.length})`,
    color: COLOR_OTROS_TIPOS,
    total: restoConPuntos.reduce((s, t) => s + total(t), 0),
  };
  if (restoConPuntos.length > 0) todos.push(otros);
  const grupos = todos.filter((g) => g.total > 0);
  const porTipo = new Map(todos.map((g) => [g.clave, g]));
  return { grupos, grupoDe: (tipo) => porTipo.get(tipo) ?? otros };
}

export const LETRA_PLATAFORMA: Record<PlataformaExterna, string> = { sinca: "S", "sinca-visitas": "S", vital: "V" };

export function svgMarcadorExterno(forma: FormaMarcador, color: string, tamano = 22, letra?: string): string {
  const figura =
    forma === "rombo"
      ? `<rect x="4.5" y="4.5" width="15" height="15" rx="2" transform="rotate(45 12 12)" fill="${color}" stroke="#ffffff" stroke-width="1.6"/>`
      : forma === "circulo"
        ? `<circle cx="12" cy="12" r="9" fill="${color}" stroke="#ffffff" stroke-width="1.6"/>`
        : `<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="${color}" stroke="#ffffff" stroke-width="1.6"/>`;
  const texto = letra
    ? `<text x="12" y="16" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="700" fill="#ffffff" stroke="rgba(0,0,0,.55)" stroke-width="2" paint-order="stroke">${letra}</text>`
    : "";
  return `<svg width="${tamano}" height="${tamano}" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.45))">${figura}${texto}</svg>`;
}

export function puntoExternoAReporte(capa: Pick<CapaExterna, "nombre">, p: PuntoExterno): PuntoReporte {
  return {
    id: p.clave,
    numero: p.numero,
    tramiteCodigo: "",
    tramiteNombre: p.tipo,
    municipio: p.municipio ?? "",
    estado: p.estado ?? "",
    solicitanteNombre: p.detalle ?? "",
    fechaRadicacion: p.fecha ?? "",
    lat: p.lat,
    lon: p.lon,
    plataforma: capa.nombre,
    enlace: p.enlace,
  };
}

/** Valor del selector de etapa para los puntos sin etapa registrada. */
export const SIN_ETAPA = "__sin_etapa__";
export const ETIQUETA_SIN_ETAPA = "Sin etapa";

/** ¿La capa trae la última etapa de sus trámites? (hoy solo SINCA). */
export function capaTieneEtapas(puntos: PuntoExterno[]): boolean {
  return puntos.some((p) => p.etapa !== undefined);
}

/** Etapas presentes en los puntos, con su conteo (más frecuentes primero; «Sin etapa» al final). */
export function contarEtapas(puntos: PuntoExterno[]): { valor: string; etiqueta: string; total: number }[] {
  const conteo = new Map<string, number>();
  let sinEtapa = 0;
  for (const p of puntos) {
    if (p.etapa) conteo.set(p.etapa, (conteo.get(p.etapa) ?? 0) + 1);
    else sinEtapa++;
  }
  const lista = [...conteo.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
    .map(([etapa, total]) => ({ valor: etapa, etiqueta: etapa, total }));
  if (sinEtapa > 0) lista.push({ valor: SIN_ETAPA, etiqueta: ETIQUETA_SIN_ETAPA, total: sinEtapa });
  return lista;
}

/** Filtro de etapa: vacío = todas. */
export function coincideEtapa(punto: PuntoExterno, filtro: string | undefined): boolean {
  if (!filtro) return true;
  if (filtro === SIN_ETAPA) return !punto.etapa;
  return punto.etapa === filtro;
}

/** Municipios (según el mapa) de los puntos, con su conteo, en orden alfabético. */
export function contarMunicipios(puntos: PuntoExterno[]): { valor: string; total: number }[] {
  const conteo = new Map<string, number>();
  for (const p of puntos) if (p.municipioMapa) conteo.set(p.municipioMapa, (conteo.get(p.municipioMapa) ?? 0) + 1);
  return [...conteo.entries()].sort((a, b) => a[0].localeCompare(b[0], "es")).map(([valor, total]) => ({ valor, total }));
}

/** Filtro de municipio: vacío = todos. */
export function coincideMunicipio(punto: PuntoExterno, filtro: string | undefined): boolean {
  return !filtro || punto.municipioMapa === filtro;
}
