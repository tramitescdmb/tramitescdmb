import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LayoutDashboard, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { verificarSesion } from "@/lib/permisos";
import { describirConsulta } from "@/lib/red-monitoreo-constructor-datos";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { describirPanel, esPanel } from "@/lib/red-monitoreo-panel";
import { EliminarInforme } from "@/components/red-monitoreo/EliminarInforme";
import { TituloVista } from "@/components/red-monitoreo/Marco";

export const metadata: Metadata = { title: "Mis informes — Red de monitoreo — CDMB" };

export default async function MisInformesPage() {
  const [sesion, { construye }] = await Promise.all([verificarSesion(), accesoRedMonitoreo()]);
  if (!sesion || !construye) redirect("/red-monitoreo/tablero");
  const informes = await db.monitoreoInforme.findMany({ where: { usuarioId: sesion.userId }, orderBy: { actualizadoEn: "desc" }, select: { id: true, nombre: true, consulta: true, actualizadoEn: true } });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TituloVista titulo="Mis informes" muestra="Gráficas y tableros que usted armó con los datos de la red. Solo usted las ve." />
        <div className="flex flex-wrap gap-2">
          <Link prefetch={false} href="/red-monitoreo/mis-informes/constructor" className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
            <Plus className="h-4 w-4" aria-hidden />
            Nuevo informe de una gráfica
          </Link>
          <Link prefetch={false} href="/red-monitoreo/mis-informes/tablero" className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">
            <LayoutDashboard className="h-4 w-4" aria-hidden />
            Nuevo tablero
          </Link>
        </div>
      </div>
      {informes.length === 0 ? (
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Todavía no tiene informes guardados.</p>
      ) : (
        <ul className="divide-y divide-stone-200 rounded-md border border-stone-200 bg-white">
          {informes.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1 basis-64">
                <Link prefetch={false} href={`/red-monitoreo/mis-informes/${esPanel(i.consulta) ? "tablero" : "constructor"}?informe=${i.id}`} className="font-medium text-cdmb-700 hover:underline">
                  {i.nombre}
                </Link>
                <p className="text-sm text-stone-600">{esPanel(i.consulta) ? describirPanel(i.consulta) : describirConsulta(i.consulta)}</p>
                <p className="text-xs text-stone-500">Guardado el {i.actualizadoEn.toLocaleDateString("es-CO", { dateStyle: "long", timeZone: "America/Bogota" })}</p>
              </div>
              <EliminarInforme id={i.id} nombre={i.nombre} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
