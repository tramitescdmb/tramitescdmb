"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MailPlus, RefreshCw, UserX } from "lucide-react";

type Estado = { invitadoEn: Date | string | null; accesoHasta: Date | string | null; vigente: boolean; yaEntro: boolean; conCuentaDeDominio: boolean } | null;

const fecha = (d: Date | string | null) =>
  d ? new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(d)) : "";

/**
 * La Unidad Gestora invita al oferente a cargar sus propios documentos (23-dic-2026): GECON le crea una cuenta temporal
 * por 15 días y le envía al correo el enlace para definir su contraseña. Se puede reenviar o quitarle el acceso.
 */
export function InvitarOferente({ expedienteId, correo, estado }: { expedienteId: string; correo: string | null; estado: Estado }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  async function enviar(accion: "invitar" | "quitar") {
    if (accion === "quitar" && !window.confirm("¿Quitarle al oferente el acceso para cargar sus documentos? Lo que ya cargó se queda.")) return;
    setEnviando(true);
    setMensaje(null);
    try {
      const res = await fetch(`/api/contratacion/solicitudes/${expedienteId}/oferente`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudo completar.");
      setMensaje(
        accion === "quitar"
          ? { tipo: "ok", texto: "Se le quitó el acceso al oferente." }
          : body.correoEnviado
            ? { tipo: "ok", texto: `Invitación enviada a ${correo}.` }
            : { tipo: "error", texto: `El acceso quedó abierto, pero el correo no salió: ${body.mensajeCorreo ?? "error del correo"}. Reintente con «Reenviar».` }
      );
      router.refresh();
    } catch (err) {
      setMensaje({ tipo: "error", texto: err instanceof Error ? err.message : "Error inesperado." });
    } finally {
      setEnviando(false);
    }
  }

  const boton = "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold disabled:opacity-50";
  return (
    <div className="mt-3 rounded-lg border border-cdmb-100 bg-white p-3 text-xs">
      <p className="font-semibold text-stone-700">El oferente puede cargar sus propios documentos</p>
      {!estado ? (
        <p className="mt-0.5 text-stone-500">
          GECON le envía a {correo ? <strong>{correo}</strong> : "su correo"} un enlace para definir su contraseña; podrá cargar durante 15 días, mientras la
          solicitud esté en preparación o devuelta. Usted puede seguir cargando por él.
        </p>
      ) : (
        <p className="mt-0.5 text-stone-600">
          Invitado el {fecha(estado.invitadoEn)} ·{" "}
          {estado.vigente ? <>puede cargar hasta el {fecha(estado.accesoHasta)}</> : <span className="text-amber-700">sin acceso (venció o se le quitó)</span>} ·{" "}
          {estado.conCuentaDeDominio ? "entra con su cuenta de dominio" : estado.yaEntro ? "ya definió su contraseña" : "aún no ha definido su contraseña"}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={enviando || !correo}
          onClick={() => enviar("invitar")}
          className={`${boton} border-cdmb-300 bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300`}
          title={correo ? undefined : "Registre el correo personal del oferente en «Corregir los datos»"}
        >
          {estado ? <RefreshCw className="h-3.5 w-3.5" aria-hidden /> : <MailPlus className="h-3.5 w-3.5" aria-hidden />}
          {estado ? "Reenviar el enlace (15 días más)" : "Invitar al oferente a cargar sus documentos"}
        </button>
        {estado?.vigente && (
          <button type="button" disabled={enviando} onClick={() => enviar("quitar")} className={`${boton} border-stone-200 bg-white text-stone-600 hover:bg-stone-50`}>
            <UserX className="h-3.5 w-3.5" aria-hidden />
            Quitar el acceso
          </button>
        )}
      </div>
      {!correo && <p className="mt-1 text-amber-700">Falta el correo personal del oferente: regístrelo en «Corregir los datos».</p>}
      {mensaje && <p className={`mt-1 ${mensaje.tipo === "ok" ? "text-emerald-700" : "text-red-700"}`}>{mensaje.texto}</p>}
    </div>
  );
}
