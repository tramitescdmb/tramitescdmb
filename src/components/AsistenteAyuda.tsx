"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconHelpCircle, IconX, IconSend, IconThumbUp, IconThumbDown, IconArrowRight } from "@tabler/icons-react";
import { GUIAS, NOMBRE_MODULO, SUGERENCIAS_POR_MODULO, moduloDeRuta, type Guia, type ModuloAyuda } from "@/lib/asistente/guias";
import { entradaPara, responder, type Respuesta } from "@/lib/asistente/buscador";

type MensajeNuevo =
  | { de: "persona"; texto: string }
  | { de: "asistente"; respuesta: Respuesta; pregunta?: string; valorado?: "si" | "no" };
type Mensaje = MensajeNuevo & { id: number };

/** Registra, sin datos de la persona, una pregunta que el asistente no supo responder. */
function registrarSinRespuesta(pregunta: string, modulo: ModuloAyuda, motivo: "sin-respuesta" | "no-sirvio", guia?: string) {
  try {
    void fetch("/api/asistente/sin-respuesta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pregunta, modulo, motivo, guia }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

export function AsistenteAyuda({ modulos }: { modulos: ModuloAyuda[] }) {
  const pathname = usePathname() ?? "/";
  const moduloActual = moduloDeRuta(pathname);
  const habilitados = useMemo(() => new Set<ModuloAyuda>(["GENERAL", ...modulos]), [modulos]);
  const puede = (m: ModuloAyuda) => habilitados.has(m);

  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [anterior, setAnterior] = useState<string | undefined>();
  const contador = useRef(0);
  const fin = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (abierto) entrada.current?.focus();
  }, [abierto]);
  // Lleva la vista al comienzo de la última respuesta (no al final: en el celular se perdería el inicio).
  useEffect(() => {
    const ultima = fin.current?.parentElement?.querySelector<HTMLElement>("[data-ultima-respuesta]");
    (ultima ?? fin.current)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [mensajes]);
  useEffect(() => {
    if (!abierto) return;
    const alTeclado = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    window.addEventListener("keydown", alTeclado);
    return () => window.removeEventListener("keydown", alTeclado);
  }, [abierto]);

  const sugerencias = (SUGERENCIAS_POR_MODULO[puede(moduloActual) ? moduloActual : "GENERAL"] ?? SUGERENCIAS_POR_MODULO.GENERAL).slice(0, 4);

  function agregar(...nuevos: MensajeNuevo[]) {
    setMensajes((m) => [...m, ...nuevos.map((x): Mensaje => ({ ...x, id: ++contador.current }))]);
  }

  function preguntar(pregunta: string) {
    const q = pregunta.trim().slice(0, 300);
    if (!q) return;
    const respuesta = responder(q, { moduloActual, puede, anterior });
    agregar({ de: "persona", texto: q }, { de: "asistente", respuesta, pregunta: q });
    if (respuesta.tipo === "sin-respuesta") registrarSinRespuesta(q, moduloActual, "sin-respuesta");
    if (respuesta.tipo === "guia" || respuesta.tipo === "aclarar") setAnterior(q);
    setTexto("");
  }

  function elegirGuia(guia: Guia) {
    agregar(
      { de: "persona", texto: guia.titulo },
      { de: "asistente", respuesta: { tipo: "guia", guia, sinAcceso: !puede(guia.modulo), relacionadas: relacionadas(guia) } }
    );
    setAnterior(guia.titulo);
  }

  function relacionadas(guia: Guia) {
    return (guia.relacionadas ?? [])
      .map((id) => GUIAS.find((g) => g.id === id))
      .filter((g): g is Guia => Boolean(g && puede(g.modulo)))
      .slice(0, 3);
  }

  function valorar(id: number, valor: "si" | "no") {
    setMensajes((ms) =>
      ms.map((m) => {
        if (m.id !== id || m.de !== "asistente") return m;
        if (valor === "no" && m.pregunta && m.respuesta.tipo === "guia") registrarSinRespuesta(m.pregunta, moduloActual, "no-sirvio", m.respuesta.guia.id);
        return { ...m, valorado: valor };
      })
    );
    if (valor === "no")
      agregar({
        de: "asistente",
        respuesta: {
          tipo: "charla",
          texto: "Gracias por avisarme; lo tendremos en cuenta para mejorar esta guía. ¿Me lo cuenta con otras palabras para intentarlo de nuevo?",
        },
      });
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    preguntar(texto);
  }

  return (
    <div className="print:hidden">
      {abierto && (
        <section
          role="dialog"
          aria-label="Asistente de ayuda del SIC"
          className="fixed inset-x-2 bottom-20 z-[60] flex max-h-[75vh] flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl sm:inset-x-auto sm:right-5 sm:w-[24rem]"
        >
          <header className="flex items-center gap-3 bg-lateral-oscuro px-4 py-3 text-white">
            <IconHelpCircle className="h-6 w-6 flex-none" stroke={1.75} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight">Asistente del SIC</p>
              <p className="text-[11.5px] leading-tight text-white/70">Pregúnteme cómo hacer algo en la plataforma</p>
            </div>
            <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar el asistente" className="rounded p-1 hover:bg-white/15">
              <IconX className="h-5 w-5" stroke={1.75} aria-hidden />
            </button>
          </header>

          <div className="min-h-[14rem] flex-1 space-y-3 overflow-y-auto bg-stone-50 px-3 py-3 text-[13.5px] leading-relaxed" aria-live="polite">
            <Burbuja>
              <p>
                ¡Hola! Soy el asistente del SIC. Cuénteme con sus palabras qué necesita hacer y le explico paso a paso.
                {moduloActual !== "GENERAL" && puede(moduloActual) && <> Veo que está en <strong>{NOMBRE_MODULO[moduloActual]}</strong>; estas son dudas frecuentes:</>}
              </p>
              <Chips opciones={sugerencias} onElegir={preguntar} />
            </Burbuja>

            {mensajes.map((m, i) =>
              m.de === "persona" ? (
                <div key={m.id} className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-cdmb-700 px-3 py-2 text-white">{m.texto}</p>
                </div>
              ) : (
                <Burbuja key={m.id} ultima={i === mensajes.length - 1}>
                  <ContenidoRespuesta
                    respuesta={m.respuesta}
                    puede={puede}
                    onGuia={elegirGuia}
                    onPregunta={preguntar}
                    onNavegar={() => setAbierto(window.innerWidth >= 640)}
                  />
                  {m.respuesta.tipo === "guia" && !m.respuesta.sinAcceso && (
                    <div className="mt-2 flex items-center gap-2 border-t border-stone-100 pt-2 text-[12px] text-stone-500">
                      {m.valorado ? (
                        <span>{m.valorado === "si" ? "¡Qué bien! Me alegra haberle ayudado." : "Gracias por contarme."}</span>
                      ) : (
                        <>
                          <span>¿Le sirvió?</span>
                          <button type="button" onClick={() => valorar(m.id, "si")} className="rounded p-1 hover:bg-stone-100" aria-label="Sí me sirvió">
                            <IconThumbUp className="h-4 w-4" stroke={1.75} aria-hidden />
                          </button>
                          <button type="button" onClick={() => valorar(m.id, "no")} className="rounded p-1 hover:bg-stone-100" aria-label="No me sirvió">
                            <IconThumbDown className="h-4 w-4" stroke={1.75} aria-hidden />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </Burbuja>
              )
            )}
            <div ref={fin} />
          </div>

          <form onSubmit={enviar} className="flex items-center gap-2 border-t border-stone-200 bg-white p-2">
            <label htmlFor="pregunta-asistente" className="sr-only">
              Escriba su pregunta
            </label>
            <input
              id="pregunta-asistente"
              ref={entrada}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={300}
              autoComplete="off"
              placeholder="Ej.: ¿cómo envío un memorando?"
              className="h-10 min-w-0 flex-1 rounded-lg border border-stone-300 px-3 text-sm focus:border-cdmb-600 focus:outline-none focus:ring-1 focus:ring-cdmb-600"
            />
            <button
              type="submit"
              disabled={!texto.trim()}
              aria-label="Enviar pregunta"
              className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-cdmb-700 text-white hover:bg-cdmb-800 disabled:opacity-40"
            >
              <IconSend className="h-5 w-5" stroke={1.75} aria-hidden />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        aria-label={abierto ? "Cerrar el asistente de ayuda" : "Abrir el asistente de ayuda"}
        title="¿Necesita ayuda?"
        className="fixed bottom-5 right-5 z-[60] flex h-12 items-center gap-2 rounded-full bg-lateral-oscuro px-4 text-sm font-semibold text-white shadow-lg ring-2 ring-white/70 transition hover:brightness-110 focus:outline-none focus-visible:ring-4 focus-visible:ring-lateral-acento"
      >
        {abierto ? <IconX className="h-5 w-5" stroke={2} aria-hidden /> : <IconHelpCircle className="h-5 w-5" stroke={2} aria-hidden />}
        <span className="hidden sm:inline">{abierto ? "Cerrar" : "Ayuda"}</span>
      </button>
    </div>
  );
}

function Burbuja({ children, ultima }: { children: React.ReactNode; ultima?: boolean }) {
  return <div data-ultima-respuesta={ultima || undefined} className="scroll-mt-2 max-w-[92%] rounded-2xl rounded-bl-sm border border-stone-200 bg-white px-3 py-2 text-stone-800 shadow-sm">{children}</div>;
}

function Chips({ opciones, onElegir }: { opciones: string[]; onElegir: (t: string) => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {opciones.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onElegir(o)}
          className="rounded-full border border-cdmb-200 bg-cdmb-50 px-2.5 py-1 text-left text-[12.5px] text-cdmb-800 hover:bg-cdmb-100"
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function OpcionesGuia({ guias, onGuia }: { guias: Guia[]; onGuia: (g: Guia) => void }) {
  return (
    <ul className="mt-2 space-y-1">
      {guias.map((g) => (
        <li key={g.id}>
          <button
            type="button"
            onClick={() => onGuia(g)}
            className="flex w-full items-center gap-2 rounded-lg border border-stone-200 px-2.5 py-1.5 text-left hover:border-cdmb-300 hover:bg-cdmb-50"
          >
            <span className="min-w-0 flex-1">
              {g.titulo}
              {g.modulo !== "GENERAL" && <span className="block text-[11.5px] text-stone-500">{NOMBRE_MODULO[g.modulo]}</span>}
            </span>
            <IconArrowRight className="h-4 w-4 flex-none text-stone-400" stroke={1.75} aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

function ContenidoRespuesta({
  respuesta,
  puede,
  onGuia,
  onPregunta,
  onNavegar,
}: {
  respuesta: Respuesta;
  puede: (m: ModuloAyuda) => boolean;
  onGuia: (g: Guia) => void;
  onPregunta: (t: string) => void;
  onNavegar: () => void;
}) {
  if (respuesta.tipo === "charla")
    return (
      <>
        <p>{respuesta.texto}</p>
        {respuesta.sugerencias && <Chips opciones={respuesta.sugerencias} onElegir={onPregunta} />}
      </>
    );

  if (respuesta.tipo === "aclarar" || respuesta.tipo === "sin-respuesta")
    return (
      <>
        <p>{respuesta.texto}</p>
        {respuesta.opciones.length > 0 && <OpcionesGuia guias={respuesta.opciones} onGuia={onGuia} />}
      </>
    );

  const { guia, sinAcceso, relacionadas } = respuesta;
  if (sinAcceso)
    return (
      <p>
        Eso se hace en <strong>{NOMBRE_MODULO[guia.modulo]}</strong> ({guia.titulo.toLowerCase()}), pero su usuario no tiene ese módulo
        habilitado. Si lo necesita para su trabajo, pídale al administrador del sistema que se lo active en su ficha de usuario.
      </p>
    );

  const enlaces = (guia.enlaces ?? []).filter((e) => puede(e.modulo ?? guia.modulo));
  return (
    <>
      <p className="mb-1 font-semibold text-stone-900">{guia.titulo}</p>
      <p>
        {entradaPara(guia)} {guia.respuesta}
      </p>
      {guia.pasos && guia.pasos.length > 0 && (
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          {guia.pasos.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
      )}
      {guia.nota && <p className="mt-2 rounded-md bg-amber-50 px-2 py-1.5 text-[12.5px] text-amber-900">{guia.nota}</p>}
      {enlaces.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {enlaces.map((e) => (
            <Link
              key={e.href}
              prefetch={false}
              href={e.href}
              onClick={onNavegar}
              className="inline-flex items-center gap-1 rounded-md bg-cdmb-700 px-2.5 py-1 text-[12.5px] font-medium text-white hover:bg-cdmb-800"
            >
              {e.texto}
              <IconArrowRight className="h-3.5 w-3.5" stroke={2} aria-hidden />
            </Link>
          ))}
        </div>
      )}
      {relacionadas.length > 0 && (
        <>
          <p className="mt-2 text-[12px] text-stone-500">También le puede servir:</p>
          <OpcionesGuia guias={relacionadas} onGuia={onGuia} />
        </>
      )}
    </>
  );
}
