"use client";

// GECON · Solicitud de prestación de servicios: formulario de datos, cargue por ranura, radicar y recibir.

import { AlertasDocumento } from "@/components/gecon/AlertasDocumento";
import { AvisoConsultas } from "@/components/gecon/AvisoConsultas";
import { CONSULTAS_ANTECEDENTES_ACTIVAS } from "@/lib/gecon-alertas-externas";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Search, Send, Trash2, UploadCloud, Undo2, XCircle } from "lucide-react";
import { comprimirParaContratacion } from "@/lib/compresion-cliente";
import { subirAUrlFirmada } from "@/lib/almacen-cliente";
import { sha256Hex } from "@/lib/uploads-client";
import { extensionPermitida, mensajeTipoNoPermitido, TAMANO_MAXIMO_CONTRATACION_BYTES, mensajeArchivoDemasiadoGrandeContratacion } from "@/lib/uploads-config";

const campo =
  "mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const boton =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50";

async function enviar(url: string, metodo: string, body?: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((datos as { error?: string }).error || "No se pudo completar la acción.");
  return datos as Record<string, unknown>;
}

function MensajeError({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{texto}</p>;
}

// ───────────────────────── Datos de la solicitud ─────────────────────────

export type DatosFormulario = {
  objeto: string;
  valor: string;
  plazo: string;
  aplicaBancoProyectos: boolean;
  oferenteNombre: string;
  oferenteDocumento: string;
  oferenteCorreo: string;
  oferenteProfesion: string;
};

export function FormularioSolicitudContrato({
  expedienteId,
  inicial,
  dependencia,
  profesionLeida,
}: {
  expedienteId?: string;
  inicial?: DatosFormulario;
  dependencia: string;
  /** La profesión que GECON leyó del PDF de educación formal, para confirmarla. */
  profesionLeida?: string | null;
}) {
  const router = useRouter();
  const [datos, setDatos] = useState<DatosFormulario>(
    inicial ?? { objeto: "", valor: "", plazo: "", aplicaBancoProyectos: false, oferenteNombre: "", oferenteDocumento: "", oferenteCorreo: "", oferenteProfesion: "" }
  );
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const cambiar = <K extends keyof DatosFormulario>(k: K, v: DatosFormulario[K]) => {
    setOk(false);
    setDatos((d) => ({ ...d, [k]: v }));
  };

  // Como el bloque «Contratista» de «Nuevo expediente»: trae nombre y correo de GECON o de SECOP II.
  const [buscando, setBuscando] = useState(false);
  const [encontrado, setEncontrado] = useState<string | null>(null);
  const [docAlertas, setDocAlertas] = useState<string | null>(null);
  async function buscarOferente() {
    setBuscando(true);
    setError(null);
    setEncontrado(null);
    setDocAlertas(datos.oferenteDocumento);
    try {
      const r = (await enviar(`/api/contratacion/solicitudes/oferente?doc=${encodeURIComponent(datos.oferenteDocumento.replace(/\D/g, ""))}`, "GET")) as {
        nombre: string | null;
        correo: string | null;
        detalle: string | null;
        errorSecop: string | null;
      };
      if (!r.nombre) {
        setEncontrado(r.errorSecop ? `No se pudo consultar SECOP II (${r.errorSecop}). Escriba los datos.` : "No aparece en GECON ni en SECOP II: escriba el nombre y el correo.");
        return;
      }
      setOk(false);
      setDatos((d) => ({ ...d, oferenteNombre: r.nombre ?? d.oferenteNombre, oferenteCorreo: d.oferenteCorreo || r.correo || "" }));
      setEncontrado(
        `Tomado de ${r.detalle}.${r.correo ? (datos.oferenteCorreo ? " Se dejó el correo que ya había escrito." : " Revise que el correo sea el personal del oferente.") : " No trae correo: escríbalo."}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo buscar el oferente.");
    } finally {
      setBuscando(false);
    }
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const cuerpo = { ...datos, valor: datos.valor.replace(/[^\d]/g, "") || null };
      if (expedienteId) {
        await enviar(`/api/contratacion/solicitudes/${expedienteId}`, "PATCH", cuerpo);
        setOk(true);
        router.refresh();
      } else {
        const r = await enviar("/api/contratacion/solicitudes", "POST", cuerpo);
        router.push(`/contratacion/prestacion-servicios/${r.id as string}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-3">
      <p className="text-xs text-stone-500">
        Modalidad: Contratación directa · Causal: Prestación de servicios profesionales y de apoyo a la gestión (CD-CPS) · Tipo: Prestación de servicios
        (PS). Dependencia: <span className="font-medium text-stone-700">{dependencia}</span>.
      </p>
      <label className="block text-xs font-medium text-stone-600">
        Objeto del contrato <span className="text-red-500">*</span>
        <textarea value={datos.objeto} onChange={(e) => cambiar("objeto", e.target.value)} rows={3} maxLength={4000} required className={campo} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-medium text-stone-600">
          Valor estimado (pesos, sin puntos)
          <input value={datos.valor} onChange={(e) => cambiar("valor", e.target.value)} inputMode="numeric" placeholder="36000000" className={campo} />
        </label>
        <label className="block text-xs font-medium text-stone-600">
          Plazo (el del RT)
          <input value={datos.plazo} onChange={(e) => cambiar("plazo", e.target.value)} maxLength={200} placeholder="Seis (6) meses" className={campo} />
          <span className="mt-0.5 block font-normal text-stone-500">
            Se toma solo de «Condiciones del contrato → Plazo» al cargar el RT en PDF. Si no lo lee, escríbalo como «6 meses», «180 días» o «hasta el 31 de diciembre de 2026».
          </span>
        </label>
        <label className="block text-xs font-medium text-stone-600">
          Nombre completo del oferente
          <input value={datos.oferenteNombre} onChange={(e) => cambiar("oferenteNombre", e.target.value)} maxLength={200} className={campo} />
        </label>
        <div className="block text-xs font-medium text-stone-600">
          <label htmlFor="oferente-documento">Documento del oferente</label>
          <div className="mt-1 flex gap-2">
            <input
              id="oferente-documento"
              value={datos.oferenteDocumento}
              onChange={(e) => cambiar("oferenteDocumento", e.target.value)}
              maxLength={20}
              inputMode="numeric"
              className={campo.replace("mt-1 ", "")}
            />
            <button
              type="button"
              onClick={buscarOferente}
              disabled={buscando || datos.oferenteDocumento.replace(/\D/g, "").length < 5}
              className={`${boton} border border-stone-200 bg-white text-stone-700 hover:bg-stone-50`}
            >
              <Search className="h-3.5 w-3.5" aria-hidden />
              {buscando ? "Buscando…" : "Buscar"}
            </button>
          </div>
          {encontrado && <span className="mt-0.5 block font-normal text-stone-500">{encontrado}</span>}
        </div>
        {CONSULTAS_ANTECEDENTES_ACTIVAS && (
          <div className="sm:col-span-2">
            {docAlertas && docAlertas === datos.oferenteDocumento ? (
              <AlertasDocumento key={docAlertas} documento={docAlertas} automatico expedienteId={expedienteId && docAlertas === inicial?.oferenteDocumento ? expedienteId : undefined} />
            ) : (
              <AvisoConsultas conSecop />
            )}
          </div>
        )}
        <label className="block text-xs font-medium text-stone-600 sm:col-span-2">
          Correo personal del oferente
          <input type="email" value={datos.oferenteCorreo} onChange={(e) => cambiar("oferenteCorreo", e.target.value)} maxLength={200} placeholder="nombre@gmail.com" className={campo} />
          <span className="mt-0.5 block font-normal text-stone-500">Va con el nombre, el documento, la dependencia y las fechas en el caso a la Mesa de Ayuda para crear su cuenta de dominio.</span>
        </label>
        <div className="text-xs font-medium text-stone-600 sm:col-span-2">
          <label htmlFor="oferente-profesion">Profesión del oferente (según su título)</label>
          <input
            id="oferente-profesion"
            value={datos.oferenteProfesion}
            onChange={(e) => cambiar("oferenteProfesion", e.target.value)}
            maxLength={120}
            placeholder="Ingeniero de Sistemas"
            className={campo}
          />
          {profesionLeida && profesionLeida !== datos.oferenteProfesion.trim() ? (
            <span className="mt-1 flex flex-wrap items-center gap-2 font-normal text-stone-600">
              GECON leyó en el diploma: «{profesionLeida}».
              <button
                type="button"
                onClick={() => cambiar("oferenteProfesion", profesionLeida)}
                className={`${boton} border border-stone-200 bg-white px-2 py-0.5 text-stone-700 hover:bg-stone-50`}
              >
                Usar esta
              </button>
            </span>
          ) : (
            <span className="mt-0.5 block font-normal text-stone-500">
              Revísela contra el diploma. Si carga en «Educación formal» un PDF digital, GECON lee el título y la propone; si es escaneado, escríbala.
            </span>
          )}
        </div>
      </div>
      <label className="flex items-start gap-2 text-sm text-stone-700">
        <input type="checkbox" checked={datos.aplicaBancoProyectos} onChange={(e) => cambiar("aplicaBancoProyectos", e.target.checked)} className="mt-0.5" />
        <span>
          Es para un proyecto de inversión del Plan de Acción
          <span className="block text-xs text-stone-500">Entonces el Banco de Programas y Proyectos (ADEI) carga la certificación de registro del proyecto.</span>
        </span>
      </label>
      <div className="flex items-center gap-2">
        <button type="submit" disabled={guardando} className={`${boton} bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300`}>
          {guardando ? "Guardando…" : expedienteId ? "Guardar cambios" : "Crear la solicitud"}
        </button>
        {ok && <span className="text-xs text-emerald-700">Guardado.</span>}
      </div>
      <MensajeError texto={error} />
    </form>
  );
}

// ───────────────────────── Cargar en una ranura ─────────────────────────

export function CargarDocumentoSolicitud({
  expedienteId,
  ranura,
  jefes,
  dependenciaQueAprueba,
  revisa,
  coordinador,
  textoBoton = "Cargar archivo",
}: {
  expedienteId: string;
  ranura: string;
  /** Solo para lo que firma el jefe (RT y FO86): quién lo firma. */
  jefes?: { id: string; nombre: string }[];
  dependenciaQueAprueba?: string | null;
  /** Cuando aprueba otra dependencia (ADEI → SAF): la oficina y sus jefes, que firman antes como Revisó. */
  revisa?: { oficina: string | null; jefes: { id: string; nombre: string }[] };
  /** Certificación de Talento Humano: los coordinadores que la firman y si quien carga es uno de ellos. */
  coordinador?: { lista: { id: string; nombre: string }[]; esCoordinador: boolean };
  /** «Cargar nueva versión» u «Otro archivo» cuando la casilla ya tiene documento. */
  textoBoton?: string;
}) {
  const router = useRouter();
  const pideCoordinador = Boolean(coordinador && !coordinador.esCoordinador);
  const [firmanteId, setFirmanteId] = useState(
    jefes?.length === 1 ? jefes[0]!.id : pideCoordinador && coordinador!.lista.length === 1 ? coordinador!.lista[0]!.id : ""
  );
  const [revisorId, setRevisorId] = useState(revisa?.jefes.length === 1 ? revisa.jefes[0]!.id : "");
  const pideRevisor = Boolean(revisa && revisa.jefes.length > 1);
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pideFirmante = jefes !== undefined;

  async function subir(files: FileList | null) {
    const original = files?.[0];
    if (!original) return;
    setError(null);
    try {
      if (pideFirmante && !firmanteId) throw new Error("Elija primero el jefe que firma el documento.");
      if (pideRevisor && !revisorId) throw new Error("Elija primero el jefe de la oficina que revisa el documento.");
      if (pideCoordinador && !firmanteId) throw new Error("Elija primero el coordinador que firma la certificación.");
      if (!extensionPermitida(original.name)) throw new Error(mensajeTipoNoPermitido(original.name));
      setSubiendo(`Comprimiendo "${original.name}"…`);
      const archivo = await comprimirParaContratacion(original);
      if (archivo.size > TAMANO_MAXIMO_CONTRATACION_BYTES) throw new Error(mensajeArchivoDemasiadoGrandeContratacion(original.name));
      setSubiendo(`Subiendo "${original.name}"…`);
      const firma = await enviar(`/api/contratacion/solicitudes/${expedienteId}/upload-sign`, "POST", { fileName: archivo.name, ranura });
      const { error: fallo } = await subirAUrlFirmada("documentos", firma.path as string, firma.token as string, archivo);
      if (fallo) throw new Error(`Falló la subida de "${original.name}": ${fallo.message}`);
      await enviar(`/api/contratacion/solicitudes/${expedienteId}/documentos`, "POST", {
        ranura,
        nombre: original.name,
        storagePath: firma.path,
        mimeType: archivo.type || "application/octet-stream",
        tamanoBytes: archivo.size,
        hashSha256: await sha256Hex(archivo),
        firmanteId: pideFirmante || pideCoordinador ? firmanteId : null,
        revisorId: revisa ? revisorId || null : null,
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el documento.");
    } finally {
      setSubiendo(null);
    }
  }

  if (pideCoordinador && coordinador!.lista.length === 0) {
    return (
      <p className="text-xs text-amber-700">
        No hay un Coordinador de Grupo con el perfil Talento Humano en GECON: pida que lo asignen antes de cargar la certificación.
      </p>
    );
  }

  if (pideFirmante && jefes!.length === 0) {
    return (
      <p className="text-xs text-amber-700">
        Nadie tiene el rol Jefe de dependencia en {dependenciaQueAprueba ?? "la dependencia que aprueba"}: pida que lo asignen antes de cargar este documento.
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      {pideCoordinador && coordinador!.lista.length > 1 && (
        <label className="block text-xs text-stone-600">
          Lo firma
          <select value={firmanteId} onChange={(e) => setFirmanteId(e.target.value)} className={campo}>
            <option value="">— Elija el coordinador —</option>
            {coordinador!.lista.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
      )}
      {pideCoordinador && (
        <p className="text-xs text-stone-500">
          Firman en orden: usted (Proyectó) y {coordinador!.lista.length === 1 ? coordinador!.lista[0]!.nombre : "el coordinador que elija"}.
        </p>
      )}
      {coordinador?.esCoordinador && <p className="text-xs text-stone-500">La firma usted.</p>}
      {pideFirmante && jefes!.length > 1 && (
        <label className="block text-xs text-stone-600">
          Lo firma
          <select value={firmanteId} onChange={(e) => setFirmanteId(e.target.value)} className={campo}>
            <option value="">— Elija el jefe —</option>
            {jefes!.map((j) => (
              <option key={j.id} value={j.id}>
                {j.nombre}
              </option>
            ))}
          </select>
        </label>
      )}
      {pideRevisor && (
        <label className="block text-xs text-stone-600">
          Revisa
          <select value={revisorId} onChange={(e) => setRevisorId(e.target.value)} className={campo}>
            <option value="">— Elija el jefe de la oficina —</option>
            {revisa!.jefes.map((j) => (
              <option key={j.id} value={j.id}>
                {j.nombre}
              </option>
            ))}
          </select>
        </label>
      )}
      {pideFirmante && jefes!.length === 1 && !revisa && <p className="text-xs text-stone-500">Lo firma {jefes![0]!.nombre}.</p>}
      {pideFirmante && revisa && (
        <p className="text-xs text-stone-500">
          Firman en orden: usted (Proyectó)
          {revisa.jefes.length === 1 ? `, ${revisa.jefes[0]!.nombre} (Revisó)` : revisa.jefes.length > 1 ? ", el jefe que elija (Revisó)" : ""} y{" "}
          {jefes!.length === 1 ? jefes![0]!.nombre : "el jefe que elija"} ({dependenciaQueAprueba ?? "la dependencia que aprueba"}).
          {revisa.jefes.length === 0 && ` ${revisa.oficina ?? "La oficina"} no tiene jefe en GECON: no se pide el Revisó.`}
        </p>
      )}
      <label className={`${boton} cursor-pointer border border-cdmb-200 bg-white text-cdmb-700 hover:bg-cdmb-50 ${subiendo ? "pointer-events-none opacity-60" : ""}`}>
        <UploadCloud className="h-3.5 w-3.5" aria-hidden />
        {subiendo ?? textoBoton}
        <input type="file" className="sr-only" disabled={Boolean(subiendo)} onChange={(e) => subir(e.target.files)} />
      </label>
      <MensajeError texto={error} />
    </div>
  );
}

export function QuitarDocumentoSolicitud({ expedienteId, documentoId, nombre }: { expedienteId: string; documentoId: string; nombre: string }) {
  const router = useRouter();
  const [quitando, setQuitando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function quitar() {
    if (!window.confirm(`¿Quitar "${nombre}"?`)) return;
    setQuitando(true);
    setError(null);
    try {
      await enviar(`/api/contratacion/solicitudes/${expedienteId}/documentos/${documentoId}`, "DELETE");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo quitar.");
    } finally {
      setQuitando(false);
    }
  }
  return (
    <span className="inline-flex items-center gap-1">
      <button type="button" onClick={quitar} disabled={quitando} title="Quitar" aria-label={`Quitar ${nombre}`} className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600">
        <Trash2 className="h-3.5 w-3.5" aria-hidden />
      </button>
      {error && <span className="text-[11px] text-red-700">{error}</span>}
    </span>
  );
}

// ───────────────────────── Radicar y recibir ─────────────────────────

export function RadicarSolicitudBoton({ expedienteId, faltan }: { expedienteId: string; faltan: number }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function radicar() {
    if (!window.confirm("¿Radicar la solicitud en la Oficina de Contratación? Después ya no podrá cambiar los documentos, salvo que se la devuelvan.")) return;
    setEnviando(true);
    setError(null);
    try {
      await enviar(`/api/contratacion/solicitudes/${expedienteId}/radicar`, "POST");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo radicar.");
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div>
      <button type="button" onClick={radicar} disabled={enviando || faltan > 0} className={`${boton} bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300`}>
        <Send className="h-3.5 w-3.5" aria-hidden />
        {enviando ? "Radicando…" : "Radicar a Contratación"}
      </button>
      {faltan > 0 && <p className="mt-1 text-xs text-stone-500">Se habilita cuando no falte nada.</p>}
      <MensajeError texto={error} />
    </div>
  );
}

/** Paso 8: «Cumple» o «No cumple» (con observación) en un documento que verifica el Servidor designado. */
export function RevisarDocumentoSolicitud({
  expedienteId,
  documentoId,
  estado,
}: {
  expedienteId: string;
  documentoId: string;
  estado: "PENDIENTE" | "CUMPLE" | "NO_CUMPLE";
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [observacion, setObservacion] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(cumple: boolean) {
    setError(null);
    if (!cumple && observacion.trim().length < 5) return setError("Escriba qué debe corregir la Unidad Gestora.");
    setEnviando(true);
    try {
      await enviar(`/api/contratacion/solicitudes/${expedienteId}/revision`, "POST", { documentoId, cumple, observacion });
      setAbierto(false);
      setObservacion("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mt-2 space-y-2 rounded-lg border border-stone-200 bg-stone-50 p-2">
      <p className="text-[11px] font-semibold text-stone-600">Verificación del Servidor designado (paso 8)</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => guardar(true)}
          disabled={enviando || estado === "CUMPLE"}
          className={`${boton} bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
          Cumple
        </button>
        <button type="button" onClick={() => setAbierto((v) => !v)} disabled={enviando} className={`${boton} border border-amber-300 bg-white text-amber-800 hover:bg-amber-50`}>
          <XCircle className="h-3.5 w-3.5" aria-hidden />
          No cumple
        </button>
      </div>
      {abierto && (
        <div className="space-y-2">
          <textarea
            value={observacion}
            onChange={(e) => setObservacion(e.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="Qué debe corregir la Unidad Gestora"
            className={campo}
          />
          <button type="button" onClick={() => guardar(false)} disabled={enviando} className={`${boton} bg-amber-200 text-amber-950 hover:bg-amber-300`}>
            {enviando ? "Guardando…" : "Guardar «No cumple»"}
          </button>
        </div>
      )}
      <MensajeError texto={error} />
    </div>
  );
}

export function RecibirSolicitud({
  expedienteId,
  profesionales,
  faltanRevision = [],
  noCumplen = 0,
}: {
  expedienteId: string;
  profesionales: { id: string; nombre: string }[];
  /** Paso 8: lo que todavía no está marcado «Cumple»; mientras haya algo, no se puede aceptar. */
  faltanRevision?: string[];
  /** Documentos marcados «No cumple»: sus observaciones van en la devolución. */
  noCumplen?: number;
}) {
  const router = useRouter();
  const [liderId, setLiderId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState<"aceptar" | "devolver" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function accion(que: "aceptar" | "devolver") {
    setError(null);
    if (que === "aceptar" && !liderId) return setError("Elija el profesional líder al que se reparte.");
    if (que === "aceptar" && faltanRevision.length > 0) return setError(`Antes de aceptar, marque «Cumple» en: ${faltanRevision.join("; ")}.`);
    if (que === "devolver" && noCumplen === 0 && motivo.trim().length < 5) {
      return setError("Marque «No cumple» en el documento que debe corregirse, con su observación, o escriba el motivo de la devolución.");
    }
    setEnviando(que);
    try {
      if (que === "aceptar") {
        await enviar(`/api/contratacion/solicitudes/${expedienteId}/aceptar`, "POST", { profesionalLiderId: liderId });
        router.push(`/contratacion/expedientes/${expedienteId}`);
      } else {
        await enviar(`/api/contratacion/solicitudes/${expedienteId}/devolver`, "POST", { motivo });
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar.");
    } finally {
      setEnviando(null);
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
        <p className="text-sm font-semibold text-emerald-800">Aceptar y repartir</p>
        <p className="text-xs text-stone-600">Se asignan el número del expediente y el código de proceso, y pasa al profesional líder.</p>
        {faltanRevision.length > 0 && (
          <p className="text-xs text-amber-700">Antes de aceptar, marque «Cumple» en: {faltanRevision.join("; ")}.</p>
        )}
        {profesionales.length === 0 ? (
          <p className="text-xs text-amber-700">Nadie tiene el rol Profesional líder: pida que lo asignen.</p>
        ) : (
          <select value={liderId} onChange={(e) => setLiderId(e.target.value)} className={campo}>
            <option value="">— Profesional líder —</option>
            {profesionales.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={() => accion("aceptar")}
          disabled={Boolean(enviando) || profesionales.length === 0 || faltanRevision.length > 0}
          className={`${boton} bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
          {enviando === "aceptar" ? "Aceptando…" : "Aceptar"}
        </button>
      </div>
      <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
        <p className="text-sm font-semibold text-amber-800">Devolver a la Unidad Gestora</p>
        {noCumplen > 0 && (
          <p className="text-xs text-stone-600">
            Van las observaciones de {noCumplen === 1 ? "el documento marcado" : `los ${noCumplen} documentos marcados`} «No cumple». Puede agregar un comentario general.
          </p>
        )}
        <textarea
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder={noCumplen > 0 ? "Comentario general (opcional)" : "Qué debe corregir o completar"}
          className={campo}
        />
        <button type="button" onClick={() => accion("devolver")} disabled={Boolean(enviando)} className={`${boton} bg-amber-200 text-amber-950 hover:bg-amber-300`}>
          <Undo2 className="h-3.5 w-3.5" aria-hidden />
          {enviando === "devolver" ? "Devolviendo…" : "Devolver"}
        </button>
      </div>
      <div className="sm:col-span-2">
        <MensajeError texto={error} />
      </div>
    </div>
  );
}
