import type { ReactNode } from "react";
import type { Metadata } from "next";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { ejemploIca7, leerPeriodoPanorama, MALLA, panorama, periodosPanorama, rangoZonas } from "@/lib/red-monitoreo-panorama";
import { cifrasPanel, fechasVista, subtitulo, totalJurisdiccion } from "@/lib/red-monitoreo-panorama-cifras";
import { permisosAmbientales } from "@/lib/red-monitoreo-cruce-datos";
import { avanceAgua } from "@/lib/red-monitoreo-avance-datos";
import { caudalAgua } from "@/lib/red-monitoreo-caudal-datos";
import { detalleMunicipios } from "@/lib/red-monitoreo-detalle-datos";
import { interpretar } from "@/lib/red-monitoreo-interpretacion";
import { recorridosCargas } from "@/lib/red-monitoreo-recorridos";
import { VISTAS_RELIEVE, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { DESCRIPCION_VISTA, describir, type Descripcion } from "@/lib/red-monitoreo-secciones";
import { sustentoAvance, sustentoCaudal, sustentoPanorama, sustentoZonas } from "@/lib/red-monitoreo-sustento";
import { HOJA } from "@/components/red-monitoreo/Marco";
import { PanoramaVista } from "@/components/red-monitoreo/PanoramaVista";
import { FichaImpresa } from "@/components/red-monitoreo/FichaImpresa";
import { Sustento } from "@/components/red-monitoreo/Sustento";
import { EXTERNAS_VISTA, partesDetalle } from "@/lib/red-monitoreo-origen";
import { CuerpoOrigen } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN } from "@/lib/red-monitoreo-origen";
import { leerSismos } from "@/lib/red-monitoreo-sismos-datos";
import { SismosLugar } from "@/components/red-monitoreo/SismosLugar";
import { cifraSismos, sismosDelLugar } from "@/lib/red-monitoreo-sismos-panel";

export const metadata: Metadata = { title: "Ficha ambiental de la jurisdicción — Red de monitoreo — CDMB" };

