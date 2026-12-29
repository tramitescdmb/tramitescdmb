import type { Metadata } from "next";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { ejemploIca7, leerPeriodoPanorama, MALLA, panorama, periodosPanorama } from "@/lib/red-monitoreo-panorama";
import { cifrasPanel, subtitulo, totalJurisdiccion } from "@/lib/red-monitoreo-panorama-cifras";
import { permisosAmbientales } from "@/lib/red-monitoreo-cruce-datos";
import { avanceAgua } from "@/lib/red-monitoreo-avance-datos";
import { caudalAgua } from "@/lib/red-monitoreo-caudal-datos";
import { CON_DETALLE } from "@/lib/red-monitoreo-detalle";
import { detalleMunicipio } from "@/lib/red-monitoreo-detalle-datos";
import { interpretar } from "@/lib/red-monitoreo-interpretacion";
import { recorridosCargas } from "@/lib/red-monitoreo-recorridos";
import { VISTAS_RELIEVE, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { intervalo } from "@/lib/red-monitoreo-formato";
import { DESCRIPCION_VISTA, describir, type Descripcion } from "@/lib/red-monitoreo-secciones";
import { sustentoAvance, sustentoCaudal, sustentoPanorama, sustentoZonas } from "@/lib/red-monitoreo-sustento";
import { HOJA, TituloVista } from "@/components/red-monitoreo/Marco";
import { PanoramaVista } from "@/components/red-monitoreo/PanoramaVista";
import { PeriodoPanorama } from "@/components/red-monitoreo/PeriodoPanorama";
import { Sustento } from "@/components/red-monitoreo/Sustento";

export const metadata: Metadata = { title: "Panorama ambiental de la jurisdicción — Red de monitoreo — CDMB" };

export default async function PanoramaPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { puede, conSesion } = await accesoRedMonitoreo();
  if (!puede) return null;
  const sp = await searchParams;
  const uno = (k: string) => [sp[k]].flat()[0];
  const periodos = await periodosPanorama();
  const periodo = leerPeriodoPanorama(sp, periodos?.limites);
  const [p, permisos, recorridos, avance, caudal] = await Promise.all([panorama(periodo), permisosAmbientales(), recorridosCargas(periodo), avanceAgua(periodo), caudalAgua(periodo)]);
  const detalles = Object.fromEntries(await Promise.all(CON_DETALLE.map(async (m) => [m, await detalleMunicipio(p, avance, m)] as const)));
  const textoPeriodo = periodo ? intervalo(periodo.desde, periodo.hasta) : "últimos datos cargados";
  const total = totalJurisdiccion(p);
  const ejemplo = await ejemploIca7(p.puntos, null);
  const calculos = [...sustentoZonas(p), ...sustentoAvance(avance), ...sustentoCaudal(caudal), ...sustentoPanorama(p, total, ejemplo)];
  const filas = [total, ...p.municipios];
  return (
    <div className={HOJA}>
      <TituloVista titulo="Panorama ambiental de la jurisdicción" muestra="Aire, agua, carga contaminante, lluvia, incendios y páramos de toda la jurisdicción en una sola vista, con filtro por periodo y por municipio." />
      <PanoramaVista
        malla={MALLA}
        nombres={p.municipios.map((f) => f.municipio)}
        puntos={p.puntos}
        municipios={p.municipios}
        total={total}
        cifras={Object.fromEntries(filas.map((f) => [f.municipio, cifrasPanel(p, f)]))}
        subtitulos={Object.fromEntries(filas.map((f) => [f.municipio, subtitulo(f)]))}
        interpretaciones={Object.fromEntries(filas.map((f) => [f.municipio, interpretar(p, f)]))}
        textoPeriodo={textoPeriodo}
        descripciones={Object.fromEntries((Object.keys(DESCRIPCION_VISTA) as ClaveVista[]).map((k) => [k, describir(DESCRIPCION_VISTA[k], conSesion)])) as Record<ClaveVista, Descripcion>}
        prioridades={p.prioridades}
        rangoAgua={p.rangoAgua}
        rangoLluvia={p.rangoLluvia}
        lluviaPedida={p.lluviaPedida}
        rangoIncendios={p.rangoIncendios}
        sustentos={Object.fromEntries(Object.keys(VISTAS_RELIEVE).flatMap((k) => { const suyos = calculos.filter((c) => (k === "zonas" ? c.vista === "zonas" || c.vista === "carga" || c.titulo === "Objetivos de calidad del agua" : c.vista === k)); return suyos.length ? [[k, <Sustento key={k} interno={conSesion} calculos={suyos} />]] : []; }))}
        interno={conSesion}
        permisos={permisos}
        periodo={periodo}
        recorridos={recorridos}
        avance={avance}
        caudal={caudal}
        detalles={detalles}
        inicio={{
          vista: (Object.keys(VISTAS_RELIEVE) as ClaveVista[]).find((k) => k === uno("vista")) ?? "relieve",
          municipio: p.municipios.find((f) => f.municipio === uno("municipio"))?.municipio ?? null,
          paso: uno("paso") === "2" ? 2 : uno("paso") === "3" && permisos ? 3 : uno("paso") === "4" ? 4 : uno("paso") === "5" ? 5 : uno("paso") === "1" ? 1 : 0,
          rio: uno("rio"),
          parametro: uno("parametro"),
          base: uno("comparar"),
        }}
      >
        {periodos && <PeriodoPanorama ruta="/red-monitoreo/panorama" periodo={periodo} {...periodos} reproducir />}
      </PanoramaVista>
    </div>
  );
}
