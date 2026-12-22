import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederCorrespondencia } from "@/lib/permisos";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { BotonImprimir } from "@/components/BotonImprimir";
import { qrDireccion } from "@/lib/rotulo";
import { PREFIJO_HOJA, resolverDestino } from "@/lib/digitalizacion";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Hoja de digitalización: se pone antes de un documento al escanear; su QR indica el radicado o expediente. */
export default async function HojaDigitalizacionPage({ searchParams }: { searchParams: Promise<{ numero?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");
  const { numero = "" } = await searchParams;
  const destino = await resolverDestino(numero);
  const config = await getConfiguracionSitio();

  if (destino.tipo === null) {
    return (
      <div className="mx-auto max-w-xl space-y-3">
        <Link href="/correspondencia/digitalizacion" className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Volver
        </Link>
        <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{destino.motivo}</div>
      </div>
    );
  }
  const detalle =
    destino.tipo === "RADICADO"
      ? await db.comunicacion.findUnique({ where: { id: destino.id }, select: { asunto: true } }).then((c) => c?.asunto ?? "")
      : await db.expedienteDocumental.findUnique({ where: { id: destino.id }, select: { asunto: true } }).then((e) => e?.asunto ?? "");
  const volver = destino.tipo === "RADICADO" ? `/correspondencia/${destino.id}` : `/correspondencia/expedientes/${destino.id}`;
  const qr = qrDireccion(`${PREFIJO_HOJA}${destino.numero}`);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <style>{`@media print { @page { size: letter; margin: 15mm } body { background: #fff } }`}</style>
      <div className="flex items-center justify-between print:hidden">
        <Link href={volver} className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Volver
        </Link>
        <BotonImprimir>Imprimir hoja</BotonImprimir>
      </div>
      <p className="text-xs text-stone-500 print:hidden">
        Ponga esta hoja encima del documento al escanearlo. Las páginas que siguen, hasta la próxima hoja de digitalización, quedan en el{" "}
        {destino.tipo === "RADICADO" ? "radicado" : "expediente"} {destino.numero}. La hoja no se guarda y se puede volver a usar.
      </p>

      <div className="mx-auto flex min-h-[230mm] w-full flex-col items-center justify-center gap-6 rounded-lg border border-stone-200 bg-white p-10 text-center text-stone-900 print:min-h-0 print:border-0 print:p-0">
        {config.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={config.logoUrl} alt="" className="h-12 w-auto" />
        ) : null}
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-stone-500">Hoja de digitalización</p>
        <div className="h-[70mm] w-[70mm] [&_svg]:block [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
        <div>
          <p className="text-xs uppercase tracking-widest text-stone-500">{destino.tipo === "RADICADO" ? "Radicado" : "Expediente"}</p>
          <p className="font-mono text-3xl font-bold tracking-tight">{destino.numero}</p>
          {detalle && <p className="mx-auto mt-2 max-w-lg text-sm text-stone-600">{detalle}</p>}
        </div>
        <p className="max-w-md text-xs text-stone-500">
          Separador para escáner. Esta página no forma parte del documento: el sistema la retira y asigna las páginas siguientes.
        </p>
      </div>
    </div>
  );
}
