import { redirect } from "next/navigation";
import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { EstadoVacio, Panel, TituloSeccion } from "@/components/sgdea/ui";
import { SectionHelp } from "@/components/Field";
import { formatearFechaHora } from "@/lib/fecha";
import { bandejasSolicitudes, type FilaSolicitud } from "@/lib/gecon-solicitudes";
import { ETIQUETA_ESTADO_SOLICITUD, puedeCrearSolicitudContrato } from "@/lib/gecon-solicitud";

const CLASE_ESTADO: Record<string, string> = {
  BORRADOR: "bg-stone-100 text-stone-700",
  RADICADA: "bg-sky-50 text-sky-700",
  DEVUELTA: "bg-amber-50 text-amber-800",
  ACEPTADA: "bg-emerald-50 text-emerald-700",
};

function Tabla({ filas, vacio }: { filas: FilaSolicitud[]; vacio: string }) {
  if (filas.length === 0) return <EstadoVacio>{vacio}</EstadoVacio>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-soft">
      <table className="w-full text-left text-sm">
        <thead className="bg-stone-50 text-xs text-stone-500">
          <tr>
            <th className="px-3 py-2 font-medium">Solicitud</th>
            <th className="px-3 py-2 font-medium">Objeto</th>
            <th className="px-3 py-2 font-medium">Dependencia</th>
            <th className="px-3 py-2 font-medium">Estado</th>
            <th className="px-3 py-2 font-medium">Fecha</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {filas.map((f) => {
            const href = f.estado === "ACEPTADA" ? `/contratacion/expedientes/${f.expedienteId}` : `/contratacion/prestacion-servicios/${f.expedienteId}`;
            return (
              <tr key={f.expedienteId} className="align-top hover:bg-stone-50/60">
                <td className="whitespace-nowrap px-3 py-2">
                  <Link href={href} className="font-medium text-cdmb-700 hover:underline">
                    {f.estado === "ACEPTADA" ? f.expediente.codigoProceso ?? f.expediente.numero : f.expediente.numero}
                  </Link>
                  {f.oferenteNombre && <span className="block text-xs text-stone-500">{f.oferenteNombre}</span>}
                </td>
                <td className="max-w-md px-3 py-2 text-stone-700">
                  <span className="line-clamp-2">{f.expediente.objeto}</span>
                </td>
                <td className="px-3 py-2 text-xs text-stone-600">{f.expediente.dependenciaSolicitante.nombre}</td>
                <td className="whitespace-nowrap px-3 py-2">
                  <span className={`rounded-md px-1.5 py-0.5 text-xs font-medium ${CLASE_ESTADO[f.estado]}`}>{ETIQUETA_ESTADO_SOLICITUD[f.estado]}</span>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-xs text-stone-500">{formatearFechaHora(f.estado === "RADICADA" ? f.radicadaEn : f.estado === "DEVUELTA" ? f.devueltaEn : f.createdAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default async function PrestacionServiciosPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  const b = await bandejasSolicitudes(permisos);
  const crea = puedeCrearSolicitudContrato(permisos);
  const ninguna = [b.unidad, b.jefe, b.talentoHumano, b.banco, b.radicadas, b.devueltas, b.todas].every((x) => x === null);

  return (
    <section className="space-y-5">
      <TituloSeccion
        icon={ClipboardList}
        descripcion="Contratación directa de prestación de servicios profesionales y de apoyo a la gestión (CD-CPS, A-BS-PR29)."
        accion={
          crea ? (
            <Link href="/contratacion/prestacion-servicios/nueva" className="inline-flex items-center gap-1.5 rounded-lg bg-cdmb-200 px-3 py-1.5 font-semibold text-cdmb-950 hover:bg-cdmb-300">
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Nueva solicitud
            </Link>
          ) : undefined
        }
      >
        Prestación de servicios
      </TituloSeccion>
      <SectionHelp>
        La Unidad Gestora crea la solicitud, carga el RT y el A-BS-FO86 (los firma el jefe) y los documentos del oferente. Talento Humano carga y firma
        la certificación de personal y, si es un proyecto de inversión, el Banco de Programas y Proyectos carga su certificación. Cada uno carga lo suyo sin esperar a los demás. Cuando no
        falta nada, la Unidad Gestora la radica y el Servidor designado de la Oficina de Contratación la acepta (se numera y se reparte al profesional
        líder) o la devuelve.
      </SectionHelp>

      {ninguna && <EstadoVacio>Su rol en GECON no participa en las solicitudes de prestación de servicios.</EstadoVacio>}

      {b.todas && (
        <Panel className="space-y-3">
          <TituloSeccion variante="seccion" contador={b.todas.length}>
            En trámite en todas las dependencias
          </TituloSeccion>
          <p className="text-xs text-stone-500">
            Solo consulta: cada solicitud la carga y la radica su Unidad Gestora y la acepta el Servidor designado. Desde aquí puede abrirla y, si
            hace falta, eliminarla (queda en la auditoría con el motivo).
          </p>
          <Tabla filas={b.todas} vacio="No hay solicitudes en trámite." />
        </Panel>
      )}

      {b.radicadas && (
        <Panel className="space-y-3">
          <TituloSeccion variante="seccion" contador={b.radicadas.length}>
            Radicadas: por aceptar o devolver
          </TituloSeccion>
          <Tabla filas={b.radicadas} vacio="No hay solicitudes radicadas pendientes." />
        </Panel>
      )}
      {b.devueltas && b.devueltas.length > 0 && (
        <Panel className="space-y-3">
          <TituloSeccion variante="seccion" contador={b.devueltas.length}>
            Devueltas: en corrección por la Unidad Gestora
          </TituloSeccion>
          <p className="text-xs text-stone-500">Solo consulta. Vuelven a «Radicadas» cuando la Unidad Gestora las radica de nuevo.</p>
          <Tabla filas={b.devueltas} vacio="No hay solicitudes devueltas." />
        </Panel>
      )}
      {b.talentoHumano && (
        <Panel className="space-y-3">
          <TituloSeccion variante="seccion" contador={b.talentoHumano.length}>
            Talento Humano: falta la certificación de personal
          </TituloSeccion>
          <Tabla filas={b.talentoHumano} vacio="No hay solicitudes esperando la certificación de personal." />
        </Panel>
      )}
      {b.banco && (
        <Panel className="space-y-3">
          <TituloSeccion variante="seccion" contador={b.banco.length}>
            Banco de Programas y Proyectos: falta la certificación
          </TituloSeccion>
          <Tabla filas={b.banco} vacio="No hay solicitudes esperando la certificación del Banco de Proyectos." />
        </Panel>
      )}
      {b.unidad && (
        <Panel className="space-y-3">
          <TituloSeccion variante="seccion" contador={b.unidad.length}>
            {permisos.esAdmin ? "Todas las solicitudes sin aceptar" : "Solicitudes de su dependencia"}
          </TituloSeccion>
          <Tabla filas={b.unidad} vacio="Todavía no hay solicitudes." />
        </Panel>
      )}
      {b.jefe && (
        <Panel className="space-y-3">
          <TituloSeccion variante="seccion" contador={b.jefe.length}>
            Solicitudes de las dependencias a su cargo
          </TituloSeccion>
          <p className="text-xs text-stone-500">El RT que debe firmar le llega también al Buzón de firmas.</p>
          <Tabla filas={b.jefe} vacio="No hay solicitudes en curso." />
        </Panel>
      )}
    </section>
  );
}
