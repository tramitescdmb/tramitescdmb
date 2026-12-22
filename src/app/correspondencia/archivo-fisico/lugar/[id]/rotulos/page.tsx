import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { ArrowLeft } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederCorrespondencia } from "@/lib/permisos";
import { BotonImprimir } from "@/components/BotonImprimir";
import { RotuloCaja, codigoDeCaja } from "@/components/archivo-fisico/RotuloCaja";
import { enlaceLugar } from "@/components/archivo-fisico/Visuales";
import { cargarArmario } from "@/lib/archivo-fisico-datos";
import { codigoBarrasRadicado, qrDireccion } from "@/lib/rotulo";

export const dynamic = "force-dynamic";

/** Rótulos de todas las cajas que hay dentro de un lugar (un armario, un estante…), listos para imprimir. */
export default async function RotulosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login");
  if (!puedeAccederCorrespondencia(await obtenerPermisosUsuario(session.userId))) redirect("/");
  const datos = await cargarArmario(id);
  if (!datos) notFound();
  const cajas = [...datos.nodos.values()].filter((n) => n.lugar.tipo === "CAJA" && n.lugar.id !== id).sort((a, b) => a.lugar.ruta.localeCompare(b.lugar.ruta, "es", { numeric: true }));
  const h = await headers();
  const base = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? ""}`;
  return (
    <div className="space-y-4">
      <style>{`@media print { @page { size: A4; margin: 8mm } body { background: #fff } }`}</style>
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href={enlaceLugar(id)} className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800"><ArrowLeft className="h-4 w-4" aria-hidden /> {datos.raiz.lugar.ruta}</Link>
        <BotonImprimir>Imprimir {cajas.length} rótulo(s)</BotonImprimir>
      </div>
      {cajas.length === 0 ? (
        <p className="text-sm text-stone-500">No hay cajas dentro de este lugar.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 print:grid-cols-2 print:gap-2">
          {cajas.map((c) => (
            <div key={c.lugar.id} className="break-inside-avoid">
              <RotuloCaja pequena nodo={c} qr={qrDireccion(`${base}${enlaceLugar(c.lugar.id)}`)} barras={codigoBarrasRadicado(codigoDeCaja(c.lugar))} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
