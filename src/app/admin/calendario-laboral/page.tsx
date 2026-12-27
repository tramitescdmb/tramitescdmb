import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarOff, CalendarDays, Plus, Trash2 } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { listarDiasNoLaborados, ETIQUETA_DIA_SEMANA, ORDEN_DIAS_SEMANA } from "@/lib/calendario-laboral";
import { festivosColombiaDetalle, horasDeJornada } from "@/lib/dias-habiles";
import { Field, SectionHelp } from "@/components/Field";
import { CabeceraTablero } from "@/components/tablero";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { formatearFechaSolo } from "@/lib/fecha";
import { partesColombia } from "@/lib/planeador";

const inputCls = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

export default async function CalendarioLaboralPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; anio?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.rol !== "ADMIN") return <AccesoRestringido titulo="Calendario laboral" quien="administrador del sistema" volverHref="/" volverLabel="Ir al inicio" />;

  const sp = await searchParams;
  const [config, dias] = await Promise.all([getConfiguracionSitio(), listarDiasNoLaborados()]);
  const jornada = new Set(config.jornadaDiasSemana);
  const partida = Boolean(config.jornadaHoraInicioTarde && config.jornadaHoraFinTarde);
  const horasDia = horasDeJornada({
    inicio: config.jornadaHoraInicio,
    fin: config.jornadaHoraFin,
    inicioTarde: config.jornadaHoraInicioTarde,
    finTarde: config.jornadaHoraFinTarde,
  });

  const hoyIso = partesColombia(new Date()).fecha;
  const anioActual = Number(hoyIso.slice(0, 4));
  const pedido = Number(sp.anio);
  const anio = Number.isInteger(pedido) && pedido >= 2000 && pedido <= 2100 ? pedido : anioActual;
  const aniosFestivos = [...new Set([anioActual - 1, anioActual, anioActual + 1, anioActual + 2, anio])].sort((a, b) => a - b);
  const festivos = festivosColombiaDetalle(anio);
  const delAnio = dias.filter((d) => d.activo && new Date(d.fecha).getUTCFullYear() === anio);
  const noLaboradosDelAnio = delAnio.filter((d) => !d.habil).length;
  const habilesPorFecha = new Map(delAnio.filter((d) => d.habil).map((d) => [new Date(d.fecha).toISOString().slice(0, 10), d.motivo]));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <CabeceraTablero
        icon={CalendarDays}
        titulo="Calendario laboral"
        descripcion="Jornada de la entidad, días no laborados y días hábiles por decisión de la entidad. Rige en toda la plataforma: los términos de ley de PQRSD y memorandos, los plazos de los flujos de trabajo y de los trámites, las métricas de tiempo y el horario en que salen los correos a funcionarios y contratistas. Los festivos de ley de Colombia ya se descuentan solos."
      />

      {sp.ok && <div className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
          <CalendarDays className="h-4 w-4 text-cdmb-600" aria-hidden /> Jornada laboral
        </h3>
        <SectionHelp>
          Los <strong>días de la semana</strong> marcados cuentan como hábiles para los términos. Si la
          jornada es <strong>partida</strong> (ej. 8–12 y 2–6), llene también el bloque de la tarde; déjelo
          vacío si es continua. El horario alimenta las métricas de tiempo de toda la plataforma, y los correos a
          funcionarios y contratistas (alertas de vencimiento, firmas, asignaciones) solo salen dentro de él; lo que se
          genera fuera sale al comenzar la siguiente jornada hábil. Los avisos al administrador y a los ciudadanos salen siempre.
        </SectionHelp>
        <form action="/api/calendario-laboral/jornada" method="post" className="mt-3 space-y-4">
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {ORDEN_DIAS_SEMANA.map((d) => (
              <label key={d} className="flex items-center gap-1.5 text-sm text-stone-700">
                <input type="checkbox" name="dia" value={d} defaultChecked={jornada.has(d)} className="rounded border-stone-200" />
                {ETIQUETA_DIA_SEMANA[d]}
              </label>
            ))}
          </div>
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-[auto_1fr_1fr] sm:items-end">
            <span className="text-xs font-medium text-stone-500 sm:pb-2">Mañana</span>
            <Field label="Inicio">
              <input type="time" name="horaInicio" defaultValue={config.jornadaHoraInicio} required className={inputCls} />
            </Field>
            <Field label="Fin">
              <input type="time" name="horaFin" defaultValue={config.jornadaHoraFin} required className={inputCls} />
            </Field>
            <span className="text-xs font-medium text-stone-500 sm:pb-2">Tarde <span className="font-normal text-stone-400">(opcional)</span></span>
            <Field label="Inicio">
              <input type="time" name="horaInicioTarde" defaultValue={config.jornadaHoraInicioTarde ?? ""} className={inputCls} />
            </Field>
            <Field label="Fin">
              <input type="time" name="horaFinTarde" defaultValue={config.jornadaHoraFinTarde ?? ""} className={inputCls} />
            </Field>
          </div>
          <p className="text-xs text-stone-500">
            Jornada actual: <strong className="text-stone-700">{jornada.size} días/semana</strong>
            {partida
              ? ` · partida (${config.jornadaHoraInicio}–${config.jornadaHoraFin} y ${config.jornadaHoraInicioTarde}–${config.jornadaHoraFinTarde})`
              : ` · continua (${config.jornadaHoraInicio}–${config.jornadaHoraFin})`}
            {horasDia > 0 && ` · ${horasDia.toLocaleString("es-CO")} h/día`}
          </p>
          <button type="submit" className="rounded-md bg-acento-200 px-4 py-2 text-sm font-medium text-acento-950 hover:bg-acento-300">Guardar jornada</button>
        </form>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
          <CalendarOff className="h-4 w-4 text-cdmb-600" aria-hidden /> Excepciones del calendario
        </h3>
        <SectionHelp>
          <strong>Día no laborado</strong>: un día hábil que no cuenta (día compensado, puente interno, cierre).{" "}
          <strong>Día hábil</strong>: un festivo o fin de semana que sí cuenta, por ejemplo cuando se labora un festivo para
          descansar otro día. Al registrar, desactivar o eliminar una excepción, los vencimientos de las PQRSD y memorandos en
          curso que incluyen ese día se corren un día hábil, para que los días de respuesta no cambien; los plazos de los
          flujos de trabajo se calculan solos con el calendario vigente.
        </SectionHelp>
        <form action="/api/calendario-laboral/dia" method="post" className="mt-3 flex flex-wrap items-end gap-3">
          <Field label="Fecha" required>
            <input type="date" name="fecha" min={hoyIso} required className={inputCls} />
          </Field>
          <Field label="Tipo" required>
            <select name="tipo" defaultValue="NO_LABORADO" className={inputCls}>
              <option value="NO_LABORADO">Día no laborado</option>
              <option value="HABIL">Día hábil</option>
            </select>
          </Field>
          <div className="min-w-[220px] flex-1">
            <Field label="Motivo" required>
              <input name="motivo" placeholder="Ej. Se labora el festivo y se descansa el 24 de diciembre" required className={inputCls} />
            </Field>
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-acento-200 px-4 py-2 text-sm font-medium text-acento-950 hover:bg-acento-300">
            <Plus className="h-3.5 w-3.5" aria-hidden /> Agregar
          </button>
        </form>

        {dias.length === 0 ? (
          <p className="mt-3 text-sm text-stone-400">No hay excepciones registradas.</p>
        ) : (
          <div className="mt-3 overflow-hidden rounded-lg border border-stone-200">
            <table className="tabla-listado w-full text-sm">
              <thead className="bg-stone-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                <tr><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Motivo</th><th className="px-3 py-2">Estado</th><th className="px-3 py-2"></th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {dias.map((d) => (
                  <tr key={d.id} className={d.activo ? "" : "opacity-50"}>
                    <td className="px-3 py-2 text-stone-700">{formatearFechaSolo(d.fecha)}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-sm px-2 py-0.5 text-xs ${d.habil ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-700"}`}>
                        {d.habil ? "Día hábil" : "No laborado"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-stone-600">{d.motivo}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-sm px-2 py-0.5 text-xs ${d.activo ? "bg-green-50 text-green-700" : "bg-stone-100 text-stone-500"}`}>
                        {d.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-3">
                        <form action={`/api/calendario-laboral/dia/${d.id}`} method="post">
                          <input type="hidden" name="accion" value="toggle" />
                          <input type="hidden" name="activo" value={d.activo ? "false" : "true"} />
                          <button className="text-xs font-medium text-cdmb-700 hover:underline">{d.activo ? "Desactivar" : "Activar"}</button>
                        </form>
                        <form action={`/api/calendario-laboral/dia/${d.id}`} method="post">
                          <input type="hidden" name="accion" value="eliminar" />
                          <button className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"><Trash2 className="h-3 w-3" aria-hidden />Eliminar</button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section id="festivos" className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-stone-900">Festivos de ley {anio}</h3>
          <div className="flex flex-wrap gap-1.5">
            {aniosFestivos.map((a) => (
              <Link
                key={a}
                href={`/admin/calendario-laboral?anio=${a}#festivos`}
                className={`rounded-full px-3 py-1 text-xs font-medium ${a === anio ? "bg-cdmb-200 text-cdmb-950" : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"}`}
              >
                {a}
              </Link>
            ))}
            <form action="/admin/calendario-laboral#festivos" method="get" className="flex items-center gap-1">
              <input
                type="number"
                name="anio"
                required
                min={2000}
                max={2100}
                placeholder={String(anioActual + 3)}
                aria-label="Ver festivos de otro año"
                className="w-20 rounded-full border border-stone-200 px-3 py-1 text-xs tabular-nums"
              />
              <button type="submit" className="rounded-full border border-stone-200 bg-white px-3 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50">
                Ver
              </button>
            </form>
          </div>
        </div>
        <SectionHelp>
          Se calculan solos para cualquier año con la Ley 51 de 1983 (Ley Emiliani), la Semana Santa de cada año y la Ley 2578
          de 2026 (Virgen de Chiquinquirá), y ya se descuentan de todos los términos: no hay que registrarlos. Si la entidad
          labora uno de ellos, regístrelo arriba como «Día hábil».
        </SectionHelp>
        <p className="mt-2 text-xs text-stone-500">
          {festivos.length} festivos de ley
          {noLaboradosDelAnio > 0 && ` · ${noLaboradosDelAnio} día(s) no laborado(s) de la entidad en ${anio}`}
          {habilesPorFecha.size > 0 && ` · ${habilesPorFecha.size} día(s) hábil(es) por decisión de la entidad en ${anio}`}
        </p>
        <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {festivos.map((f) => (
            <li key={f.fecha} className="flex justify-between gap-3 border-b border-stone-100 py-1 last:border-0">
              <span className="text-stone-700">
                {f.nombre}
                {habilesPorFecha.has(f.fecha) && (
                  <span className="ml-2 rounded-sm bg-sky-50 px-1.5 py-0.5 text-[11px] text-sky-700" title={habilesPorFecha.get(f.fecha)}>
                    Hábil por decisión de la entidad
                  </span>
                )}
              </span>
              <span className="tabular-nums text-stone-500">{new Date(`${f.fecha}T00:00:00Z`).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
