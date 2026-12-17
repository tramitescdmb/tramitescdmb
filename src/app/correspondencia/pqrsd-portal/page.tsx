import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Globe, Inbox, History } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { Panel, Sub, TarjetaKpi, TituloSeccion } from "@/components/sgdea/ui";
import { PqrsdPortalImportar } from "@/components/sgdea/PqrsdPortalImportar";
import { listarDependenciasActivas } from "@/lib/dependencias";
import { listarSeriesVigentes } from "@/lib/trd";
import { subserieBuscable } from "@/lib/trd-presentacion";
import { formatearFechaHora } from "@/lib/fecha";
import { ejecucionesDeProceso } from "@/lib/indicadores-servicio";
import { PROCESO_PQRSD_PORTAL, radicadosRepetidosPortal, ultimosRadicadosPortal } from "@/lib/pqrsd-portal";
import { AnularRepetidosPortal } from "@/components/sgdea/AnularRepetidosPortal";
import { dominioEntidad, marcadorConector } from "@/lib/pqrsd-portal-conector";
import { MarcadorConectorPqrsd } from "@/components/sgdea/MarcadorConectorPqrsd";

export const dynamic = "force-dynamic";

function resumenEjecucion(resumen: string | null): string {
  if (!resumen) return "";
  try {
    const r = JSON.parse(resumen) as { radicadas?: number; yaRadicadas?: number; errores?: number };
    if (typeof r.radicadas === "number") return `${r.radicadas} radicadas · ${r.yaRadicadas ?? 0} ya existían · ${r.errores ?? 0} con error`;
  } catch {
    /* resumen recortado o texto de error */
  }
  return resumen.slice(0, 160);
}

