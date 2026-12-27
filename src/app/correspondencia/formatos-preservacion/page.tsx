import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Archive, Play, RotateCcw, CircleAlert, CircleCheck, Download } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { formatearFechaHora } from "@/lib/fecha";
import { formatoBytes } from "@/lib/almacenamiento-espacio";
import {
  configuracionPreservacion,
  contarPendientesPreservacion,
  FORMATOS,
  mimesConvertibles,
  NOMBRE_ESTADO,
  NOMBRE_ORIGEN,
  preservacionEnCurso,
  PROCESO_PRESERVACION,
  revisarHerramientasPreservacion,
  type EstadoCopia,
  type OrigenCopia,
} from "@/lib/preservacion-pdfa";

export const dynamic = "force-dynamic";

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const BOTON = "inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50";
const TONO_ESTADO: Record<EstadoCopia, string> = {
  CONVERTIDO: "bg-emerald-50 text-emerald-800",
  YA_PDFA: "bg-sky-50 text-sky-800",
  SIN_CONVERSION: "bg-stone-100 text-stone-700",
  ERROR: "bg-red-50 text-red-700",
};

function duracion(ms: number | null) {
  if (ms == null) return "—";
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toLocaleString("es-CO", { maximumFractionDigits: 1 })} s`;
}

export default async function FormatosPreservacionPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoSeccion("Formatos de preservación", session, await headers());
    redirect("/correspondencia");
  }
  const sp = await searchParams;
  const editable = permisos.esAdmin;

  const config = await configuracionPreservacion();
  const herramientas = await revisarHerramientasPreservacion();
  const mimes = mimesConvertibles({ imagenes: config.imagenes, ofimatica: config.ofimatica && herramientas.libreoffice.disponible });
  const [pendientes, porEstado, recientes, ejecuciones] = await Promise.all([
    contarPendientesPreservacion(mimes),
    db.copiaPreservacion.groupBy({ by: ["estado"], _count: { _all: true }, _sum: { tamanoBytes: true } }),
    db.copiaPreservacion.findMany({ orderBy: { procesadoEn: "desc" }, take: 30 }),
    db.ejecucionProceso.findMany({ where: { proceso: PROCESO_PRESERVACION }, orderBy: { inicio: "desc" }, take: 5 }),
  ]);
  const contar = (estado: EstadoCopia) => porEstado.find((f) => f.estado === estado)?._count._all ?? 0;
  const ocupado = porEstado.find((f) => f.estado === "CONVERTIDO")?._sum.tamanoBytes ?? 0;

  const idsRadicado = recientes.filter((r) => r.origen === "RADICADO").map((r) => r.documentoId);
  const idsExpediente = recientes.filter((r) => r.origen === "EXPEDIENTE").map((r) => r.documentoId);
  const [docsRadicado, docsExpediente] = await Promise.all([
    db.comunicacionDocumento.findMany({
      where: { id: { in: idsRadicado } },
      select: { id: true, nombre: true, comunicacionId: true, comunicacion: { select: { radicado: true } } },
    }),
    db.documentoArchivo.findMany({
      where: { id: { in: idsExpediente } },
      select: { id: true, nombre: true, expedienteDocumentalId: true, expediente: { select: { numero: true } } },
    }),
  ]);
  const ubicar = (origen: string, id: string): { nombre: string; numero: string; href: string } | null => {
    if (origen === "RADICADO") {
      const d = docsRadicado.find((x) => x.id === id);
      return d ? { nombre: d.nombre, numero: d.comunicacion?.radicado ?? "", href: `/correspondencia/${d.comunicacionId}` } : null;
    }
    const d = docsExpediente.find((x) => x.id === id);
    return d ? { nombre: d.nombre, numero: d.expediente?.numero ?? "", href: `/correspondencia/expedientes/${d.expedienteDocumentalId}` } : null;
  };

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={Archive}
        contador={pendientes}
        descripcion="Conversión de los documentos a un formato de preservación a largo plazo (PDF/A). De cada PDF, imagen o documento de ofimática se genera una copia PDF/A con su propia huella; el original no se modifica, de modo que conserva su huella y sus firmas. Los PDF que ya son PDF/A no se duplican. El proceso corre en el propio servidor: al cargar un documento y, para los pendientes, cada 10 minutos."
        accion={
          <form action="/api/sgdea/preservacion" method="post">
            <input type="hidden" name="accion" value="procesar" />
            <button
              disabled={!herramientas.listo || !config.activo}
              className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-1.5 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-4 w-4" aria-hidden /> Convertir ahora
            </button>
          </form>
        }
      >
        Formatos de preservación
      </TituloSeccion>

      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <div className="grid gap-3 md:grid-cols-2">
        <Panel>
          <div className="flex items-start justify-between gap-2">
            <Sub>Herramientas de conversión</Sub>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${herramientas.listo ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
              {herramientas.listo ? (config.activo ? "En servicio" : "Desactivado") : "No disponible"}
            </span>
          </div>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">PDF e imágenes</dt><dd className="text-stone-900">{herramientas.ghostscript.disponible ? `Ghostscript ${herramientas.ghostscript.version}` : "No disponible"}</dd></div>
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Perfil de color</dt><dd className="text-stone-900">{herramientas.perfilIcc ? "Disponible" : "No disponible"}</dd></div>
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Documentos de ofimática</dt><dd className="text-stone-900">{herramientas.libreoffice.disponible ? herramientas.libreoffice.version : "No disponible"}</dd></div>
          </dl>
          {herramientas.motivo && (
            <p className="mt-3 flex items-start gap-1.5 text-sm text-red-700">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>{herramientas.motivo} La instalación la realiza el área de tecnología según el manual de instalación del sistema.</span>
            </p>
          )}
          {herramientas.listo && !herramientas.libreoffice.disponible && config.ofimatica && (
            <p className="mt-3 flex items-start gap-1.5 text-sm text-amber-700">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>Sin el convertidor de ofimática, los documentos de Word y Excel quedan pendientes; los PDF y las imágenes se convierten con normalidad.</span>
            </p>
          )}
          {herramientas.listo && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-stone-500">
              <CircleCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden /> Formato {FORMATOS[config.formato].nombre}, hasta {config.maxMb} MB por documento.
              {preservacionEnCurso() ? " Hay una conversión en curso." : ""}
            </p>
          )}
        </Panel>

        <Panel>
          <Sub>Resultados</Sub>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-stone-500">Pendientes</dt><dd className="text-lg font-semibold tabular-nums text-stone-900">{pendientes.toLocaleString("es-CO")}</dd></div>
            <div><dt className="text-xs text-stone-500">Copias generadas</dt><dd className="text-lg font-semibold tabular-nums text-stone-900">{contar("CONVERTIDO").toLocaleString("es-CO")}</dd></div>
            <div><dt className="text-xs text-stone-500">Ya eran PDF/A</dt><dd className="text-lg font-semibold tabular-nums text-stone-900">{contar("YA_PDFA").toLocaleString("es-CO")}</dd></div>
            <div><dt className="text-xs text-stone-500">Con error</dt><dd className="text-lg font-semibold tabular-nums text-stone-900">{contar("ERROR").toLocaleString("es-CO")}</dd></div>
          </dl>
          <p className="mt-2 text-xs text-stone-500">
            Las copias ocupan {formatoBytes(ocupado)}. {contar("SIN_CONVERSION").toLocaleString("es-CO")} documento(s) quedaron sin conversión (tamaño o tipo no admitido). Un documento con error se reintenta hasta tres veces.
          </p>
          {editable && (
            <div className="mt-3 flex flex-wrap gap-2">
              <form action="/api/sgdea/preservacion" method="post">
                <input type="hidden" name="accion" value="reintentar" />
                <button className={BOTON}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reintentar los que tienen error</button>
              </form>
              <form action="/api/sgdea/preservacion" method="post">
                <input type="hidden" name="accion" value="reintentar" />
                <input type="hidden" name="incluirSinConversion" value="1" />
                <button className={BOTON}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reintentar también los sin conversión</button>
              </form>
            </div>
          )}
        </Panel>
      </div>

      {editable && (
        <Panel>
          <Sub>Configuración</Sub>
          <form action="/api/sgdea/preservacion" method="post" className="mt-3 grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="accion" value="configurar" />
            <Field label="Formato de preservación" help="PDF/A-2b es el formato recomendado; PDF/A-1b es más restrictivo.">
              <select name="formato" defaultValue={config.formato} className={CAMPO}>
                {Object.entries(FORMATOS).map(([clave, f]) => (
                  <option key={clave} value={clave}>{f.nombre}</option>
                ))}
              </select>
            </Field>
            <Field label="Tamaño máximo por documento (MB)" help="Los documentos más grandes no se convierten.">
              <input name="maxMb" type="number" min={1} max={200} defaultValue={config.maxMb} className={CAMPO} />
            </Field>
            <div className="space-y-1.5 text-sm text-stone-700 sm:pt-6">
              <label className="flex items-center gap-2"><input type="checkbox" name="activo" defaultChecked={config.activo} className="h-4 w-4" /> Conversión activa</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="imagenes" defaultChecked={config.imagenes} className="h-4 w-4" /> Convertir imágenes (JPEG, PNG)</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="ofimatica" defaultChecked={config.ofimatica} className="h-4 w-4" /> Convertir Word y Excel</label>
            </div>
            <div className="sm:col-span-3">
              <button className="rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Guardar</button>
            </div>
          </form>
        </Panel>
      )}

      <Panel>
        <Sub>Últimos documentos procesados</Sub>
        {recientes.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">Aún no se ha procesado ningún documento.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-stone-500">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Fecha</th>
                  <th className="px-2 py-1.5 font-medium">Origen</th>
                  <th className="px-2 py-1.5 font-medium">Documento</th>
                  <th className="px-2 py-1.5 font-medium">Resultado</th>
                  <th className="px-2 py-1.5 font-medium">Huella de la copia (SHA-256)</th>
                  <th className="px-2 py-1.5 text-right font-medium">Tamaño</th>
                  <th className="px-2 py-1.5 text-right font-medium">Tiempo</th>
                  <th className="px-2 py-1.5 font-medium"><span className="sr-only">Copia</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {recientes.map((r) => {
                  const u = ubicar(r.origen, r.documentoId);
                  const estado = r.estado as EstadoCopia;
                  return (
                    <tr key={r.id} className="align-top">
                      <td className="whitespace-nowrap px-2 py-1.5 text-xs text-stone-500">{formatearFechaHora(r.procesadoEn)}</td>
                      <td className="px-2 py-1.5 text-xs">
                        {NOMBRE_ORIGEN[r.origen as OrigenCopia] ?? r.origen}
                        {u && (
                          <Link prefetch={false} href={u.href} className="block font-mono text-cdmb-700 hover:underline">{u.numero}</Link>
                        )}
                      </td>
                      <td className="max-w-xs truncate px-2 py-1.5" title={u?.nombre}>
                        {u?.nombre ?? "Documento retirado"}
                        {r.formatoOrigen && <span className="ml-1 text-xs text-stone-500">({r.formatoOrigen})</span>}
                      </td>
                      <td className="px-2 py-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONO_ESTADO[estado] ?? ""}`}>
                          {NOMBRE_ESTADO[estado] ?? r.estado}
                          {r.formato ? ` · ${r.formato}` : ""}
                        </span>
                        {r.motivo && <p className="mt-1 text-xs text-stone-500">{r.motivo}</p>}
                      </td>
                      <td className="px-2 py-1.5 font-mono text-[11px] text-stone-600" title={r.hashSha256 ?? undefined}>{r.hashSha256 ? `${r.hashSha256.slice(0, 16)}…` : "—"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{r.tamanoBytes != null ? formatoBytes(r.tamanoBytes) : "—"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{duracion(r.duracionMs)}</td>
                      <td className="px-2 py-1.5">
                        {r.storagePath && (
                          <a href={`/api/sgdea/preservacion?copia=${r.id}`} className={BOTON}>
                            <Download className="h-3.5 w-3.5" aria-hidden /> Descargar
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {ejecuciones.length > 0 && (
        <Panel>
          <Sub>Últimas ejecuciones</Sub>
          <ul className="mt-2 space-y-1 text-sm">
            {ejecuciones.map((e) => (
              <li key={e.id} className="flex gap-2">
                <span className="w-36 shrink-0 text-xs text-stone-500">{formatearFechaHora(e.inicio)}</span>
                <span className="w-20 shrink-0 text-xs text-stone-500">{e.origen === "manual" ? "Manual" : "Automática"}</span>
                <span className={e.ok === false ? "text-red-700" : "text-stone-800"}>{e.resumen}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
