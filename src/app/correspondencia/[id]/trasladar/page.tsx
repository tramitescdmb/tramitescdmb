import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { nombreFlujo } from "@/lib/flujo-nombre";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederCorrespondencia } from "@/lib/permisos";
import { puedeVerComunicacion } from "@/lib/correspondencia-acceso";
import { motivoNoTrasladable, prellenadoDesdeComunicacion, puedeTrasladarATramite } from "@/lib/correspondencia-traslado";
import { getTramitePorSlug } from "@/lib/tramites-data";
import { aplicaDatosPredio } from "@/lib/tramite-datos-predio";
import { formatearFechaHora } from "@/lib/fecha";
import { NuevoExpedienteForm } from "@/components/NuevoExpedienteForm";
import { SectionHelp } from "@/components/Field";
import { BandaTablero } from "@/components/tablero";

/**
 * Traslado de una comunicación recibida a Trámites 2.0: el formulario de radicación del trámite elegido,
 * prellenado con los datos de la recibida. Vive en el SGDEA porque lo hace quien gestiona la
 * correspondencia o el archivo, que puede no tener acceso al módulo de Trámites.
 */
export default async function TrasladarComunicacionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tramite?: string; flujo?: string }>;
}) {
  const { id } = await params;
  const { tramite: slug, flujo: flujoCodigo } = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");
  if (!puedeTrasladarATramite(permisos) || !(await puedeVerComunicacion(permisos, session.userId, id))) notFound();

  const c = await db.comunicacion.findUnique({
    where: { id },
    include: {
      tercero: { select: { tipo: true, nombres: true, apellidos: true, razonSocial: true, email: true, celular: true, telefono: true, direccion: true, ciudad: true } },
      documentos: { where: { esRespuesta: false }, orderBy: { createdAt: "asc" }, select: { id: true, nombre: true } },
    },
  });
  if (!c) notFound();
  if (motivoNoTrasladable(c)) redirect(`/correspondencia/${c.id}`);
  if (!slug) redirect(`/correspondencia/${c.id}#traslado`);

  const tramite = await getTramitePorSlug(slug);
  if (!tramite || !tramite.activo) notFound();
  const flujoEnfocado = flujoCodigo ? tramite.flujos.find((f) => f.codigo === flujoCodigo) : undefined;
  const flujos = flujoEnfocado ? [flujoEnfocado] : tramite.flujos;
  const flujoInicial = flujoEnfocado ?? tramite.flujos.find((f) => f.esFlujoInicial) ?? tramite.flujos[0];
  if (!flujoInicial) notFound();
  const nombreMostrado = flujoEnfocado ? nombreFlujo(flujoEnfocado.nombre) : tramite.nombre;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <BandaTablero>
        <Link href={`/correspondencia/${c.id}`} className="inline-flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-cdmb-700 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          {c.radicado}
        </Link>
        <h1 className="mt-1 text-xl font-semibold text-stone-900">Trasladar a trámite ambiental</h1>
        <p className="text-sm text-stone-500">
          Trámite: {nombreMostrado} ({tramite.codigo})
        </p>
      </BandaTablero>

      <SectionHelp>
        Radica el expediente del trámite con los datos de la comunicación. Desde el traslado la gestión y los términos son los
        del trámite; la comunicación queda enlazada al expediente.
      </SectionHelp>

      <NuevoExpedienteForm
        tramiteId={tramite.id}
        tramiteSlug={tramite.slug}
        documentosRequeridos={tramite.documentosRequeridos.map((d) => ({ id: d.id, nombre: d.nombre, obligatorio: d.obligatorio, notas: d.notas, aplicaA: d.aplicaA }))}
        flujos={flujos.map((f) => ({ id: f.id, nombre: nombreFlujo(f.nombre) }))}
        flujoInicialId={flujoInicial.id}
        mostrarDatosPredio={aplicaDatosPredio(tramite.codigo)}
        desdeCorrespondencia={{
          comunicacionId: c.id,
          radicado: c.radicado,
          asunto: c.asunto,
          fechaRadicacion: formatearFechaHora(c.fechaRadicacion),
          documentos: c.documentos,
          datos: prellenadoDesdeComunicacion(c),
        }}
      />
    </div>
  );
}
