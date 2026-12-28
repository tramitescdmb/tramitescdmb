import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Banknote, CalendarCheck2, Clock3, FileClock, Hourglass, Inbox, Timer, Undo2, Unlink, Users, Workflow, XCircle } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederContratacion } from "@/lib/permisos";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { formatearFecha } from "@/lib/fecha";
import { ETIQUETA_ESTADO_INFORME } from "@/lib/gecon-informe-mes";
import type { EstadoInformeMensual } from "@/generated/prisma/client";
import {
  ETIQUETA_SEMAFORO,
  filtrarFilas,
  pagoMensualCdCps,
  puedeVerSeguimientoCdCps,
  seguimientoCdCps,
  type FiltrosSeguimiento,
  type Semaforo,
} from "@/lib/gecon-seguimiento";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { CabeceraTablero, Chip, Indicador, TarjetaTablero, VacioTablero, type TonoTablero } from "@/components/tablero";

const TONO_SEMAFORO: Record<Semaforo, TonoTablero> = { ROJO: "rojo", AMBAR: "ambar", VERDE: "verde", GRIS: "neutro" };
const PUNTO_SEMAFORO: Record<Semaforo, string> = { ROJO: "bg-red-500", AMBAR: "bg-amber-400", VERDE: "bg-emerald-400", GRIS: "bg-stone-300" };
const CAMPO = "rounded-lg border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const dias = (n: number | null) => (n === null ? "—" : `${n} d`);
const TONO_INFORME: Record<EstadoInformeMensual, TonoTablero> = {
  PENDIENTE: "neutro",
  ENVIADO: "cielo",
  DEVUELTO: "rojo",
  REVISADO: "violeta",
  APROBADO: "verde",
  RECHAZADO: "rojo",
};

function textoFiltro(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s?.trim() ? s.trim() : undefined;
}

