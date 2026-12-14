import { redirect } from "next/navigation";
import Link from "next/link";
import { headers } from "next/headers";
import { Activity, CheckCircle2, CircleAlert, DatabaseBackup, Gauge, HardDrive, Search, Timer } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { MedirTiempos } from "@/components/sgdea/MedirTiempos";
import { formatearFechaHora } from "@/lib/fecha";
import { almacenLocal } from "@/lib/almacen";
import { espacioEn } from "@/lib/sgdea-respaldo";
import { capacidadAsignadaDe, formatoBytes } from "@/lib/almacenamiento-espacio";
import {
  contarVolumen,
  ejecucionesDeProceso,
  estadoIndicesBusqueda,
  leerDisponibilidad,
  leerMedicion,
  LIMITE_INACTIVIDAD_ANIO_H,
  LIMITE_INACTIVIDAD_TRIMESTRE_H,
  OBJETIVO_RECUPERACION_SEGUNDOS,
  PROCESO_MEDICION,
  segundosDeRestauracion,
} from "@/lib/indicadores-servicio";

export const dynamic = "force-dynamic";

/** Número sin ceros de relleno: «100», «99,9», «0,25». */
const numero = (n: number, decimales: number) => n.toLocaleString("es-CO", { maximumFractionDigits: decimales });
/** Porcentaje que nunca se redondea hacia arriba: 99,996 % se muestra «99,99 %», no «100 %». */
const porcentaje = (n: number) => `${numero(Math.floor(n * 100) / 100, 2)} %`;

function gb(mb: number) {
  return mb >= 1048576 ? `${numero(mb / 1048576, 2)} TB` : `${numero(mb / 1024, 1)} GB`;
}

function segundos(s: number) {
  return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}

function Marca({ cumple }: { cumple: boolean }) {
  return cumple ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Cumple
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
      <CircleAlert className="h-3.5 w-3.5" aria-hidden /> Revisar
    </span>
  );
}

function Tarjeta({ titulo, valor, detalle }: { titulo: string; valor: string; detalle?: string }) {
  return (
    <div className="rounded-md border border-stone-200 bg-white px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-stone-500">{titulo}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-stone-900">{valor}</p>
      {detalle && <p className="text-xs text-stone-500">{detalle}</p>}
    </div>
  );
}

