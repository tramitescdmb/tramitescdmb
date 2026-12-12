import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { CheckCircle2, CircleAlert, MailCheck, Play, Power, Trash2 } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { BuscadorSubserieTRD } from "@/components/BuscadorSubserieTRD";
import { listarDependenciasActivas } from "@/lib/dependencias";
import { listarSeriesVigentes } from "@/lib/trd";
import { subserieBuscable } from "@/lib/trd-presentacion";
import { formatearFechaHora } from "@/lib/fecha";
import { ejecucionesDeProceso } from "@/lib/indicadores-servicio";
import { PROCESO_CAPTURA_CORREO } from "@/lib/captura-correo-cuentas";

export const dynamic = "force-dynamic";

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const BOTON = "inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50";

export default async function CuentasCorreoPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    await registrarAccesoDenegadoSeccion("Cuentas de correo gestionadas", session, await headers());
    redirect("/correspondencia");
  }
  const sp = await searchParams;
  const [cuentas, conteos, dependencias, series, ejecuciones] = await Promise.all([
    db.cuentaCorreoCaptura.findMany({ orderBy: { createdAt: "asc" } }),
    db.correoCapturado.groupBy({ by: ["cuentaId"], _count: { _all: true } }),
    listarDependenciasActivas(),
    listarSeriesVigentes(),
    ejecucionesDeProceso(PROCESO_CAPTURA_CORREO, 8),
  ]);
  const porCuenta = new Map(conteos.map((c) => [c.cuentaId, c._count._all]));
  const manuales = await db.correoCapturado.count({ where: { cuentaId: null } });
  const seriesBuscables = series.map((s) => ({ id: s.id, codigo: s.codigo, nombre: s.nombre, dependenciaId: s.dependenciaId, dependenciaNombre: s.dependencia?.nombre ?? null, subseries: s.subseries.map(subserieBuscable) }));
  const nombreDep = new Map(dependencias.map((d) => [d.id, d.nombre]));

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={MailCheck}
        contador={cuentas.length}
        descripcion="Buzones de correo desde los que se radican mensajes de forma automática. No se copia el buzón: solo se registran los correos que una persona deja en la carpeta de radicación de la cuenta."
        accion={
          <form action="/api/sgdea/captura-correo/cuentas" method="post">
            <input type="hidden" name="accion" value="revisar-todas" />
            <button className="inline-flex items-center gap-1.5 rounded-md bg-vivo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-vivo-700">
              <Play className="h-4 w-4" aria-hidden /> Revisar ahora
            </button>
          </form>
        }
      >
        Cuentas de correo gestionadas
      </TituloSeccion>

      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <Panel>
        <Sub>Agregar una cuenta</Sub>
        <form action="/api/sgdea/captura-correo/cuentas" method="post" className="mt-3 grid gap-3 sm:grid-cols-3">
          <input type="hidden" name="accion" value="crear" />
          <Field label="Dirección de correo" required>
            <input name="correo" type="email" required className={CAMPO} placeholder="ventanilla@organizacion.com" />
          </Field>
          <Field label="Nombre de la cuenta" help="Cómo se identifica en esta lista. Opcional.">
            <input name="nombre" className={CAMPO} placeholder="Ventanilla única" />
          </Field>
          <Field label="Dependencia" help="Destino de lo recibido u origen de lo enviado. Opcional.">
            <select name="dependenciaId" className={CAMPO} defaultValue="">
              <option value="">— Sin asignar —</option>
              {dependencias.map((d) => (<option key={d.id} value={d.id}>{d.nombre}</option>))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Clasificación (serie / subserie)" help="Opcional. Los radicados capturados de esta cuenta quedan en esa serie y subserie.">
              <BuscadorSubserieTRD series={seriesBuscables} nameSerie="serieId" nameSubserie="subserieId" />
            </Field>
          </div>
          <fieldset className="space-y-1 text-sm text-stone-700">
            <legend className="text-sm font-medium text-stone-800">Capturar</legend>
            <label className="flex items-center gap-2"><input type="checkbox" name="capturaEntrada" defaultChecked /> Mensajes recibidos</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="capturaSalida" /> Mensajes enviados</label>
          </fieldset>
          <Field label="Carpeta de recibidos a radicar" help="Carpeta del buzón donde se dejan los correos recibidos que deben radicarse.">
            <input name="carpetaEntrada" defaultValue="Radicar recibidos" className={CAMPO} />
          </Field>
          <Field label="Carpeta de enviados a radicar" help="Carpeta del buzón donde se dejan los correos enviados que deben radicarse.">
            <input name="carpetaSalida" defaultValue="Radicar enviados" className={CAMPO} />
          </Field>
          <div className="sm:col-span-3">
            <button className="rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Agregar cuenta</button>
            <p className="mt-2 text-xs text-stone-500">Cada revisión radica lo que haya en esas carpetas y lo mueve a una subcarpeta «Radicados». El resto del buzón no se lee ni se guarda.</p>
          </div>
        </form>
      </Panel>

      <div className="space-y-3">
        {cuentas.length === 0 && <Panel><p className="text-sm text-stone-500">Aún no hay cuentas de correo gestionadas.</p></Panel>}
        {cuentas.map((c) => (
          <Panel key={c.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                  {c.correo}
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${c.activa ? "bg-emerald-50 text-emerald-800" : "bg-stone-100 text-stone-600"}`}>{c.activa ? "Activa" : "Desactivada"}</span>
                </p>
                <p className="text-xs text-stone-500">
                  {c.nombre ? `${c.nombre} · ` : ""}
                  {[c.capturaEntrada && `recibidos («${c.carpetaEntrada}»)`, c.capturaSalida && `enviados («${c.carpetaSalida}»)`].filter(Boolean).join(" y ")}
                  {c.dependenciaId ? ` · ${nombreDep.get(c.dependenciaId) ?? "dependencia"}` : ""} · {(porCuenta.get(c.id) ?? 0).toLocaleString("es-CO")} correos capturados
                </p>
                <p className="mt-1 flex items-start gap-1.5 text-xs text-stone-600">
                  {c.ultimaRevision ? (
                    <>
                      {c.ultimaRevisionOk === false ? <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden /> : <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden />}
                      <span>Última revisión {formatearFechaHora(c.ultimaRevision)}: {c.ultimoResultado}</span>
                    </>
                  ) : (
                    "Sin revisiones todavía."
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <form action="/api/sgdea/captura-correo/cuentas" method="post">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="accion" value="revisar" />
                  <button className={BOTON} disabled={!c.activa}><Play className="h-3.5 w-3.5" aria-hidden /> Revisar</button>
                </form>
                <form action="/api/sgdea/captura-correo/cuentas" method="post">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="accion" value="alternar" />
                  <button className={BOTON}><Power className="h-3.5 w-3.5" aria-hidden /> {c.activa ? "Desactivar" : "Activar"}</button>
                </form>
                <form action="/api/sgdea/captura-correo/cuentas" method="post">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="accion" value="eliminar" />
                  <button className={`${BOTON} text-red-700`}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Quitar</button>
                </form>
              </div>
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-medium text-cdmb-700">Ajustar la cuenta</summary>
              <form action="/api/sgdea/captura-correo/cuentas" method="post" className="mt-3 grid gap-3 sm:grid-cols-3">
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="accion" value="guardar" />
                <Field label="Nombre de la cuenta"><input name="nombre" defaultValue={c.nombre ?? ""} className={CAMPO} /></Field>
                <Field label="Dependencia">
                  <select name="dependenciaId" defaultValue={c.dependenciaId ?? ""} className={CAMPO}>
                    <option value="">— Sin asignar —</option>
                    {dependencias.map((d) => (<option key={d.id} value={d.id}>{d.nombre}</option>))}
                  </select>
                </Field>
                <fieldset className="space-y-1 text-sm text-stone-700">
                  <legend className="text-sm font-medium text-stone-800">Capturar</legend>
                  <label className="flex items-center gap-2"><input type="checkbox" name="capturaEntrada" defaultChecked={c.capturaEntrada} /> Mensajes recibidos</label>
                  <label className="flex items-center gap-2"><input type="checkbox" name="capturaSalida" defaultChecked={c.capturaSalida} /> Mensajes enviados</label>
                </fieldset>
                <Field label="Carpeta de recibidos a radicar"><input name="carpetaEntrada" defaultValue={c.carpetaEntrada} className={CAMPO} /></Field>
                <Field label="Carpeta de enviados a radicar"><input name="carpetaSalida" defaultValue={c.carpetaSalida} className={CAMPO} /></Field>
                <div className="sm:col-span-3">
                  <Field label="Clasificación (serie / subserie)">
                    <BuscadorSubserieTRD series={seriesBuscables} serieId={c.serieId ?? ""} subserieId={c.subserieId ?? ""} nameSerie="serieId" nameSubserie="subserieId" />
                  </Field>
                </div>
                <div className="sm:col-span-3"><button className="rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Guardar cambios</button></div>
              </form>
            </details>
          </Panel>
        ))}
      </div>

      <Panel>
        <Sub>Revisiones recientes</Sub>
        <p className="mt-1 text-xs text-stone-500">El servidor revisa las carpetas de radicación de las cuentas activas cada 10 minutos. Los correos cargados a mano desde «Captura de correo» suman {manuales.toLocaleString("es-CO")}.</p>
        {ejecuciones.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">Aún no hay revisiones.</p>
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
