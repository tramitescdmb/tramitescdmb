import type { Metadata } from "next";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { ejemploIca7, leerPeriodoPanorama, MALLA, panorama, periodosPanorama } from "@/lib/red-monitoreo-panorama";
import { cifrasPanel, subtitulo, totalJurisdiccion } from "@/lib/red-monitoreo-panorama-cifras";
import { permisosAmbientales } from "@/lib/red-monitoreo-cruce-datos";
import { interpretar } from "@/lib/red-monitoreo-interpretacion";
import { VISTAS_RELIEVE } from "@/lib/red-monitoreo-panorama-vistas";
import { intervalo } from "@/lib/red-monitoreo-formato";
import { sustentoPanorama } from "@/lib/red-monitoreo-sustento";
import { HOJA, TituloVista } from "@/components/red-monitoreo/Marco";
import { PanoramaVista } from "@/components/red-monitoreo/PanoramaVista";
import { PeriodoPanorama } from "@/components/red-monitoreo/PeriodoPanorama";
import { Sustento } from "@/components/red-monitoreo/Sustento";

export const metadata: Metadata = { title: "Panorama ambiental de la jurisdicción — Red de monitoreo — CDMB" };

export default async function PanoramaPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { puede, conSesion } = await accesoRedMonitoreo();
  if (!puede) return null;
  const periodos = await periodosPanorama();
  const periodo = leerPeriodoPanorama(await searchParams, periodos?.limites);
  const [p, permisos] = await Promise.all([panorama(periodo), permisosAmbientales()]);
  const textoPeriodo = periodo ? intervalo(periodo.desde, periodo.hasta) : "últimos datos cargados";
  const total = totalJurisdiccion(p);
  const ejemplo = await ejemploIca7(p.puntos, null);
  const calculos = sustentoPanorama(p, total, ejemplo);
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
        prioridades={p.prioridades}
        rangoAgua={p.rangoAgua}
        rangoLluvia={p.rangoLluvia}
        lluviaPedida={p.lluviaPedida}
        rangoIncendios={p.rangoIncendios}
        sustentos={Object.fromEntries(Object.keys(VISTAS_RELIEVE).flatMap((k) => { const suyos = calculos.filter((c) => c.vista === k); return suyos.length ? [[k, <Sustento key={k} interno={conSesion} calculos={suyos} />]] : []; }))}
        interno={conSesion}
        permisos={permisos}
        periodo={periodo}
      >
        {periodos && <PeriodoPanorama ruta="/red-monitoreo/panorama" periodo={periodo} {...periodos} reproducir />}
      </PanoramaVista>


    </div>
  );
}
