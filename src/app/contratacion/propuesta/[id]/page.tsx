import { notFound, redirect } from "next/navigation";
import { AlertTriangle, CheckCircle2, CircleDashed, Clock, FileSignature, FileText, Send } from "lucide-react";
import Link from "next/link";
import { verificarSesion as getSession } from "@/lib/permisos";
import { Panel, TituloSeccion } from "@/components/sgdea/ui";
import { formatearFechaHora } from "@/lib/fecha";
import { estadoPropuesta, requisitoDistinto, type DocumentoOferente } from "@/lib/gecon-propuesta";
import { AceptarDocumentoOferente, CargarPropuesta, EnviarPropuesta } from "@/components/gecon/PropuestaOferenteAcciones";

export const metadata = { title: "Mi propuesta · GECON" };

function Ver({ d }: { d: DocumentoOferente }) {
  return (
    <a href={`/api/contratacion-documentos/${d.id}`} target="_blank" rel="noreferrer" className="font-medium text-cdmb-700 hover:underline">
      {d.nombre}
    </a>
  );
}

const MOMENTO = {
  PROPUESTA: { texto: "Le toca presentar su propuesta", clase: "bg-amber-50 text-amber-800", icono: Clock },
  EN_REVISION: { texto: "Enviada: la está revisando la Oficina de Contratación", clase: "bg-sky-50 text-sky-800", icono: Send },
  VALIDADA: { texto: "Propuesta validada por la Oficina de Contratación", clase: "bg-emerald-50 text-emerald-800", icono: CheckCircle2 },
  SIN_FLUJO: { texto: "La Oficina de Contratación todavía no habilita la presentación de la propuesta", clase: "bg-stone-100 text-stone-700", icono: CircleDashed },
} as const;

