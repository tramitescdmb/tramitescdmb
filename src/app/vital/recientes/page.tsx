import Link from "next/link";
import { redirect } from "next/navigation";
import { Inbox, ExternalLink } from "lucide-react";
import { vitalConfigurado, nombreTramiteVital } from "@/lib/vital";
import { urlVitalPublico } from "@/lib/vital-links";
import { getVitalUltimasRadicadas } from "@/lib/vital-data";
import { SectionHelp } from "@/components/Field";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederSeccion } from "@/lib/permisos";
import { formatearFechaLarga as fecha } from "@/lib/fecha";
import { CabeceraTablero } from "@/components/tablero";
import { conteoDocsVital } from "@/lib/vital-links";
import { fechaEfectivaVital, ETIQUETA_FECHA_INGRESO_SIC } from "@/lib/vital-fecha";
const cuandoLlego = (d: Date | null) => {
  if (!d) return "sin fecha";
  const dias = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (dias <= 0) return "hoy";
  if (dias === 1) return "ayer";
  if (dias < 30) return `hace ${dias} días`;
  if (dias < 60) return "hace 1 mes";
  return `hace ${Math.floor(dias / 30)} meses`;
};

export default async function VitalRecientesPage() {
  const session = await getSession();
  if (session) {
    const permisos = await obtenerPermisosUsuario(session.userId);
    if (!puedeAccederSeccion(permisos, "VITAL_BASE")) redirect("/");
  }
  if (!vitalConfigurado()) {
    return <SectionHelp>La conexión con VITAL no está configurada en este servidor.</SectionHelp>;
  }

  const recientes = await getVitalUltimasRadicadas(20);

  return (
    <div className="space-y-4">
      <CabeceraTablero icon={Inbox} titulo="Recientes" contador={recientes.length} descripcion="Lo último que ha llegado del portal de VITAL." />

      {recientes.length === 0 ? (
        <p className="rounded-2xl border border-stone-200 bg-white shadow-soft p-8 text-center text-sm text-stone-400">
          Todavía no se ha traído ninguna solicitud de VITAL.
        </p>
      ) : (
        <ul className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-soft divide-y divide-stone-100">
          {recientes.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-stone-50">
              <Link prefetch={false} href={`/vital/${s.id}`} className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-medium text-cdmb-700">{s.idVital}</span>
                  <span className="text-stone-500">{nombreTramiteVital(s.idTramiteVital)}</span>
                </p>
                <p className="mt-0.5 truncate text-xs text-stone-500">
                  {s.solicitanteNombre ?? s.solicitanteIdentificacion ?? "Solicitante sin identificar"}
                  {s.nombreActividad ? ` · ${s.nombreActividad}` : ""}
                  {(() => { const n = conteoDocsVital(s._count.documentos, s.documentosReportados).total; return n ? ` · ${n} doc.` : ""; })()}
                </p>
              </Link>
              <a
                href={urlVitalPublico(s.idVital)}
                target="_blank"
                rel="noreferrer"
                className="flex-none text-stone-300 hover:text-stone-600"
                title="Abrir en el buscador público de VITAL (minambiente.gov.co)"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
              <Link prefetch={false} href={`/vital/${s.id}`} className="flex-none text-right">
                <p className="text-sm font-medium text-stone-800">{fecha(fechaEfectivaVital(s).fecha)}</p>
                <p className="text-xs text-cdmb-700">
                  {cuandoLlego(fechaEfectivaVital(s).fecha)}
                  {fechaEfectivaVital(s).deIngreso && <span className="text-stone-400"> · {ETIQUETA_FECHA_INGRESO_SIC.toLowerCase()}</span>}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-stone-400">
        <Link prefetch={false} href="/vital" className="text-cdmb-700 hover:underline">Ver todas las solicitudes →</Link>
      </p>
    </div>
  );
}
