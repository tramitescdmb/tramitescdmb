import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { ScanText, Play, RotateCcw, CircleAlert, CircleCheck } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { formatearFechaHora } from "@/lib/fecha";
import {
  configuracionOcr,
  contarPendientesOcr,
  idiomasFaltantes,
  NOMBRE_ESTADO,
  NOMBRE_ORIGEN,
  ocrEnCurso,
  PROCESO_OCR,
  revisarMotorOcr,
  type EstadoOcr,
  type OrigenOcr,
} from "@/lib/ocr-documentos";

export const dynamic = "force-dynamic";

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const BOTON = "inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50";
const TONO_ESTADO: Record<EstadoOcr, string> = {
  CON_TEXTO: "bg-emerald-50 text-emerald-800",
  SIN_TEXTO: "bg-stone-100 text-stone-700",
  ERROR: "bg-red-50 text-red-700",
};

function duracion(ms: number | null) {
  if (ms == null) return "—";
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toLocaleString("es-CO", { maximumFractionDigits: 1 })} s`;
}

export default async function ReconocimientoTextoPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoSeccion("Reconocimiento de texto", session, await headers());
    redirect("/correspondencia");
  }
  const sp = await searchParams;
  const editable = permisos.esAdmin;

  const [config, motor, pendientes, porEstado, recientes, ejecuciones] = await Promise.all([
    configuracionOcr(),
    revisarMotorOcr(),
    contarPendientesOcr(),
    db.reconocimientoTexto.groupBy({ by: ["estado", "metodo"], _count: { _all: true } }),
    db.reconocimientoTexto.findMany({ orderBy: { procesadoEn: "desc" }, take: 30 }),
    db.ejecucionProceso.findMany({ where: { proceso: PROCESO_OCR }, orderBy: { inicio: "desc" }, take: 5 }),
  ]);
  const contar = (estado: EstadoOcr, metodo?: string) =>
    porEstado.filter((f) => f.estado === estado && (metodo === undefined || f.metodo === metodo)).reduce((s, f) => s + f._count._all, 0);
  const faltan = motor.disponible ? idiomasFaltantes(config.idiomas, motor.idiomas) : [];
  const listo = motor.disponible && faltan.length === 0;

  // Nombre del documento y número del radicado o del expediente de cada fila reciente.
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
        icon={ScanText}
        contador={pendientes}
        descripcion="Reconocimiento óptico de caracteres (OCR) de los documentos digitalizados: PDF escaneados e imágenes de radicados y expedientes. El texto reconocido queda disponible en la búsqueda por contenido; el archivo original no se modifica, de modo que conserva su huella y sus firmas. El proceso corre en el propio servidor, sin servicios externos: al cargar un documento y, para los pendientes, cada 10 minutos."
        accion={
          <form action="/api/sgdea/ocr" method="post">
            <input type="hidden" name="accion" value="procesar" />
            <button
              disabled={!listo || !config.activo}
              className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-1.5 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-4 w-4" aria-hidden /> Procesar ahora
            </button>
          </form>
        }
      >
        Reconocimiento de texto
      </TituloSeccion>

      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <div className="grid gap-3 md:grid-cols-2">
        <Panel>
          <div className="flex items-start justify-between gap-2">
            <Sub>Motor de reconocimiento</Sub>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${listo ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
              {listo ? (config.activo ? "En servicio" : "Desactivado") : "No disponible"}
            </span>
          </div>
          {motor.disponible ? (
            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Versión</dt><dd className="text-stone-900">{motor.version}</dd></div>
              <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Idiomas instalados</dt><dd className="font-mono text-xs text-stone-900">{motor.idiomas.join(", ") || "—"}</dd></div>
              <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Páginas de PDF</dt><dd className="text-stone-900">{motor.conversorPdf ? "Disponible" : "No disponible"}</dd></div>
            </dl>
          ) : null}
          {(motor.motivo || faltan.length > 0) && (
            <p className="mt-3 flex items-start gap-1.5 text-sm text-red-700">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                {motor.motivo ?? `El idioma configurado no está instalado en el servidor: ${faltan.join(", ")}.`} La instalación del motor la realiza el área de tecnología
                según el manual de instalación del sistema.
              </span>
            </p>
          )}
          {listo && !motor.motivo && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-stone-500">
              <CircleCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden /> Listo para procesar en {config.idiomas}, hasta {config.maxPaginas} páginas por documento.
              {ocrEnCurso() ? " Hay un procesamiento en curso." : ""}
            </p>
          )}
        </Panel>

        <Panel>
          <Sub>Resultados</Sub>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-stone-500">Pendientes</dt><dd className="text-lg font-semibold tabular-nums text-stone-900">{pendientes.toLocaleString("es-CO")}</dd></div>
            <div><dt className="text-xs text-stone-500">Reconocidos por OCR</dt><dd className="text-lg font-semibold tabular-nums text-stone-900">{contar("CON_TEXTO", "OCR").toLocaleString("es-CO")}</dd></div>
            <div><dt className="text-xs text-stone-500">Sin texto legible</dt><dd className="text-lg font-semibold tabular-nums text-stone-900">{contar("SIN_TEXTO").toLocaleString("es-CO")}</dd></div>
            <div><dt className="text-xs text-stone-500">Con error</dt><dd className="text-lg font-semibold tabular-nums text-stone-900">{contar("ERROR").toLocaleString("es-CO")}</dd></div>
          </dl>
          <p className="mt-2 text-xs text-stone-500">
            {contar("CON_TEXTO", "DIGITAL").toLocaleString("es-CO")} PDF digitales cargados antes de la indexación automática recibieron su texto sin necesidad de OCR. Un
            documento con error se reintenta hasta tres veces.
          </p>
          {editable && (
            <div className="mt-3 flex flex-wrap gap-2">
              <form action="/api/sgdea/ocr" method="post">
                <input type="hidden" name="accion" value="reintentar" />
                <button className={BOTON}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reintentar los que tienen error</button>
              </form>
              <form action="/api/sgdea/ocr" method="post">
                <input type="hidden" name="accion" value="reintentar" />
                <input type="hidden" name="incluirSinTexto" value="1" />
                <button className={BOTON}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reintentar también los sin texto</button>
              </form>
            </div>
          )}
        </Panel>
      </div>

      {editable && (
        <Panel>
          <Sub>Configuración</Sub>
          <form action="/api/sgdea/ocr" method="post" className="mt-3 grid gap-3 sm:grid-cols-4">
            <input type="hidden" name="accion" value="configurar" />
            <div className="text-sm text-stone-700 sm:pt-6">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="activo" defaultChecked={config.activo} className="h-4 w-4" />
                Reconocimiento activo
              </label>
            </div>
            <Field label="Idiomas" help="Códigos de tres letras separados por «+», por ejemplo spa o spa+eng.">
              <input name="idiomas" required defaultValue={config.idiomas} className={`${CAMPO} font-mono`} />
            </Field>
            <Field label="Máximo de páginas por documento" help="Las páginas siguientes no se reconocen.">
              <input name="maxPaginas" type="number" min={1} max={500} defaultValue={config.maxPaginas} className={CAMPO} />
            </Field>
            <div className="sm:pt-6">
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
                  <th className="px-2 py-1.5 text-right font-medium">Páginas</th>
                  <th className="px-2 py-1.5 text-right font-medium">Caracteres</th>
                  <th className="px-2 py-1.5 text-right font-medium">Tiempo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {recientes.map((r) => {
                  const u = ubicar(r.origen, r.documentoId);
                  const estado = r.estado as EstadoOcr;
                  return (
                    <tr key={r.id} className="align-top">
                      <td className="whitespace-nowrap px-2 py-1.5 text-xs text-stone-500">{formatearFechaHora(r.procesadoEn)}</td>
                      <td className="px-2 py-1.5 text-xs">
                        {NOMBRE_ORIGEN[r.origen as OrigenOcr] ?? r.origen}
                        {u && (
                          <Link prefetch={false} href={u.href} className="block font-mono text-cdmb-700 hover:underline">
                            {u.numero}
                          </Link>
                        )}
                      </td>
                      <td className="max-w-xs truncate px-2 py-1.5" title={u?.nombre}>{u?.nombre ?? "Documento retirado"}</td>
                      <td className="px-2 py-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONO_ESTADO[estado] ?? ""}`}>
                          {NOMBRE_ESTADO[estado] ?? r.estado}
                          {r.metodo === "DIGITAL" ? " (digital)" : ""}
                        </span>
                        {r.motivo && <p className="mt-1 text-xs text-stone-500">{r.motivo}</p>}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.paginas ?? "—"}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.caracteres?.toLocaleString("es-CO") ?? "—"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{duracion(r.duracionMs)}</td>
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