/** Portal del oferente (E5): su invitación, su propuesta y sus documentos; nunca los internos. */
export default async function PropuestaOferentePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login");
  const e = await estadoPropuesta(id, session.userId);
  if (!e) notFound();
  const m = MOMENTO[e.momento];
  const aceptados = e.documentos.filter((d) => d.aceptadoEn).length;

  return (
    <section className="mx-auto max-w-4xl space-y-4">
      <TituloSeccion icon={FileSignature}>Invitación a presentar propuesta · {e.expediente.codigoProceso ?? e.expediente.numero}</TituloSeccion>

      <Panel>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="text-xs text-stone-500">Objeto</dt>
            <dd className="whitespace-pre-line text-stone-800">{e.expediente.objeto}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Oferente</dt>
            <dd className="text-stone-800">
              {e.oferente.nombre} · {e.oferente.documento}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Dependencia que requiere el servicio</dt>
            <dd className="text-stone-800">{e.expediente.dependencia ?? "—"}</dd>
          </div>
          {e.expediente.profesional && (
            <div>
              <dt className="text-xs text-stone-500">Profesional de la Oficina de Contratación</dt>
              <dd className="text-stone-800">{e.expediente.profesional}</dd>
            </div>
          )}
        </dl>
        <p className={`mt-3 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${m.clase}`}>
          <m.icono className="h-4 w-4 flex-none" aria-hidden />
          {m.texto}
          {e.momento === "EN_REVISION" && e.enviadaEn ? ` (desde el ${formatearFechaHora(e.enviadaEn)})` : ""}
        </p>
        {e.devolucion && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            <p className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              La Oficina de Contratación le devolvió la propuesta ({formatearFechaHora(e.devolucion.fecha)})
            </p>
            <p className="mt-1 whitespace-pre-line">{e.devolucion.comentario || "Sin observaciones."}</p>
            <p className="mt-1 text-xs">Cargue y firme una nueva versión. Su aceptación de los documentos se conserva.</p>
          </div>
        )}
      </Panel>

      <Panel>
        <TituloSeccion variante="seccion">La invitación</TituloSeccion>
        {e.invitacion.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">Todavía no está cargada en GECON. Consulte con el profesional de la Oficina de Contratación.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {e.invitacion.map((d) => (
              <li key={d.id} className="flex items-center gap-2">
                <FileText className="h-4 w-4 flex-none text-stone-400" aria-hidden />
                <Ver d={d} />
                {requisitoDistinto(d) && <span className="text-xs text-stone-500">{requisitoDistinto(d)}</span>}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel>
        <TituloSeccion variante="seccion">1. Mi propuesta (A-BS-FO80, n.º 12)</TituloSeccion>
        <p className="mt-1 text-xs text-stone-500">Carta de presentación de la propuesta, en la que manifiesta no hallarse incurso en inhabilidades ni incompatibilidades. Cárguela en PDF y fírmela en el SIC.</p>
        {e.propuesta ? (
          <div className="mt-2 text-sm">
            <Ver d={e.propuesta} />
            <span className="ml-2 text-xs text-stone-500">cargada el {formatearFechaHora(e.propuesta.createdAt)}</span>
            {e.propuesta.firmada ? (
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                Firmada el {formatearFechaHora(e.propuesta.firmadaEn)}
              </p>
            ) : e.propuesta.solicitudFirmaId ? (
              <p className="mt-1 text-xs">
                <span className="font-medium text-amber-700">Falta su firma. </span>
                <Link href={`/contratacion/firmar/${e.propuesta.solicitudFirmaId}`} className="font-semibold text-cdmb-700 hover:underline">
                  Firmar mi propuesta
                </Link>
              </p>
            ) : null}
          </div>
        ) : (
          <p className="mt-2 text-sm text-stone-500">Todavía no ha cargado su propuesta.</p>
        )}
        {e.puedeEditar && (
          <div className="mt-3">
            <CargarPropuesta expedienteId={e.expediente.id} hayPropuesta={Boolean(e.propuesta)} />
          </div>
        )}
      </Panel>

      <Panel>
        <TituloSeccion variante="seccion">
          2. Mis documentos ({aceptados} de {e.documentos.length} aceptados)
        </TituloSeccion>
        <p className="mt-1 text-xs text-stone-500">
          Los cargó a su nombre la dependencia que requiere el servicio. Revise cada uno y acéptelo; si algo no está bien, déjelo en la observación.
        </p>
        {e.documentos.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">No hay documentos cargados a su nombre.</p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-100">
            {e.documentos.map((d) => (
              <li key={d.id} className="py-2 text-sm">
                <div className="flex flex-wrap items-center gap-x-2">
                  {d.aceptadoEn ? <CheckCircle2 className="h-4 w-4 flex-none text-emerald-600" aria-hidden /> : <CircleDashed className="h-4 w-4 flex-none text-stone-400" aria-hidden />}
                  {requisitoDistinto(d) && (
                    <>
                      <span className="text-stone-700">{requisitoDistinto(d)}</span>
                      <span className="text-stone-400">·</span>
                    </>
                  )}
                  <Ver d={d} />
                </div>
                <p className="ml-6 text-xs text-stone-500">
                  Cargado por {d.subidoPor || "—"} el {formatearFechaHora(d.createdAt)}
                  {d.aceptadoEn ? ` · aceptado el ${formatearFechaHora(d.aceptadoEn)}` : ""}
                </p>
                <div className="ml-6">
                  <AceptarDocumentoOferente expedienteId={e.expediente.id} documentoId={d.id} aceptado={Boolean(d.aceptadoEn)} observacion={d.observacion} editable={e.puedeEditar} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {e.puedeEditar && (
        <Panel>
          <TituloSeccion variante="seccion">3. Enviar</TituloSeccion>
          {e.faltan.length > 0 ? (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-amber-800">
              {e.faltan.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-stone-700">Todo listo. Al enviar, el SIC genera la constancia con la fecha, la hora y la lista de documentos que aceptó.</p>
          )}
          <div className="mt-3">
            <EnviarPropuesta expedienteId={e.expediente.id} faltan={e.faltan} />
          </div>
        </Panel>
      )}

      {e.constancias.length > 0 && (
        <Panel>
          <TituloSeccion variante="seccion">Constancias</TituloSeccion>
          <ul className="mt-2 space-y-1 text-sm">
            {e.constancias.map((d) => (
              <li key={d.id}>
                <Ver d={d} /> <span className="text-xs text-stone-500">· {formatearFechaHora(d.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </section>
  );
}
