import Link from "next/link";
import { ResumenBuzonFirmas } from "@/components/ResumenBuzonFirmas";
import { EsperaTurnoFirma, textoRecordatorio } from "@/components/EsperaTurnoFirma";
import { AdvertenciaFirmasEnEspera } from "@/components/AdvertenciaFirmasEnEspera";
import { redirect } from "next/navigation";
import { Inbox, PenLine } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederFirmasTramite } from "@/lib/permisos";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { listarBuzon, contarRechazosPorAtender } from "@/lib/solicitudes-firma";
import { TituloSeccion } from "@/components/sgdea/ui";
import { VistaPreviaDocumento } from "@/components/VistaPreviaDocumento";
import { FirmasSubNav } from "@/components/FirmasSubNav";
import { rotuloCalidadFirma, resumirPendientesFirma } from "@/lib/calidad-firma";

const ETIQUETA_ROL: Record<string, string> = { FIRMA: "Debe firmar", VISTO_BUENO: "Debe dar visto bueno" };

export default async function BuzonFirmasTramitesPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederFirmasTramite(permisos)) {
    return <AccesoRestringido titulo="Firmas" quien="con acceso a algún trámite" volverHref="/tramites" volverLabel="Volver a Trámites" />;
  }

  const [solicitudes, rechazosPorAtender] = await Promise.all([
    listarBuzon(session.userId, "documentoExpediente"),
    contarRechazosPorAtender(session.userId, session.rol === "ADMIN", "documentoExpediente"),
  ]);

  return (
    <section className="space-y-4">
      <TituloSeccion icon={Inbox}>Buzón de firmas</TituloSeccion>
      <FirmasSubNav pendientes={resumirPendientesFirma(solicitudes)} rechazosPorAtender={rechazosPorAtender} />

      <AdvertenciaFirmasEnEspera usuarioId={session.userId} modulo="TRAMITES" />

      <ResumenBuzonFirmas solicitudes={solicitudes} />

      {solicitudes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-200 bg-stone-50/60 p-6 text-center text-sm text-stone-400">
          No tiene documentos pendientes de firmar o revisar.
        </p>
      ) : (
        <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white shadow-sm">
          {solicitudes.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-stone-800">{s.documentoExpediente?.nombre}</p>
                <p className="text-xs text-stone-400">
                  Expediente{" "}
                  {s.documentoExpediente && (
                    <Link href={`/expedientes/${s.documentoExpediente.expedienteId}`} className="text-cdmb-700 hover:underline" title="Ir al expediente completo">
                      {s.documentoExpediente.expediente.numero}
                    </Link>
                  )}{" "}
                  · Asignado por {s.asignadoPor.nombre}
                </p>
              </div>
              <span className="flex-none rounded-sm bg-cdmb-50 px-2 py-0.5 text-[11px] font-medium text-cdmb-700">{ETIQUETA_ROL[s.rol] ?? s.rol}
                {s.rol === "FIRMA" && rotuloCalidadFirma(s.calidad) ? ` · ${rotuloCalidadFirma(s.calidad)}` : ""}</span>
              {textoRecordatorio(s.recordadoPor, s.recordadoEn) && (
                <span className="flex-none rounded-sm bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">{textoRecordatorio(s.recordadoPor, s.recordadoEn)}</span>
              )}
              {s.puedeActuar ? (
                <Link
                  href={`/firmas/firmar/${s.id}`}
                  className="inline-flex flex-none items-center gap-1 rounded-md bg-acento-200 px-3 py-1.5 text-xs font-medium text-acento-950 hover:bg-acento-300"
                >
                  <PenLine className="h-3.5 w-3.5" aria-hidden />
                  {s.rol === "FIRMA" ? "Firmar" : "Dar visto bueno"}
                </Link>
              ) : (
                <EsperaTurnoFirma esperaA={s.esperaA} solicitudId={s.id} />
              )}
              {s.documentoExpediente && (
                <VistaPreviaDocumento
                  url={`/api/documentos/${s.documentoExpediente.id}${s.documentoExpediente.mimeType === "application/pdf" && (s.documentoExpediente.firmas.length > 0 || s.documentoExpediente.solicitudesFirma.length > 0) ? "/rotulado" : ""}`}
                  nombre={s.documentoExpediente.nombre}
                  mimeType={s.documentoExpediente.mimeType}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
