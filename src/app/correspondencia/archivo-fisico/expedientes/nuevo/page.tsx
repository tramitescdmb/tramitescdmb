import { redirect } from "next/navigation";
import { FilePlus2 } from "lucide-react";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeGestionarArchivo } from "@/lib/permisos";
import { listarDependenciasActivas } from "@/lib/dependencias";
import { listarSeriesVigentes } from "@/lib/trd";
import { subserieBuscable } from "@/lib/trd-presentacion";
import { TituloSeccion } from "@/components/sgdea/ui";
import { ETIQUETA_SOPORTE, SOPORTES } from "@/lib/documentos-fisicos";
import { NuevoExpedienteFisicoForm } from "@/components/archivo-fisico/NuevoExpedienteFisicoForm";

export const dynamic = "force-dynamic";

export default async function NuevoExpedienteFisicoPage({ searchParams }: { searchParams: Promise<{ error?: string; lugar?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");
  const sp = await searchParams;
  const [dependencias, series, lugar] = await Promise.all([
    listarDependenciasActivas(),
    listarSeriesVigentes(),
    sp.lugar ? db.ubicacionArchivo.findFirst({ where: { id: sp.lugar, activa: true }, select: { id: true, ruta: true } }) : Promise.resolve(null),
  ]);
  const disponibles = permisos.esAdmin || puedeGestionarArchivo(permisos) ? dependencias : dependencias.filter((d) => d.id === permisos.dependenciaId);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <TituloSeccion icon={FilePlus2} descripcion="Para expedientes que existen en papel (u otro soporte físico) y todavía no están digitalizados. Quedan registrados en el sistema con su caja, y más adelante se les suben las copias digitales.">
        Abrir un expediente físico
      </TituloSeccion>
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}
      {disponibles.length === 0 ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Su cuenta no tiene una dependencia asignada, así que no puede abrir un expediente todavía.</p>
      ) : (
        <NuevoExpedienteFisicoForm
          dependencias={disponibles.map((d) => ({ id: d.id, nombre: d.nombre }))}
          series={series.map((s) => ({ id: s.id, codigo: s.codigo, nombre: s.nombre, dependenciaId: s.dependenciaId, dependenciaNombre: s.dependencia?.nombre ?? null, subseries: s.subseries.map(subserieBuscable) }))}
          lugar={lugar}
          soportes={SOPORTES.map((v) => ({ valor: v, etiqueta: ETIQUETA_SOPORTE[v] }))}
        />
      )}
    </div>
  );
}