export default async function IndicadoresServicioPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    await registrarAccesoDenegadoSeccion("Indicadores de servicio", session, await headers());
    redirect("/correspondencia");
  }
  const raiz = almacenLocal();
  const [disp, restauraciones, respaldos, copiasSgdea, mediciones, volumen, indices, espacioDocs] = await Promise.all([
    leerDisponibilidad(),
    ejecucionesDeProceso("prueba-restauracion", 6),
    ejecucionesDeProceso("respaldo-diario", 1),
    ejecucionesDeProceso("sgdea-respaldo", 1),
    ejecucionesDeProceso(PROCESO_MEDICION, 8),
    contarVolumen(),
    estadoIndicesBusqueda(),
    raiz ? espacioEn(raiz) : Promise.resolve(null),
  ]);
  // Si el almacenamiento de documentos tiene capacidad asignada (disco compartido), se muestra esa y no el disco entero.
  const asignado = raiz ? await capacidadAsignadaDe(raiz).catch(() => null) : null;
  const ultimaMedicion = mediciones.find((m) => m.fin && leerMedicion(m.resumen));
  const medicion = ultimaMedicion ? leerMedicion(ultimaMedicion.resumen) : null;
  const ultimaRestauracion = restauraciones.find((r) => r.fin);
  const tRest = ultimaRestauracion ? segundosDeRestauracion(ultimaRestauracion.resumen) : null;
  const trimestre = disp.periodos.find((p) => p.limiteHoras === LIMITE_INACTIVIDAD_TRIMESTRE_H);
  const anio = disp.periodos.find((p) => p.limiteHoras === LIMITE_INACTIVIDAD_ANIO_H);
  const mes = disp.periodos.find((p) => p.etiqueta === "Últimos 30 días");

  return (
    <div className="space-y-5">
      <TituloSeccion
        icon={Gauge}
        descripcion="Evidencia medida de los requisitos no funcionales: disponibilidad, recuperación, tiempos de búsqueda y capacidad. Se actualiza sola; los tiempos también pueden medirse en el momento."
        accion={<MedirTiempos />}
      >
        Indicadores de servicio
      </TituloSeccion>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tarjeta
          titulo="Disponibilidad (30 días)"
          valor={mes?.disponibilidad != null ? porcentaje(mes.disponibilidad) : "Sin mediciones"}
          detalle={mes ? `${mes.minutosSinRespuesta} min sin respuesta` : "La vigilancia del servidor aún no registra datos."}
        />
        <Tarjeta
          titulo="Inactividad del trimestre"
          valor={trimestre ? `${numero(trimestre.horasInactividad, 1)} h` : "—"}
          detalle={`Límite: ${LIMITE_INACTIVIDAD_TRIMESTRE_H} h por trimestre`}
        />
        <Tarjeta
          titulo="Inactividad del año"
          valor={anio ? `${numero(anio.horasInactividad, 1)} h` : "—"}
          detalle={`Límite: ${LIMITE_INACTIVIDAD_ANIO_H} h por año`}
        />
        <Tarjeta
          titulo="Restauración de la base"
          valor={tRest !== null ? segundos(tRest) : "Sin prueba"}
          detalle={`Objetivo de recuperación total: menos de ${OBJETIVO_RECUPERACION_SEGUNDOS / 3600} h`}
        />
      </div>

      <Panel>
        <Sub>
          <span className="inline-flex items-center gap-2">
            <Activity className="h-4 w-4" aria-hidden /> Disponibilidad medida (servicio 24 horas, 7 días, 365 días)
          </span>
        </Sub>
        {!disp.hayDatos ? (
          <p className="mt-2 text-sm text-stone-600">
            Todavía no hay mediciones. La vigilancia consulta el estado de la plataforma cada minuto desde el servidor; al registrar el primer dato, esta tabla se llena sola.
          </p>
        ) : (
          <>
            <p className="mt-1 text-xs text-stone-500">
              Una medición por minuto, de {formatearFechaHora(disp.primeraMedicion)} a {formatearFechaHora(disp.ultimaMedicion)}; cada medición comprueba la aplicación, la base de datos y el almacenamiento, directamente y a través del servidor web.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-wide text-stone-500">
                    <th className="py-2 pr-3">Período</th>
                    <th className="py-2 pr-3 text-right">Mediciones</th>
                    <th className="py-2 pr-3 text-right">Disponibilidad</th>
                    <th className="py-2 pr-3 text-right">Minutos sin respuesta</th>
                    <th className="py-2 pr-3 text-right">Racha más larga</th>
                    <th className="py-2 pr-3 text-right">Inactividad</th>
                    <th className="py-2">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {disp.periodos.map((p) => (
                    <tr key={p.etiqueta} className="border-b border-stone-100">
                      <td className="py-2 pr-3 font-medium text-stone-800">{p.etiqueta}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{p.mediciones.toLocaleString("es-CO")}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{p.disponibilidad !== null ? porcentaje(p.disponibilidad) : "—"}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{p.minutosSinRespuesta}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{p.rachaMaxima} min</td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {numero(p.horasInactividad, 2)} h{p.limiteHoras !== null && <span className="text-stone-400"> / {p.limiteHoras} h</span>}
                      </td>
                      <td className="py-2">{p.limiteHoras !== null ? <Marca cumple={p.horasInactividad <= p.limiteHoras} /> : <span className="text-xs text-stone-400">Informativo</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {disp.segundosP95 !== null && <p className="mt-2 text-xs text-stone-500">Tiempo de respuesta del servicio en los últimos 30 días: percentil 95 de {numero(disp.segundosP95, 2)} s.</p>}
          </>
        )}
      </Panel>

      <Panel>
        <Sub>
          <span className="inline-flex items-center gap-2">
            <DatabaseBackup className="h-4 w-4" aria-hidden /> Recuperación ante una falla (menos de 2 horas)
          </span>
        </Sub>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <Tarjeta
            titulo="Último respaldo general"
            valor={respaldos[0]?.fin ? formatearFechaHora(respaldos[0].fin) : "Sin registro"}
            detalle={respaldos[0] ? (respaldos[0].ok === false ? "Con fallas: revisar" : "Base completa verificada") : undefined}
          />
          <Tarjeta
            titulo="Última copia del SGDEA"
            valor={copiasSgdea[0]?.fin ? formatearFechaHora(copiasSgdea[0].fin) : "Sin registro"}
            detalle={copiasSgdea[0] ? (copiasSgdea[0].ok === false ? "Con fallas: revisar" : "Tablas y documentos con huella SHA-256") : undefined}
          />
          <Tarjeta
            titulo="Última prueba de restauración"
            valor={ultimaRestauracion ? formatearFechaHora(ultimaRestauracion.fin) : "Sin registro"}
            detalle={ultimaRestauracion ? (ultimaRestauracion.ok === false ? "Con fallas: revisar" : tRest !== null ? `Base restaurada y comparada en ${segundos(tRest)}` : "Restauración correcta") : "Se ejecuta sola una vez al mes"}
          />
        </div>
        {restauraciones.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-stone-600">
            {restauraciones.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-x-2">
                <span className="tabular-nums text-stone-500">{formatearFechaHora(r.inicio)}</span>
                <span>{r.ok === false ? "Falló" : r.fin ? "Correcta" : "En curso"}</span>
                {segundosDeRestauracion(r.resumen) !== null && <span>· restauración en {segundos(segundosDeRestauracion(r.resumen)!)}</span>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-stone-500">
          Los respaldos y la prueba mensual se programan solos y avisan por correo si fallan. Las copias del SGDEA se ven y se hacen a mano en <Link className="text-vivo-700 underline" href="/correspondencia/copias-seguridad">Copias de seguridad</Link>. Los documentos se guardan en un almacenamiento aparte del servidor, por eso una falla del servidor no los afecta; recuperar el servicio consiste en reponer el servidor, restaurar la base (medida arriba) y volver a conectar el almacenamiento.
        </p>
      </Panel>

      <Panel>
        <Sub>
          <span className="inline-flex items-center gap-2">
            <Timer className="h-4 w-4" aria-hidden /> Tiempos de respuesta (búsqueda sencilla hasta 3 s y compleja hasta 5 s)
          </span>
        </Sub>
        {!medicion || !ultimaMedicion ? (
          <p className="mt-2 text-sm text-stone-600">Aún no se ha medido. Use «Medir tiempos ahora» para obtener la primera medición con los datos actuales.</p>
        ) : (
          <>
            <p className="mt-1 text-xs text-stone-500">
              Medido el {formatearFechaHora(ultimaMedicion.fin)} con {medicion.volumen.comunicaciones.toLocaleString("es-CO")} radicados, {medicion.volumen.documentos.toLocaleString("es-CO")} documentos de archivo y {medicion.volumen.expedientes.toLocaleString("es-CO")} expedientes en la base. Cada función se pidió tres veces seguidas y luego {medicion.usuariosSimultaneos} usuarios a la vez.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-wide text-stone-500">
                    <th className="py-2 pr-3">Función</th>
                    <th className="py-2 pr-3">Tipo</th>
                    <th className="py-2 pr-3 text-right">Un usuario (p95)</th>
                    <th className="py-2 pr-3 text-right">{medicion.usuariosSimultaneos} a la vez (p95)</th>
                    <th className="py-2 pr-3 text-right">Límite</th>
                    <th className="py-2">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {medicion.rutas.map((r) => (
                    <tr key={r.nombre} className="border-b border-stone-100">
                      <td className="py-2 pr-3 font-medium text-stone-800">{r.nombre}</td>
                      <td className="py-2 pr-3 text-stone-500">{r.grupo}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{numero(r.p95, 2)} s</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{numero(r.p95Concurrente, 2)} s</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.limite} s</td>
                      <td className="py-2">
                        <Marca cumple={r.cumple} />
                        {r.errores > 0 && <span className="ml-1 text-xs text-red-700">{r.errores} con error</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {mediciones.length > 1 && (
              <p className="mt-2 text-xs text-stone-500">
                Mediciones anteriores: {mediciones.slice(1).map((m) => `${formatearFechaHora(m.inicio)} (${m.ok === false ? "revisar" : "cumple"})`).join(" · ")}.
              </p>
            )}
          </>
        )}
      </Panel>

      <Panel>
        <Sub>
          <span className="inline-flex items-center gap-2">
            <Search className="h-4 w-4" aria-hidden /> Capacidad y crecimiento
          </span>
        </Sub>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Tarjeta titulo="Radicados" valor={volumen.comunicaciones.toLocaleString("es-CO")} />
          <Tarjeta titulo="Documentos de archivo" valor={volumen.documentos.toLocaleString("es-CO")} />
          <Tarjeta titulo="Expedientes documentales" valor={volumen.expedientes.toLocaleString("es-CO")} />
          <Tarjeta
            titulo="Almacenamiento de documentos"
            valor={asignado ? `${formatoBytes(asignado.libresBytes)} libres` : espacioDocs ? `${gb(espacioDocs.libresMb)} libres` : raiz ? "Sin lectura" : "No configurado"}
            detalle={asignado ? `de ${formatoBytes(asignado.totalBytes)} asignados` : espacioDocs ? `de ${gb(espacioDocs.totalMb)}` : undefined}
          />
        </div>
        <ul className="mt-3 space-y-1.5 text-sm text-stone-700">
          <li className="flex items-start gap-2">
            {indices.extension && indices.indices.length >= 12 ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />}
            <span>
              Índices de búsqueda por texto: {indices.indices.length} activos
              {indices.extension && indices.indices.length >= 12
                ? ". La búsqueda usa índices de trigramas, por eso el tiempo casi no depende de cuántos documentos haya."
                : ". Se crean al actualizar la plataforma; hasta entonces la búsqueda recorre la tabla completa y es más lenta con volúmenes grandes."}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
            <span>
              Sin estado de sesión en el servidor (la sesión viaja firmada en el navegador): se pueden sumar servidores de aplicación detrás de un balanceador sin cambiar el código.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" aria-hidden />
            <span>
              El almacenamiento de documentos es una ruta configurable del servidor: puede ser un disco, un almacenamiento en red o un volumen de red de almacenamiento, y se amplía sin tocar la aplicación.
            </span>
          </li>
        </ul>
      </Panel>
    </div>
  );
}
