import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { ScanLine, RefreshCw, Trash2, Printer, FileText, CircleAlert } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo, puedeRadicar } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { formatearFechaHora } from "@/lib/fecha";
import { getSignedDownloadUrl } from "@/lib/storage";
import { revisarMotorEscaner } from "@/lib/digitalizacion";

export const dynamic = "force-dynamic";

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const BOTON = "inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50";

export default async function DigitalizacionPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  const administra = puedeAdministrarArchivo(permisos);
  if (!puedeRadicar(permisos) && !administra) {
    await registrarAccesoDenegadoSeccion("Bandeja de digitalización", session, await headers());
    redirect("/correspondencia");
  }
  const sp = await searchParams;

  const [pendientes, recientes, carpetas, motor] = await Promise.all([
    db.documentoDigitalizado.findMany({ where: { estado: "POR_CLASIFICAR" }, orderBy: { creadoEn: "asc" }, take: 200 }),
    db.documentoDigitalizado.findMany({ where: { estado: { in: ["ASIGNADO", "DESCARTADO"] } }, orderBy: { asignadoEn: "desc" }, take: 20 }),
    db.carpetaDigitalizacion.findMany({ orderBy: { creadoEn: "asc" } }),
    revisarMotorEscaner(),
  ]);
  const idsUsuarios = [...new Set(recientes.map((r) => r.asignadoPorId).filter((x): x is string => Boolean(x)))];
  const [urls, usuarios] = await Promise.all([
    Promise.all(pendientes.map((d) => getSignedDownloadUrl(d.storagePath, 3600).catch(() => null))),
    db.usuario.findMany({ where: { id: { in: idsUsuarios } }, select: { id: true, nombre: true } }),
  ]);
  const nombreUsuario = new Map(usuarios.map((u) => [u.id, u.nombre]));
  const nombreCarpeta = new Map(carpetas.map((c) => [c.id, c.nombre]));
  const enlaceDestino = (r: (typeof recientes)[number]) =>
    r.destinoTipo === "RADICADO" ? `/correspondencia/${r.destinoId}` : r.destinoTipo === "EXPEDIENTE" ? `/correspondencia/expedientes/${r.destinoId}` : null;

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={ScanLine}
        contador={pendientes.length}
        descripcion="Documentos que llegan de los escáneres de red por la función «escanear a carpeta». Si el documento trae el rótulo del radicado o va precedido de una hoja de digitalización, se asigna solo al radicado o expediente; los demás esperan aquí para asignarlos a mano. Las carpetas se revisan cada 10 minutos y, ya asignado, el texto del documento se reconoce (OCR) para la búsqueda."
        accion={
          <form action="/api/sgdea/digitalizacion" method="post">
            <input type="hidden" name="accion" value="revisar" />
            <button className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-1.5 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
              <RefreshCw className="h-4 w-4" aria-hidden /> Revisar carpetas ahora
            </button>
          </form>
        }
      >
        Bandeja de digitalización
      </TituloSeccion>

      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}
      {motor.motivo && (
        <div className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {motor.motivo} La instalación la realiza el área de tecnología según el manual del sistema.
        </div>
      )}

      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Sub>Hoja de digitalización</Sub>
            <p className="mt-1 max-w-2xl text-xs text-stone-500">
              Para escanear varios documentos de una vez, ponga antes de cada uno la hoja de su radicado o expediente: el sistema separa el escaneo en cada hoja y
              asigna las páginas siguientes. La hoja no se guarda y se puede reutilizar. Un documento que ya tiene adherido el rótulo del radicado no necesita hoja.
            </p>
          </div>
          <form action="/correspondencia/digitalizacion/hoja" method="get" className="flex items-end gap-2">
            <Field label="Número de radicado o expediente">
              <input name="numero" required placeholder="ENT-ER-2026-000123" className={`${CAMPO} w-64 font-mono`} />
            </Field>
            <button className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
              <Printer className="h-4 w-4" aria-hidden /> Generar hoja
            </button>
          </form>
        </div>
      </Panel>

      <Panel>
        <Sub>Por asignar</Sub>
        {pendientes.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">No hay documentos esperando asignación.</p>
        ) : (
          <div className="mt-3 divide-y divide-stone-100">
            {pendientes.map((d, i) => (
              <div key={d.id} className="grid gap-3 py-3 lg:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-stone-400" aria-hidden />
                    {urls[i] ? (
                      <a href={urls[i]!} target="_blank" rel="noopener" className="truncate text-sm font-medium text-cdmb-700 hover:underline">
                        {d.nombre}
                      </a>
                    ) : (
                      <span className="truncate text-sm font-medium text-stone-900">{d.nombre}</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {formatearFechaHora(d.creadoEn)} · {d.paginas ?? 1} pág. · {(d.tamanoBytes / 1024 / 1024).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB
                    {d.carpetaId ? ` · ${nombreCarpeta.get(d.carpetaId) ?? "carpeta retirada"}` : ""}
                  </p>
                  {d.codigoLeido && (
                    <p className="mt-0.5 text-xs text-amber-700">
                      Código leído <span className="font-mono">{d.codigoLeido}</span>: no se pudo asignar solo. Revise el número o el estado del radicado o expediente.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  <form action="/api/sgdea/digitalizacion" method="post" className="flex gap-2">
                    <input type="hidden" name="accion" value="asignar" />
                    <input type="hidden" name="id" value={d.id} />
                    <input
                      name="numero"
                      required
                      defaultValue={d.codigoLeido ?? ""}
                      placeholder="N.º de radicado o expediente"
                      aria-label={`Número de radicado o expediente para ${d.nombre}`}
                      className="w-56 rounded-md border border-stone-200 px-2.5 py-1 font-mono text-xs focus:border-vivo-500 focus:outline-none"
                    />
                    <button className="rounded-md bg-cdmb-200 px-3 py-1 text-xs font-medium text-cdmb-950 hover:bg-cdmb-300">Asignar</button>
                  </form>
                  <details>
                    <summary className={`${BOTON} cursor-pointer list-none text-red-700`}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> Descartar
                    </summary>
                    <form action="/api/sgdea/digitalizacion" method="post" className="mt-2 flex gap-2">
                      <input type="hidden" name="accion" value="descartar" />
                      <input type="hidden" name="id" value={d.id} />
                      <input name="motivo" required minLength={5} placeholder="Motivo (escaneo repetido, hoja en blanco…)" className="w-64 rounded-md border border-stone-200 px-2.5 py-1 text-xs" />
                      <button className="rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50">Confirmar</button>
                    </form>
                  </details>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {recientes.length > 0 && (
        <Panel>
          <Sub>Últimos asignados y descartados</Sub>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-stone-500">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Fecha</th>
                  <th className="px-2 py-1.5 font-medium">Documento</th>
                  <th className="px-2 py-1.5 font-medium">Destino</th>
                  <th className="px-2 py-1.5 font-medium">Por</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {recientes.map((r) => {
                  const href = enlaceDestino(r);
                  return (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap px-2 py-1.5 text-xs text-stone-500">{r.asignadoEn ? formatearFechaHora(r.asignadoEn) : "—"}</td>
                      <td className="max-w-xs truncate px-2 py-1.5" title={r.nombre}>{r.nombre}</td>
                      <td className="px-2 py-1.5 text-xs">
                        {r.estado === "DESCARTADO" ? (
                          <span className="text-stone-500">Descartado: {r.motivoDescarte}</span>
                        ) : href ? (
                          <Link prefetch={false} href={href} className="font-mono text-cdmb-700 hover:underline">
                            {r.destinoNumero}
                          </Link>
                        ) : (
                          r.destinoNumero
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-xs text-stone-600">
                        {r.asignacionAutomatica ? "Automática (código)" : (r.asignadoPorId && nombreUsuario.get(r.asignadoPorId)) || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {administra && (
        <p className="text-xs text-stone-500">
          {carpetas.length === 0 ? "Aún no hay escáneres conectados. " : `${carpetas.filter((c) => c.activo).length} carpeta(s) de escáner en servicio. `}
          La conexión de los escáneres y sus instrucciones están en{" "}
          <Link href="/correspondencia/escaneres" className="font-medium text-cdmb-700 hover:underline">
            Administración › Escáneres
          </Link>
          .
        </p>
      )}
    </div>
  );
}
