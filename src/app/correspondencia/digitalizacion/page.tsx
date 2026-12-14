import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { ScanLine, RefreshCw, Power, Trash2, Printer, FileText, CircleAlert } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo, puedeRadicar } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { formatearFechaHora } from "@/lib/fecha";
import { getSignedDownloadUrl } from "@/lib/storage";
import { PROCESO_DIGITALIZACION, revisarCarpeta, revisarMotorEscaner } from "@/lib/digitalizacion";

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
  const configura = permisos.esAdmin;

  const [pendientes, recientes, carpetas, motor, ejecuciones] = await Promise.all([
    db.documentoDigitalizado.findMany({ where: { estado: "POR_CLASIFICAR" }, orderBy: { creadoEn: "asc" }, take: 200 }),
    db.documentoDigitalizado.findMany({ where: { estado: { in: ["ASIGNADO", "DESCARTADO"] } }, orderBy: { asignadoEn: "desc" }, take: 20 }),
    db.carpetaDigitalizacion.findMany({ orderBy: { creadoEn: "asc" } }),
    revisarMotorEscaner(),
    db.ejecucionProceso.findMany({ where: { proceso: PROCESO_DIGITALIZACION }, orderBy: { inicio: "desc" }, take: 5 }),
  ]);
  const [urls, estados, usuarios] = await Promise.all([
    Promise.all(pendientes.map((d) => getSignedDownloadUrl(d.storagePath, 3600).catch(() => null))),
    Promise.all(carpetas.map((c) => revisarCarpeta(c.ruta))),
    configura || carpetas.length
      ? db.usuario.findMany({ where: { activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } })
      : Promise.resolve([] as { id: string; nombre: string }[]),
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
            <button className="inline-flex items-center gap-1.5 rounded-md bg-vivo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-vivo-700">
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
                    <button className="rounded-md bg-cdmb-600 px-3 py-1 text-xs font-medium text-white hover:bg-cdmb-700">Asignar</button>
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
        <Panel>
          <div id="carpetas" className="scroll-mt-20" />
          <Sub>Carpetas de los escáneres</Sub>
          <p className="mt-1 max-w-3xl text-xs text-stone-500">
            En cada multifuncional se configura «escanear a carpeta» (SMB o FTP) hacia una carpeta compartida del almacenamiento de documentos, y aquí la ruta con
            que el servidor ve esa carpeta. Formatos: PDF (de una o varias páginas), JPG, PNG y TIFF. El archivo se toma un minuto después de que el escáner termina
            de escribirlo y se borra de la carpeta una vez guardado; si no se puede procesar se mueve a la subcarpeta «con-error».
          </p>
          {carpetas.length > 0 && (
            <div className="mt-3 divide-y divide-stone-100">
              {carpetas.map((c, i) => {
                const e = estados[i]!;
                const problema = !e.existe ? "La carpeta no existe o no está montada." : !e.lectura ? "Sin permiso de lectura." : !e.escritura ? "Sin permiso para borrar lo procesado." : null;
                return (
                  <div key={c.id} className={`py-3 ${c.activo ? "" : "opacity-70"}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-stone-900">{c.nombre}</p>
                        <p className="font-mono text-xs text-stone-500">{c.ruta}</p>
                        <p className="mt-0.5 text-xs text-stone-500">
                          Responsable: {nombreUsuario.get(c.responsableId) ?? "—"} · {e.archivos} archivo(s) esperando
                          {c.ultimaRevisionEn ? ` · revisada ${formatearFechaHora(c.ultimaRevisionEn)}` : ""}
                        </p>
                        {(problema || c.ultimoError) && (
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-red-700">
                            <CircleAlert className="h-3.5 w-3.5" aria-hidden /> {problema ?? c.ultimoError}
                          </p>
                        )}
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${!c.activo ? "bg-stone-100 text-stone-600" : problema ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>
                        {!c.activo ? "Inactiva" : problema ? "Con problema" : "En servicio"}
                      </span>
                    </div>
                    {configura && (
                      <>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <form action="/api/sgdea/digitalizacion" method="post">
                            <input type="hidden" name="accion" value="alternar" />
                            <input type="hidden" name="id" value={c.id} />
                            <button className={BOTON}><Power className="h-3.5 w-3.5" aria-hidden /> {c.activo ? "Desactivar" : "Activar"}</button>
                          </form>
                          <form action="/api/sgdea/digitalizacion" method="post">
                            <input type="hidden" name="accion" value="eliminar" />
                            <input type="hidden" name="id" value={c.id} />
                            <button className={`${BOTON} text-red-700`}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Quitar</button>
                          </form>
                        </div>
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs font-medium text-cdmb-700">Cambiar nombre, ruta o responsable</summary>
                          <FormularioCarpeta accion="editar" id={c.id} valores={c} usuarios={usuarios} boton="Guardar" />
                        </details>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {configura && (
            <div className="mt-4 border-t border-stone-100 pt-3">
              <p className="text-xs font-medium text-stone-700">Agregar carpeta</p>
              <FormularioCarpeta accion="crear" usuarios={usuarios} boton="Agregar carpeta" />
            </div>
          )}
          {ejecuciones.length > 0 && (
            <div className="mt-4 border-t border-stone-100 pt-3">
              <p className="text-xs font-medium text-stone-700">Últimas revisiones con archivos</p>
              <ul className="mt-1 space-y-1 text-xs">
                {ejecuciones.map((x) => (
                  <li key={x.id} className="flex gap-2">
                    <span className="w-36 shrink-0 text-stone-500">{formatearFechaHora(x.inicio)}</span>
                    <span className={x.ok === false ? "text-red-700" : "text-stone-700"}>{x.resumen}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

function FormularioCarpeta({
  accion,
  id,
  valores,
  usuarios,
  boton,
}: {
  accion: "crear" | "editar";
  id?: string;
  valores?: { nombre: string; ruta: string; responsableId: string };
  usuarios: { id: string; nombre: string }[];
  boton: string;
}) {
  return (
    <form action="/api/sgdea/digitalizacion" method="post" className="mt-2 grid gap-3 sm:grid-cols-4">
      <input type="hidden" name="accion" value={accion} />
      {id && <input type="hidden" name="id" value={id} />}
      <Field label="Nombre" required>
        <input name="nombre" required defaultValue={valores?.nombre} placeholder="Escáner ventanilla" className={CAMPO} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Ruta en el servidor" required help="Carpeta compartida con el escáner, vista desde el servidor.">
          <input name="ruta" required defaultValue={valores?.ruta} placeholder="/mnt/nas/escaner/ventanilla" className={`${CAMPO} font-mono`} />
        </Field>
      </div>
      <Field label="Responsable" required help="Los documentos que se asignan solos quedan a su nombre.">
        <select name="responsableId" required defaultValue={valores?.responsableId ?? ""} className={CAMPO}>
          <option value="" disabled>
            Seleccione…
          </option>
          {usuarios.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nombre}
            </option>
          ))}
        </select>
      </Field>
      <div className="sm:col-span-4">
        <button className="rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">{boton}</button>
      </div>
    </form>
  );
}
