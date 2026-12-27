import Link from "next/link";
import { filtroNivelAccesoComunicacion } from "@/lib/correspondencia-acceso";
import { redirect } from "next/navigation";
import { Search, PlusCircle, Send, FileEdit, ChevronDown, Inbox, Layers, MessageSquareText } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeRadicar, puedeFirmar, puedeDespachar } from "@/lib/permisos";
import { db } from "@/lib/db";
import { MosaicosFiltro } from "@/components/MosaicosFiltro";
import { construirWhereCorrespondenciaRapido, getCorrespondenciaListado, getCorrespondenciaOpcionesFiltro, contarComunicacionesVencidas, contarOficiosSinDespachar, ETIQUETA_ORDEN, ESTADO_TODAS, type FiltrosCorrespondencia } from "@/lib/correspondencia-data";
import { comunicacionesFirmablesPor } from "@/lib/correspondencia";
import { respuestasListasParaRadicar } from "@/lib/correspondencia-respuesta";
import { resolverPeriodo, type FiltrosPeriodo } from "@/lib/periodo-dashboard";
import { estadoVencimiento, ETIQUETA_TIPO_PQRSD } from "@/lib/pqrsd";
import { ETIQUETA_MEDIO } from "@/lib/sgdea-indicadores";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { Paginador } from "@/components/Paginador";
import { BotonFirmarLote } from "@/components/BotonFirmarLote";
import { DescargarCsvBoton } from "@/components/DescargarCsvBoton";
import { BotonImprimir } from "@/components/BotonImprimir";
import { SelectorVista } from "@/components/SelectorVista";
import { SelectorSerieBusqueda } from "@/components/SelectorSerieBusqueda";
import { ResumenResultados } from "@/components/ResumenResultados";
import { TablaCorrespondencia } from "@/components/tablas/TablaCorrespondencia";
import { formatearFecha as fecha, formatearFechaHora } from "@/lib/fecha";
import { CabeceraTablero } from "@/components/tablero";
import { CabeceraLista } from "@/components/sgdea/CabeceraLista";

const ETIQUETA_ESTADO: Record<string, string> = {
  RADICADA: "Radicada",
  EN_REPARTO: "En reparto",
  ASIGNADA: "Asignada",
  EN_TRAMITE: "En trámite",
  INFORMACION_ADICIONAL_REQUERIDA: "Info. requerida",
  RESPONDIDA: "Respondida",
  ARCHIVADA: "Archivada",
  ANULADA: "Anulada",
  TRASLADADA_TRAMITE: "Trasladada a trámite",
  abiertas: "En gestión",
};
const COLOR_ESTADO: Record<string, string> = {
  RADICADA: "#8a9bbd",
  EN_REPARTO: "#7c5cc4",
  ASIGNADA: "#5fc2b4",
  EN_TRAMITE: "#d08a26",
  INFORMACION_ADICIONAL_REQUERIDA: "#c2410c",
  RESPONDIDA: "rgb(var(--marca-300))",
  ARCHIVADA: "#9aa2b0",
  TRASLADADA_TRAMITE: "#9cc3a5",
  ANULADA: "#c4c8cf",
};
const ETIQUETA_TIPO: Record<string, string> = { RECIBIDA: "Recibida", ENVIADA: "Enviada", INTERNA: "Memorando", EXTERNA: "Recibida o enviada" };

