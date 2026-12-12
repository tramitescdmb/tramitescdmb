import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { CheckCircle2, CircleAlert, FolderCog, MailCheck, MailPlus, Play, Power, Trash2 } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { BuscadorSubserieTRD } from "@/components/BuscadorSubserieTRD";
import { BuzonDibujado, FlujoCorreo } from "@/components/captura-correo/Visuales";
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

function Estado({ ok, titulo, detalle }: { ok: boolean | null; titulo: string; detalle: string }) {
  const tono = ok === null ? "border-stone-200 bg-white" : ok ? "border-emerald-200 bg-emerald-50/60" : "border-amber-300 bg-amber-50";
  return (
    <div className={`flex items-start gap-2.5 rounded-lg border p-3 ${tono}`}>
      {ok === false ? <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden /> : <CheckCircle2 className={`mt-0.5 h-5 w-5 shrink-0 ${ok ? "text-emerald-600" : "text-stone-300"}`} aria-hidden />}
      <div className="min-w-0">
        <p className="text-sm font-semibold text-stone-900">{titulo}</p>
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
  const manuales = await db.correoCapturado.count({ where: { cuentaId: null } });
  const seriesBuscables = series.map((s) => ({ id: s.id, codigo: s.codigo, nombre: s.nombre, dependenciaId: s.dependenciaId, dependenciaNombre: s.dependencia?.nombre ?? null, subseries: s.subseries.map(subserieBuscable) }));
  const nombreDep = new Map(dependencias.map((d) => [d.id, d.nombre]));
  const ultimaProgramada = ejecuciones.find((e) => e.origen !== "manual" && e.fin !== null);
  const programadaAlDia = revisionProgramadaAlDia(ultimaProgramada?.inicio);
  const activas = cuentas.filter((c) => c.activa).length;

  return (
    <div className="space-y-5">
      <TituloSeccion
        icon={MailCheck}
        contador={cuentas.length}
        descripcion="Convierta un buzón de correo de la entidad en una ventanilla de radicación: lo que las personas dejan en una carpeta se radica automáticamente, sin copiar el buzón."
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

      <section aria-labelledby="como-funciona">
        <h2 id="como-funciona" className="mb-2 text-sm font-semibold text-stone-800">Cómo funciona</h2>
        <FlujoCorreo />
      </section>

      <section aria-label="Estado del servicio" className="grid gap-3 md:grid-cols-3">
        <Estado ok={correoListo} titulo="Correo institucional" detalle={correoListo ? "Conectado con Microsoft 365." : "No está configurado. Sin esta conexión no se pueden leer buzones."} />
        <Estado
          ok={cuentas.length === 0 ? null : programadaAlDia}
          titulo="Revisión automática"
          detalle={
            cuentas.length === 0
              ? "Se activa al conectar el primer buzón; corre cada 10 minutos."
              : ultimaProgramada
                ? programadaAlDia
                  ? `Funcionando. Última revisión ${formatearFechaHora(ultimaProgramada.inicio)}.`
                  : `Última revisión programada ${formatearFechaHora(ultimaProgramada.inicio)}: hace más de 30 minutos. Use «Revisar ahora» y avise a soporte técnico.`
                : "Aún no se ha ejecutado. Use «Revisar ahora» para probar y avise a soporte técnico si no arranca sola."
          }
        />
        <Estado ok={cuentas.length === 0 ? null : activas > 0} titulo="Buzones conectados" detalle={cuentas.length === 0 ? "Ninguno todavía." : `${activas} activo(s) de ${cuentas.length}. ${manuales.toLocaleString("es-CO")} correo(s) cargados a mano.`} />
      </section>

      {cuentas.map((c) => (
        <Panel key={c.id}>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
            <BuzonDibujado correo={c.correo} recibidos={c.capturaEntrada} enviados={c.capturaSalida} carpetaEntrada={c.carpetaEntrada} carpetaSalida={c.carpetaSalida} />
            <div className="min-w-0 space-y-3">
              <div>
                <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-stone-900">
                  {c.nombre ?? c.correo}
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${c.activa ? "bg-emerald-50 text-emerald-800" : "bg-stone-100 text-stone-600"}`}>{c.activa ? "Activa" : "Desactivada"}</span>
                </p>
                {c.nombre && <p className="text-xs text-stone-500">{c.correo}</p>}
                <p className="mt-1 text-xs text-stone-600">
                  Radica {[c.capturaEntrada && "lo recibido", c.capturaSalida && "lo enviado"].filter(Boolean).join(" y ")}
                  {c.dependenciaId ? ` · ${nombreDep.get(c.dependenciaId) ?? "dependencia"}` : ""} · {(porCuenta.get(c.id) ?? 0).toLocaleString("es-CO")} correos radicados
                </p>
              </div>
              <p className="flex items-start gap-1.5 rounded-md bg-stone-50 px-3 py-2 text-xs text-stone-700">
                {c.ultimaRevision ? (
                  <>
                    {c.ultimaRevisionOk === false ? <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />}
                    <span>{formatearFechaHora(c.ultimaRevision)} · {c.ultimoResultado}</span>
                  </>
                ) : (
                  "Aún sin revisar. Pulse «Preparar buzón» para crear las carpetas y comprobar el acceso."
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                <form action={API} method="post">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="accion" value="preparar" />
                  <button className={`${BOTON} border-vivo-300 bg-vivo-50 text-vivo-800 hover:bg-vivo-100`}><FolderCog className="h-3.5 w-3.5" aria-hidden /> Preparar buzón</button>
                </form>
                <form action={API} method="post">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="accion" value="revisar" />
                  <button className={BOTON} disabled={!c.activa}><Play className="h-3.5 w-3.5" aria-hidden /> Revisar ahora</button>
                </form>
                <form action={API} method="post">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="accion" value="alternar" />
                  <button className={BOTON}><Power className="h-3.5 w-3.5" aria-hidden /> {c.activa ? "Desactivar" : "Activar"}</button>
                </form>
                <form action={API} method="post">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="accion" value="eliminar" />
                  <button className={`${BOTON} text-red-700`}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Quitar</button>
                </form>
              </div>
              <details>
                <summary className="cursor-pointer text-xs font-medium text-cdmb-700">Ajustar el buzón</summary>
                <form action={API} method="post" className="mt-3 grid gap-3 sm:grid-cols-2">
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
                    <label className="flex items-center gap-2"><input type="checkbox" name="capturaEntrada" defaultChecked={c.capturaEntrada} /> Lo recibido</label>
                    <label className="flex items-center gap-2"><input type="checkbox" name="capturaSalida" defaultChecked={c.capturaSalida} /> Lo enviado</label>
                  </fieldset>
                  <div className="grid gap-3">
                    <Field label="Carpeta de recibidos"><input name="carpetaEntrada" defaultValue={c.carpetaEntrada} className={CAMPO} /></Field>
                    <Field label="Carpeta de enviados"><input name="carpetaSalida" defaultValue={c.carpetaSalida} className={CAMPO} /></Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Clasificación (serie / subserie)">
                      <BuscadorSubserieTRD series={seriesBuscables} serieId={c.serieId ?? ""} subserieId={c.subserieId ?? ""} nameSerie="serieId" nameSubserie="subserieId" />
                    </Field>
                  </div>
                  <div className="sm:col-span-2"><button className="rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Guardar cambios</button></div>
                </form>
              </details>
            </div>
          </div>
        </Panel>
      ))}

      <Panel>
        <div className="flex items-center gap-2">
          <MailPlus className="h-5 w-5 text-vivo-600" aria-hidden />
          <Sub>{cuentas.length === 0 ? "Conecte su primer buzón" : "Conectar otro buzón"}</Sub>
        </div>
        <p className="mt-1 text-xs text-stone-500">Escriba la dirección y pulse el botón. El SGDEA crea en ese buzón las carpetas «Radicar recibidos» y «Radicados»; usted no tiene que crear nada en el correo.</p>
        <form action={API} method="post" className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <input type="hidden" name="accion" value="crear" />
          <div className="space-y-3">
            <Field label="1. Dirección del buzón" required help="Cualquier buzón de Microsoft 365 de la entidad: correspondencia, atención al ciudadano, una dependencia.">
              <input name="correo" type="email" required className={CAMPO} placeholder="correspondencia@entidad.gov" />
            </Field>
            <fieldset className="space-y-2 text-sm text-stone-700">
              <legend className="text-sm font-medium text-stone-800">2. Qué se radica desde este buzón</legend>
              <label className="flex items-start gap-2 rounded-md border border-stone-200 p-2.5 has-[:checked]:border-vivo-400 has-[:checked]:bg-vivo-50/50"><input type="checkbox" name="capturaEntrada" defaultChecked className="mt-0.5" /><span><b>Lo recibido</b><br /><span className="text-xs text-stone-500">Carpeta «Radicar recibidos»: comunicaciones que llegan a la entidad.</span></span></label>
              <label className="flex items-start gap-2 rounded-md border border-stone-200 p-2.5 has-[:checked]:border-vivo-400 has-[:checked]:bg-vivo-50/50"><input type="checkbox" name="capturaSalida" className="mt-0.5" /><span><b>Lo enviado</b><br /><span className="text-xs text-stone-500">Carpeta «Radicar enviados»: respuestas que la entidad manda por correo.</span></span></label>
            </fieldset>
          </div>
          <div className="space-y-3">
            <BuzonDibujado correo="correspondencia@entidad.gov" recibidos enviados={false} carpetaEntrada="Radicar recibidos" carpetaSalida="Radicar enviados" />
            <p className="text-xs text-stone-500">Así se verá el buzón una vez conectado.</p>
          </div>
          <details className="md:col-span-2">
            <summary className="cursor-pointer text-sm font-medium text-cdmb-700">3. Opciones (todas opcionales)</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Nombre del buzón" help="Cómo se muestra en esta pantalla.">
                <input name="nombre" className={CAMPO} placeholder="Correspondencia general" />
              </Field>
              <Field label="Dependencia" help="Destino de lo recibido u origen de lo enviado.">
                <select name="dependenciaId" className={CAMPO} defaultValue="">
                  <option value="">— Sin asignar —</option>
                  {dependencias.map((d) => (<option key={d.id} value={d.id}>{d.nombre}</option>))}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Clasificación (serie / subserie)" help="Los radicados de este buzón quedan en esa serie y subserie.">
                  <BuscadorSubserieTRD series={seriesBuscables} nameSerie="serieId" nameSubserie="subserieId" />
                </Field>
              </div>
              <Field label="Nombre de la carpeta de recibidos"><input name="carpetaEntrada" defaultValue="Radicar recibidos" className={CAMPO} /></Field>
              <Field label="Nombre de la carpeta de enviados"><input name="carpetaSalida" defaultValue="Radicar enviados" className={CAMPO} /></Field>
            </div>
          </details>
          <div className="md:col-span-2">
            <button className="inline-flex items-center gap-2 rounded-md bg-vivo-600 px-4 py-2 text-sm font-medium text-white hover:bg-vivo-700"><MailPlus className="h-4 w-4" aria-hidden /> Conectar y preparar buzón</button>
            <p className="mt-2 text-xs text-stone-500">Requisito único, a cargo de quien administra Microsoft 365: dar a la aplicación de correo institucional el permiso «Mail.ReadWrite» sobre ese buzón. Si falta, esta pantalla lo avisa con ese mismo nombre.</p>
          </div>
        </form>
      </Panel>

      <Panel>
        <Sub>Revisiones recientes</Sub>
        <p className="mt-1 text-xs text-stone-500">El servidor revisa las carpetas de radicación de los buzones activos cada 10 minutos.</p>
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
