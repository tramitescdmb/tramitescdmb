import Link from "next/link";
import { redirect } from "next/navigation";
import { Search, FolderOpen, FolderCheck, Plus, FileText, Files, Handshake, LayoutGrid, Table2 } from "lucide-react";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia } from "@/lib/permisos";
import { listarExpedientesDocumentales, type FiltrosExpedienteDocumental } from "@/lib/expedientes-documentales";
import { listarDependenciasActivas } from "@/lib/dependencias";
import { ETIQUETA_NIVEL_ACCESO, CLASE_NIVEL_ACCESO } from "@/lib/nivel-acceso";
import { Paginador } from "@/components/Paginador";
import { SelectorVista } from "@/components/SelectorVista";
import { ResumenResultados } from "@/components/ResumenResultados";
import { CabeceraLista } from "@/components/sgdea/CabeceraLista";
import { DescargarCsvBoton } from "@/components/DescargarCsvBoton";
import { BotonImprimir } from "@/components/BotonImprimir";
import { CarpetaExpediente, CajonDependencia } from "@/components/sgdea/CarpetaExpediente";
import { formatearFecha as fecha, formatearFechaHora } from "@/lib/fecha";
import { ETIQUETA_ORIGEN_EXPEDIENTE, ETIQUETA_CORTA_ORIGEN, CLASE_ORIGEN_EXPEDIENTE, ORIGENES_ARCHIVO, SIN_GECON } from "@/lib/archivo-central";
import type { OrigenExpedienteDocumental } from "@/generated/prisma/client";
import { CabeceraTablero, Indicador } from "@/components/tablero";
const ORIGENES: readonly OrigenExpedienteDocumental[] = ORIGENES_ARCHIVO;
const ETIQUETA_ESTADO: Record<string, string> = { ABIERTO: "Abiertos", CERRADO: "Cerrados" };