function Semaforo({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 flex-none rounded-full ${color}`} aria-hidden />
      {children}
    </span>
  );
}

export default async function CorrespondenciaBandejaPage({
  searchParams,
}: {
  searchParams: Promise<FiltrosCorrespondencia & FiltrosPeriodo & { ok?: string; error?: string; panel?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");
  const puedeRadicarUsuario = puedeRadicar(permisos);
  const puedeFirmarUsuario = puedeFirmar(permisos);
  const puedeDespacharUsuario = puedeDespachar(permisos);

  const sp = await searchParams;
  const filtros = { ...sp, usuarioId: sp.asignadas === "mi" ? session.userId : undefined };
  const { rango, etiqueta: etiquetaPeriodo } = resolverPeriodo(sp);
  const acceso = filtroNivelAccesoComunicacion(permisos, session.userId);
  const [{ filas, total, page, totalPaginas, porPagina, vista, orden }, opciones, vencidas, sinDespachar, calendario, firmables, listasParaRadicar, porEstado] = await Promise.all([
    getCorrespondenciaListado(filtros, rango, acceso),
    getCorrespondenciaOpcionesFiltro(sp.serieId || undefined),
    contarComunicacionesVencidas(),
    puedeDespacharUsuario ? contarOficiosSinDespachar() : Promise.resolve(0),
    getCalendarioLaboral(),
    puedeFirmarUsuario ? comunicacionesFirmablesPor(session.userId) : Promise.resolve([]),
    puedeRadicarUsuario ? respuestasListasParaRadicar() : Promise.resolve([]),
    construirWhereCorrespondenciaRapido({ ...filtros, estado: ESTADO_TODAS }, rango, acceso).then((where) => db.comunicacion.groupBy({ by: ["estado"], where, _count: { _all: true } })),
  ]);
  const hrefEstado = (estado?: string) => {
    const params = new URLSearchParams(Object.entries({ ...sp, estado: undefined, page: undefined }).filter((par): par is [string, string] => typeof par[1] === "string" && par[1] !== ""));
    if (estado) params.set("estado", estado);
    return `?${params.toString()}`;
  };

  const hayFiltros = Boolean(sp.q || sp.tipo || sp.asignadas || sp.pendiente || sp.estado || sp.dependencia || sp.serieId || sp.vencimiento || sp.despacho || sp.pqrsd || sp.tipoPqrsd || sp.medio || rango);
  const CAMPOS_FILTRO = ["q", "tipo", "estado", "dependencia", "serieId", "vencimiento", "despacho", "pqrsd", "tipoPqrsd", "medio", "asignadas", "pendiente", "orden", "desde", "hasta"] as const;

  const clausulas: string[] = [];
  if (sp.asignadas === "mi") clausulas.push("asignadas a usted");
  if (sp.pendiente === "responder") clausulas.push("pendientes de respuesta");
  if (sp.tipo) clausulas.push(`de tipo "${ETIQUETA_TIPO[sp.tipo] ?? sp.tipo}"`);
  if (sp.estado) clausulas.push(`en estado "${ETIQUETA_ESTADO[sp.estado] ?? sp.estado}"`);
  if (sp.dependencia) {
    const dep = opciones.dependencias.find((d) => d.id === sp.dependencia);
    if (dep) clausulas.push(`relacionadas con ${dep.nombre}`);
  }
  if (sp.serieId) {
    const serie = opciones.serieSeleccionada;
    if (serie) clausulas.push(`clasificadas en "${serie.codigo} — ${serie.nombre}"`);
  }
  if (sp.pqrsd === "si") clausulas.push("clasificadas como PQRSD");
  if (sp.despacho === "sin_despachar") clausulas.push("sin despachar");
  if (sp.despacho === "despachadas") clausulas.push("ya despachadas");
  if (rango) clausulas.push(`radicadas entre ${etiquetaPeriodo}`);
  if (sp.q) clausulas.push(`que coinciden con "${sp.q}"`);
  if (sp.pqrsd === "no") clausulas.push("que no son PQRSD");
  if (sp.vencimiento === "vencidas") clausulas.push("con el término de ley vencido");
  if (sp.vencimiento === "por_vencer") clausulas.push("que vencen en 3 días o menos");
  if (sp.vencimiento === "a_tiempo") clausulas.push("en gestión y a tiempo");
  if (sp.vencimiento === "sin_termino") clausulas.push("en gestión sin término de ley");
  if (sp.tipoPqrsd) clausulas.push(`de tipo PQRSD "${ETIQUETA_TIPO_PQRSD[sp.tipoPqrsd as keyof typeof ETIQUETA_TIPO_PQRSD] ?? sp.tipoPqrsd}"`);
  if (sp.medio) clausulas.push(`llegadas por "${sp.medio === "sin_medio" ? "sin canal registrado" : (ETIQUETA_MEDIO[sp.medio as keyof typeof ETIQUETA_MEDIO] ?? sp.medio)}"`);
  const detalleFiltro = clausulas.join(" ");

  // Abierta desde un indicador del Panel de control: solo la lista, sin el tablero de la bandeja.
  const modoLista = sp.panel === "1";
  const nombrePqrsd = sp.tipoPqrsd ? ETIQUETA_TIPO_PQRSD[sp.tipoPqrsd as keyof typeof ETIQUETA_TIPO_PQRSD] ?? sp.tipoPqrsd : null;
  const tituloLista = (() => {
    const mi = sp.asignadas === "mi";
    if (sp.pendiente === "responder") return "Por responder";
    if (sp.vencimiento === "vencidas") return mi ? "Vencidas" : "Vencidas en la entidad";
    if (sp.vencimiento === "por_vencer") return mi ? "Por vencer (3 días)" : "Vencen en 3 días o menos";
    if (sp.vencimiento === "a_tiempo") return "En gestión a tiempo";
    if (sp.vencimiento === "sin_termino") return "En gestión sin término de ley";
    if (mi) return "Asignados";
    if (sp.despacho === "sin_despachar") return "Oficios sin despachar";
    if (sp.estado) return ETIQUETA_ESTADO[sp.estado] ?? sp.estado;
    if (sp.pqrsd === "si") return nombrePqrsd ? `PQRSD — ${nombrePqrsd}` : "PQRSD";
    if (sp.tipo === "RECIBIDA") return "Recibidas";
    if (sp.tipo === "ENVIADA") return "Enviadas";
    if (sp.dependencia) return "Radicados de la dependencia";
    return "Radicados totales";
  })();

  const hrefPagina = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if ((CAMPOS_FILTRO as readonly string[]).includes(k) && v) params.set(k, String(v));
    if (sp.vista) params.set("vista", sp.vista);
    if (modoLista) params.set("panel", "1");
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return s ? `/correspondencia?${s}` : "/correspondencia";
  };
  const hrefDescarga = () => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if ((CAMPOS_FILTRO as readonly string[]).includes(k) && v) params.set(k, String(v));
    params.set("limite", vista);
    return `/api/correspondencia/exportar?${params.toString()}`;
  };

  return (
    <div className="space-y-4">
      {sp.ok && <div className="print:hidden rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="print:hidden rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      {modoLista && (
        <div className="print:hidden">
          <CabeceraLista
            titulo={tituloLista}
            total={total}
            detalle={detalleFiltro ? `Comunicaciones ${detalleFiltro}.` : undefined}
            verTodoHref="/correspondencia"
            verTodoTexto="Abrir la bandeja completa"
          />
        </div>
      )}

      {!modoLista && (
      <>
      <div className="print:hidden">
        <CabeceraTablero icon={Inbox} titulo="Bandeja de radicados" contador={total} descripcion="Comunicaciones recibidas y enviadas radicadas, sin anuladas (los memorandos van en su propio módulo). Las anuladas se consultan en su propio filtro; el semáforo de «Vence» sigue el término de ley de la PQRSD." />
      </div>

      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-3 shadow-soft">
        <nav className="flex flex-wrap gap-1" aria-label="Tipo de comunicación">
          {([
            { valor: "", etiqueta: "Todas", Icono: Layers },
            { valor: "RECIBIDA", etiqueta: "Recibidas", Icono: Inbox },
            { valor: "ENVIADA", etiqueta: "Enviadas", Icono: Send },
            { valor: "PQRSD", etiqueta: "PQRSD", Icono: MessageSquareText },
          ] as const).map(({ valor, etiqueta, Icono }) => {
            const esPqrsd = valor === "PQRSD";
            const activo = esPqrsd ? sp.pqrsd === "si" : (sp.tipo ?? "") === valor && sp.pqrsd !== "si";
            const params = new URLSearchParams();
            if (esPqrsd) params.set("pqrsd", "si");
            else if (valor) params.set("tipo", valor);
            if (sp.estado) params.set("estado", sp.estado);
            const href = params.toString() ? `/correspondencia?${params.toString()}` : "/correspondencia";
            return (
              <Link
                key={etiqueta}
                href={href}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-sm font-medium transition-colors ${
                  activo ? "bg-cdmb-200 text-cdmb-950" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                }`}
              >
                <Icono className="h-4 w-4" aria-hidden />
                {etiqueta}
              </Link>
            );
          })}
        </nav>
        {puedeRadicarUsuario && (
          <div className="flex flex-wrap gap-2">
            <Link href="/correspondencia/nueva" className="inline-flex flex-none items-center gap-1.5 rounded-md bg-acento-200 px-3 py-2 text-sm font-medium text-acento-950 hover:bg-acento-300">
              <PlusCircle className="h-4 w-4" aria-hidden />
              Radicar recibida
            </Link>
            <Link href="/correspondencia/nueva/enviada" className="inline-flex flex-none items-center gap-1.5 rounded-md border border-menu-500 bg-white px-3 py-2 text-sm font-medium text-cdmb-700 hover:bg-cdmb-50">
              <Send className="h-4 w-4" aria-hidden />
              Radicar enviada
            </Link>
          </div>
        )}
      </div>

      {vencidas > 0 && sp.vencimiento !== "vencidas" && (
        <div className="print:hidden rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {vencidas === 1
            ? "1 comunicación tiene el término de respuesta de ley vencido y sigue sin cerrarse."
            : `${vencidas} comunicaciones tienen el término de respuesta de ley vencido y siguen sin cerrarse.`}{" "}
          <Link href="/correspondencia?vencimiento=vencidas" className="font-medium underline hover:no-underline">Ver cuáles</Link>
        </div>
      )}

      {sinDespachar > 0 && sp.despacho !== "sin_despachar" && (
        <div className="print:hidden rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {sinDespachar === 1
            ? "1 oficio de salida está radicado y firmado pero sin despachar al destinatario."
            : `${sinDespachar} oficios de salida están radicados y firmados pero sin despachar al destinatario.`}{" "}
          <Link href="/correspondencia?tipo=ENVIADA&despacho=sin_despachar" className="font-medium underline hover:no-underline">Ver cuáles</Link>
        </div>
      )}

      {listasParaRadicar.length > 0 && (
        <details open className="print:hidden rounded-xl border border-cdmb-200 bg-cdmb-50/50 shadow-soft">
          <summary className="flex cursor-pointer items-center gap-1.5 px-4 py-3 text-sm font-medium text-cdmb-800">
            <Send className="h-4 w-4" aria-hidden />
            Respuestas listas para radicar como salida — {listasParaRadicar.length}
          </summary>
          <div className="border-t border-cdmb-100 p-3">
            <p className="mb-2 text-xs text-stone-500">
              El funcionario asignado ya guardó la respuesta.
            </p>
            <ul className="space-y-1.5">
              {listasParaRadicar.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-stone-200 bg-white px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <Link href={`/correspondencia/${c.id}`} className="font-medium text-cdmb-700 hover:underline">{c.radicado}</Link>
                    <span className="ml-2 text-xs text-stone-500">
                      {c.terceroNombre ?? "Sin peticionario"} · respondió {c.respuestaPor?.nombre ?? "—"}
                      {c.respuestaEn ? ` el ${fecha(c.respuestaEn)}` : ""}
                    </span>
                    <span className="block truncate text-xs text-stone-400">{c.asunto}</span>
                  </span>
                  <Link
                    href={`/correspondencia/nueva/enviada?respondeAId=${c.id}`}
                    className="inline-flex flex-none items-center gap-1.5 rounded-md bg-acento-200 px-3 py-1.5 text-xs font-medium text-acento-950 hover:bg-acento-300"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden /> Radicar salida
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}

      </>
      )}

      <div className="hidden print:block">
        <h1 className="text-lg font-semibold text-stone-900">{modoLista ? tituloLista : "Correspondencia — bandeja"}</h1>
        <p className="text-xs text-stone-500">Impreso el {formatearFechaHora(new Date())}</p>
      </div>

      {!modoLista && firmables.length > 0 && (
        <details className="print:hidden rounded-2xl border border-stone-200 bg-white shadow-soft">
          <summary className="flex cursor-pointer items-center gap-1.5 px-4 py-3 text-sm font-medium text-stone-700">
            <FileEdit className="h-4 w-4 text-stone-400" aria-hidden />
            Firma en lote — {firmables.length} oficio(s) sin su firma
          </summary>
          <form action="/api/correspondencia/firmar-lote" method="post" className="border-t border-stone-100 p-3">
            <p className="mb-2 text-xs text-stone-500">
              Marque los que quiera firmar y confirme. Cada firma es electrónica con hash sobre su contenido
              (Ley 527/1999); queda registrada en la bitácora de cada comunicación.
            </p>
            <ul className="max-h-64 space-y-1 overflow-y-auto">
              {firmables.map((c) => (
                <li key={c.id} className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="comunicacionId" value={c.id} className="mt-1 rounded border-stone-200" />
                  <span>
                    <Link href={`/correspondencia/${c.id}`} className="font-medium text-cdmb-700 hover:underline">{c.radicado}</Link>
                    <span className="ml-1 rounded bg-stone-100 px-1 text-[10px] text-stone-500">{ETIQUETA_TIPO[c.tipo] ?? c.tipo}</span>
                    <span className="block truncate text-xs text-stone-400">{c.asunto}</span>
                  </span>
                </li>
              ))}
            </ul>
            <BotonFirmarLote />
          </form>
        </details>
      )}

      {!modoLista && (
      <>
      <div className="print:hidden flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-stone-200 bg-stone-50/60 px-3.5 py-2.5 text-xs text-stone-500">
        <span className="font-medium text-stone-600">Columna «Vence» — término de ley de la PQRSD</span>
        <Semaforo color="bg-emerald-400">A tiempo</Semaforo>
        <Semaforo color="bg-amber-400">Vence en 3 días hábiles o menos</Semaforo>
        <Semaforo color="bg-red-500">Término vencido</Semaforo>
      </div>

      <div className="print:hidden">
        <MosaicosFiltro
          mosaicos={[
            { clave: "todos", etiqueta: "Radicados", valor: porEstado.filter((e) => e.estado !== "ANULADA").reduce((t, e) => t + e._count._all, 0), href: hrefEstado(), color: "#d99a00", activo: !sp.estado },
            ...Object.keys(COLOR_ESTADO).map((e) => ({
              clave: e,
              etiqueta: ETIQUETA_ESTADO[e]!,
              valor: porEstado.find((x) => x.estado === e)?._count._all ?? 0,
              href: hrefEstado(e),
              color: COLOR_ESTADO[e]!,
              activo: sp.estado === e,
            })).filter((m) => m.clave !== "ANULADA" || m.valor > 0 || m.activo),
          ]}
        />
      </div>
      </>
      )}

      <details open={hayFiltros && !modoLista} className="print:hidden group rounded-2xl border border-stone-200 bg-white shadow-soft">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-stone-700">
          <span className="flex items-center gap-1.5">
            <Search className="h-4 w-4 text-stone-400" aria-hidden />
            Filtros y período
            {hayFiltros && <span className="rounded-sm bg-cdmb-50 px-2 py-0.5 text-xs font-medium text-cdmb-700">Activos</span>}
          </span>
          <ChevronDown className="h-4 w-4 text-stone-400 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <form method="get" className="flex flex-wrap items-end gap-2 border-t border-stone-100 p-3">
          {sp.asignadas && <input type="hidden" name="asignadas" value={sp.asignadas} />}
          {sp.pendiente && <input type="hidden" name="pendiente" value={sp.pendiente} />}
          {modoLista && <input type="hidden" name="panel" value="1" />}
          <label className="min-w-[220px] flex-1">
            <span className="mb-1 block text-xs font-medium text-stone-600">Buscar</span>
            <span className="flex items-center gap-2 rounded-md border border-stone-200 px-3 py-2 focus-within:border-vivo-500 focus-within:ring-1 focus-within:ring-vivo-500">
              <Search className="h-4 w-4 flex-none text-stone-400" aria-hidden />
              <input type="text" name="q" defaultValue={sp.q ?? ""} placeholder='Radicado, peticionario, cédula, correo, asunto o texto  ·  "frase exacta"  ·  -excluir' className="w-full text-sm outline-none" />
            </span>
          </label>

          <label>
            <span className="mb-1 block text-xs font-medium text-stone-600">Tipo</span>
            <select name="tipo" defaultValue={sp.tipo ?? ""} className="rounded-md border border-stone-200 bg-white px-2 py-2 text-sm">
              <option value="">Todos</option>
              {opciones.tipos.map((t) => (
                <option key={t} value={t}>{ETIQUETA_TIPO[t] ?? t}</option>
              ))}
              <option value="EXTERNA">Recibidas y enviadas</option>
            </select>
          </label>

          <label>
            <span className="mb-1 block text-xs font-medium text-stone-600">Estado</span>
            <select name="estado" defaultValue={sp.estado ?? ""} className="rounded-md border border-stone-200 bg-white px-2 py-2 text-sm">
              <option value="">Todos</option>
              {opciones.estados.map((e) => (
                <option key={e} value={e}>{ETIQUETA_ESTADO[e] ?? e}</option>
              ))}
            </select>
          </label>

          <label>
            <span className="mb-1 block text-xs font-medium text-stone-600">Dependencia</span>
            <select name="dependencia" defaultValue={sp.dependencia ?? ""} className="max-w-[160px] rounded-md border border-stone-200 bg-white px-2 py-2 text-sm">
              <option value="">Todas</option>
              {opciones.dependencias.map((d) => (
                <option key={d.id} value={d.id}>{d.nombre}</option>
              ))}
            </select>
          </label>

          <SelectorSerieBusqueda inicial={opciones.serieSeleccionada} />

          <label>
            <span className="mb-1 block text-xs font-medium text-stone-600">Término de ley</span>
            <select name="vencimiento" defaultValue={sp.vencimiento ?? ""} className="rounded-md border border-stone-200 bg-white px-2 py-2 text-sm">
              <option value="">Cualquiera</option>
              <option value="vencidas">Vencidas</option>
              <option value="por_vencer">Por vencer (3 días)</option>
            </select>
          </label>

          <label>
            <span className="mb-1 block text-xs font-medium text-stone-600">Despacho</span>
            <select name="despacho" defaultValue={sp.despacho ?? ""} className="rounded-md border border-stone-200 bg-white px-2 py-2 text-sm">
              <option value="">Cualquiera</option>
              <option value="sin_despachar">Sin despachar</option>
              <option value="despachadas">Despachadas</option>
            </select>
          </label>

          <label>
            <span className="mb-1 block text-xs font-medium text-stone-600">Desde</span>
            <input type="date" name="desde" defaultValue={sp.desde ?? ""} className="rounded-md border border-stone-200 px-2 py-2 text-sm" />
          </label>

          <label>
            <span className="mb-1 block text-xs font-medium text-stone-600">Hasta</span>
            <input type="date" name="hasta" defaultValue={sp.hasta ?? ""} className="rounded-md border border-stone-200 px-2 py-2 text-sm" />
          </label>

          <label>
            <span className="mb-1 block text-xs font-medium text-stone-600">Orden</span>
            <select name="orden" defaultValue={orden} className="rounded-md border border-stone-200 bg-white px-2 py-2 text-sm">
              {Object.entries(ETIQUETA_ORDEN).map(([valor, etiqueta]) => (
                <option key={valor} value={valor}>{etiqueta}</option>
              ))}
            </select>
          </label>

          <button type="submit" className="rounded-md bg-acento-200 px-4 py-2 text-sm font-medium text-acento-950 hover:bg-acento-300">Filtrar</button>
          {hayFiltros && (
            <Link href="/correspondencia" className="rounded-md border border-stone-200 px-4 py-2 text-sm text-stone-600 hover:bg-stone-50">Limpiar</Link>
          )}
          <DescargarCsvBoton href={hrefDescarga()} />
        </form>
      </details>

      {!modoLista && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ResumenResultados total={total} detalle={detalleFiltro} />
          <div className="flex flex-wrap gap-2 print:hidden">
            <BotonImprimir variante="secundario" />
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-soft print:overflow-visible print:rounded-none print:border-none">
        <div className="overflow-x-auto">
          <TablaCorrespondencia
            filas={filas.map((c, i) => ({
              id: c.id,
              numero: (page - 1) * porPagina + i + 1,
              tipo: c.tipo,
              radicado: c.radicado,
              fecha: fecha(c.fechaRadicacion),
              presentada: Math.abs(c.fechaPresentacion.getTime() - c.fechaRadicacion.getTime()) > 60_000 ? fecha(c.fechaPresentacion) : null,
              tercero: c.tipo === "INTERNA" ? [c.dependenciaOrigen?.nombre, c.dependenciaDestino?.nombre].filter(Boolean).join(" → ") : c.terceroNombre,
              asunto: c.asunto,
              estado: c.estado,
              vencimiento: estadoVencimiento(c.fechaVencimiento, undefined, calendario),
              docs: c._count.documentos,
              documentosCoincidentes: c.documentos.map((d) => d.nombre),
              relacion:
                c.tipo === "ENVIADA" && c.respondeA
                  ? { id: c.respondeA.id, radicado: c.respondeA.radicado, entrante: true, despachada: Boolean(c.despachadaEn) }
                  : c.tipo === "RECIBIDA" && c.respuestas[0]
                    ? { id: c.respuestas[0].id, radicado: c.respuestas[0].radicado, entrante: false, despachada: Boolean(c.respuestas[0].despachadaEn) }
                    : null,
            }))}
            sinResultadosTexto={hayFiltros ? "No hay comunicaciones que coincidan." : "Todavía no se ha radicado correspondencia."}
          />
        </div>
        <div className="print:hidden">
          <SelectorVista vistaActual={vista} />
          <Paginador paginaActual={page} totalPaginas={totalPaginas} total={total} porPagina={porPagina} hrefPagina={hrefPagina} />
        </div>
      </div>
    </div>
  );
}
