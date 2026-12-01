import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { formatearFecha } from "@/lib/fecha";
import { NOMBRE_TRAMITE_VITAL } from "@/lib/vital";
import { puntoDesdeCampos } from "@/lib/coordenadas-texto";
import { estadoDeCamposVital, municipioDeCamposVital } from "@/lib/vital-campos";
import type { PuntoExterno } from "@/lib/geovisor-capas-externas";

function recortar(texto: string, max: number): string {
  const limpio = texto.replace(/\s+/g, " ").trim();
  return limpio.length > max ? `${limpio.slice(0, max - 1)}…` : limpio;
}

export const tipoSinca = (r: { tipoSolicitudNombre: string | null; tipoSolicitud: string | null }) => r.tipoSolicitudNombre ?? r.tipoSolicitud ?? "Sin tipo";
export const tipoVital = (idTramiteVital: number) => NOMBRE_TRAMITE_VITAL[idTramiteVital] ?? `Trámite ${idTramiteVital}`;

const SELECT_SINCA = {
  nroSolicitud: true,
  numeroResolucion: true,
  tipoSolicitudNombre: true,
  tipoSolicitud: true,
  proyecto: true,
  municipio: true,
  estado: true,
  fechaResolucion: true,
  lat: true,
  lon: true,
} as const;

type FilaSinca = {
  nroSolicitud: number;
  numeroResolucion: string | null;
  tipoSolicitudNombre: string | null;
  tipoSolicitud: string | null;
  proyecto: string;
  municipio: string | null;
  estado: string | null;
  fechaResolucion: Date | null;
};

export type OrigenSinca = { lat: number; lon: number; origen: string };

/**
 * Coordenada que se publica para una solicitud de SINCA: la de la última visita técnica
 * (medida en campo) si la tiene; si no, la registrada en la solicitud.
 */
export function coordenadaSinca(
  solicitud: { lat: number | null; lon: number | null },
  visita: { lat: number | null; lon: number | null; fechaVisita: Date | null } | undefined
): OrigenSinca | null {
  if (visita?.lat != null && visita.lon != null) {
    return { lat: visita.lat, lon: visita.lon, origen: `Visita${visita.fechaVisita ? ` del ${formatearFecha(visita.fechaVisita)}` : ""}` };
  }
  if (solicitud.lat != null && solicitud.lon != null) return { lat: solicitud.lat, lon: solicitud.lon, origen: "Solicitud" };
  return null;
}

function puntoSinca(p: FilaSinca, c: OrigenSinca, etapa: { etapa: string; fecha: Date | null } | undefined): PuntoExterno {
  return {
    clave: String(p.nroSolicitud),
    numero: p.numeroResolucion ? `Res. ${p.numeroResolucion}` : `Solicitud ${p.nroSolicitud}`,
    tipo: tipoSinca(p),
    detalle: p.proyecto ? recortar(p.proyecto, 140) : null,
    municipio: p.municipio,
    estado: p.estado,
    fecha: p.fechaResolucion ? formatearFecha(p.fechaResolucion) : null,
    lat: c.lat,
    lon: c.lon,
    enlace: `/historico/solicitudes/${p.nroSolicitud}`,
    etapa: etapa?.etapa ?? null,
    etapaFecha: etapa?.fecha ? formatearFecha(etapa.fecha) : null,
    origenCoordenada: c.origen,
  };
}

export async function puntosSinca(): Promise<{ puntos: PuntoExterno[] }> {
  const [resoluciones, visitas, etapas] = await Promise.all([
    db.sincaResolucion.findMany({ orderBy: { fechaResolucion: "desc" }, select: SELECT_SINCA }),
    db.sincaVisita.findMany({
      where: { esUltima: true, lat: { not: null }, lon: { not: null } },
      select: { nroSolicitud: true, lat: true, lon: true, fechaVisita: true },
    }),
    db.sincaEtapa.findMany({ select: { nroSolicitud: true, etapa: true, fecha: true } }),
  ]);
  const visitaDe = new Map(visitas.map((v) => [v.nroSolicitud, v]));
  const etapaDe = new Map(etapas.map((e) => [e.nroSolicitud, e]));
  return {
    puntos: resoluciones.flatMap((p) => {
      const c = coordenadaSinca(p, visitaDe.get(p.nroSolicitud));
      return c ? [puntoSinca(p, c, etapaDe.get(p.nroSolicitud))] : [];
    }),
  };
}

async function filasVital() {
  return db.solicitudVital.findMany({
    orderBy: { fechaRadicacion: "desc" },
    select: { id: true, idVital: true, idTramiteVital: true, nombreActividad: true, fechaRadicacion: true, camposTramite: true },
  });
}

function puntoVital(s: Awaited<ReturnType<typeof filasVital>>[number], lat: number, lon: number, municipio: string | null): PuntoExterno {
  return {
    clave: s.idVital,
    numero: s.idVital,
    tipo: tipoVital(s.idTramiteVital),
    detalle: s.nombreActividad ? recortar(s.nombreActividad, 140) : null,
    municipio,
    estado: estadoDeCamposVital(s.camposTramite),
    fecha: s.fechaRadicacion ? formatearFecha(s.fechaRadicacion) : null,
    lat,
    lon,
    enlace: `/vital/${s.id}`,
  };
}

export async function puntosVital(): Promise<{ puntos: PuntoExterno[] }> {
  const filas = await filasVital();
  return {
    puntos: filas.flatMap((s) => {
      const p = puntoDesdeCampos(s.camposTramite);
      return p ? [puntoVital(s, p.lat, p.lon, municipioDeCamposVital(s.camposTramite))] : [];
    }),
  };
}

export const ETIQUETA_CACHE_VISOR_VITAL = "visor-vital";

export const puntosSincaCacheado = unstable_cache(puntosSinca, ["visor-puntos-sinca"], { revalidate: 900, tags: ["sinca-analitica"] });

export const puntosVitalCacheado = unstable_cache(puntosVital, ["visor-puntos-vital"], { revalidate: 900, tags: [ETIQUETA_CACHE_VISOR_VITAL] });