export default async function FichaPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { puede, verTablas } = await accesoRedMonitoreo();
  if (!puede) return null;
  const sp = await searchParams;
  const uno = (k: string) => [sp[k]].flat()[0];
  const periodos = await periodosPanorama();
  const sismos = await leerSismos();
  const periodo = leerPeriodoPanorama(sp, periodos?.limites);
  const [p, permisos, recorridos, avance, caudal] = await Promise.all([panorama(periodo), permisosAmbientales(), recorridosCargas(periodo), avanceAgua(periodo), caudalAgua(periodo)]);
  // Las visitas se deciden con el último año de muestras: las zonas no siguen el periodo elegido.
  const deVisitas = await rangoZonas();
  const hoy = deVisitas ? await panorama(deVisitas) : p;
  const pasado = Boolean(periodo && deVisitas && periodo.hasta < deVisitas.hasta);
  const nombres = p.municipios.map((f) => f.municipio);
  // El nombre vacío es toda la jurisdicción.
  const lugares = ["", ...nombres];
  const [delPeriodo, alDia] = await Promise.all([detalleMunicipios(p, avance, lugares), detalleMunicipios(hoy, avance, lugares)]);
  const detalles = Object.fromEntries(lugares.map((m) => [m, [...delPeriodo[m].filter((b) => b.vista !== "zonas"), ...alDia[m].filter((b) => b.vista === "zonas")]]));
  const total = totalJurisdiccion(p);
  // La ficha abre en toda la jurisdicción. «nombre» es como llegaba el municipio en los enlaces anteriores.
  const elegido = p.municipios.find((f) => f.municipio === (uno("municipio") ?? uno("nombre"))) ?? null;
  const [ejemplo, suyo] = await Promise.all([ejemploIca7(p.puntos, null), elegido && ejemploIca7(p.puntos, elegido.municipio)]);
  const calculos = [...sustentoAvance(avance), ...sustentoCaudal(caudal), ...sustentoPanorama(p, total, ejemplo)];
  const deZonas = [...sustentoZonas(hoy), ...sustentoPanorama(hoy, totalJurisdiccion(hoy), null).filter((c) => c.vista === "carga" || c.titulo === "Objetivos de calidad del agua")];
  const filas = [total, ...p.municipios];
  const bloques = Object.values(detalles).flat();
  const deVista = (k: ClaveVista) => (k === "zonas" ? deZonas : k === "relieve" ? calculos : calculos.filter((c) => c.vista === k));
  const sustentos = Object.fromEntries((Object.keys(VISTAS_RELIEVE) as ClaveVista[]).map((k) => {
    const suyos = deVista(k);
    return [k, (
      <div key={k} className="space-y-6">
        {suyos.length > 0 && <Sustento interno={verTablas} calculos={suyos} />}
        <CuerpoOrigen partes={partesDetalle(bloques.filter((b) => k === "relieve" || b.vista === k))} externas={EXTERNAS_VISTA[k]} sin={suyos.flatMap((c) => c.formulas.map((f) => f.latex))} />
        {k === "relieve" && sismos && <CuerpoOrigen partes={[["Sismos", ORIGEN.sismos()], ["Movimiento del suelo", ORIGEN.sismosMovimiento()]]} />}
      </div>
    )];
  })) as Record<ClaveVista, ReactNode>;
  const cifras = Object.fromEntries(filas.map((f) => [f.municipio, [...cifrasPanel(p, f), ...(sismos ? [cifraSismos(sismos, f.municipio || null, periodo)] : [])]]));
  const interpretaciones = Object.fromEntries(filas.map((f) => [f.municipio, { ...interpretar(p, f), zonas: interpretar(hoy, hoy.municipios.find((x) => x.municipio === f.municipio) ?? totalJurisdiccion(hoy)).zonas }]));
  const fechas = { ...fechasVista(p), zonas: fechasVista(hoy).zonas };
  const deSismos = sismos && Object.fromEntries(filas.map(({ municipio: m }) => [m, <SismosLugar key={m} datos={sismosDelLugar(sismos, m || null, periodo)} lugar={m || "la jurisdicción"} municipio={m || null} />]));
  const delPdf = elegido ?? total;
  return (
    <div className={`${HOJA} group/ficha`}>
      <PanoramaVista
        malla={MALLA}
        nombres={nombres}
        puntos={p.puntos}
        municipios={p.municipios}
        total={total}
        cifras={cifras}
        subtitulos={Object.fromEntries(filas.map((f) => [f.municipio, subtitulo(f)]))}
        interpretaciones={interpretaciones}
        fechas={fechas}
        descripciones={Object.fromEntries((Object.keys(DESCRIPCION_VISTA) as ClaveVista[]).map((k) => [k, describir(DESCRIPCION_VISTA[k], verTablas)])) as Record<ClaveVista, Descripcion>}
        prioridades={p.prioridades}
        alDia={{ puntos: hoy.puntos, prioridades: hoy.prioridades }}
        pasado={pasado}
        rangoAgua={p.rangoAgua}
        rangoLluvia={p.rangoLluvia}
        lluviaPedida={p.lluviaPedida}
        rangoIncendios={p.rangoIncendios}
        sustentos={sustentos}
        interno={verTablas}
        permisos={permisos}
        periodo={periodo}
        recorridos={recorridos}
        avance={avance}
        caudal={caudal}
        detalles={detalles}
        inicio={{
          vista: (Object.keys(VISTAS_RELIEVE) as ClaveVista[]).find((k) => k === uno("vista")) ?? "relieve",
          municipio: elegido?.municipio ?? null,
          paso: uno("paso") === "2" ? 2 : uno("paso") === "3" && permisos ? 3 : uno("paso") === "4" ? 4 : uno("paso") === "5" ? 5 : uno("paso") === "1" ? 1 : 0,
          rio: uno("rio"),
          parametro: uno("parametro"),
          base: uno("comparar"),
        }}
        sismos={deSismos}
        periodos={periodos}
        impresa={<FichaImpresa p={p} f={delPdf} periodo={periodo} cifras={cifras[delPdf.municipio]} lecturas={interpretaciones[delPdf.municipio]} fechas={fechas} detalle={detalles[delPdf.municipio] ?? []} sismos={deSismos && deSismos[delPdf.municipio]} calculos={sustentoPanorama(p, delPdf, elegido ? suyo : ejemplo)} interno={verTablas} />}
      />
    </div>
  );
}
