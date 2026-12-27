import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { PackageOpen, Download } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { formatearFechaHora } from "@/lib/fecha";
import { REGLAS_MIGRACION, type ResumenPaquete } from "@/lib/exportar-expediente";

export const dynamic = "force-dynamic";

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

function leerResumen(detalle: string | null): (ResumenPaquete & { numero: string }) | null {
  try {
    return detalle ? JSON.parse(detalle) : null;
  } catch {
    return null;
  }
}

export default async function ExportacionPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoSeccion("Exportación y migración", session, await headers());
    redirect("/correspondencia");
  }
  const filas = await db.auditoriaDoc.findMany({ where: { entidad: "PaqueteExpediente" }, orderBy: { secuencia: "desc" }, take: 25, select: { secuencia: true, entidadId: true, usuarioId: true, createdAt: true, detalle: true } });
  const usuarios = await db.usuario.findMany({ where: { id: { in: filas.map((f) => f.usuarioId).filter((x): x is string => !!x) } }, select: { id: true, nombre: true } });
  const nombre = (id: string | null) => usuarios.find((u) => u.id === id)?.nombre ?? "—";

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={PackageOpen}
        descripcion="Exportación del expediente completo para transferirlo o migrarlo a otro sistema: documentos, comunicaciones y los documentos a los que se refieren (referencias cruzadas), con índice en JSON y CSV, verificación de la huella de cada archivo y un informe de las reglas aplicadas. El contenido de los archivos no se modifica."
      >
        Exportación y migración
      </TituloSeccion>

      <Panel>
        <Sub>Exportar un expediente</Sub>
        <form action="/api/sgdea/exportar-expediente" method="get" className="mt-3 flex flex-wrap items-end gap-3">
          <Field label="Número del expediente" help="Por ejemplo, el número que aparece en la ficha del expediente.">
            <input name="numero" required className={`${CAMPO} w-72 font-mono`} />
          </Field>
          <button className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
            <Download className="h-4 w-4" aria-hidden /> Descargar paquete
          </button>
        </form>
        <p className="mt-2 text-xs text-stone-500">También está en la ficha de cada expediente. Cada exportación queda en la bitácora de auditoría.</p>
      </Panel>

      <Panel>
        <Sub>Reglas aplicadas en la exportación</Sub>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-stone-500">
              <tr><th className="px-2 py-1.5 font-medium">Código</th><th className="px-2 py-1.5 font-medium">Regla</th><th className="px-2 py-1.5 font-medium">Descripción</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {REGLAS_MIGRACION.map((r) => (
                <tr key={r.codigo} className="align-top">
                  <td className="px-2 py-1.5 font-mono text-xs">{r.codigo}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 font-medium">{r.nombre}</td>
                  <td className="px-2 py-1.5 text-stone-700">{r.descripcion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-stone-500">Cada paquete incluye el archivo informe-reglas.txt con lo que cada regla produjo en esa exportación.</p>
      </Panel>

      <Panel>
        <Sub>Últimas exportaciones</Sub>
        {filas.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">Aún no se ha exportado ningún expediente.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-stone-500">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Fecha</th>
                  <th className="px-2 py-1.5 font-medium">Expediente</th>
                  <th className="px-2 py-1.5 font-medium">Exportó</th>
                  <th className="px-2 py-1.5 text-right font-medium">Archivos</th>
                  <th className="px-2 py-1.5 text-right font-medium">Referencias</th>
                  <th className="px-2 py-1.5 text-right font-medium">Huella coincide</th>
                  <th className="px-2 py-1.5 text-right font-medium">Con novedad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filas.map((f) => {
                  const r = leerResumen(f.detalle);
                  const novedad = r ? r.integridad.DIFIERE + r.integridad.NO_ENCONTRADO + r.integridad.SIN_HUELLA : 0;
                  return (
                    <tr key={f.secuencia}>
                      <td className="whitespace-nowrap px-2 py-1.5 text-xs text-stone-500">{formatearFechaHora(f.createdAt)}</td>
                      <td className="px-2 py-1.5 font-mono text-xs">{r?.numero ?? f.entidadId}</td>
                      <td className="px-2 py-1.5">{nombre(f.usuarioId)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r?.archivos ?? "—"}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r?.referencias ?? "—"}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r?.integridad.COINCIDE ?? "—"}</td>
                      <td className={`px-2 py-1.5 text-right tabular-nums ${novedad ? "text-red-700" : ""}`}>{r ? novedad : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
