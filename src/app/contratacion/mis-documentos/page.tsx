import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarClock, FileUp, Lock } from "lucide-react";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { Panel, TituloSeccion } from "@/components/sgdea/ui";
import { ETIQUETA_ESTADO_SOLICITUD, solicitudEditable } from "@/lib/gecon-solicitud";
import { formatearFechaLarga } from "@/lib/fecha";

export const dynamic = "force-dynamic";

/** «Mis documentos»: las solicitudes en las que la Unidad Gestora invitó a esta persona a cargar sus documentos (23-dic-2026). */
export default async function MisDocumentosPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const solicitudes = await db.solicitudContrato.findMany({
    where: { oferenteUsuarioId: session.userId, expediente: { eliminado: false } },
    orderBy: { oferenteInvitadoEn: "desc" },
    select: {
      expedienteId: true,
      estado: true,
      oferenteAccesoHasta: true,
      expediente: { select: { numero: true, objeto: true, dependenciaSolicitante: { select: { nombre: true } } } },
    },
  });
  const ahora = new Date();

  return (
    <section className="space-y-4">
      <TituloSeccion icon={FileUp} descripcion="Cargue en PDF los documentos de su hoja de vida en la solicitud a la que lo invitaron.">
        Mis documentos
      </TituloSeccion>
      {solicitudes.length === 0 ? (
        <Panel>
          <p className="text-sm text-stone-600">No tiene invitaciones para cargar documentos.</p>
        </Panel>
      ) : (
        solicitudes.map((s) => {
          const vigente = Boolean(s.oferenteAccesoHasta && s.oferenteAccesoHasta > ahora);
          const abierta = vigente && solicitudEditable(s.estado);
          return (
            <Panel key={s.expedienteId}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-stone-800">{s.expediente.numero}</p>
                  <p className="text-xs text-stone-500">{s.expediente.dependenciaSolicitante?.nombre}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-stone-700">{s.expediente.objeto}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-stone-500">
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                    {vigente && s.oferenteAccesoHasta ? `Puede cargar hasta el ${formatearFechaLarga(s.oferenteAccesoHasta)}` : "Su acceso para cargar terminó."}
                    {" · "}
                    {ETIQUETA_ESTADO_SOLICITUD[s.estado]}
                  </p>
                </div>
                {vigente && s.estado !== "ACEPTADA" ? (
                  <Link
                    href={`/contratacion/prestacion-servicios/${s.expedienteId}`}
                    className="rounded-md bg-cdmb-200 px-3 py-1.5 text-sm font-semibold text-cdmb-950 hover:bg-cdmb-300"
                  >
                    {abierta ? "Cargar mis documentos" : "Ver lo que cargué"}
                  </Link>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-stone-400">
                    <Lock className="h-3.5 w-3.5" aria-hidden />
                    {s.estado === "ACEPTADA" ? "La Oficina de Contratación ya recibió su solicitud" : "Cerrado"}
                  </span>
                )}
              </div>
              {!abierta && vigente && s.estado !== "ACEPTADA" && (
                <p className="mt-2 text-xs text-stone-500">La solicitud ya se radicó: la está revisando la Oficina de Contratación. Si se la devuelven, podrá corregir.</p>
              )}
            </Panel>
          );
        })
      )}
    </section>
  );
}