export default async function SeguimientoCdCpsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederContratacion(permisos)) redirect("/");
  if (!puedeVerSeguimientoCdCps(permisos)) {
    return <AccesoRestringido titulo="Seguimiento CD-CPS" volverHref="/contratacion/panel" volverLabel="Volver al panel" />;
  }

  const sp = await searchParams;
  const filtros: FiltrosSeguimiento = {
    dependencia: textoFiltro(sp.dependencia),
    asignado: textoFiltro(sp.asignado),
    paso: textoFiltro(sp.paso),
    semaforo: textoFiltro(sp.semaforo),
  };
  const [s, pago] = await Promise.all([seguimientoCdCps(permisos, await getCalendarioLaboral()), pagoMensualCdCps(permisos)]);
  const ind = s.indicadores;
  const visibles = filtrarFilas(s.filas, filtros);
  const hayFiltro = Object.values(filtros).some(Boolean);

  const dependencias = [...new Map(s.filas.map((f) => [f.dependenciaId, f.dependencia])).entries()].sort((a, b) => a[1].localeCompare(b[1], "es"));
  const asignados = [...new Map(s.filas.flatMap((f) => f.asignados.map((a) => [a.id, a.nombre] as const))).entries()].sort((a, b) =>
    a[1].localeCompare(b[1], "es")
  );
  const pasos = [...new Set(s.filas.map((f) => f.paso).filter((p): p is string => Boolean(p)))].sort((a, b) => a.localeCompare(b, "es"));

  return (
    <section className="space-y-4">
      <CabeceraTablero
        antetitulo="Prestación de servicios (A-BS-PR29)"
        titulo="Seguimiento CD-CPS"
        descripcion="Dónde va cada contrato de prestación de servicios, quién tiene el paso y desde cuándo. Los términos se cuentan en días hábiles."
      >
        {ind.solicitudes && (
          <>
            <Indicador icon={FileClock} valor={ind.solicitudes.borrador} etiqueta="Solicitudes en preparación" tono="neutro" href="/contratacion/prestacion-servicios" />
            <Indicador icon={Inbox} valor={ind.solicitudes.radicadas} etiqueta="Solicitudes radicadas" tono="cdmb" href="/contratacion/prestacion-servicios" />
            <Indicador
              icon={Undo2}
              valor={ind.solicitudes.devueltas}
              etiqueta="Solicitudes devueltas"
              tono="neutro"
              alerta={ind.solicitudes.devueltas > 0}
              href="/contratacion/prestacion-servicios"
            />
          </>
        )}
        <Indicador icon={Workflow} valor={ind.enCurso} etiqueta="Contratos en curso" tono="cdmb" />
        <Indicador icon={AlertTriangle} valor={ind.vencidos} etiqueta="Pasos vencidos" tono="neutro" alerta={ind.vencidos > 0} href="?semaforo=ROJO" />
        <Indicador icon={Hourglass} valor={ind.porVencer} etiqueta="Por vencer" detalle="Hoy o el siguiente día hábil" tono={ind.porVencer > 0 ? "ambar" : "neutro"} href="?semaforo=AMBAR" />
        <Indicador icon={CalendarCheck2} valor={ind.legalizadosMes} etiqueta="Legalizados en el mes" detalle={`${ind.legalizados} en total`} tono="cdmb" />
        <Indicador
          icon={Unlink}
          valor={ind.sinEnlaceSecop}
          etiqueta="Sin enlace con SECOP II"
          detalle="Contrato aceptado y sin el número de SECOP II"
          tono="neutro"
          alerta={ind.sinEnlaceSecop > 0}
          href="/contratacion/panel#sin-enlace-secop"
        />
        <Indicador icon={XCircle} valor={ind.rechazados} etiqueta="Rechazados por PAA o CDP" detalle={`${ind.rechazadosMes} en el mes`} tono="neutro" />
        <Indicador
          icon={Timer}
          valor={dias(ind.duracionDesdeAceptacion)}
          etiqueta="De la aceptación a la legalización"
          detalle={ind.duracionDesdeSolicitud !== null ? `${ind.duracionDesdeSolicitud} d desde la solicitud` : "Promedio en días hábiles"}
          tono="cdmb"
        />
      </CabeceraTablero>

      <TarjetaTablero
        icon={Workflow}
        tono="cdmb"
        titulo="Contratos en curso"
        descripcion="Los vencidos primero. Semáforo: verde en término, ámbar si vence hoy o el siguiente día hábil, rojo vencido, gris sin término (pasos que dependen del cronograma de SECOP II)."
        contador={visibles.length}
        sinRelleno
      >
        <form method="get" className="flex flex-wrap items-center gap-2 border-b border-stone-100 px-5 py-3">
          <select name="dependencia" defaultValue={filtros.dependencia ?? ""} className={CAMPO} aria-label="Dependencia">
            <option value="">Todas las dependencias</option>
            {dependencias.map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </select>
          <select name="asignado" defaultValue={filtros.asignado ?? ""} className={CAMPO} aria-label="Personal asignado">
            <option value="">Todo el personal asignado</option>
            {asignados.map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </select>
          <select name="paso" defaultValue={filtros.paso ?? ""} className={CAMPO} aria-label="Paso">
            <option value="">Todos los pasos</option>
            {pasos.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select name="semaforo" defaultValue={filtros.semaforo ?? ""} className={CAMPO} aria-label="Semáforo">
            <option value="">Todo el semáforo</option>
            {(Object.keys(ETIQUETA_SEMAFORO) as Semaforo[]).map((k) => (
              <option key={k} value={k}>
                {ETIQUETA_SEMAFORO[k]}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-50">
            Filtrar
          </button>
          {hayFiltro && (
            <Link href="/contratacion/panel/seguimiento" className="text-sm font-medium text-cdmb-700 hover:underline">
              Quitar filtros
            </Link>
          )}
        </form>
        {visibles.length === 0 ? (
          <VacioTablero>{hayFiltro ? "Ningún contrato cumple los filtros." : "No hay contratos CD-CPS en curso."}</VacioTablero>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-sm">
              <thead className="bg-stone-50 text-left text-xs font-medium text-stone-500">
                <tr>
                  <th className="px-5 py-2">Contrato</th>
                  <th className="px-3 py-2">Dependencia</th>
                  <th className="px-3 py-2">Personal asignado</th>
                  <th className="px-3 py-2">Paso actual</th>
                  <th className="px-3 py-2">Responsable del paso</th>
                  <th className="px-3 py-2 text-right">En el paso</th>
                  <th className="px-5 py-2">Semáforo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visibles.map((f) => (
                  <tr key={f.id} className="align-top hover:bg-stone-50">
                    <td className="max-w-[260px] px-5 py-2.5">
                      <Link href={f.href} className="font-medium text-cdmb-700 hover:underline">
                        {f.etiqueta}
                      </Link>
                      <span className="block truncate text-xs text-stone-400" title={f.objeto}>
                        {f.objeto}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-stone-600">{f.dependencia}</td>
                    <td className="px-3 py-2.5 text-stone-600">{f.asignados.map((a) => a.nombre).join(", ") || "Sin asignar"}</td>
                    <td className="px-3 py-2.5 text-stone-800">{f.paso ?? <span className="text-stone-400">Sin flujo en curso</span>}</td>
                    <td className="px-3 py-2.5 text-stone-600">{f.responsable}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-stone-600">
                      {dias(f.diasEnPaso)}
                      {f.desde && <span className="block text-xs text-stone-400">desde {formatearFecha(f.desde)}</span>}
                    </td>
                    <td className="px-5 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`h-2.5 w-2.5 flex-none rounded-full ${PUNTO_SEMAFORO[f.semaforo]}`} aria-hidden />
                        <Chip tono={TONO_SEMAFORO[f.semaforo]}>{f.semaforo === "GRIS" ? "Sin término" : f.semaforo === "ROJO" ? "Vencido" : f.semaforo === "AMBAR" ? "Por vencer" : "En término"}</Chip>
                      </span>
                      {f.limite && <span className="block text-xs text-stone-400">hasta {formatearFecha(f.limite)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </TarjetaTablero>

      <TarjetaTablero
        icon={Banknote}
        tono="cdmb"
        titulo="Pago mensual (etapa contractual)"
        descripcion={`Por cada contrato en ejecución, el mes más antiguo ya empezado cuyo pago no está aprobado en GECON ni pagado en SECOP II, y quién lo tiene. Con el contratista: ${pago.indicadores.conElContratista} · con el supervisor: ${pago.indicadores.conElSupervisor} · por aprobar el pago: ${pago.indicadores.porAprobar} · al día: ${pago.indicadores.alDia}.`}
        contador={pago.filas.length}
        sinRelleno
      >
        {pago.filas.length === 0 ? (
          <VacioTablero>No hay contratos CD-CPS en la etapa Contractual.</VacioTablero>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-stone-50 text-left text-xs font-medium text-stone-500">
                <tr>
                  <th className="px-5 py-2">Contrato</th>
                  <th className="px-3 py-2">Contratista</th>
                  <th className="px-3 py-2">Supervisor</th>
                  <th className="px-3 py-2">Mes</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2">Lo tiene</th>
                  <th className="px-5 py-2 text-right">Pagos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {pago.filas.map((f) => (
                  <tr key={f.id} className="align-top hover:bg-stone-50">
                    <td className="max-w-[240px] px-5 py-2.5">
                      <Link href={f.href} className="font-medium text-cdmb-700 hover:underline">
                        {f.etiqueta}
                      </Link>
                      <span className="block truncate text-xs text-stone-400" title={f.objeto}>
                        {f.objeto}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-stone-600">{f.contratista}</td>
                    <td className="px-3 py-2.5 text-stone-600">{f.supervisores}</td>
                    <td className="px-3 py-2.5 text-stone-800">
                      {f.mes ? (
                        <>
                          Mes {f.mes.numero}
                          <span className="block text-xs text-stone-400">{f.mes.rango}</span>
                        </>
                      ) : (
                        <span className="text-stone-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {f.mes ? <Chip tono={TONO_INFORME[f.mes.estado]}>{ETIQUETA_ESTADO_INFORME[f.mes.estado]}</Chip> : <Chip tono="cdmb">Al día</Chip>}
                      {f.mes?.desde && <span className="block text-xs text-stone-400">desde {formatearFecha(f.mes.desde)}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-stone-600">{f.mes?.loTiene ?? "—"}</td>
                    <td className="px-5 py-2.5 text-right tabular-nums text-stone-600">
                      {f.aprobados} de {f.meses} aprobados
                      <span className="block text-xs text-stone-400">{f.pagados} pagados en SECOP II</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </TarjetaTablero>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {s.carga && (
          <TarjetaTablero icon={Users} tono="cdmb" titulo="Carga por responsable" descripcion="Pasos en curso de cada persona o rol, y cuántos vencidos." contador={s.carga.length} sinRelleno>
            {s.carga.length === 0 ? (
              <VacioTablero>Nadie tiene pasos de CD-CPS en curso.</VacioTablero>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-stone-50 text-left text-xs font-medium text-stone-500">
                  <tr>
                    <th className="px-5 py-2">Persona o rol</th>
                    <th className="px-3 py-2 text-right">Pasos</th>
                    <th className="px-3 py-2 text-right">Por vencer</th>
                    <th className="px-5 py-2 text-right">Vencidos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {s.carga.map((c) => (
                    <tr key={c.clave}>
                      <td className="px-5 py-2 text-stone-800">
                        {c.esRol ? (
                          c.nombre
                        ) : (
                          <Link href={`?asignado=${encodeURIComponent(c.clave)}`} className="hover:underline">
                            {c.nombre}
                          </Link>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{c.pasos}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-amber-700">{c.porVencer || "—"}</td>
                      <td className={`px-5 py-2 text-right tabular-nums ${c.vencidos ? "font-semibold text-red-700" : "text-stone-400"}`}>{c.vencidos || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </TarjetaTablero>
        )}

        <TarjetaTablero
          icon={Clock3}
          tono="ambar"
          titulo="Tiempos por paso"
          descripcion={s.tiempos ? `Promedio en días hábiles contra el término · ${s.tiempos.flujo}` : "Promedio en días hábiles contra el término."}
          sinRelleno
          className={s.carga ? "" : "lg:col-span-2"}
        >
          {!s.tiempos ? (
            <VacioTablero>Todavía no hay pasos completados.</VacioTablero>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs font-medium text-stone-500">
                <tr>
                  <th className="px-5 py-2">Paso</th>
                  <th className="px-3 py-2 text-right">Término</th>
                  <th className="px-3 py-2 text-right">Promedio</th>
                  <th className="px-3 py-2 text-right">Máximo</th>
                  <th className="px-5 py-2 text-right">Fuera de término</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {s.tiempos.pasos.map((p) => {
                  const fuera = Boolean(p.slaDiasHabiles && p.tiempo && p.tiempo.promedioDias > p.slaDiasHabiles);
                  return (
                    <tr key={p.id}>
                      <td className="px-5 py-2 text-stone-800">{p.nombre}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-stone-500">{p.slaDiasHabiles ? `${p.slaDiasHabiles} d` : "—"}</td>
                      <td className={`px-3 py-2 text-right tabular-nums ${fuera ? "font-semibold text-red-700" : ""}`}>{p.tiempo ? `${p.tiempo.promedioDias} d` : "—"}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-stone-500">{p.tiempo ? `${p.tiempo.maximoDias} d` : "—"}</td>
                      <td className="px-5 py-2 text-right tabular-nums text-stone-500">{p.tiempo ? `${p.tiempo.fueraDeTermino} de ${p.tiempo.veces}` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </TarjetaTablero>
      </div>
    </section>
  );
}
