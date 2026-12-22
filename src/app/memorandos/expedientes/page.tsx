import Link from "next/link";
import { redirect } from "next/navigation";
import { Archive, Download, FolderOpen } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { contextoMemorandos } from "@/lib/memorandos";
import {
  listarExpedientesMemorandos,
  opcionesFiltroExpedientesMemorandos,
  EXPEDIENTES_POR_PAGINA,
  type FiltrosExpedientesMemorandos,
} from "@/lib/memorandos-expedientes";
import { formatearFecha } from "@/lib/fecha";
import { hrefLista } from "@/lib/tableros";
import { CabeceraTablero } from "@/components/tablero";
import { EstadoVacio } from "@/components/sgdea/ui";
import { Paginador } from "@/components/Paginador";

const CAMPO = "rounded-lg border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

export default async function ExpedientesMemorandosPage({ searchParams }: { searchParams: Promise<FiltrosExpedientesMemorandos> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const ctx = await contextoMemorandos(session.userId, await obtenerPermisosUsuario(session.userId));
  if (!ctx.acceso) redirect("/");

  const sp = await searchParams;
  const [{ filas, total, totalMemorandos, page, totalPaginas }, opciones] = await Promise.all([
    listarExpedientesMemorandos(ctx, sp),
    opcionesFiltroExpedientesMemorandos(ctx),
  ]);
  const hayFiltros = Boolean(sp.q || sp.anio || sp.dependenciaId || sp.subserieId);

  return (
    <section className="space-y-4">
      <CabeceraTablero
        icon={Archive}
        titulo="Expedientes de memorandos"
        contador={total}
        descripcion={`Los memorandos entregados se archivan aquí, en su propio módulo, agrupados por oficina productora, subserie de la TRD y año. ${
          ctx.archivo ? "Usted ve los de todas las oficinas." : "Usted ve los memorandos en los que participa y, si dirige una oficina, los de ella."
        }`}
      />

      <form className="flex flex-wrap items-center gap-2" method="get">
        <input
          name="q"
          defaultValue={sp.q ?? ""}
          placeholder="Buscar por asunto, número, radicado, oficina o subserie…"
          className={`min-w-[220px] flex-1 ${CAMPO}`}
        />
        <select name="anio" defaultValue={sp.anio ?? ""} className={CAMPO} aria-label="Año">
          <option value="">Todos los años</option>
          {opciones.anios.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
        <select name="dependenciaId" defaultValue={sp.dependenciaId ?? ""} className={CAMPO} aria-label="Oficina productora">
          <option value="">Todas las oficinas</option>
          {opciones.dependencias.map((d) => (
            <option key={d.id} value={d.id}>{d.nombre}</option>
          ))}
        </select>
        <select name="subserieId" defaultValue={sp.subserieId ?? ""} className={CAMPO} aria-label="Subserie TRD">
          <option value="">Todas las subseries TRD</option>
          {opciones.subseries.map((s) => (
            <option key={s.id} value={s.id}>{s.serie.codigo}.{s.codigo} {s.nombre}</option>
          ))}
          {opciones.haySinTrd && <option value={opciones.SIN_TRD}>Sin clasificación TRD</option>}
        </select>
        <button type="submit" className="rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-50">
          Filtrar
        </button>
        {hayFiltros && (
          <Link href="/memorandos/expedientes" className="text-sm text-stone-500 hover:underline">
            Quitar filtros
          </Link>
        )}
      </form>

      {filas.length === 0 ? (
        <EstadoVacio icon={Archive}>{hayFiltros ? "Ningún expediente coincide con este filtro." : "Todavía no hay memorandos entregados para archivar."}</EstadoVacio>
      ) : (
        <>
          <p className="text-xs text-stone-500">
            {total} expediente{total === 1 ? "" : "s"} con {totalMemorandos} memorando{totalMemorandos === 1 ? "" : "s"}.
          </p>
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-soft">
            <table className="tabla-listado w-full text-sm">
              <thead className="bg-stone-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                <tr>
                  <th className="px-4 py-2">Expediente</th>
                  <th className="px-4 py-2">Oficina productora</th>
                  <th className="px-4 py-2">Subserie TRD</th>
                  <th className="px-4 py-2">Fechas extremas</th>
                  <th className="px-4 py-2 text-right">Memorandos</th>
                  <th className="px-4 py-2"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filas.map((e) => (
                  <tr key={e.clave} className="align-top">
                    <td className="px-4 py-2">
                      <Link href={`/memorandos/expedientes/${e.clave}`} className="font-medium text-cdmb-700 hover:underline">
                        {e.codigo}
                      </Link>
                      <div className="text-xs text-stone-400">Año {e.anio}</div>
                    </td>
                    <td className="px-4 py-2 text-stone-700">{e.dependencia?.nombre ?? <span className="text-stone-400">Sin oficina</span>}</td>
                    <td className="px-4 py-2 text-xs text-stone-600">
                      {e.subserie ? `${e.subserie.serie.codigo}.${e.subserie.codigo} ${e.subserie.nombre}` : <span className="text-stone-400">Sin clasificar</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-stone-600">
                      {formatearFecha(e.desde)} — {formatearFecha(e.hasta)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-stone-600">{e.memorandos}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      <div className="flex justify-end gap-1.5">
                        <Link
                          href={`/memorandos/expedientes/${e.clave}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
                        >
                          <FolderOpen className="h-3.5 w-3.5" aria-hidden />
                          Consultar
                        </Link>
                        <a
                          href={`/api/memorandos/expedientes/${e.clave}/zip`}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2 py-1 text-xs font-medium text-cdmb-700 hover:bg-cdmb-50"
                          title="Descargar los memorandos en PDF con sus anexos y un índice, en un ZIP"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden />
                          Descargar
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Paginador
        paginaActual={page}
        totalPaginas={totalPaginas}
        total={total}
        porPagina={EXPEDIENTES_POR_PAGINA}
        hrefPagina={(p) => hrefLista("/memorandos/expedientes", { ...sp, page: String(p) })}
      />
    </section>
  );
}