export default async function PqrsdPortalPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const cabeceras = await headers();
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    await registrarAccesoDenegadoSeccion("PQRSD del portal web", session, cabeceras);
    redirect("/correspondencia");
  }
  const [dependencias, series, ejecuciones, radicados, repetidos] = await Promise.all([
    listarDependenciasActivas(),
    listarSeriesVigentes(),
    ejecucionesDeProceso(PROCESO_PQRSD_PORTAL, 8),
    ultimosRadicadosPortal(15),
    radicadosRepetidosPortal(),
  ]);
  const totalRepetidos = repetidos.reduce((n, g) => n + g.repetidos.length, 0);
  const seriesBuscables = series.map((s) => ({ id: s.id, codigo: s.codigo, nombre: s.nombre, dependenciaId: s.dependenciaId, dependenciaNombre: s.dependencia?.nombre ?? null, subseries: s.subseries.map(subserieBuscable) }));
  const ultima = ejecuciones.find((e) => e.fin !== null);
  const host = cabeceras.get("x-forwarded-host") ?? cabeceras.get("host") ?? "";
  const dominio = dominioEntidad(host);

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={Globe}
        contador={radicados.total}
        descripcion="Radicación de entrada de las PQRSD presentadas en el portal web de la ENTIDAD (plataforma de sitios GOV.CO), a partir del libro que entrega su administrador de PQRDS."
      >
        PQRSD del portal web
      </TituloSeccion>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <TarjetaKpi icon={Inbox} label="Radicadas desde el portal" value={radicados.total} tono="cdmb" />
        <TarjetaKpi icon={History} label="Importaciones registradas" value={ejecuciones.length} tono="neutro" />
        <Panel className="flex flex-col justify-center p-3 text-xs text-stone-600">
          <p className="text-sm font-medium text-stone-900">Última importación</p>
          <p>{ultima ? `${formatearFechaHora(ultima.inicio)} — ${resumenEjecucion(ultima.resumen)}` : "Sin importaciones"}</p>
        </Panel>
      </div>

      {totalRepetidos > 0 && (
        <Panel className="border-red-200">
          <Sub>Radicados repetidos</Sub>
          <p className="mt-2 text-sm text-stone-700">
            {repetidos.length} solicitud(es) del portal quedaron radicadas más de una vez. Se conserva el primer radicado de cada una y los demás se anulan con el motivo registrado.
          </p>
          <ul className="mt-2 space-y-0.5 text-xs text-stone-600">
            {repetidos.map((g) => (
              <li key={g.numero}>
                <span className="font-mono">{g.numero}</span>: se conserva{" "}
                <Link href={`/correspondencia/${g.conserva.id}`} className="text-cdmb-700 underline">{g.conserva.radicado}</Link>; se anulan{" "}
                {g.repetidos.map((r, i) => (
                  <span key={r.id}>{i > 0 && ", "}<Link href={`/correspondencia/${r.id}`} className="text-cdmb-700 underline">{r.radicado}</Link></span>
                ))}
              </li>
            ))}
          </ul>
          <div className="mt-3"><AnularRepetidosPortal cantidad={totalRepetidos} /></div>
        </Panel>
      )}

      <Panel>
        <Sub>Envío desde el administrador del portal</Sub>
        <p className="mt-2 text-sm text-stone-700">
          Trae las PQRSD directamente desde el administrador de PQRDS del portal, sin descargar el libro. Usa la sesión que el funcionario ya tiene abierta en el portal; el SGDEA no recibe ni guarda credenciales del portal.
        </p>
        <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-xs text-stone-600">
          <li>Arrastre los botones a la barra de favoritos del navegador (una sola vez).</li>
          <li>Ingrese al SGDEA y, en el mismo navegador, al administrador de PQRDS del portal con Autenticación Digital.</li>
          <li>Con la sesión del portal abierta, pulse el favorito desde cualquier página del portal. «Enviar PQRSD al SGDEA» radica las solicitudes de los últimos 60 días que no estén en el SGDEA, con su adjunto; «Enviar todas las PQRSD» recorre todo el histórico del portal (para la carga inicial o para cuadrar el total con el portal). Las PQRSD abiertas llevan el término contado desde su presentación; las cerradas en el portal y las solicitudes que no son PQRSD (como «Agenda tu cita») quedan radicadas sin término legal; las cerradas en el portal quedan como respondidas (también las ya radicadas que el portal cierre después).</li>
        </ol>
        <div className="mt-3">
          {dominio ? (
            <>
              <div className="flex flex-wrap gap-2">
                <MarcadorConectorPqrsd codigo={marcadorConector(`https://${host}`)} />
                <MarcadorConectorPqrsd codigo={marcadorConector(`https://${host}`, 0)} texto="Enviar todas las PQRSD" />
              </div>
              <p className="mt-2 text-xs text-stone-500">Funciona cuando el portal está publicado en el dominio <span className="font-mono">{dominio}</span> o en uno de sus subdominios, y con un usuario que administre el SGDEA.</p>
            </>
          ) : (
            <p className="text-xs text-amber-700">Disponible cuando el SGDEA se publica con el nombre de dominio de la entidad (por ejemplo, sgdea.entidad.gov.co).</p>
          )}
        </div>
      </Panel>

      <Panel>
        <Sub>Importar solicitudes</Sub>
        <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-xs text-stone-600">
          <li>En el administrador de PQRDS del portal, elija el rango de fechas y pulse «Descarga».</li>
          <li>Cargue aquí el libro y pulse «Revisar libro». Las solicitudes ya radicadas se reconocen por su número del portal y no se repiten.</li>
          <li>Revise las nuevas y pulse «Radicar». Cada una queda como radicado de entrada por la web, con su adjunto y con el término legal contado desde la fecha en que se presentó en el portal.</li>
        </ol>
        <div className="mt-4">
          <PqrsdPortalImportar dependencias={dependencias.map((d) => ({ id: d.id, nombre: d.nombre }))} series={seriesBuscables} />
        </div>
      </Panel>

      <Panel className="p-0">
        <div className="border-b border-stone-100 px-5 py-3"><Sub>Últimos radicados desde el portal</Sub></div>
        {radicados.recientes.length === 0 ? (
          <p className="px-5 py-6 text-sm text-stone-500">Aún no se ha radicado ninguna solicitud del portal.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
                <tr><th className="px-5 py-2">Radicado</th><th className="pr-3">Número del portal</th><th className="pr-3">Radicado el</th><th className="pr-3">Vence</th><th className="pr-5">Asunto</th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100 align-top">
                {radicados.recientes.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-2"><Link href={`/correspondencia/${r.id}`} className="font-medium text-cdmb-700 underline">{r.radicado}</Link></td>
                    <td className="pr-3 py-2 font-mono text-xs">{r.numeroPortal}</td>
                    <td className="pr-3 py-2 text-xs text-stone-600">{formatearFechaHora(r.fechaRadicacion)}</td>
                    <td className="pr-3 py-2 text-xs text-stone-600">{r.fechaVencimiento ? formatearFechaHora(r.fechaVencimiento) : "—"}</td>
                    <td className="pr-5 py-2 text-xs text-stone-700"><p className="line-clamp-2 max-w-xl">{r.asunto}</p></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel>
        <Sub>Historial de importaciones</Sub>
        {ejecuciones.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">Sin importaciones.</p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-100 text-sm">
            {ejecuciones.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                <span className="tabular-nums text-stone-700">{formatearFechaHora(e.inicio)}</span>
                {e.fin === null ? <span className="text-xs text-amber-700">en curso</span> : e.ok === false ? <span className="text-xs text-red-700">con errores</span> : <span className="text-xs text-emerald-700">correcta</span>}
                <span className="text-xs text-stone-500">{resumenEjecucion(e.resumen)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
