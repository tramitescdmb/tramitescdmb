import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { verificarSesion } from "@/lib/permisos";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { leerPanel } from "@/lib/red-monitoreo-panel";
import { catalogoPanel } from "@/lib/red-monitoreo-panel-datos";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { Panel } from "@/components/red-monitoreo/panel/Panel";

export const metadata: Metadata = { title: "Constructor de informes — Red de monitoreo — CDMB" };

export default async function TableroPropioPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const [sesion, { construye }] = await Promise.all([verificarSesion(), accesoRedMonitoreo()]);
  if (!sesion || !construye) redirect("/red-monitoreo/tablero");
  const { informe: pedido } = await searchParams;
  const informe = typeof pedido === "string" ? await db.monitoreoInforme.findFirst({ where: { id: pedido, usuarioId: sesion.userId }, select: { id: true, nombre: true, consulta: true } }) : null;
  const definicion = informe && leerPanel(informe.consulta);
  if (pedido && !definicion) redirect("/red-monitoreo/mis-informes");
  const { parametros, limites, meses } = await catalogoPanel();
  return (
    <div className="space-y-5">
      <div className="space-y-3 print:hidden">
        <Link prefetch={false} href="/red-monitoreo/mis-informes" className="inline-flex items-center gap-1.5 text-sm font-medium text-cdmb-700 hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Mis informes
        </Link>
        <TituloVista titulo="Constructor de informes" muestra="Gráficas, texto e imágenes en un mismo informe. Al hacer clic en una gráfica, las demás se filtran." />
      </div>
      {limites ? (
        <Panel key={informe?.id ?? "nuevo"} inicial={definicion} informe={informe && { id: informe.id, nombre: informe.nombre }} parametros={parametros} limites={limites} meses={meses} />
      ) : (
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos registrados.</p>
      )}
    </div>
  );
}
