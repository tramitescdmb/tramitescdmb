import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { CircleAlert, FolderInput, Mail, MailCheck, Play, Power, Settings2, Trash2 } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TarjetaKpi, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { BuscadorSubserieTRD } from "@/components/BuscadorSubserieTRD";
import { listarDependenciasActivas } from "@/lib/dependencias";
import { listarSeriesVigentes } from "@/lib/trd";
import { subserieBuscable } from "@/lib/trd-presentacion";
import { formatearFechaHora } from "@/lib/fecha";
import { ejecucionesDeProceso } from "@/lib/indicadores-servicio";
import { PROCESO_CAPTURA_CORREO, revisionProgramadaAlDia } from "@/lib/captura-correo-cuentas";
import { prepararEnvio } from "@/lib/correo-microsoft";

export const dynamic = "force-dynamic";

const API = "/api/sgdea/captura-correo/cuentas";
const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const BOTON = "inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50";

function Servicio({ ok, etiqueta, detalle }: { ok: boolean | null; etiqueta: string; detalle: string }) {
  const punto = ok === null ? "bg-stone-300" : ok ? "bg-emerald-500" : "bg-amber-500";
  return (
    <div className="flex items-start gap-2.5">
      <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${punto}`} aria-hidden />
      <div className="min-w-0">
        <p className="text-sm font-medium text-stone-900">{etiqueta}</p>
        <p className="text-xs text-stone-600">{detalle}</p>
      </div>
    </div>
  );
}

export default async function CuentasCorreoPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    await registrarAccesoDenegadoSeccion("Cuentas de correo gestionadas", session, await headers());
    redirect("/correspondencia");
  }
  const sp = await searchParams;
  const [cuentas, conteos, dependencias, series, ejecuciones, correoListo] = await Promise.all([
    db.cuentaCorreoCaptura.findMany({ orderBy: { createdAt: "asc" } }),
    db.correoCapturado.groupBy({ by: ["cuentaId"], _count: { _all: true } }),
    listarDependenciasActivas(),
    listarSeriesVigentes(),
    ejecucionesDeProceso(PROCESO_CAPTURA_CORREO, 8),
    prepararEnvio().then((c) => c !== null).catch(() => false),
  ]);
  const porCuenta = new Map(conteos.map((c) => [c.cuentaId, c._count._all]));
  const total = conteos.reduce((a, c) => a + c._count._all, 0);
  const seriesBuscables = series.map((s) => ({ id: s.id, codigo: s.codigo, nombre: s.nombre, dependenciaId: s.dependenciaId, dependenciaNombre: s.dependencia?.nombre ?? null, subseries: s.subseries.map(subserieBuscable) }));
  const nombreDep = new Map(dependencias.map((d) => [d.id, d.nombre]));
  const ultimaProgramada = ejecuciones.find((e) => e.origen !== "manual" && e.fin !== null);
  const programadaAlDia = revisionProgramadaAlDia(ultimaProgramada?.inicio);
  const activas = cuentas.filter((c) => c.activa).length;
  const conProblemas = cuentas.filter((c) => c.activa && c.ultimaRevisionOk === false).length;

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={MailCheck}
        contador={cuentas.length}
        descripcion="Buzones de Microsoft 365 desde los que se radican mensajes. Solo se lee la carpeta de radicación de cada buzón; el resto del correo no se copia."
        accion={
          cuentas.length > 0 ? (
            <form action={API} method="post">
              <input type="hidden" name="accion" value="revisar-todas" />
              <button className="inline-flex items-center gap-1.5 rounded-md bg-vivo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-vivo-700">
                <Play className="h-4 w-4" aria-hidden /> Revisar ahora
              </button>
            </form>
          ) : undefined
        }
      >
        Cuentas de correo gestionadas
      </TituloSeccion>

      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <TarjetaKpi icon={Mail} label="Buzones activos" value={activas} tono="cdmb" />
        <TarjetaKpi icon={FolderInput} label="Correos radicados" value={total} tono="verde" />
        <TarjetaKpi icon={CircleAlert} label="Buzones con problemas" value={conProblemas} tono={conProblemas > 0 ? "rojo" : "neutro"} />
        <Panel className="flex flex-col justify-center gap-2 p-3">
          <Servicio ok={correoListo} etiqueta="Correo institucional" detalle={correoListo ? "Conectado a Microsoft 365" : "Sin configurar"} />
          <Servicio
            ok={cuentas.length === 0 ? null : programadaAlDia}
            etiqueta="Revisión programada"
            detalle={ultimaProgramada ? `${programadaAlDia ? "Última" : "Detenida desde la última"}: ${formatearFechaHora(ultimaProgramada.inicio)}` : "Sin ejecuciones"}
          />
        </Panel>
      </div>

      <Panel className="p-0">
        <div className="border-b border-stone-100 px-5 py-3"><Sub>Buzones</Sub></div>
        {cuentas.length === 0 ? (
          <p className="px-5 py-6 text-sm text-stone-500">No hay buzones conectados.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
                <tr><th className="px-5 py-2">Buzón</th><th className="pr-3">Carpetas vigiladas</th><th className="pr-3">Dependencia</th><th className="pr-3 text-right">Radicados</th><th className="pr-3">Última revisión</th><th className="pr-5">Acciones</th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100 align-top">
                {cuentas.map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-stone-900">{c.nombre ?? c.correo}</p>
                      {c.nombre && <p className="text-xs text-stone-500">{c.correo}</p>}
                      <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${c.activa ? "bg-emerald-50 text-emerald-800" : "bg-stone-100 text-stone-600"}`}>{c.activa ? "Activo" : "Desactivado"}</span>
                    </td>
                    <td className="pr-3 py-3 text-xs text-stone-700">
                      {c.capturaEntrada && <p className="font-mono">{c.carpetaEntrada} <span className="text-stone-400">→ Radicados</span></p>}
                      {c.capturaSalida && <p className="font-mono">{c.carpetaSalida} <span className="text-stone-400">→ Radicados</span></p>}
                    </td>
                    <td className="pr-3 py-3 text-xs text-stone-700">{c.dependenciaId ? nombreDep.get(c.dependenciaId) ?? "—" : "—"}</td>
                    <td className="pr-3 py-3 text-right tabular-nums">{(porCuenta.get(c.id) ?? 0).toLocaleString("es-CO")}</td>
                    <td className="pr-3 py-3 text-xs">
                      {c.ultimaRevision ? (
                        <>
                          <p className="text-stone-600">{formatearFechaHora(c.ultimaRevision)}</p>
                          <p className={c.ultimaRevisionOk === false ? "text-red-700" : "text-stone-500"}>{c.ultimoResultado}</p>
                        </>
                      ) : (
                        <span className="text-stone-400">Sin revisar</span>
                      )}
                    </td>
                    <td className="pr-5 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <form action={API} method="post"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="accion" value="preparar" /><button className={BOTON} title="Comprueba el acceso y crea las carpetas de radicación si faltan">Verificar buzón</button></form>
                        <form action={API} method="post"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="accion" value="revisar" /><button className={BOTON} disabled={!c.activa}><Play className="h-3.5 w-3.5" aria-hidden /> Revisar</button></form>
                        <form action={API} method="post"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="accion" value="alternar" /><button className={BOTON}><Power className="h-3.5 w-3.5" aria-hidden /> {c.activa ? "Desactivar" : "Activar"}</button></form>
                        <form action={API} method="post"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="accion" value="eliminar" /><button className={`${BOTON} text-red-700`}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Quitar</button></form>
                      </div>
                      <details className="mt-2">
                        <summary className="flex cursor-pointer items-center gap-1 text-xs font-medium text-cdmb-700"><Settings2 className="h-3.5 w-3.5" aria-hidden /> Configuración</summary>
                        <form action={API} method="post" className="mt-3 grid min-w-[22rem] gap-3">
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="accion" value="guardar" />
                          <Field label="Nombre"><input name="nombre" defaultValue={c.nombre ?? ""} className={CAMPO} /></Field>
                          <Field label="Dependencia">
                            <select name="dependenciaId" defaultValue={c.dependenciaId ?? ""} className={CAMPO}>
                              <option value="">— Sin asignar —</option>
                              {dependencias.map((d) => (<option key={d.id} value={d.id}>{d.nombre}</option>))}
                            </select>
                          </Field>
                          <fieldset className="space-y-1 text-sm text-stone-700">
                            <legend className="text-sm font-medium text-stone-800">Radicar</legend>
                            <label className="flex items-center gap-2"><input type="checkbox" name="capturaEntrada" defaultChecked={c.capturaEntrada} /> Recibidos</label>
                            <label className="flex items-center gap-2"><input type="checkbox" name="capturaSalida" defaultChecked={c.capturaSalida} /> Enviados</label>
                          </fieldset>
                          <Field label="Carpeta de recibidos"><input name="carpetaEntrada" defaultValue={c.carpetaEntrada} className={CAMPO} /></Field>
                          <Field label="Carpeta de enviados"><input name="carpetaSalida" defaultValue={c.carpetaSalida} className={CAMPO} /></Field>
                          <Field label="Clasificación (serie / subserie)">
                            <BuscadorSubserieTRD series={seriesBuscables} serieId={c.serieId ?? ""} subserieId={c.subserieId ?? ""} nameSerie="serieId" nameSubserie="subserieId" />
                          </Field>
                          <div><button className="rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Guardar</button></div>
                        </form>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel>
        <Sub>Conectar un buzón</Sub>
        <form action={API} method="post" className="mt-3 grid gap-3 sm:grid-cols-3">
          <input type="hidden" name="accion" value="crear" />
          <Field label="Dirección" required help="Buzón de Microsoft 365. La aplicación de correo institucional necesita el permiso Mail.ReadWrite sobre él.">
            <input name="correo" type="email" required className={CAMPO} placeholder="correspondencia@entidad.gov" />
          </Field>
          <Field label="Nombre">
            <input name="nombre" className={CAMPO} placeholder="Correspondencia general" />
          </Field>
          <Field label="Dependencia">
            <select name="dependenciaId" className={CAMPO} defaultValue="">
              <option value="">— Sin asignar —</option>
              {dependencias.map((d) => (<option key={d.id} value={d.id}>{d.nombre}</option>))}
            </select>
          </Field>
          <fieldset className="space-y-1 text-sm text-stone-700">
            <legend className="text-sm font-medium text-stone-800">Radicar</legend>
            <label className="flex items-center gap-2"><input type="checkbox" name="capturaEntrada" defaultChecked /> Recibidos</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="capturaSalida" /> Enviados</label>
          </fieldset>
          <Field label="Carpeta de recibidos"><input name="carpetaEntrada" defaultValue="Radicar recibidos" className={CAMPO} /></Field>
          <Field label="Carpeta de enviados"><input name="carpetaSalida" defaultValue="Radicar enviados" className={CAMPO} /></Field>
          <div className="sm:col-span-3">
            <Field label="Clasificación (serie / subserie)">
              <BuscadorSubserieTRD series={seriesBuscables} nameSerie="serieId" nameSubserie="subserieId" />
            </Field>
          </div>
          <div className="sm:col-span-3">
            <button className="rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Conectar buzón</button>
          </div>
        </form>
      </Panel>

      <Panel>
        <Sub>Historial de revisiones</Sub>
        {ejecuciones.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">Sin revisiones.</p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-100 text-sm">
            {ejecuciones.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                <span className="tabular-nums text-stone-700">{formatearFechaHora(e.inicio)}</span>
                <span className="text-xs text-stone-500">{e.origen === "manual" ? "Manual" : "Programada"}</span>
                {e.fin === null ? <span className="text-xs text-amber-700">en curso</span> : e.ok === false ? <span className="text-xs text-red-700">con problemas</span> : <span className="text-xs text-emerald-700">correcta</span>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
