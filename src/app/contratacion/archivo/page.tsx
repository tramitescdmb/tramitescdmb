import Link from "next/link";
import { redirect } from "next/navigation";
import { Archive, Download, FolderOpen } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederContratacion } from "@/lib/permisos";
import { listarArchivoContratos, aniosDeCierre, subseriesDelArchivo, type FiltrosArchivoContratos } from "@/lib/contratacion-archivo";
import { dependenciasDelFiltroGecon } from "@/lib/contratacion";
import { ETIQUETA_NIVEL_ACCESO, CLASE_NIVEL_ACCESO } from "@/lib/nivel-acceso";
import { formatearFecha } from "@/lib/fecha";
import { hrefLista } from "@/lib/tableros";
import { CabeceraTablero } from "@/components/tablero";
import { EstadoVacio } from "@/components/sgdea/ui";
import { Paginador } from "@/components/Paginador";

const CAMPO = "rounded-lg border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

export default async function ArchivoContratosPage({ searchParams }: { searchParams: Promise<FiltrosArchivoContratos> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederContratacion(permisos)) redirect("/");

  const sp = await searchParams;
  const [{ filas, total, page, totalPaginas, porPagina }, anios, { subseries, sinClasificar }, dependencias] = await Promise.all([
    listarArchivoContratos(sp, permisos),
    aniosDeCierre(permisos),
    subseriesDelArchivo(permisos),
    dependenciasDelFiltroGecon(permisos),
  ]);
  const hayFiltros = Boolean(sp.q || sp.dependenciaId || sp.anioCierre || sp.subserieId);

  return (
    <section className="space-y-4">
      <CabeceraTablero
        icon={Archive}
        titulo="Archivo de contratos"
        contador={total}
        descripcion="Expedientes contractuales cerrados. Se conservan en GECON para su consulta y la descarga de sus documentos."
      />

      <form className="flex flex-wrap items-center gap-2" method="get">
        <input
          name="q"
          defaultValue={sp.q ?? ""}
          placeholder="Buscar por número, código de proceso, N.º de contrato, objeto o contratista…"
          className={`min-w-[220px] flex-1 ${CAMPO}`}
        />
        <select name="anioCierre" defaultValue={sp.anioCierre ?? ""} className={CAMPO} aria-label="Año de cierre">
          <option value="">Todos los años de cierre</option>
          {anios.map((a) => (
            <option key={a} value={a}>Cerrados en {a}</option>
          ))}
        </select>
        <select name="subserieId" defaultValue={sp.subserieId ?? ""} className={CAMPO} aria-label="Subserie TRD">
          <option value="">Todas las subseries TRD</option>
          {subseries.map((s) => (
            <option key={s.id} value={s.id}>{s.serie.codigo}.{s.codigo} {s.nombre}</option>
          ))}
          {sinClasificar > 0 && <option value="sin">Sin clasificación TRD ({sinClasificar})</option>}
        </select>
        <select name="dependenciaId" defaultValue={sp.dependenciaId ?? ""} className={CAMPO} aria-label="Dependencia">
          <option value="">Todas las dependencias</option>
          {dependencias.map((d) => (
            <option key={d.id} value={d.id}>{d.nombre}</option>
          ))}
        </select>
        <button type="submit" className="rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-50">
          Filtrar
        </button>
        {hayFiltros && (
          <Link href="/contratacion/archivo" className="text-sm text-stone-500 hover:underline">
            Quitar filtros
          </Link>
        )}
      </form>

      {filas.length === 0 ? (
        <EstadoVacio icon={Archive}>{hayFiltros ? "Ningún contrato archivado coincide con este filtro." : "Todavía no hay contratos cerrados en el archivo."}</EstadoVacio>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-soft">
          <table className="tabla-listado w-full text-sm">
            <thead className="bg-stone-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-stone-400">
              <tr>
                <th className="px-4 py-2">Expediente</th>
                <th className="px-4 py-2">Contratista</th>
                <th className="px-4 py-2">Objeto</th>
                <th className="px-4 py-2">TRD</th>
                <th className="px-4 py-2">Cierre</th>
                <th className="px-4 py-2">Acceso</th>
                <th className="px-4 py-2 text-right">Documentos</th>
                <th className="px-4 py-2"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filas.map((e) => (
                <tr key={e.id} className="align-top">
                  <td className="px-4 py-2">
                    <Link href={`/contratacion/expedientes/${e.id}`} className="font-medium text-cdmb-700 hover:underline">
                      {e.numero}
                    </Link>
                    {e.numeroContrato && <div className="text-xs text-stone-500">Contrato {e.numeroContrato}</div>}
                    {e.codigoProceso && <div className="text-xs text-stone-400">{e.codigoProceso}</div>}
                  </td>
                  <td className="px-4 py-2 text-stone-700">
                    {e.contratista ? (
                      <>
                        {e.contratista.nombreORazonSocial}
                        <div className="text-xs text-stone-400">{e.contratista.identificacion}</div>
                      </>
                    ) : (
                      <span className="text-stone-400">—</span>
                    )}
                  </td>
                  <td className="max-w-md px-4 py-2 text-stone-600">
                    <span className="line-clamp-2" title={e.objeto}>{e.objeto}</span>
                    <div className="text-xs text-stone-400">{e.dependenciaSolicitante.nombre}</div>
                  </td>
                  <td className="px-4 py-2 text-xs text-stone-600">
                    {e.subserie ? `${e.subserie.serie.codigo}.${e.subserie.codigo} ${e.subserie.nombre}` : <span className="text-stone-400">Sin clasificar</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-stone-600">{formatearFecha(e.fechaCierre)}</td>
                  <td className="px-4 py-2">
                    <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${CLASE_NIVEL_ACCESO[e.nivelAcceso] ?? ""}`}>
                      {ETIQUETA_NIVEL_ACCESO[e.nivelAcceso] ?? e.nivelAcceso}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums text-stone-600">{e._count.documentos}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <div className="flex justify-end gap-1.5">
                      <Link
                        href={`/contratacion/expedientes/${e.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
                      >
                        <FolderOpen className="h-3.5 w-3.5" aria-hidden />
                        Consultar
                      </Link>
                      {e._count.documentos > 0 && (
                        <a
                          href={`/api/contratacion/expedientes/${e.id}/archivo-zip`}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2 py-1 text-xs font-medium text-cdmb-700 hover:bg-cdmb-50"
                          title="Descargar todos los documentos en un ZIP, por etapa, con índice"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden />
                          Descargar
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Paginador
        paginaActual={page}
        totalPaginas={totalPaginas}
        total={total}
        porPagina={porPagina}
        hrefPagina={(p) => hrefLista("/contratacion/archivo", { ...sp, page: String(p) })}
      />
    </section>
  );
}
