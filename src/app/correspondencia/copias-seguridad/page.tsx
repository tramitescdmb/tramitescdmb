import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { DatabaseBackup, ShieldCheck, RotateCcw, Search, CircleAlert, CheckCircle2, Loader2 } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { TituloSeccion } from "@/components/sgdea/ui";
import { formatearFechaHora } from "@/lib/fecha";
import fs from "fs/promises";
import { almacenLocal } from "@/lib/almacen";
import { espacioEn, estadoCarpeta, listarCopias, MINIMO_COPIAS, progresoCopia, retencionDias, ultimaEjecucionSgdea } from "@/lib/sgdea-respaldo";
import { ProgresoCopiaSgdea } from "@/components/sgdea/ProgresoCopiaSgdea";

function tamano(bytes: number) {
  return bytes < 1048576 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
}

function gb(mb: number) {
  return mb >= 1048576 ? `${(mb / 1048576).toFixed(2)} TB` : `${(mb / 1024).toFixed(1)} GB`;
}

/** Si dos rutas están en el mismo disco (mismo dispositivo). */
async function mismoDisco(a: string, b: string): Promise<boolean | null> {
  try {
    const [x, y] = await Promise.all([fs.stat(a), fs.stat(b)]);
    return x.dev === y.dev;
  } catch {
    return null;
  }
}

