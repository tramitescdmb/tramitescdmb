"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload, X, ShieldCheck, ArrowRightLeft, FileText, FolderTree, Paperclip, Users, Bell, Save, Send, Undo2, Trash2, MessageSquareWarning } from "lucide-react";
import { EncabezadoPaso } from "@/components/sgdea/EncabezadoPaso";
import { subirArchivoMemorando, subirDocumentosConProgreso } from "@/lib/uploads-client";
import { ACCEPT_DOCUMENTOS } from "@/lib/uploads-config";
import { filtrarLoteSGDEA, MAX_ARCHIVOS_LOTE, TAMANO_MAXIMO_SGDEA_MB } from "@/lib/uploads-sgdea";
import { Field, SectionHelp } from "@/components/Field";
import { BarraProgresoEnvio } from "@/components/BarraProgresoEnvio";
import { BuscadorSubserieTRD } from "@/components/BuscadorSubserieTRD";
import { BuscadorDependencia } from "@/components/BuscadorDependencia";
import { PlantillaSelector, type PlantillaOpcion } from "@/components/PlantillaSelector";
import { contextoBase } from "@/lib/plantillas-marcadores";
import { useConfirmacionFirma } from "@/components/ConfirmacionIdentidadFirma";
import { VistaPaginasMemorando } from "@/components/memorandos/VistaPaginasMemorando";
import { filasResponsables } from "@/components/memorandos/DocumentoMemorando";
import type { FirmanteBorrador } from "@/lib/memorandos-borradores";
import { EditorCuerpoMemorando } from "@/components/memorandos/EditorCuerpoMemorando";
import { GRUPOS_MASIVOS_MEMORANDO, siglaDependencia, trdSugeridaMemorando, type GrupoMasivoMemorando, type PersonaMemorando } from "@/lib/memorandos-formato";
import { BuscadorPersonaMemorando, BuscadorVariasPersonas, type PersonaBuscable } from "@/components/memorandos/BuscadorPersonaMemorando";

type Dependencia = { id: string; nombre: string; codigo?: string; sigla?: string | null };
type Subserie = { id: string; codigo: string; nombre: string };
type Serie = { id: string; codigo: string; nombre: string; dependenciaId: string | null; dependenciaNombre?: string | null; subseries: Subserie[] };
export type PersonaOpcion = { id: string; nombre: string; cargo: string; dependenciaId: string | null; dirige: boolean; /** Puede ser destinatario (PARA): mismos cargos que envían. */ recibe: boolean };
/** Borrador que se abre en el formulario (para seguir proyectándolo o para revisarlo). */
export type BorradorEnFormulario = {
  id: string;
  estado: "EDICION" | "EN_REVISION" | "DEVUELTO";
  nota: string | null;
  autor: { id: string; nombre: string };
  datos: {
    asunto: string;
    contenido: string;
    masivo: GrupoMasivoMemorando | null;
    dependenciaDestinoId: string | null;
    usuarioDestinoId: string | null;
    plazoRespuestaDias: number | null;
    serieId: string | null;
    subserieId: string | null;
    proyectoIds: string[];
    revisoIds: string[];
    firmanteId: string | null;
    folios: number;
  };
};
/**
 * enviar: quien firma escribe y envía. borrador: cualquier persona de la oficina proyecta y lo pasa a
 * revisión (sin número ni firma). revision: quien firma abre el borrador de otro, lo corrige y lo firma
 * y envía, o lo devuelve con una nota.
 */
export type ModoMemorando = "enviar" | "borrador" | "revision";
export type RespuestaA = { id: string; radicado: string; asunto: string; contenido: string | null; dependenciaDestinoId: string; usuarioDestinoId: string | null; proyectoId: string | null };

const PLAZOS = [3, 5, 10, 15];

