"use client";

// GECON · Informe del mes (CD-CPS): planilla y envío del contratista; revisión o devolución del supervisor; aprobación o
// rechazo del pago por el Subdirector.

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, ExternalLink, PenLine, RefreshCw, Send, Undo2, XCircle } from "lucide-react";

const boton =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50";
const campo = "rounded-lg border border-stone-200 px-3 py-1.5 text-sm focus:border-cdmb-500 focus:outline-none focus:ring-1 focus:ring-cdmb-500";

/** Consulta Aportes Contratista del Ministerio de Salud (Decreto 2106 de 2019, art. 24). */
const URL_CONSULTA_APORTES = "https://sicopi.sispro.gov.co";

function useAccion(expedienteId: string, periodo: string) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function ejecutar(cuerpo: Record<string, unknown>): Promise<boolean> {
    setOcupado(true);
    setError(null);
    try {
      const res = await fetch(`/api/contratacion/expedientes/${expedienteId}/informes/${periodo}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(datos.error || "No se pudo completar la acción.");
      router.refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ocurrió un error inesperado.");
      return false;
    } finally {
      setOcupado(false);
    }
  }
  return { ocupado, error, ejecutar };
}

function MensajeError({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{texto}</p>;
}

/** El contratista registra el número y la fecha de pago de la planilla (como en SECOP II). */
export function PlanillaForm({ expedienteId, periodo, numero, fechaPago }: { expedienteId: string; periodo: string; numero: string | null; fechaPago: string | null }) {
  const { ocupado, error, ejecutar } = useAccion(expedienteId, periodo);
  const [n, setN] = useState(numero ?? "");
  const [f, setF] = useState(fechaPago ?? "");
  return (
    <form
      className="mt-2 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void ejecutar({ accion: "PLANILLA", numero: n, fechaPago: f });
      }}
    >
      <label className="flex flex-col gap-1 text-xs text-stone-600">
        N.º de planilla
        <input className={campo} inputMode="numeric" value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, ""))} placeholder="8812345678" required />
      </label>
      <label className="flex flex-col gap-1 text-xs text-stone-600">
        Fecha de pago
        <input className={campo} type="date" value={f} onChange={(e) => setF(e.target.value)} required />
      </label>
      <button type="submit" disabled={ocupado} className={`${boton} border border-cdmb-200 bg-cdmb-50 text-cdmb-700 hover:bg-cdmb-100`}>
        {ocupado ? "Guardando…" : numero ? "Actualizar planilla" : "Guardar planilla"}
      </button>
      <div className="basis-full">
        <MensajeError texto={error} />
      </div>
    </form>
  );
}

/** El contratista envía el informe del mes al supervisor. */
export function EnviarInforme({ expedienteId, periodo, faltan, bloqueo, reenvio }: { expedienteId: string; periodo: string; faltan: string[]; bloqueo: string | null; reenvio: boolean }) {
  const { ocupado, error, ejecutar } = useAccion(expedienteId, periodo);
  const listo = faltan.length === 0 && !bloqueo;
  return (
    <div>
      {bloqueo && <p className="text-xs text-amber-700">{bloqueo}</p>}
      {faltan.length > 0 && (
        <div className="text-xs text-stone-600">
          <p className="font-medium text-stone-700">Para enviar falta:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {faltan.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        disabled={!listo || ocupado}
        onClick={() => {
          if (window.confirm("¿Enviar el informe del mes al supervisor? Después de enviarlo no podrá cambiar sus documentos, salvo que se lo devuelvan.")) void ejecutar({ accion: "ENVIAR" });
        }}
        className={`${boton} mt-3 bg-cdmb-600 text-white hover:bg-cdmb-700`}
      >
        <Send className="h-3.5 w-3.5" aria-hidden />
        {ocupado ? "Enviando…" : reenvio ? "Enviar de nuevo al supervisor" : "Enviar al supervisor"}
      </button>
      <MensajeError texto={error} />
    </div>
  );
}

/** El supervisor verifica la planilla y marca el informe revisado, o lo devuelve con motivo. */
export function RevisionSupervisor({
  expedienteId,
  periodo,
  planilla,
  faltan,
}: {
  expedienteId: string;
  periodo: string;
  planilla: { numero: string | null; fechaPago: string | null };
  faltan: string[];
}) {
  const { ocupado, error, ejecutar } = useAccion(expedienteId, periodo);
  const [verificada, setVerificada] = useState(false);
  const [devolviendo, setDevolviendo] = useState(false);
  const [motivo, setMotivo] = useState("");
  return (
    <div className="space-y-3">
      <label className="flex items-start gap-2 text-sm text-stone-700">
        <input type="checkbox" className="mt-1" checked={verificada} onChange={(e) => setVerificada(e.target.checked)} />
        <span>
          Verifiqué la planilla n.º <strong>{planilla.numero ?? "—"}</strong>
          {planilla.fechaPago ? `, pagada el ${planilla.fechaPago},` : ""} con la verificación que adjuntó el contratista o en la{" "}
          <a href={URL_CONSULTA_APORTES} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-cdmb-700 hover:underline">
            Consulta Aportes Contratista
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
          , y cubre el periodo. SECOP II la vuelve a validar cuando el contratista radica la cuenta.
        </span>
      </label>
      {faltan.length > 0 && (
        <div className="text-xs text-stone-600">
          <p className="font-medium text-stone-700">Para marcarlo revisado falta:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {faltan.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={ocupado || !verificada || faltan.length > 0}
          onClick={() => void ejecutar({ accion: "REVISAR", planillaVerificada: verificada })}
          className={`${boton} bg-emerald-600 text-white hover:bg-emerald-700`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
          {ocupado ? "Guardando…" : "Marcar revisado"}
        </button>
        <button type="button" disabled={ocupado} onClick={() => setDevolviendo((v) => !v)} className={`${boton} border border-red-200 bg-white text-red-700 hover:bg-red-50`}>
          <Undo2 className="h-3.5 w-3.5" aria-hidden />
          Devolver al contratista
        </button>
      </div>
      {devolviendo && (
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await ejecutar({ accion: "DEVOLVER", motivo })) {
              setDevolviendo(false);
              setMotivo("");
            }
          }}
        >
          <textarea
            className={`${campo} w-full`}
            rows={3}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Qué debe corregir el contratista (lo verá en el informe y le llega por correo)"
            minLength={10}
            required
          />
          <button type="submit" disabled={ocupado} className={`${boton} bg-red-600 text-white hover:bg-red-700`}>
            {ocupado ? "Devolviendo…" : "Devolver con este motivo"}
          </button>
        </form>
      )}
      <MensajeError texto={error} />
    </div>
  );
}

/**
 * El Subdirector firma el acta de recibo y pago parcial: con su firma queda aprobado el pago. Si el pago quedó completo sin
 * aprobarse (p. ej. firmó antes de que existiera este paso), lo aprueba con el botón. O lo rechaza con motivo.
 */
export function AprobacionSubdirector({
  expedienteId,
  periodo,
  firmarHref,
  faltan,
}: {
  expedienteId: string;
  periodo: string;
  /** Su firma pendiente del acta, si la tiene. */
  firmarHref: string | null;
  faltan: string[];
}) {
  const { ocupado, error, ejecutar } = useAccion(expedienteId, periodo);
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  return (
    <div className="space-y-3">
      {faltan.length > 0 && (
        <div className="text-xs text-stone-600">
          <p className="font-medium text-stone-700">Para aprobar el pago falta:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {faltan.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {firmarHref ? (
          <Link href={firmarHref} className={`${boton} bg-emerald-600 text-white hover:bg-emerald-700`}>
            <PenLine className="h-3.5 w-3.5" aria-hidden />
            Firmar el acta y aprobar el pago
          </Link>
        ) : (
          faltan.length === 0 && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => {
                if (window.confirm("¿Aprobar el pago de este mes? Sigue SECOP II: el contratista radica la cuenta y la entidad la aprueba allá.")) void ejecutar({ accion: "APROBAR" });
              }}
              className={`${boton} bg-emerald-600 text-white hover:bg-emerald-700`}
            >
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
              {ocupado ? "Aprobando…" : "Aprobar el pago"}
            </button>
          )
        )}
        <button type="button" disabled={ocupado} onClick={() => setRechazando((v) => !v)} className={`${boton} border border-red-200 bg-white text-red-700 hover:bg-red-50`}>
          <XCircle className="h-3.5 w-3.5" aria-hidden />
          Rechazar el pago
        </button>
      </div>
      {rechazando && (
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await ejecutar({ accion: "RECHAZAR", motivo })) {
              setRechazando(false);
              setMotivo("");
            }
          }}
        >
          <textarea
            className={`${campo} w-full`}
            rows={3}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Por qué se rechaza el pago (lo ven el contratista y el supervisor, y les llega por correo)"
            minLength={10}
            required
          />
          <p className="text-[11px] text-stone-500">El informe vuelve al contratista; las firmas pendientes del acta se retiran y GECON las pide de nuevo cuando el supervisor vuelva a revisarlo.</p>
          <button type="submit" disabled={ocupado} className={`${boton} bg-red-600 text-white hover:bg-red-700`}>
            {ocupado ? "Rechazando…" : "Rechazar con este motivo"}
          </button>
        </form>
      )}
      <MensajeError texto={error} />
    </div>
  );
}

/** Consulta SECOP II al momento: trae las facturas del contrato (lo mismo que GECON hace cada noche). */
export function ConsultarSecop({ expedienteId, periodo }: { expedienteId: string; periodo: string }) {
  const { ocupado, error, ejecutar } = useAccion(expedienteId, periodo);
  return (
    <div className="mt-2">
      <button type="button" disabled={ocupado} onClick={() => void ejecutar({ accion: "SECOP" })} className={`${boton} border border-stone-200 bg-white text-stone-700 hover:bg-stone-50`}>
        <RefreshCw className={`h-3.5 w-3.5 ${ocupado ? "animate-spin" : ""}`} aria-hidden />
        {ocupado ? "Consultando SECOP II…" : "Consultar SECOP II ahora"}
      </button>
      <MensajeError texto={error} />
    </div>
  );
}

/**
 * Tesorería marca pagada la cuenta de un contrato sin enlace con SECOP II (decisión del 11-dic-2026): pide el comprobante o
 * la referencia del pago y queda en el historial del mes.
 */
export function MarcarPagadaBoton({ expedienteId, periodo, numeroCuenta }: { expedienteId: string; periodo: string; numeroCuenta: string }) {
  const { ocupado, error, ejecutar } = useAccion(expedienteId, periodo);
  const [abierto, setAbierto] = useState(false);
  const [referencia, setReferencia] = useState("");
  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className={`${boton} border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`}>
        <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
        Marcar pagada
      </button>
    );
  }
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        void ejecutar({ accion: "PAGADA", referencia });
      }}
    >
      <label className="flex flex-col gap-1 text-xs text-stone-600">
        Comprobante de egreso o referencia del pago (cuenta n.º {numeroCuenta})
        <input className={campo} value={referencia} onChange={(e) => setReferencia(e.target.value)} maxLength={300} required autoFocus />
      </label>
      <span className="flex gap-1.5">
        <button type="submit" disabled={ocupado || referencia.trim().length < 3} className={`${boton} bg-emerald-700 text-white hover:bg-emerald-800`}>
          {ocupado ? "Guardando…" : "Confirmar pago"}
        </button>
        <button type="button" disabled={ocupado} onClick={() => setAbierto(false)} className={`${boton} border border-stone-200 bg-white text-stone-600 hover:bg-stone-50`}>
          Cancelar
        </button>
      </span>
      <MensajeError texto={error} />
    </form>
  );
}