function duracion(inicio: Date, fin: Date | null) {
  if (!fin) return "en curso";
  const s = Math.max(0, Math.round((fin.getTime() - inicio.getTime()) / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

const BOTON = "inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50";

export default async function CopiasSeguridadSgdeaPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; iniciada?: string; terminada?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    await registrarAccesoDenegadoSeccion("Copias de seguridad", session, await headers());
    redirect("/correspondencia");
  }
  const sp = await searchParams;
  const raizDocumentos = almacenLocal();
  const [carpeta, copias, ejecuciones, progreso, espacioDocs] = await Promise.all([
    estadoCarpeta(),
    listarCopias(),
    ultimaEjecucionSgdea(),
    progresoCopia(),
    raizDocumentos ? espacioEn(raizDocumentos) : Promise.resolve(null),
  ]);
  const mismo = raizDocumentos && carpeta.existe ? await mismoDisco(carpeta.carpeta, raizDocumentos) : null;
  const ahora = new Date();
  const enCurso = Boolean(progreso) || Boolean(ejecuciones[0] && !ejecuciones[0].fin && ahora.getTime() - ejecuciones[0].inicio.getTime() < 3 * 3600_000);
  const ultima = copias[0];
  const dias = retencionDias();
  const terminada = sp.terminada && ejecuciones[0]?.fin ? ejecuciones[0] : null;

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={DatabaseBackup}
        contador={copias.length}
        descripcion="Copia diaria de la información del SGDEA y de sus documentos, con comprobación de integridad. También puede hacerse en cualquier momento con el botón."
        accion={
          <form action="/api/sgdea/respaldo" method="post">
            <input type="hidden" name="accion" value="copiar" />
            <button
              disabled={!carpeta.escribible || Boolean(enCurso)}
              className="inline-flex items-center gap-1.5 rounded-md bg-vivo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-vivo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {enCurso ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <DatabaseBackup className="h-4 w-4" aria-hidden />}
              {enCurso ? "Copia en curso…" : "Hacer copia ahora"}
            </button>
          </form>
        }
      >
        Copias de seguridad
      </TituloSeccion>

      <ProgresoCopiaSgdea enCursoInicial={enCurso} recienPedida={sp.iniciada === "1"} />
      {terminada && (
        <div className={`rounded-md px-3 py-2 text-sm ${terminada.ok === false ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800"}`}>
          {terminada.ok === false ? "La copia no se pudo completar. " : "Copia terminada. "}
          {resumen(terminada.resumen)}
        </div>
      )}
      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-stone-200 bg-white px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-stone-500">Última copia</p>
          <p className="mt-1 text-sm font-semibold text-stone-900">{ultima ? formatearFechaHora(new Date(ultima.fecha)) : "Aún no hay copias"}</p>
          {ultima && (
            <p className="text-xs text-stone-500">
              {ultima.origen === "manual" ? "Manual" : "Programada"} · {ultima.filas.toLocaleString("es-CO")} filas · {ultima.documentos.toLocaleString("es-CO")} documentos
            </p>
          )}
        </div>
        <div className="rounded-md border border-stone-200 bg-white px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-stone-500">Programación</p>
          <p className="mt-1 text-sm font-semibold text-stone-900">Todos los días, 1:30 a. m.</p>
          <p className="text-xs text-stone-500">
            Se guardan {dias} días (mínimo {MINIMO_COPIAS} copias) · incremental
          </p>
        </div>
        <div className="rounded-md border border-stone-200 bg-white px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-stone-500">Destino</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-stone-900">
            {carpeta.escribible ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden /> : <CircleAlert className="h-4 w-4 text-red-600" aria-hidden />}
            {carpeta.escribible ? "Listo" : "Sin acceso"}
          </p>
          <p className="break-all text-xs text-stone-500">
            {carpeta.carpeta}
            {carpeta.libresMb !== null && carpeta.totalMb !== null && ` · ${gb(carpeta.libresMb)} libres de ${gb(carpeta.totalMb)}`}
          </p>
          {mismo !== null && (
            <p className="mt-1 text-xs text-stone-500">
              {mismo ? "En el mismo almacenamiento de los documentos." : "En un disco distinto al de los documentos (disco del servidor)."}
            </p>
          )}
          {espacioDocs && (
            <p className="mt-1 text-xs text-stone-500">
              Almacenamiento de documentos: {gb(espacioDocs.libresMb)} libres de {gb(espacioDocs.totalMb)}
            </p>
          )}
        </div>
      </div>

      {!carpeta.escribible && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          La carpeta de copias no existe o la plataforma no puede escribir en ella. El administrador del servidor debe crearla
          (ver docs/RESPALDOS.md, «Copias del SGDEA»).
        </div>
      )}

      <section className="rounded-md border border-stone-200 bg-white">
        <h2 className="border-b border-stone-100 px-4 py-2 text-sm font-semibold text-stone-800">Copias guardadas</h2>
        {copias.length === 0 ? (
          <p className="px-4 py-3 text-sm text-stone-500">Todavía no hay copias del SGDEA.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-4 py-2">Copia</th>
                  <th className="px-4 py-2">Tipo</th>
                  <th className="px-4 py-2 text-right">Filas</th>
                  <th className="px-4 py-2 text-right">Documentos</th>
                  <th className="px-4 py-2 text-right">Tamaño</th>
                  <th className="px-4 py-2">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {copias.map((c) => (
                  <tr key={c.nombre} className="border-t border-stone-100">
                    <td className="px-4 py-2">{formatearFechaHora(new Date(c.fecha))}</td>
                    <td className="px-4 py-2">{c.origen === "manual" ? "Manual" : "Programada"}</td>
                    <td className="px-4 py-2 text-right">{c.filas.toLocaleString("es-CO")}</td>
                    <td className="px-4 py-2 text-right">{c.documentos.toLocaleString("es-CO")}</td>
                    <td className="px-4 py-2 text-right">
                      {tamano(c.bytes)}
                      {c.bytesNuevos !== null && <span className="block text-xs text-stone-500">ocupa {tamano(c.bytesNuevos)}</span>}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ["verificar", "Verificar", ShieldCheck],
                            ["revisar", "Revisar documentos", Search],
                            ["reponer", "Reponer los que faltan", RotateCcw],
                          ] as const
                        ).map(([accion, etiqueta, Icono]) => (
                          <form key={accion} action="/api/sgdea/respaldo" method="post">
                            <input type="hidden" name="accion" value={accion} />
                            <input type="hidden" name="copia" value={c.nombre} />
                            <button className={BOTON}>
                              <Icono className="h-3.5 w-3.5" aria-hidden /> {etiqueta}
                            </button>
                          </form>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-md border border-stone-200 bg-white">
        <h2 className="border-b border-stone-100 px-4 py-2 text-sm font-semibold text-stone-800">Historial de ejecuciones</h2>
        {ejecuciones.length === 0 ? (
          <p className="px-4 py-3 text-sm text-stone-500">Sin ejecuciones registradas.</p>
        ) : (
          <ul className="divide-y divide-stone-100 text-sm">
            {ejecuciones.map((e) => (
              <li key={e.id} className="flex flex-wrap items-start gap-2 px-4 py-2">
                {e.ok === false ? (
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />
                ) : e.fin ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                ) : (
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-stone-500" aria-hidden />
                )}
                <span className="w-40 shrink-0 text-stone-600">{formatearFechaHora(e.inicio)}</span>
                <span className="w-24 shrink-0 text-stone-500">{e.origen === "manual" ? "Manual" : "Programada"} · {duracion(e.inicio, e.fin)}</span>
                <span className="min-w-0 flex-1 break-words text-stone-700">{resumen(e.resumen)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-md border border-stone-200 bg-white px-4 py-3 text-sm text-stone-700">
        <h2 className="font-semibold text-stone-800">Qué incluye y cómo se recupera</h2>
        <div className="mt-2 space-y-2">
          <p>
            La copia comprende únicamente la información del SGDEA: dependencias y tablas de retención documental, radicados y su distribución,
            expedientes, préstamos, actas de eliminación, plantillas, firmas, la bitácora de auditoría y la matriz de cumplimiento, junto con los
            documentos de correspondencia y archivo guardados en el almacenamiento.
          </p>
          <p>
            Es incremental: los documentos que no cambiaron desde la copia anterior no se duplican, de modo que cada copia nueva solo ocupa el espacio de
            lo que cambió. Se conservan las copias de los últimos {dias} días.
          </p>
          <p>
            Cada copia registra la huella digital de sus archivos. Con «Verificar» se comprueba que la copia está íntegra; con «Revisar documentos» se
            identifican los documentos que faltan en el almacenamiento, y con «Reponer los que faltan» se restituyen sin modificar ningún archivo
            existente. Todas las acciones quedan registradas en la bitácora del SGDEA.
          </p>
          <p>Ante un daño mayor de la base de datos, la recuperación completa se realiza con el respaldo general de la plataforma.</p>
        </div>
      </section>
    </div>
  );
}

function resumen(texto: string | null): string {
  if (!texto) return "";
  try {
    const r = JSON.parse(texto) as { mensaje?: string };
    return r.mensaje ?? texto;
  } catch {
    return texto;
  }
}
