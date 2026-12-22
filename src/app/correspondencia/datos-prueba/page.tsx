import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { AlertTriangle } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { formatearFechaHora } from "@/lib/fecha";

export const dynamic = "force-dynamic";

const CAMPO = "w-full rounded-md border border-red-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500";

export default async function DatosPruebaPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoSeccion("Reiniciar datos de prueba", session, await headers());
    redirect("/correspondencia");
  }
  const sp = await searchParams;

  const [comunicaciones, expedientes, documentos, reinicios] = await Promise.all([
    db.comunicacion.count({ where: { tipo: { not: "INTERNA" } } }),
    db.expedienteDocumental.count({ where: { origen: "SGDEA" } }),
    db.documentoArchivo.count({ where: { expediente: { origen: "SGDEA" } } }),
    db.auditoriaDoc.findMany({
      where: { entidad: "MantenimientoPruebas" },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, createdAt: true, usuario: { select: { nombre: true } } },
    }),
  ]);

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={AlertTriangle}
        descripcion="Herramienta temporal para dejar el SGDEA en blanco antes de entrar en operación. Debe retirarse cuando el sistema esté en producción: un radicado es inalterable por ley."
      >
        Reiniciar datos de prueba
      </TituloSeccion>

      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <div className="grid gap-3 md:grid-cols-2">
        <Panel>
          <Sub>Qué se borra</Sub>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex gap-2"><dt className="w-56 shrink-0 text-stone-500">Comunicaciones radicadas</dt><dd className="text-stone-900">{comunicaciones}</dd></div>
            <div className="flex gap-2"><dt className="w-56 shrink-0 text-stone-500">Expedientes del SGDEA</dt><dd className="text-stone-900">{expedientes}</dd></div>
            <div className="flex gap-2"><dt className="w-56 shrink-0 text-stone-500">Documentos en esos expedientes</dt><dd className="text-stone-900">{documentos}</dd></div>
          </dl>
          <p className="mt-3 text-sm text-stone-600">
            Con sus archivos, firmas, repartos, préstamos y flujos. Los consecutivos de radicación de entrada y salida y el de
            expedientes vuelven a 000000.
          </p>
          <p className="mt-2 text-sm text-stone-600">
            Se conservan la bitácora de auditoría, los memorandos internos, las fichas de archivo que publican otros módulos,
            la TRD y los usuarios.
          </p>
        </Panel>
        <Panel>
          <Sub>Reinicios anteriores</Sub>
          {reinicios.length === 0 ? (
            <p className="mt-3 text-sm text-stone-500">Ninguno.</p>
          ) : (
            <ul className="mt-3 space-y-1 text-sm text-stone-700">
              {reinicios.map((r) => (
                <li key={r.id}>{formatearFechaHora(r.createdAt)} · {r.usuario?.nombre ?? "—"}</li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel>
        <form action="/api/correspondencia/admin/reset-pruebas" method="post" className="flex flex-wrap items-end gap-3">
          <div className="w-64">
            <Field label='Escriba "BORRAR" para confirmar' required>
              <input name="confirmacion" className={CAMPO} placeholder="BORRAR" required autoComplete="off" />
            </Field>
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Reiniciar datos de prueba
          </button>
        </form>
      </Panel>
    </div>
  );
}