export function MemorandoForm({
  dependencias,
  series,
  personas,
  remitente,
  dependenciaOrigen: origenInicial,
  origenLibre = false,
  anio,
  ciudad,
  fecha,
  plantillas = [],
  respondeA = null,
  totalesMasivos,
  modo = "enviar",
  borrador = null,
  firmantes = [],
}: {
  dependencias: Dependencia[];
  series: Serie[];
  personas: PersonaOpcion[];
  remitente: PersonaMemorando & { id: string };
  dependenciaOrigen: Dependencia;
  /** Solo el administrador: elige desde qué oficina firma (pruebas). */
  origenLibre?: boolean;
  anio: number;
  ciudad: string;
  fecha: string;
  plantillas?: PlantillaOpcion[];
  respondeA?: RespuestaA | null;
  /** Cuántas personas recibirían cada envío masivo (sin contar a quien firma). */
  totalesMasivos?: Record<GrupoMasivoMemorando, number>;
  modo?: ModoMemorando;
  borrador?: BorradorEnFormulario | null;
  /** Borrador: quienes pueden revisarlo y firmarlo. */
  firmantes?: FirmanteBorrador[];
}) {
  const esBorrador = modo === "borrador";
  // En el borrador, el DE es quien firme en la oficina (aún no se sabe quién): la vista previa lo indica así.
  const remitenteBorrador = "(Quien firme en la oficina)";
  const enRevision = esBorrador && borrador?.estado === "EN_REVISION";
  const b = borrador?.datos;
  const router = useRouter();
  const { confirmarIdentidad, dialogo } = useConfirmacionFirma("SGDEA");
  const [dependenciaOrigenId, setDependenciaOrigenId] = useState(origenInicial.id);
  const dependenciaOrigen = dependencias.find((d) => d.id === dependenciaOrigenId) ?? origenInicial;
  const numeroPrevio = `${siglaDependencia(dependenciaOrigen.nombre, dependenciaOrigen.codigo, dependenciaOrigen.sigla)} – ___ /${anio}`;
  const [dependenciaDestinoId, setDependenciaDestinoId] = useState(respondeA?.dependenciaDestinoId ?? b?.dependenciaDestinoId ?? "");
  const [usuarioDestinoId, setUsuarioDestinoId] = useState(respondeA?.usuarioDestinoId ?? b?.usuarioDestinoId ?? "");
  // "" = una persona (PARA); si no, el grupo del envío masivo.
  const [masivo, setMasivo] = useState<GrupoMasivoMemorando | "">(b?.masivo && totalesMasivos ? b.masivo : "");
  const [asunto, setAsunto] = useState(respondeA ? `Respuesta a ${respondeA.radicado} — ${respondeA.asunto}` : b?.asunto ?? "");
  const [plazo, setPlazo] = useState(b?.plazoRespuestaDias ?? 0);
  const [contenido, setContenido] = useState(respondeA?.contenido ?? b?.contenido ?? "");
  // Proyectó y revisó admiten varias personas. Quien escribe el borrador siempre queda como «Proyectó»: al
  // proyectarlo va fijo (no está en la lista) y al revisarlo encabeza la lista.
  const [proyectoIds, setProyectoIds] = useState<string[]>(() =>
    modo === "revision" && borrador ? [borrador.autor.id, ...(b?.proyectoIds ?? []).filter((x) => x !== borrador.autor.id)] : esBorrador ? b?.proyectoIds ?? [] : respondeA?.proyectoId ? [respondeA.proyectoId] : []
  );
  const [revisoIds, setRevisoIds] = useState<string[]>(b?.revisoIds ?? []);
  const [folios, setFolios] = useState(b?.folios ?? 1);
  const sugerenciaInicial = b?.serieId && b?.subserieId ? { serieId: b.serieId, subserieId: b.subserieId } : trdSugeridaMemorando(series, origenInicial.id);
  const [serieId, setSerieId] = useState(sugerenciaInicial?.serieId ?? "");
  const [subserieId, setSubserieId] = useState(sugerenciaInicial?.subserieId ?? "");
  const [borradorId, setBorradorId] = useState(borrador?.id ?? null);
  // Borrador: quien lo revisa y firma (define la oficina de origen). Por defecto, quien dirige la oficina de quien proyecta.
  const [firmanteId, setFirmanteId] = useState(
    firmantes.find((f) => f.id === b?.firmanteId)?.id ?? firmantes.find((f) => f.dependenciaId === origenInicial.id)?.id ?? firmantes[0]?.id ?? ""
  );
  const firmanteElegido = firmantes.find((f) => f.id === firmanteId) ?? null;
  const gruposFirmantes = useMemo(() => {
    const m = new Map<string, FirmanteBorrador[]>();
    for (const f of firmantes) m.set(f.dependenciaNombre, [...(m.get(f.dependenciaNombre) ?? []), f]);
    return Array.from(m.entries());
  }, [firmantes]);
  const [nota, setNota] = useState("");
  const [devolviendo, setDevolviendo] = useState(false);
  const [guardadoEn, setGuardadoEn] = useState<string | null>(null);
  const seriesOrigen = useMemo(() => series.filter((s) => s.dependenciaId === dependenciaOrigenId), [series, dependenciaOrigenId]);
  const trdSugerida = useMemo(() => trdSugeridaMemorando(seriesOrigen, dependenciaOrigenId), [seriesOrigen, dependenciaOrigenId]);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [progreso, setProgreso] = useState<{ pct: number; texto: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const nombreDependencia = useMemo(() => new Map(dependencias.map((d) => [d.id, d.nombre])), [dependencias]);
  const buscable = (u: PersonaOpcion, conOficina: boolean): PersonaBuscable => ({
    id: u.id,
    nombre: u.nombre,
    cargo: u.cargo,
    dirige: u.dirige,
    dependenciaNombre: conOficina && u.dependenciaId ? nombreDependencia.get(u.dependenciaId) ?? null : null,
  });
  // Con dependencia elegida, solo su gente (quien dirige primero); sin ella, todos los de otras oficinas.
  const destinatarios = useMemo(
    () =>
      personas
        .filter((u) => u.recibe && u.id !== remitente.id && u.dependenciaId && u.dependenciaId !== dependenciaOrigen.id && (!dependenciaDestinoId || u.dependenciaId === dependenciaDestinoId))
        .sort((a, b) => Number(b.dirige) - Number(a.dirige) || a.nombre.localeCompare(b.nombre))
        .map((u) => buscable(u, !dependenciaDestinoId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [personas, dependenciaDestinoId, dependenciaOrigen.id, remitente.id, nombreDependencia]
  );
  // Personas que pueden figurar como proyectó / revisó: las de la oficina que envía y, si es un borrador, también
  // las de la oficina de quien lo proyectó. Nunca quien firma ni el autor del borrador (ya va como «Proyectó»).
  const autorBorradorId = esBorrador ? remitente.id : modo === "revision" ? borrador?.autor.id ?? null : null;
  const oficinaAutor = autorBorradorId ? personas.find((p) => p.id === autorBorradorId)?.dependenciaId ?? null : null;
  const colaboradores = useMemo(
    () =>
      personas
        .filter((u) => (u.dependenciaId === dependenciaOrigen.id || (oficinaAutor && u.dependenciaId === oficinaAutor)) && u.id !== remitente.id && (!esBorrador || u.id !== autorBorradorId))
        .map((u) => buscable(u, false)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [personas, dependenciaOrigen.id, oficinaAutor, remitente.id, esBorrador, autorBorradorId]
  );
  const opcionesDestino: { valor: GrupoMasivoMemorando | ""; etiqueta: string; total: number | null }[] = [
    { valor: "", etiqueta: "Un destinatario (PARA)", total: null },
    ...(Object.keys(GRUPOS_MASIVOS_MEMORANDO) as GrupoMasivoMemorando[]).map((g) => ({ valor: g, etiqueta: GRUPOS_MASIVOS_MEMORANDO[g].etiqueta, total: totalesMasivos?.[g] ?? 0 })),
  ];
  const porId = (id: string) => personas.find((p) => p.id === id) ?? null;
  const persona = (p: PersonaOpcion | null): PersonaMemorando | null => (p ? { nombre: p.nombre, cargo: p.cargo } : null);

  function cambiarFirmante(id: string) {
    setFirmanteId(id);
    const f = firmantes.find((x) => x.id === id);
    if (!f || f.dependenciaId === dependenciaOrigenId) return;
    // Otra oficina de origen: su TRD, sin destino en la misma oficina, y en proyectó / revisó solo quedan
    // personas de la oficina nueva o de la de quien proyecta.
    setDependenciaOrigenId(f.dependenciaId);
    const sigueValida = (id: string) => {
      const dep = personas.find((p) => p.id === id)?.dependenciaId;
      return Boolean(dep && (dep === f.dependenciaId || dep === oficinaAutor));
    };
    setProyectoIds((ids) => ids.filter(sigueValida));
    setRevisoIds((ids) => ids.filter(sigueValida));
    const sugerida = trdSugeridaMemorando(series, f.dependenciaId);
    setSerieId(sugerida?.serieId ?? "");
    setSubserieId(sugerida?.subserieId ?? "");
    if (f.dependenciaId === dependenciaDestinoId) cambiarDependenciaDestino("");
  }

  function cambiarDependenciaDestino(nuevoId: string) {
    setDependenciaDestinoId(nuevoId);
    const jefe = personas.find((u) => u.dependenciaId === nuevoId && u.recibe);
    setUsuarioDestinoId(jefe?.id ?? "");
  }

  function agregarArchivos(lista: FileList | null) {
    if (!lista) return;
    const { validos, error: err } = filtrarLoteSGDEA(Array.from(lista), archivos.length);
    if (err) setError(err);
    if (validos.length) setArchivos((prev) => [...prev, ...validos]);
  }

  async function firmarYEnviar() {
    setError(null);
    if (!masivo && !dependenciaDestinoId) return setError("Indique la dependencia de destino.");
    if (!masivo && !usuarioDestinoId) return setError("Indique a quién va dirigido el memorando (PARA).");
    if (masivo && !(totalesMasivos?.[masivo] ?? 0)) return setError("No hay personas activas en el grupo elegido.");
    if (!asunto.trim()) return setError("El asunto es obligatorio.");
    if (!contenido.trim()) return setError("El cuerpo del memorando es obligatorio: es lo que queda firmado.");
    const detalleMasivo = masivo ? ` — en masivo a ${GRUPOS_MASIVOS_MEMORANDO[masivo].etiqueta.toLowerCase()} (${totalesMasivos?.[masivo] ?? 0} personas)` : "";
    if (!(await confirmarIdentidad({ detalle: `Memorando: ${asunto.trim()}${detalleMasivo}` }))) return;
    setEnviando(true);
    setProgreso({ pct: 0, texto: "Preparando…" });
    try {
      const documentos = await subirDocumentosConProgreso(archivos, subirArchivoMemorando, crypto.randomUUID(), (pct, texto) => setProgreso({ pct, texto }), "Asignando el número y firmando…");
      const resp = await fetch("/api/memorandos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          asunto: asunto.trim(),
          contenido: contenido.trim(),
          folios,
          dependenciaOrigenId: origenLibre ? dependenciaOrigenId : null,
          dependenciaDestinoId: masivo ? null : dependenciaDestinoId,
          usuarioDestinoId: masivo ? null : usuarioDestinoId,
          destinoMasivo: masivo || null,
          proyectoIds,
          revisoIds,
          plazoRespuestaDias: masivo ? null : plazo || null,
          respondeAId: respondeA?.id ?? null,
          borradorId: modo === "revision" ? borrador?.id ?? null : null,
          serieId: serieId || null,
          subserieId: subserieId || null,
          documentos,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "No se pudo enviar el memorando.");
      setProgreso({ pct: 100, texto: "Listo." });
      const aviso = data.avisoFirmas
        ? `?error=${encodeURIComponent(data.avisoFirmas)}`
        : data.retenido
          ? `?ok=${encodeURIComponent("Memorando firmado. Se entregará a los destinatarios automáticamente cuando firmen quien proyectó y quien revisó.")}`
          : "";
      router.push(`/memorandos/${data.id}${aviso}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo enviar el memorando.");
      setProgreso(null);
      setEnviando(false);
    }
  }

  function datosBorrador() {
    return {
      asunto,
      contenido,
      masivo: null,
      dependenciaDestinoId: dependenciaDestinoId || null,
      usuarioDestinoId: usuarioDestinoId || null,
      plazoRespuestaDias: plazo || null,
      serieId: serieId || null,
      subserieId: subserieId || null,
      proyectoIds,
      revisoIds,
      firmanteId: firmanteId || null,
      folios,
    };
  }

  /** Guarda el borrador (accion «guardar») o lo pasa a revisión de quien firma en la oficina. */
  async function guardarBorrador(accion: "guardar" | "revision") {
    setError(null);
    if (accion === "revision" && (!asunto.trim() || !contenido.trim())) return setError("Escriba el asunto y el cuerpo antes de enviarlo a revisión.");
    setEnviando(true);
    try {
      const resp = await fetch("/api/memorandos/borradores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: borradorId, accion, datos: datosBorrador() }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "No se pudo guardar el borrador.");
      if (accion === "revision") {
        router.push(`/memorandos/borradores?ok=${encodeURIComponent("Borrador enviado a revisión. Quien firma memorandos en su oficina lo verá en «Borradores» con aviso en la campana.")}`);
        return;
      }
      setBorradorId(data.id);
      if (!borradorId) router.replace(`/memorandos/nuevo?borradorId=${data.id}`, { scroll: false });
      setGuardadoEn(new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" }));
      setEnviando(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar el borrador.");
      setEnviando(false);
    }
  }

  /** devolver (quien firma, con nota), retirar de revisión o descartar (quien lo proyectó). */
  async function accionBorrador(accion: "devolver" | "retirar" | "descartar") {
    if (!borradorId) return;
    setError(null);
    if (accion === "devolver" && !nota.trim()) return setError("Escriba en la nota lo que se debe corregir.");
    setEnviando(true);
    try {
      const resp = await fetch(`/api/memorandos/borradores/${borradorId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion, nota: nota.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "No se pudo completar la acción.");
      if (accion === "retirar") {
        router.refresh();
        setEnviando(false);
        return;
      }
      const ok = accion === "devolver" ? "Borrador devuelto con su nota. Quien lo proyectó recibe el aviso en la campana." : "Borrador descartado.";
      router.push(`/memorandos/borradores?ok=${encodeURIComponent(ok)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la acción.");
      setEnviando(false);
    }
  }

  const inputCls = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
  const botonPrincipal = "inline-flex items-center gap-2 rounded-md bg-acento-200 px-5 py-2.5 text-sm font-medium text-acento-950 hover:bg-acento-300 disabled:opacity-60";
  const botonSecundario = "inline-flex items-center gap-2 rounded-md border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60";
  const tarjeta = "rounded-2xl border border-stone-200 bg-white p-4 shadow-soft";

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="space-y-4">
        {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        {esBorrador && borrador?.estado === "DEVUELTO" && borrador.nota && (
          <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
            <MessageSquareWarning className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
            <span>
              <span className="font-semibold">Devuelto para corregir:</span> <span className="whitespace-pre-line">{borrador.nota}</span>
            </span>
          </div>
        )}
        {esBorrador && (
          <div className="rounded-md border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-900">
            {enRevision
              ? "Este borrador está en revisión: quien firma memorandos en su oficina lo puede corregir, devolverle con una nota o firmarlo y enviarlo. Si necesita cambiarlo, retírelo de revisión."
              : "Usted proyecta este memorando como borrador: no lleva número ni firma. Al enviarlo a revisión le llega a quien firma memorandos en su oficina, que lo corrige, se lo devuelve con una nota o lo firma y envía. El número se asigna al firmarlo y usted queda como «Proyectó»."}
          </div>
        )}
        {modo === "revision" && borrador && (
          <div className="rounded-md border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-900">
            Borrador proyectado por <span className="font-semibold">{borrador.autor.nombre}</span>. Corríjalo si hace falta y fírmelo y envíelo, o devuélvalo con una nota. Al
            enviarlo, {borrador.autor.nombre} queda como «Proyectó» y firma también.
          </div>
        )}
        {respondeA && (
          <div className="rounded-md border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-900">
            Responde al memorando <span className="font-semibold">{respondeA.radicado}</span>. Al enviarlo, ese memorando queda como respondido.
          </div>
        )}

        <section className={tarjeta}>
          <EncabezadoPaso numero={1} icono={<ArrowRightLeft className="h-4 w-4" aria-hidden />} titulo="Para" descripcion={esBorrador ? (firmanteElegido ? `Lo revisa, firma y envía ${firmanteElegido.nombre} desde ${dependenciaOrigen.nombre}.` : `Lo firma y envía quien firma memorandos en ${dependenciaOrigen.nombre}.`) : `Lo firma y envía ${remitente.nombre} desde ${dependenciaOrigen.nombre}.`} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {origenLibre && modo !== "revision" && (
              <div className="sm:col-span-2">
                <Field label="Oficina de origen (DE)" required help="Como administrador puede elegir desde qué oficina firma, para hacer pruebas.">
                  <select
                    value={dependenciaOrigenId}
                    onChange={(e) => {
                      setDependenciaOrigenId(e.target.value);
                      setProyectoIds([]);
                      setRevisoIds([]);
                      const sugerida = trdSugeridaMemorando(series, e.target.value);
                      setSerieId(sugerida?.serieId ?? "");
                      setSubserieId(sugerida?.subserieId ?? "");
                      if (e.target.value === dependenciaDestinoId) cambiarDependenciaDestino("");
                    }}
                    className={inputCls}
                  >
                    {dependencias.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nombre}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            )}
            {esBorrador && (
              <Field label="Revisa y firma" required help="Quien autoriza memorandos en su oficina, en la oficina de la que depende o en sus coordinaciones. Le llega el borrador para revisarlo; el memorando sale desde la oficina de esa persona.">
                {firmantes.length === 0 ? (
                  <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">En su oficina no hay nadie autorizado para firmar memorandos.</p>
                ) : (
                  <select value={firmanteId} onChange={(e) => cambiarFirmante(e.target.value)} disabled={enRevision} className={inputCls}>
                    {gruposFirmantes.map(([oficina, lista]) => (
                      <optgroup key={oficina} label={oficina}>
                        {lista.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.nombre}
                            {f.cargo ? ` — ${f.cargo}` : ""}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                )}
              </Field>
            )}
            {(!origenLibre || modo === "revision") && (
              <Field
                label="Oficina de origen (DE)"
                help={modo === "revision" ? "Es la oficina del borrador; no se puede cambiar." : esBorrador ? "La de quien revisa y firma." : "Es la oficina a la que usted pertenece; no se puede cambiar."}
              >
                <input value={dependenciaOrigen.nombre} readOnly disabled title={dependenciaOrigen.nombre} className={`${inputCls} bg-stone-50 text-stone-700`} />
              </Field>
            )}
            {!respondeA && totalesMasivos && (
              <Field label="Enviar a" help="Un destinatario con cargo directivo o de coordinación, o un envío masivo. El masivo llega como notificación en la plataforma (campana y bandeja «Sin leer») y no por correo, para no llenar los buzones.">
                <select
                  value={masivo}
                  onChange={(e) => {
                    const valor = e.target.value as GrupoMasivoMemorando | "";
                    setMasivo(valor);
                    if (valor) setPlazo(0);
                  }}
                  className={inputCls}
                >
                  {opcionesDestino.map(({ valor, etiqueta, total }) => (
                    <option key={valor || "persona"} value={valor}>
                      {etiqueta}
                      {total !== null ? ` (${total} persona${total === 1 ? "" : "s"})` : ""}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {masivo ? (
              <div className="sm:col-span-2 flex items-start gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
                <Bell className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
                <span>
                  Llegará a {totalesMasivos?.[masivo] ?? 0} persona{(totalesMasivos?.[masivo] ?? 0) === 1 ? "" : "s"} como notificación en la plataforma, sin correo. Es informativo (no pide respuesta) y
                  queda registrado a quién se entregó y cuándo lo leyó cada persona.
                </span>
              </div>
            ) : (
              <>
              {/* Dependencia y destinatario siempre en la misma fila, sin importar cuántos campos haya antes. */}
              <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
              <Field label="Dependencia de destino" required help="Escriba parte del nombre (sin importar tildes ni mayúsculas). Al elegirla se propone a quien la dirige; también puede buscar directamente a la persona.">
                <BuscadorDependencia
                  dependencias={dependencias.filter((d) => d.id !== dependenciaOrigen.id)}
                  value={dependenciaDestinoId}
                  onChange={cambiarDependenciaDestino}
                  placeholder="Escriba para buscar la dependencia o coordinación…"
                />
              </Field>
              <Field label="Destinatario (PARA)" required help="Solo Dirección General, Secretaría General, subdirecciones, jefaturas de oficina y coordinaciones de grupo. Luego lo asignan a sus colaboradores.">
                <BuscadorPersonaMemorando
                  personas={destinatarios}
                  valor={usuarioDestinoId}
                  onChange={(id) => {
                    setUsuarioDestinoId(id);
                    const dep = personas.find((p) => p.id === id)?.dependenciaId;
                    if (id && dep) setDependenciaDestinoId(dep);
                  }}
                  placeholder="Buscar destinatario…"
                  vacio="Esa dependencia no tiene a nadie con cargo directivo o de coordinación registrado en su ficha."
                />
              </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Plazo de respuesta" help="El destinatario lo tendrá en «Por responder» hasta que lo responda. Si fija un plazo, cuenta desde que el memorando le llega.">
                  <select value={plazo} onChange={(e) => setPlazo(Number(e.target.value))} className={`${inputCls} max-w-sm`}>
                    <option value={0}>Sin plazo fijo</option>
                    {PLAZOS.map((d) => (
                      <option key={d} value={d}>
                        Responder en {d} días hábiles
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              </>
            )}
          </div>
        </section>

        <section className={tarjeta}>
          <EncabezadoPaso numero={2} icono={<FileText className="h-4 w-4" aria-hidden />} titulo="Asunto y cuerpo" descripcion="Puede partir de una plantilla. Lo que escriba se ve a la derecha tal como saldrá." />
          <div className="space-y-3">
            <Field label="Asunto" required>
              <input value={asunto} onChange={(e) => setAsunto(e.target.value)} className={inputCls} />
            </Field>
            <PlantillaSelector
              plantillas={plantillas}
              contenidoActual={contenido}
              asuntoActual={asunto}
              onCargar={setContenido}
              onCargarAsunto={setAsunto}
              contexto={{
                ...contextoBase(),
                ASUNTO: asunto,
                REMITENTE: remitente.nombre,
                FUNCIONARIO: remitente.nombre,
                DESTINATARIO: masivo ? GRUPOS_MASIVOS_MEMORANDO[masivo].para : porId(usuarioDestinoId)?.nombre ?? dependencias.find((d) => d.id === dependenciaDestinoId)?.nombre ?? "",
                DEPENDENCIA: dependenciaOrigen.nombre,
              }}
            />
            <Field label="Cuerpo" required help="Use la barra para negrilla, subrayado, imágenes (PNG o JPG de hasta 1 MB) y tablas. Un renglón en blanco separa párrafos; la primera fila de cada tabla es el encabezado.">
              <EditorCuerpoMemorando valor={contenido} onChange={setContenido} placeholder="Cuerpo del memorando…" />
            </Field>
          </div>
        </section>

        <section className={tarjeta}>
          <EncabezadoPaso
            numero={3}
            icono={<Users className="h-4 w-4" aria-hidden />}
            titulo="Proyectó y revisó"
            descripcion={esBorrador ? "Usted queda como «Proyectó». Puede agregar otras personas que proyectaron o revisaron el texto." : "Opcional. Puede indicar varias personas en cada uno; salen en el cuadro al pie. Si indica alguna, el memorando primero les llega solo a ellas («Por firmar», con aviso en la campana y por correo) y se entrega a los destinatarios automáticamente con la última firma."}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Proyectó">
              <BuscadorVariasPersonas
                personas={colaboradores.filter((u) => !revisoIds.includes(u.id))}
                valores={proyectoIds}
                onChange={setProyectoIds}
                fijas={esBorrador ? [{ nombre: remitente.nombre, cargo: remitente.cargo }] : []}
                placeholder="Buscar quién proyectó…"
                vacio="No hay más personas en su oficina."
              />
            </Field>
            <Field label="Revisó">
              <BuscadorVariasPersonas
                personas={colaboradores.filter((u) => !proyectoIds.includes(u.id))}
                valores={revisoIds}
                onChange={setRevisoIds}
                placeholder="Buscar quién revisó…"
                vacio="No hay más personas en su oficina."
              />
            </Field>
          </div>
        </section>

        <section className={tarjeta}>
          <EncabezadoPaso numero={4} icono={<FolderTree className="h-4 w-4" aria-hidden />} titulo={`TRD de ${dependenciaOrigen.nombre}`} />
          <SectionHelp>
            {seriesOrigen.length === 0
              ? "Esta oficina no tiene TRD vigente cargada: el memorando se envía sin clasificar."
              : trdSugerida
                ? "Se preseleccionó la subserie de memorandos de la TRD de la oficina que envía; puede cambiarla. Solo se listan las series de esa TRD."
                : "La TRD de esta oficina no tiene subserie de memorandos: elija la serie y la subserie que correspondan (solo se listan las de esa TRD)."}
          </SectionHelp>
          <BuscadorSubserieTRD
            series={seriesOrigen}
            serieId={serieId}
            subserieId={subserieId}
            dependenciaId={dependenciaOrigen.id}
            dependenciaControlada
            onChange={(s, ss) => {
              setSerieId(s);
              setSubserieId(ss);
            }}
          />
        </section>

        {esBorrador ? (
          <p className="px-1 text-xs text-stone-500">Los anexos los agrega quien firma y envía el memorando.</p>
        ) : (
        <section className={tarjeta}>
          <EncabezadoPaso numero={5} icono={<Paperclip className="h-4 w-4" aria-hidden />} titulo="Anexos" descripcion={`Hasta ${MAX_ARCHIVOS_LOTE} archivos de máximo ${TAMANO_MAXIMO_SGDEA_MB} MB cada uno. Se guardan en el NAS.`} />
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex w-fit cursor-pointer items-center gap-2 rounded-md border border-dashed border-stone-200 px-3 py-2 text-sm text-stone-600 hover:bg-stone-50">
              <Upload className="h-4 w-4" aria-hidden />
              Agregar archivos
              <input type="file" multiple accept={ACCEPT_DOCUMENTOS} className="hidden" onChange={(e) => agregarArchivos(e.target.files)} />
            </label>
            <label className="text-sm text-stone-600">
              N.º de folios{" "}
              <input type="number" min={1} value={folios} onChange={(e) => setFolios(Math.max(1, Number(e.target.value) || 1))} className="ml-1 w-20 rounded-md border border-stone-200 px-2 py-1.5 text-sm" />
            </label>
          </div>
          {archivos.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {archivos.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-3 rounded-md border border-stone-200 px-3 py-1.5 text-sm">
                  <span className="truncate text-stone-700" title={f.name}>
                    {f.name}
                  </span>
                  <button type="button" aria-label={`Quitar ${f.name}`} onClick={() => setArchivos((prev) => prev.filter((_, j) => j !== i))} className="flex-none text-stone-400 hover:text-red-600">
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        )}

        {progreso && <BarraProgresoEnvio pct={progreso.pct} texto={progreso.texto} />}

        {esBorrador ? (
          <div className="flex flex-wrap items-center gap-3">
            {enRevision ? (
              <button type="button" onClick={() => accionBorrador("retirar")} disabled={enviando} className={botonSecundario}>
                <Undo2 className="h-4 w-4" aria-hidden />
                Retirar de revisión para corregir
              </button>
            ) : (
              <>
                <button type="button" onClick={() => guardarBorrador("revision")} disabled={enviando} className={botonPrincipal}>
                  {enviando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                  Enviar a revisión
                </button>
                <button type="button" onClick={() => guardarBorrador("guardar")} disabled={enviando} className={botonSecundario}>
                  <Save className="h-4 w-4" aria-hidden />
                  Guardar borrador
                </button>
                {borradorId && (
                  <button type="button" onClick={() => accionBorrador("descartar")} disabled={enviando} className={`${botonSecundario} text-red-700 hover:bg-red-50`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                    Descartar
                  </button>
                )}
                {guardadoEn && <span className="text-xs text-stone-500">Guardado a las {guardadoEn}.</span>}
              </>
            )}
          </div>
        ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={firmarYEnviar}
            disabled={enviando}
            className="inline-flex items-center gap-2 rounded-md bg-acento-200 px-5 py-2.5 text-sm font-medium text-acento-950 hover:bg-acento-300 disabled:opacity-60"
          >
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ShieldCheck className="h-4 w-4" aria-hidden />}
            {enviando ? "Firmando y enviando…" : "Firmar y enviar"}
          </button>
          {modo === "revision" && (
            <button type="button" onClick={() => setDevolviendo((v) => !v)} disabled={enviando} className={botonSecundario}>
              <Undo2 className="h-4 w-4" aria-hidden />
              Devolver con nota
            </button>
          )}
          <span className="text-xs text-stone-500">Se asigna el número de su oficina y se firma electrónicamente en el mismo paso.</span>
        </div>
        )}
        {modo === "revision" && devolviendo && (
          <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4">
            <Field label="Nota para quien lo proyectó" required help="Indique qué debe corregir. Le llega el aviso en la campana y verá la nota al abrir el borrador.">
              <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={4} maxLength={2000} className={inputCls} />
            </Field>
            <button type="button" onClick={() => accionBorrador("devolver")} disabled={enviando} className={botonSecundario}>
              {enviando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Undo2 className="h-4 w-4" aria-hidden />}
              Devolver el borrador
            </button>
          </div>
        )}
        {dialogo}
      </div>

      <div className="xl:sticky xl:top-4 xl:self-start">
        <VistaPaginasMemorando
              datos={{
                numero: numeroPrevio,
                ciudad,
                fecha,
                para: masivo ? { nombre: GRUPOS_MASIVOS_MEMORANDO[masivo].para, cargo: "" } : persona(porId(usuarioDestinoId)),
                oficinaPara: masivo ? null : nombreDependencia.get(dependenciaDestinoId) ?? null,
                de: esBorrador ? (firmanteElegido ? { nombre: firmanteElegido.nombre, cargo: firmanteElegido.cargo } : { nombre: remitenteBorrador, cargo: "" }) : { nombre: remitente.nombre, cargo: remitente.cargo },
                asunto,
                cuerpo: contenido,
                responsables: filasResponsables(
                  [
                    ...(esBorrador ? [{ nombre: remitente.nombre, cargo: remitente.cargo }] : []),
                    ...proyectoIds.map((id) => persona(porId(id)) ?? (id === borrador?.autor.id ? { nombre: borrador.autor.nombre, cargo: "" } : null)).filter((p): p is PersonaMemorando => Boolean(p)),
                  ],
                  revisoIds.map((id) => persona(porId(id))).filter((p): p is PersonaMemorando => Boolean(p))
                ),
                oficina: dependenciaOrigen.nombre,
              }}
        />
      </div>
    </div>
  );
}
