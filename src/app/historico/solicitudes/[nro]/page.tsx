import { zonaDeFecha } from "@/lib/fecha";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowLeft, MapPin, FileText, Building2, ClipboardList, Download, ScrollText, Crosshair, Footprints } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederSeccion } from "@/lib/permisos";
import { getHistoricoResolucion } from "@/lib/sinca-data";
import { sincaConfigurado, obtenerResolucionDetalle, type SincaResolucionDetalleApi, type SincaNit } from "@/lib/sinca";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { BandaTablero } from "@/components/tablero";
import { aGms } from "@/lib/coordenadas-geograficas";
import { db } from "@/lib/db";
import { ordenarVisitas } from "@/lib/sinca-visitas";

/** Valor de SINCA tal como viene (con coma decimal, como lo muestra Oracle). */
const crudo = (v: string | null) => (v ?? "—").replace(".", ",");

function VisitaCoordenadas({ v }: { v: { latGrados: string | null; latMinutos: string | null; latSegundos: string | null; lonGrados: string | null; lonMinutos: string | null; lonSegundos: string | null; altitud: string | null; lat: number | null; lon: number | null; enZona: boolean } }) {
  return (
    <>
      <Campo k="Latitud (SINCA)" v={`${crudo(v.latGrados)}° ${crudo(v.latMinutos)}' ${crudo(v.latSegundos)}''`} />
      <Campo k="Longitud (SINCA)" v={`${crudo(v.lonGrados)}° ${crudo(v.lonMinutos)}' ${crudo(v.lonSegundos)}''`} />
      <Campo k="Altitud" v={v.altitud ? crudo(v.altitud) : null} />
      <Campo k="Grados decimales" v={v.lat != null && v.lon != null ? `${v.lat.toFixed(6)}, ${v.lon.toFixed(6)}` : "Valores no válidos"} />
      {v.lat != null && v.lon != null && !v.enZona && <Campo k="Advertencia" v="Fuera de la jurisdicción de la CDMB" />}
    </>
  );
}

const obtenerResolucionDetalleCacheado = unstable_cache(
  (nroSolicitud: number) => obtenerResolucionDetalle(nroSolicitud),
  ["sinca-resolucion-detalle-v1"],
  { revalidate: 86400 }
);

function fecha(valor: Date | string | null | undefined) {
  if (!valor) return null;
  const d = typeof valor === "string" ? new Date(valor.includes(" ") ? valor.replace(" ", "T") : valor) : valor;
  if (Number.isNaN(d.getTime())) return null;
  const a = d.getUTCFullYear();
  if (a < 1980 || a > new Date().getUTCFullYear() + 6) return null;
  return d.toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric", timeZone: zonaDeFecha(d) });
}
const VACIOS = new Set(["", "null", "no se n", "no se", "n/a"]);
const txt = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return VACIOS.has(s.toLowerCase()) ? null : s;
};
const etq = (v: unknown): string | null => (v && typeof v === "object" && "label" in v ? txt((v as { label: unknown }).label) : txt(v));
const archivoDe = (c: string | null | undefined) => (c ? c.split(/[\\/]/).pop() || c : null);

function Campo({ k, v, href }: { k: string; v: string | null; href?: string }) {
  if (!v) return null;
  return (
    <div className="min-w-0">
      <dt className="text-[11px] leading-tight text-stone-400">{k}</dt>
      <dd className="truncate text-sm text-stone-800" title={v}>
        {href ? (
          <Link href={href} className="text-cdmb-700 hover:underline">
            {v}
          </Link>
        ) : (
          v
        )}
      </dd>
    </div>
  );
}

function Tarjeta({ icon: Icon, titulo, children, extra }: { icon: typeof MapPin; titulo: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
          <Icon className="h-3.5 w-3.5 text-cdmb-600" aria-hidden />
          {titulo}
        </h3>
        {extra}
      </div>
      {children}
    </section>
  );
}