export default async function ExpedientesPage({ searchParams }: { searchParams: Promise<FiltrosExpedienteDocumental & { error?: string; modo?: string; panel?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/correspondencia");

  const sp = await searchParams;
  const [{ filas: expedientes, total, page, totalPaginas, porPagina, vista }, dependencias, serieFiltro, resumen, prestamosActivos, documentosSgdea, documentosModulos] =
    await Promise.all([
      listarExpedientesDocumentales(sp, permisos),
      listarDependenciasActivas(),
      sp.serieId ? db.serieDocumental.findUnique({ where: { id: sp.serieId }, select: { codigo: true, nombre: true } }) : null,
      db.expedienteDocumental.groupBy({ by: ["estado"], where: SIN_GECON, _count: { _all: true } }),
      db.prestamoExpediente.count({ where: { fechaDevolucionReal: null } }),
      db.documentoArchivo.count({ where: { retiradoEn: null } }),
      db.expedienteDocumental.aggregate({ where: { origen: "TRAMITES" }, _sum: { origenDocumentos: true } }),
    ]);
  const documentosTotal = documentosSgdea + (documentosModulos._sum.origenDocumentos ?? 0);
  const abiertos = resumen.find((r) => r.estado === "ABIERTO")?._count._all ?? 0;
  const cerrados = resumen.find((r) => r.estado === "CERRADO")?._count._all ?? 0;

  const origenFiltro = ORIGENES.find((o) => o === sp.origen);
  const hayFiltros = Boolean(sp.q || sp.estado || sp.dependenciaId || sp.serieId || origenFiltro || sp.prestamo === "activo");
  const CAMPOS_FILTRO = ["q", "estado", "dependenciaId", "serieId", "origen", "prestamo", "modo", "panel"] as const;
  const modo = sp.modo === "tabla" ? "tabla" : "carpetas";

  const porDependencia = new Map<string, typeof expedientes>();
  for (const e of expedientes) {
    const k = e.dependencia.nombre;
    if (!porDependencia.has(k)) porDependencia.set(k, []);
    porDependencia.get(k)!.push(e);
  }
  const hrefModo = (m: "carpetas" | "tabla") => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if ((CAMPOS_FILTRO as readonly string[]).includes(k) && v && k !== "modo") params.set(k, String(v));
    if (sp.vista) params.set("vista", sp.vista);
    if (m === "tabla") params.set("modo", "tabla");
    const s = params.toString();
    return s ? `/correspondencia/expedientes?${s}` : "/correspondencia/expedientes";
  };
  const clausulas: string[] = [];
  if (sp.estado) clausulas.push(`${ETIQUETA_ESTADO[sp.estado] ?? sp.estado}`);
  if (sp.dependenciaId) {
    const dep = dependencias.find((d) => d.id === sp.dependenciaId);
    if (dep) clausulas.push(`de ${dep.nombre}`);
  }
  if (serieFiltro) clausulas.push(`de la serie "${serieFiltro.codigo} — ${serieFiltro.nombre}"`);
  if (origenFiltro) clausulas.push(`con origen ${ETIQUETA_ORIGEN_EXPEDIENTE[origenFiltro]}`);
  if (sp.prestamo === "activo") clausulas.push("con préstamo activo");
  if (sp.q) clausulas.push(`que coinciden con "${sp.q}"`);
  const detalleFiltro = clausulas.join(" ");

  // Abierto desde un indicador del Panel de control: solo la lista, sin los indicadores de esta pantalla.
  const modoLista = sp.panel === "1";
  const tituloLista =
    sp.prestamo === "activo" ? "Expedientes en préstamo" : sp.estado === "ABIERTO" ? "Expedientes abiertos" : sp.estado === "CERRADO" ? "Expedientes cerrados" : "Expedientes";

  const hrefPagina = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if ((CAMPOS_FILTRO as readonly string[]).includes(k) && v) params.set(k, String(v));
    if (sp.vista) params.set("vista", sp.vista);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return s ? `/correspondencia/expedientes?${s}` : "/correspondencia/expedientes";
  };
  const hrefFuid = () => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if ((CAMPOS_FILTRO as readonly string[]).includes(k) && v) params.set(k, String(v));
    const s = params.toString();
    return s ? `/api/correspondencia/expedientes/exportar-fuid?${s}` : "/api/correspondencia/expedientes/exportar-fuid";
  };

  return (
    <div className="space-y-4">
      <div className="hidden print:block">
        <h1 className="text-lg font-semibold text-stone-900">Expedientes documentales</h1>
        <p className="text-xs text-stone-500">Impreso el {formatearFechaHora(new Date())}</p>
      </div>

      {modoLista ? (
        <div className="print:hidden">
          <CabeceraLista
            titulo={tituloLista}
            total={total}
            detalle={detalleFiltro && !sp.estado && sp.prestamo !== "activo" ? `Expedientes ${detalleFiltro}.` : undefined}
            verTodoHref="/correspondencia/expedientes"
            verTodoTexto="Ver todos los expedientes"
          />
        </div>
      ) : (
      <div className="print:hidden">
        <CabeceraTablero
          icon={FolderOpen}
          titulo="Expedientes documentales"
          descripcion="Carpeta digital de un asunto o procedimiento (Art. 4.3.2 Acuerdo 001/2024 AGN). La búsqueda también encuentra un expediente por el nombre de un archivo."
        >
          <Indicador icon={FolderOpen} valor={abiertos} etiqueta="Abiertos" tono="cdmb" />
          <Indicador icon={FolderCheck} valor={cerrados} etiqueta="Cerrados" tono="verde" />
          <Indicador icon={Files} valor={documentosTotal} etiqueta="Documentos" tono="neutro" />
          <Indicador icon={Handshake} valor={prestamosActivos} etiqueta="Préstamos activos" tono={prestamosActivos > 0 ? "ambar" : "neutro"} />
        </CabeceraTablero>
      </div>
      )}

      {sp.error && <div className="print:hidden rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <form method="get" className="print:hidden flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 bg-white shadow-soft p-2.5">
        <span className="flex min-w-[200px] flex-1 items-center gap-1.5 rounded-md border border-stone-200 px-2.5 py-1.5 focus-within:border-vivo-500 focus-within:ring-1 focus-within:ring-vivo-500">
          <Search className="h-3.5 w-3.5 flex-none text-stone-400" aria-hidden />
          <input
            type="text"
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="Número, asunto, dependencia o archivo"
            className="w-full text-sm outline-none"
          />
        </span>
        <select name="estado" defaultValue={sp.estado ?? ""} className="flex-none rounded-md border border-stone-200 bg-white px-2 py-1.5 text-sm">
          <option value="">Todos los estados</option>
          <option value="ABIERTO">Abiertos</option>
          <option value="CERRADO">Cerrados</option>
        </select>
        <select name="dependenciaId" defaultValue={sp.dependenciaId ?? ""} className="flex-none rounded-md border border-stone-200 bg-white px-2 py-1.5 text-sm">
          <option value="">Todas las dependencias</option>
          {dependencias.map((d) => (
            <option key={d.id} value={d.id}>{d.nombre}</option>
          ))}
        </select>
        <select name="origen" defaultValue={origenFiltro ?? ""} className="flex-none rounded-md border border-stone-200 bg-white px-2 py-1.5 text-sm">
          <option value="">Todos los orígenes</option>
          {ORIGENES.map((o) => (
            <option key={o} value={o}>{ETIQUETA_ORIGEN_EXPEDIENTE[o]}</option>
          ))}
        </select>
        {sp.prestamo === "activo" && <input type="hidden" name="prestamo" value="activo" />}
        {modoLista && <input type="hidden" name="panel" value="1" />}
        <button type="submit" className="flex-none rounded-md bg-acento-200 px-3 py-1.5 text-sm font-medium text-acento-950 hover:bg-acento-300">Filtrar</button>
        {hayFiltros && (
          <Link prefetch={false} href="/correspondencia/expedientes" className="flex-none rounded-md border border-stone-200 px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-50">Limpiar</Link>
        )}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {modoLista ? <span /> : <ResumenResultados total={total} detalle={detalleFiltro} />}
        <div className="flex flex-wrap items-center gap-1.5 print:hidden">
          <div className="mr-1 inline-flex overflow-hidden rounded-md border border-stone-200">
            <Link prefetch={false}
              href={hrefModo("carpetas")}
              aria-current={modo === "carpetas" ? "true" : undefined}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium ${modo === "carpetas" ? "bg-menu-500 text-stone-900" : "bg-white text-stone-600 hover:bg-stone-50"}`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden />
              Carpetas
            </Link>
            <Link prefetch={false}
              href={hrefModo("tabla")}
              aria-current={modo === "tabla" ? "true" : undefined}
              className={`flex items-center gap-1 border-l border-stone-200 px-2.5 py-1.5 text-xs font-medium ${modo === "tabla" ? "bg-menu-500 text-stone-900" : "bg-white text-stone-600 hover:bg-stone-50"}`}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden />
              Tabla
            </Link>
          </div>
          <BotonImprimir variante="secundario" />
          <DescargarCsvBoton href={hrefFuid()} label="FUID (CSV)" />
          <Link prefetch={false}
            href="/correspondencia/expedientes/nuevo"
            className="inline-flex flex-none items-center gap-1.5 rounded-md bg-acento-200 px-3 py-1.5 text-sm font-medium text-acento-950 hover:bg-acento-300"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Nuevo expediente
          </Link>
        </div>
      </div>

      {modo === "carpetas" && expedientes.length > 0 && (
        <div className="space-y-3 print:hidden">
          {[...porDependencia.entries()].map(([nombre, lista], i) => (
            <CajonDependencia key={nombre} nombre={nombre} total={lista.length} abierto={porDependencia.size <= 3 || i === 0}>
              {lista.map((e) => (
                <CarpetaExpediente
                  key={e.id}
                  c={{
                    id: e.id,
                    numero: e.numero,
                    asunto: e.asunto,
                    dependencia: e.dependencia.nombre,
                    serie: e.serie ? `${e.serie.codigo} — ${e.serie.nombre}` : null,
                    estado: e.estado,
                    nivelAcceso: e.nivelAcceso,
                    documentos: e.origen === "SGDEA" ? e._count.documentos : e.origenDocumentos,
                    comunicaciones: e._count.comunicaciones,
                    folios: null,
                    coincidencias: e.documentos.map((d) => d.nombre),
                    origen: e.origen,
                  }}
                />
              ))}
            </CajonDependencia>
          ))}
        </div>
      )}

      <div
        className={`overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-soft print:overflow-visible print:rounded-none print:border-none ${
          modo === "carpetas" && expedientes.length > 0 ? "hidden print:block" : ""
        }`}
      >
        {expedientes.length === 0 ? (
          <p className="p-10 text-center text-sm text-stone-400">
            {hayFiltros ? "No hay expedientes que coincidan." : "No hay expedientes todavía."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla-listado w-full text-sm">
              <thead className="bg-stone-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                <tr>
                  <th className="px-4 py-2">Número</th>
                  <th className="px-4 py-2">Asunto</th>
                  <th className="px-4 py-2">Dependencia</th>
                  <th className="px-4 py-2">Clasificación</th>
                  <th className="px-4 py-2 text-right">Documentos</th>
                  <th className="px-4 py-2">Estado</th>
                  <th className="px-4 py-2">Apertura</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {expedientes.map((e) => (
                  <tr key={e.id} className="hover:bg-stone-50">
                    <td className="px-4 py-2">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Link prefetch={false} href={`/correspondencia/expedientes/${e.id}`} className="font-mono text-xs font-medium text-cdmb-700 hover:underline">
                          {e.numero}
                        </Link>
                        {e.origen !== "SGDEA" && (
                          <span title={ETIQUETA_ORIGEN_EXPEDIENTE[e.origen]} className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${CLASE_ORIGEN_EXPEDIENTE[e.origen]}`}>
                            {ETIQUETA_CORTA_ORIGEN[e.origen]}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="max-w-xs px-4 py-2 text-stone-700">
                      <p className="truncate" title={e.asunto}>{e.asunto}</p>
                      {e.documentos.length > 0 && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-cdmb-600" title={e.documentos.map((d) => d.nombre).join(", ")}>
                          <FileText className="h-3 w-3 flex-none" aria-hidden />
                          Coincide: {e.documentos.map((d) => d.nombre).join(", ")}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-2 text-stone-600">{e.dependencia.nombre}</td>
                    <td className="px-4 py-2 text-xs text-stone-500">{e.serie ? `${e.serie.codigo} — ${e.serie.nombre}` : "Sin clasificar"}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-stone-500">{e.origen === "SGDEA" ? e._count.documentos : e.origenDocumentos}</td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-medium ${
                            e.estado === "ABIERTO" ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {e.estado === "ABIERTO" ? <FolderOpen className="h-3 w-3" aria-hidden /> : <FolderCheck className="h-3 w-3" aria-hidden />}
                          {e.estado === "ABIERTO" ? "Abierto" : "Cerrado"}
                        </span>
                        {e.nivelAcceso !== "PUBLICA" && (
                          <span className={`rounded-sm px-2 py-0.5 text-xs font-medium ${CLASE_NIVEL_ACCESO[e.nivelAcceso]}`}>
                            {ETIQUETA_NIVEL_ACCESO[e.nivelAcceso]}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-xs text-stone-400">{fecha(e.fechaApertura)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {expedientes.length > 0 && (
        <div className="rounded-2xl border border-stone-200 bg-white shadow-soft print:hidden">
          <SelectorVista vistaActual={vista} />
          <Paginador paginaActual={page} totalPaginas={totalPaginas} total={total} porPagina={porPagina} hrefPagina={hrefPagina} />
        </div>
      )}
    </div>
  );
}