export default async function HistoricoDetallePage({ params }: { params: Promise<{ nro: string }> }) {
  const { nro } = await params;
  const nroSolicitud = parseInt(nro, 10);
  if (!Number.isFinite(nroSolicitud)) notFound();
  if (!sincaConfigurado()) return null;

  const base = await getHistoricoResolucion(nroSolicitud);
  if (!base) notFound();
  const [visitasSinOrden, etapaSinca] = await Promise.all([
    db.sincaVisita.findMany({ where: { nroSolicitud } }),
    db.sincaEtapa.findUnique({ where: { nroSolicitud } }),
  ]);
  const visitas = ordenarVisitas(visitasSinOrden);

  const session = await getSession();
  if (session) {
    const permisos = await obtenerPermisosUsuario(session.userId);
    if (!puedeAccederSeccion(permisos, "SINCA_BASE")) redirect("/");
  }
  const esAdmin = session?.rol === "ADMIN";

  let d: SincaResolucionDetalleApi | null = null;
  let errorDetalle = false;
  const consulta = obtenerResolucionDetalleCacheado(nroSolicitud);
  const resultado = await Promise.race([
    consulta.then((valor) => ({ valor })).catch(() => ({ valor: undefined })),
    new Promise<null>((resolver) => setTimeout(() => resolver(null), 3500)),
  ]);
  if (resultado === null) {
    errorDetalle = true;
    after(() => consulta.catch(() => {}));
  } else if (resultado.valor === undefined) {
    errorDetalle = true;
  } else {
    d = resultado.valor;
  }

  const docs = d?.emision_documentos ?? [];
  const resDoc = docs.find((x) => x.documentos_cdmb?.tipodoc_dcc?.value === "R");
  const fechaResolucion = fecha(base.fechaResolucion) ?? fecha(resDoc?.fechaemision_edc) ?? fecha(resDoc?.fechavigencia_edc);

  const nit = (d?.interesado?.[0]?.nit ?? undefined) as SincaNit | undefined;
  const nombreInt =
    txt(nit?.razon_soc_nit) ||
    [nit?.primer_nom_nit, nit?.segundo_nom_nit, nit?.primer_ape_nit, nit?.segundo_ape_nit].filter(Boolean).join(" ") ||
    txt(nit?.nombre_nit) ||
    base.representanteLegal;
  const nitId = nit?.numero_nit ? `${nit.numero_nit}${nit.digito_nit != null ? `-${nit.digito_nit}` : ""}` : base.idRepresentante;
  const nitNumero = nit?.numero_nit != null && Number.isFinite(Number(nit.numero_nit)) ? Number(nit.numero_nit) : null;

  return (
    <div className="space-y-4">
      <Link href="/historico/solicitudes" className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Volver al listado
      </Link>

      <BandaTablero>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold text-stone-900">Resolución {base.numeroResolucion ?? "—"}</h2>
          <span className="rounded-sm bg-cdmb-50 px-2.5 py-0.5 text-xs font-medium text-cdmb-800">{base.estado ?? "—"}</span>
        </div>
        <p className="mt-1.5 text-sm text-stone-700">{base.proyecto || "Sin descripción del proyecto."}</p>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-6">
          <Campo k="N.º de solicitud" v={String(base.nroSolicitud)} />
          <Campo k="Fecha de resolución" v={fechaResolucion} />
          <Campo k="Expediente" v={base.expediente} />
          <Campo k="Tipo de trámite" v={base.tipoSolicitud} />
          <Campo k="Tipo (SINCA)" v={txt(d?.tipo_solicitud?.tipotramite_tps)} />
          <Campo k="Tiempo objetivo" v={d?.tipo_solicitud?.tiempo_dias_tps ? `${d.tipo_solicitud.tiempo_dias_tps} días` : null} />
          <Campo k="Última etapa (SINCA)" v={etapaSinca ? `${etapaSinca.etapa}${etapaSinca.fecha ? ` · desde ${fecha(etapaSinca.fecha)}` : ""}` : null} />
        </dl>
      </BandaTablero>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Tarjeta icon={ClipboardList} titulo="Datos de la solicitud">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            <Campo k="Origen" v={etq(d?.origen_sol) ?? base.origen} />
            <Campo k="N.º de origen (radicado)" v={txt(d?.nroorigen_sol)} />
            <Campo k="Año de origen" v={txt(d?.anoorigen_sol)} />
            <Campo k="Fecha de recibido" v={fecha(base.fechaRecibido) ?? fecha(d?.fecharecibido_sol)} />
            <Campo k="Fecha de registro" v={fecha(d?.feregistro_sol)} />
            <Campo k="Modalidad" v={etq(d?.indtiposol_sol) ?? base.indTipoSolicitud} />
            <Campo k="¿Requiere permiso?" v={etq(d?.requierepermiso_sol)} />
            <Campo k="Licencia única" v={etq(d?.licenciaunica_sol)} />
            <Campo k="N.º de título minero" v={txt(d?.nrotitulomin_tmi)} />
            <Campo k="Usuario que creó" v={txt(d?.usuariocrea_sol)} />
          </dl>
        </Tarjeta>

        <Tarjeta icon={MapPin} titulo="Ubicación y predio">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            <Campo k="Departamento" v={txt(d?.municipios?.departamentos?.nombre_dpt) ?? base.departamento} />
            <Campo k="Municipio" v={txt(d?.municipios?.nombre_mun) ?? base.municipio} />
            <Campo k="Centro poblado" v={etq(d?.tipocenpoblado_sol)} />
            <Campo k="Vereda" v={txt(d?.vereda)} />
            <Campo k="Barrio / sector" v={txt(d?.barrio) ?? txt(base.barrio)} />
            <Campo k="Dirección" v={txt(d?.direccion_sol)} />
            <Campo k="Clase de suelo" v={etq(d?.clasesuelo_sol)} />
            <Campo k="Uso del suelo" v={etq(d?.usosuelo_sol)} />
            <Campo k="Tipo de proyecto" v={etq(d?.tipoproyecto_sol)} />
            <Campo k="N.º de viviendas" v={txt(d?.nroviviendas_sol)} />
            <Campo k="N.º de predios" v={txt(d?.nropredios_sol)} />
            <Campo k="Área (m²)" v={txt(d?.area_sol)} />
          </dl>
          {base.lat != null && base.lon != null ? (
            <p className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-2 text-xs text-stone-600">
              <Crosshair className="h-3.5 w-3.5 flex-none text-cdmb-600" aria-hidden />
              Coordenadas geográficas: {aGms(base.lat, true)} · {aGms(base.lon, false)} ({base.lat.toFixed(6)}, {base.lon.toFixed(6)}) ·
              <Link href={`/visor-tramites?capa=sinca&punto=${base.nroSolicitud}`} className="text-cdmb-700 underline">
                ver en el visor de trámites
              </Link>
            </p>
          ) : (
            <p className="mt-3 flex items-center gap-1.5 border-t border-stone-100 pt-2 text-xs text-stone-400">
              <Crosshair className="h-3.5 w-3.5 flex-none" aria-hidden />
              SINCA 1.0 no registró coordenadas para este trámite.
            </p>
          )}
        </Tarjeta>
      </div>

      {visitas.length > 0 && (
        <Tarjeta
          icon={Footprints}
          titulo="Coordenadas de visita"
          extra={<span className="text-[11px] text-stone-400">SINCA · {visitas.length === 1 ? "1 visita" : `${visitas.length} visitas`} con coordenadas</span>}
        >
          <p className="mb-2 text-xs text-stone-500">Visita del {fecha(visitas[0].fechaVisita) ?? "(sin fecha)"}{visitas.length > 1 ? " (la más reciente)" : ""}</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-5">
            <VisitaCoordenadas v={visitas[0]} />
          </dl>
          {visitas.length > 1 && (
            <details className="mt-3 border-t border-stone-100 pt-2">
              <summary className="cursor-pointer text-xs font-medium text-stone-500">Visitas anteriores ({visitas.length - 1})</summary>
              <ul className="mt-2 space-y-2">
                {visitas.slice(1).map((v) => (
                  <li key={v.id} className="rounded-lg border border-stone-200 p-2.5">
                    <p className="mb-1.5 text-xs text-stone-500">Visita del {fecha(v.fechaVisita) ?? "(sin fecha)"}</p>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-5">
                      <VisitaCoordenadas v={v} />
                    </dl>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Tarjeta>
      )}

      <Tarjeta icon={FileText} titulo="Documentos de la resolución">
        {errorDetalle ? (
          <p className="text-sm text-stone-500">
            SINCA 1.0 no respondió a tiempo: se muestran los datos guardados en esta plataforma.
          </p>
        ) : docs.length === 0 ? (
          <p className="text-sm text-stone-500">Sin documentos registrados en SINCA 1.0.</p>
        ) : (
          <ul className="space-y-3">
            {docs.map((doc, i) => {
              const arch = archivoDe(doc.caminopdf_edc);
              return (
                <li key={i} className="rounded-lg border border-stone-200 p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-stone-800">{doc.documentos_cdmb?.nombre_dcc ?? doc.documentos_cdmb?.tipodoc_dcc?.label ?? "Documento"}</p>
                    <span className="text-xs text-stone-400">
                      {doc.documentos_cdmb?.tipodoc_dcc?.label ?? "—"}
                      {doc.nrodocumento_edc ? ` · N.º ${doc.nrodocumento_edc}` : ""}
                    </span>
                  </div>
                  {doc.referencia_edc && <p className="mt-1 text-sm text-stone-600">{doc.referencia_edc}</p>}
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
                    <Campo k="Emisión" v={fecha(doc.fechaemision_edc)} />
                    <Campo k="Vigencia" v={fecha(doc.fechavigencia_edc)} />
                    <Campo k="Notificación" v={fecha(doc.fechanotificacion_edc)} />
                    <Campo k="Folios" v={txt(doc.foliosdoc_edc)} />
                    <Campo k="Definitivo" v={etq(doc.inddefinitivo_edc)} />
                    <Campo k="Requiere notificación" v={etq(doc.documentos_cdmb?.requierenotif_dcc)} />
                    <Campo k="Es motivado" v={etq(doc.documentos_cdmb?.esmotivado_dcc)} />
                    <Campo k="Ubicación del PDF" v={etq(doc.tipoubicacionpdf_edc)} />
                  </dl>
                  {arch && (
                    <div className="mt-2.5">
                      <a
                        href={`/api/historico/documento/${base.nroSolicitud}/${i}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md border border-menu-500 bg-white px-3 py-1.5 text-xs font-medium text-cdmb-700 hover:bg-cdmb-50"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden />
                        Ver / descargar {arch.split(".").pop()?.toUpperCase()}
                      </a>
                      <span className="ml-2 text-xs text-stone-400">
                        {arch} — se obtiene del servidor documental de la CDMB; si no abre, ese servidor no está disponible desde aquí.
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Tarjeta>

      {nombreInt && (
        <Tarjeta icon={Building2} titulo="Interesado">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
            <Campo k="Nombre / razón social" v={nombreInt} />
            <Campo k="Identificación" v={nitId} href={nitNumero != null ? `/historico/nits/${nitNumero}` : undefined} />
            <Campo k="Tipo de ID" v={etq(nit?.tipo_nit)} />
            <Campo k="Tipo de persona" v={etq(nit?.natur_jurid_nit)} />
            <Campo k="Régimen" v={etq(nit?.regimen_nit)} />
            <Campo k="Clase" v={txt(nit?.clase_nit)} />
            <Campo k="Gran contribuyente" v={etq(nit?.gcontri_nit)} />
            <Campo k="Autorretenedor" v={etq(nit?.autoret_nit)} />
            <Campo k="Departamento" v={txt(nit?.municipios?.departamentos?.nombre_dpt)} />
            <Campo k="Municipio" v={txt(nit?.municipios?.nombre_mun)} />
            <Campo k="Dpto. domicilio" v={txt(nit?.municipios_dom?.departamentos?.nombre_dpt)} />
            <Campo k="Mun. domicilio" v={txt(nit?.municipios_dom?.nombre_mun)} />
            <Campo k="Dirección" v={txt(nit?.direcc_nit) ?? txt(d?.direccion_sol)} />
            <Campo k="Teléfono" v={txt(nit?.telef_nit) ?? txt(d?.telefono_sol)} />
            <Campo k="Celular" v={txt(nit?.celular_nit)} />
            <Campo k="Correo" v={txt(nit?.correo_nit) ?? base.correo} />
            <Campo k="Fecha de actualización" v={fecha(nit?.fechaact_nit)} />
            <Campo k="Usuario que actualizó" v={txt(nit?.usuarioact_nit)} />
          </dl>
        </Tarjeta>
      )}

      {(txt(d?.descripsitio_sol) || txt(d?.observacion_sol)) && (
        <Tarjeta icon={ScrollText} titulo="Descripción y observaciones">
          {txt(d?.descripsitio_sol) && (
            <p className="text-sm text-stone-700">
              <span className="text-[11px] uppercase tracking-wide text-stone-400">Descripción del sitio · </span>
              {d?.descripsitio_sol}
            </p>
          )}
          {txt(d?.observacion_sol) && (
            <p className="mt-2 text-sm text-stone-700">
              <span className="text-[11px] uppercase tracking-wide text-stone-400">Observación · </span>
              {d?.observacion_sol}
            </p>
          )}
        </Tarjeta>
      )}

      {esAdmin && d && (
        <details className="rounded-2xl border border-stone-200 bg-white shadow-soft p-3 text-sm">
          <summary className="cursor-pointer text-xs font-medium text-stone-500">Datos técnicos (solo administradores)</summary>
          <pre className="mt-2 max-h-96 overflow-auto rounded-md bg-stone-900 p-3 text-xs text-stone-100">{JSON.stringify(d, null, 2)}</pre>
        </details>
      )}
    </div>
  );
}
