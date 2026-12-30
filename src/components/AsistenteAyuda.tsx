"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconHelpCircle, IconX, IconSend, IconThumbUp, IconThumbDown, IconArrowRight, IconSearch, IconLoader2 } from "@tabler/icons-react";
import { INICIO_MODULO, NOMBRE_MODULO, SUGERENCIAS_POR_MODULO, moduloDeRuta, type Capacidad, type Guia, type ModuloAyuda } from "@/lib/asistente/guias";
import { ambitoDe, entradaPara, guiaEnAmbito, guiaPermitida, relacionadasDe, responder, type Respuesta } from "@/lib/asistente/buscador";
import { claveDeBusqueda, DATOS_DE_MODULO, detectarConsulta, type ConsultaDatos, type ModuloDatos } from "@/lib/asistente/consulta";

type GrupoDatos = { modulo: string; titulo: string; verTodos: string; resultados: { href: string; titulo: string; detalle?: string }[] };
type EstadoDatos = { consulta: ConsultaDatos; donde: ModuloDatos[]; estado: "cargando" | "listo" | "error"; grupos: GrupoDatos[]; error?: string; respaldo?: Respuesta };

type MensajeNuevo =
  | { de: "persona"; texto: string }
  | { de: "asistente"; respuesta: Respuesta; pregunta?: string; valorado?: "si" | "no" }
  | { de: "datos"; datos: EstadoDatos; pregunta: string };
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

/**
 * Asistente de ayuda. Responde solo sobre el módulo donde está la persona (guías y datos de ese módulo,
 * más la ayuda general) y según su rol; en el inicio, solo ayuda general. Al cambiar de módulo, cambia
 * con él.
 */
export function AsistenteAyuda({ modulos, capacidades = [] }: { modulos: ModuloAyuda[]; capacidades?: Capacidad[] }) {
  const pathname = usePathname() ?? "/";
  const moduloActual = moduloDeRuta(pathname);
  const habilitados = useMemo(() => new Set<ModuloAyuda>(["GENERAL", ...modulos]), [modulos]);
  const permitidas = useMemo(() => new Set<Capacidad>(capacidades), [capacidades]);
  const puede = (m: ModuloAyuda) => habilitados.has(m);
  const tiene = (c: Capacidad) => permitidas.has(c);
  const op = { puede, tiene };
  const ambito = ambitoDe(moduloActual, puede);
  const datosDelModulo = DATOS_DE_MODULO[ambito];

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

  // Al pasar a otro módulo, la conversación sigue, pero las respuestas ya son de ese módulo.
  const ambitoPrevio = useRef(ambito);
  useEffect(() => {
    if (ambitoPrevio.current === ambito) return;
    ambitoPrevio.current = ambito;
    setAnterior(undefined);
    setMensajes((m) =>
      m.length === 0
        ? m
        : [
            ...m,
            {
              id: ++contador.current,
              de: "asistente",
              respuesta: {
                tipo: "charla",
                texto: ambito === "GENERAL" ? "Ahora está fuera de los módulos: le doy ayuda general." : `Ahora está en ${NOMBRE_MODULO[ambito]}: le respondo sobre este módulo.`,
              },
            },
          ]
    );
  }, [ambito]);

  const sugerencias = (SUGERENCIAS_POR_MODULO[ambito] ?? SUGERENCIAS_POR_MODULO.GENERAL).slice(0, 4);

  function agregar(...nuevos: MensajeNuevo[]) {
    setMensajes((m) => [...m, ...nuevos.map((x): Mensaje => ({ ...x, id: ++contador.current }))]);
  }

  function preguntar(pregunta: string) {
    const q = pregunta.trim().slice(0, 300);
    if (!q) return;
    setTexto("");
    const respuesta = responder(q, { moduloActual, puede, tiene, anterior });
    const consulta = detectarConsulta(q);
    // Buscar datos cuando trae un número o código, cuando lo pide explícitamente («busca…») y no es una
    // pregunta de cómo se hace algo, o cuando ninguna guía lo responde (puede ser un nombre).
    // Con pedido explícito, el término debe ser un dato y no un tema («ver mis pendientes» es una guía).
    const terminoEsTema = consulta ? ["guia", "otro-modulo"].includes(responder(consulta.termino, { moduloActual, puede, tiene }).tipo) : false;
    const pideDato = Boolean(consulta && (consulta.dato || (consulta.explicita && !terminoEsTema)));
    const buscar = consulta && (pideDato || respuesta.tipo === "sin-respuesta");
    if (buscar && datosDelModulo.length > 0) {
      agregar({ de: "persona", texto: q });
      void buscarDatos(q, consulta, respuesta.tipo === "sin-respuesta" || respuesta.tipo === "aclarar" ? respuesta : undefined);
      return;
    }
    if (pideDato) {
      // Fuera de un módulo con datos (inicio, Administración, Negocios Verdes) no se buscan datos.
      agregar(
        { de: "persona", texto: q },
        {
          de: "asistente",
          respuesta: {
            tipo: "charla",
            texto:
              ambito === "GENERAL"
                ? "Aquí le doy solo ayuda general. Para buscar un expediente, contrato, radicado, memorando o solicitud, entre al módulo y pregúnteme allí."
                : `En ${NOMBRE_MODULO[ambito]} no busco datos. Para buscar un expediente, contrato, radicado, memorando o solicitud, entre a ese módulo y pregúnteme allí.`,
          },
        }
      );
      return;
    }
    agregar({ de: "persona", texto: q }, { de: "asistente", respuesta, pregunta: q });
    if (respuesta.tipo === "sin-respuesta") registrarSinRespuesta(q, moduloActual, "sin-respuesta");
    if (respuesta.tipo === "guia" || respuesta.tipo === "aclarar") setAnterior(q);
  }

  async function buscarDatos(pregunta: string, consulta: ConsultaDatos, respaldo?: Respuesta) {
    const id = ++contador.current;
    // Solo en el módulo actual. Si la persona nombró una parte de él («contratistas» en GECON), solo esa.
    const nombrados = (consulta.modulos ?? []).filter((m) => datosDelModulo.includes(m));
    const donde = nombrados.length ? nombrados : datosDelModulo;
    const inicial: EstadoDatos = { consulta, donde, estado: "cargando", grupos: [], respaldo };
    setMensajes((m) => [...m, { id, de: "datos", datos: inicial, pregunta }]);
    const actualizar = (d: Partial<EstadoDatos>) =>
      setMensajes((ms) => ms.map((m) => (m.id === id && m.de === "datos" ? { ...m, datos: { ...m.datos, ...d } } : m)));
    try {
      const params = new URLSearchParams({ q: consulta.termino, ctx: ambito, m: donde.join(",") });
      const r = await fetch(`/api/asistente/buscar?${params}`, { cache: "no-store" });
      const j = (await r.json().catch(() => ({}))) as { grupos?: GrupoDatos[]; error?: string };
      if (!r.ok) return actualizar({ estado: "error", error: j.error ?? "No pude hacer la búsqueda en este momento." });
      const grupos = j.grupos ?? [];
      actualizar({ estado: "listo", grupos });
      // Ni guía ni datos: queda en el registro anónimo para mejorar el asistente.
      if (grupos.length === 0 && respaldo?.tipo === "sin-respuesta" && !consulta.dato) registrarSinRespuesta(pregunta, moduloActual, "sin-respuesta");
    } catch {
      actualizar({ estado: "error", error: "No pude conectarme para buscar. Revise su conexión e intente de nuevo." });
    }
  }

  function elegirGuia(guia: Guia) {
    // Un botón de una respuesta anterior puede ser de otro módulo: no se muestra aquí.
    if (!guiaEnAmbito(guia, ambito)) {
      agregar({ de: "persona", texto: guia.titulo }, { de: "asistente", respuesta: { tipo: "otro-modulo", modulo: guia.modulo } });
      return;
    }
    const sinAcceso = !guiaPermitida(guia, op);
    agregar(
      { de: "persona", texto: guia.titulo },
      { de: "asistente", respuesta: { tipo: "guia", guia, sinAcceso, relacionadas: sinAcceso ? [] : relacionadasDe(guia, ambito, op) } }
    );
    setAnterior(guia.titulo);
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
          className="fixed inset-x-2 bottom-[7.5rem] z-[60] flex max-h-[75vh] flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl sm:inset-x-auto sm:right-5 sm:w-[24rem]"
        >
          <header className="flex items-center gap-3 border-b border-cdmb-200 bg-cdmb-100 px-4 py-3 text-stone-900">
            <IconHelpCircle className="h-6 w-6 flex-none" stroke={1.75} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight">Asistente del SIC</p>
              <p className="text-[11.5px] leading-tight text-stone-600">Le explico procedimientos y le busco datos</p>
            </div>
            <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar el asistente" className="rounded p-1 hover:bg-cdmb-200">
              <IconX className="h-5 w-5" stroke={1.75} aria-hidden />
            </button>
          </header>

          <div className="min-h-[14rem] flex-1 space-y-3 overflow-y-auto bg-stone-50 px-3 py-3 text-[13.5px] leading-relaxed" aria-live="polite">
            <Burbuja>
              <p>
                ¡Hola! Soy el asistente del SIC. Cuénteme con sus palabras qué necesita hacer y le explico paso a paso.
                {ambito === "GENERAL" ? (
                  <> Aquí le doy ayuda general; dentro de cada módulo le respondo sobre ese módulo y le busco sus datos.</>
                ) : (
                  <>
                    {" "}
                    Está en <strong>{NOMBRE_MODULO[ambito]}</strong>: le respondo sobre este módulo
                    {datosDelModulo.length > 0 && <> y le busco datos con {claveDeBusqueda(ambito)}</>}. Dudas frecuentes:
                  </>
                )}
              </p>
              <Chips opciones={sugerencias} onElegir={preguntar} />
            </Burbuja>

            {mensajes.map((m, i) =>
              m.de === "datos" ? (
                <Burbuja key={m.id} ultima={i === mensajes.length - 1}>
                  <ResultadosDatos datos={m.datos} onGuia={elegirGuia} onNavegar={() => setAbierto(window.innerWidth >= 640)} />
                </Burbuja>
              ) : m.de === "persona" ? (
                <div key={m.id} className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-cdmb-100 px-3 py-2 text-stone-900">{m.texto}</p>
                </div>
              ) : (
                <Burbuja key={m.id} ultima={i === mensajes.length - 1}>
                  <ContenidoRespuesta
                    respuesta={m.respuesta}
                    puede={puede}
                    ambito={ambito}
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
              placeholder="Pregunte o busque un dato…"
              className="h-10 min-w-0 flex-1 rounded-lg border border-stone-300 px-3 text-sm focus:border-cdmb-600 focus:outline-none focus:ring-1 focus:ring-cdmb-600"
            />
            <button
              type="submit"
              disabled={!texto.trim()}
              aria-label="Enviar pregunta"
              className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300 disabled:opacity-40"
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
        className="fixed bottom-5 right-5 z-[60] flex h-12 items-center gap-2 rounded-full bg-cdmb-200 px-4 text-sm font-semibold text-cdmb-950 shadow-lg ring-2 ring-white/70 transition hover:bg-cdmb-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-cdmb-300"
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
  ambito,
  onGuia,
  onPregunta,
  onNavegar,
}: {
  respuesta: Respuesta;
  puede: (m: ModuloAyuda) => boolean;
  ambito: ModuloAyuda;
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

  if (respuesta.tipo === "otro-modulo")
    return (
      <>
        <p>
          Eso se consulta en <strong>{NOMBRE_MODULO[respuesta.modulo]}</strong>. Entre a ese módulo y pregúnteme allí
          {ambito === "GENERAL" ? "." : <>; aquí le respondo sobre {NOMBRE_MODULO[ambito]}.</>}
        </p>
        <Link
          prefetch={false}
          href={INICIO_MODULO[respuesta.modulo]}
          onClick={onNavegar}
          className="mt-2 inline-flex items-center gap-1 rounded-md bg-cdmb-200 px-2.5 py-1 text-[12.5px] font-medium text-cdmb-950 hover:bg-cdmb-300"
        >
          Ir a {NOMBRE_MODULO[respuesta.modulo]}
          <IconArrowRight className="h-3.5 w-3.5" stroke={2} aria-hidden />
        </Link>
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
        Esa opción ({guia.titulo.toLowerCase()}) no está habilitada para su usuario. Si la necesita para su trabajo, pídasela al
        administrador del sistema.
      </p>
    );

  // Solo enlaces de este módulo (o generales) que la persona tiene habilitados.
  const enlaces = (guia.enlaces ?? []).filter((e) => {
    const m = e.modulo ?? guia.modulo;
    return puede(m) && (m === "GENERAL" || m === ambito);
  });
  return (
    <>
      <p className="mb-1 font-semibold text-stone-900">{guia.titulo}</p>
      <p>
        {guia.menu ? "" : `${entradaPara(guia)} `}
        {guia.respuesta}
      </p>
      {guia.pasos && guia.pasos.length > 0 && (
        <ol className={`mt-2 space-y-1 pl-5 ${guia.sinOrden ? "list-disc" : "list-decimal"}`}>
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
              className="inline-flex items-center gap-1 rounded-md bg-cdmb-200 px-2.5 py-1 text-[12.5px] font-medium text-cdmb-950 hover:bg-cdmb-300"
            >
              {e.texto}
              <IconArrowRight className="h-3.5 w-3.5" stroke={2} aria-hidden />
            </Link>
          ))}
        </div>
      )}
      {relacionadas.length > 0 && (
        <>
          <p className="mt-2 text-[12px] text-stone-500">{guia.menu && guia.pasos ? "Vea el detalle de cada grupo:" : "También le puede servir:"}</p>
          <OpcionesGuia guias={relacionadas} onGuia={onGuia} />
        </>
      )}
    </>
  );
}

const MODULO_DE_GRUPO: Record<string, string> = {
  TRAMITES: "Trámites ambientales 2.0",
  SOLICITANTES: "Trámites ambientales 2.0",
  GECON: "GECON",
  CONTRATISTAS: "GECON",
  SGDEA: "SGDEA",
  MEMORANDOS: "Memorandos",
  SINCA: "SINCA 1.0",
  VITAL: "VITAL",
  RED_MONITOREO: "Red de monitoreo",
};

function ResultadosDatos({
  datos,
  onGuia,
  onNavegar,
}: {
  datos: EstadoDatos;
  onGuia: (g: Guia) => void;
  onNavegar: () => void;
}) {
  const { consulta, donde, estado, grupos, error, respaldo } = datos;
  if (estado === "cargando")
    return (
      <p className="flex items-center gap-2 text-stone-600">
        <IconLoader2 className="h-4 w-4 animate-spin" aria-hidden /> Buscando «{consulta.termino}»…
      </p>
    );
  if (estado === "error") return <p>{error}</p>;

  if (grupos.length === 0) {
    const dondeBusco = [...new Set(donde.map((m) => MODULO_DE_GRUPO[m]))].join(", ");
    return (
      <>
        <p>
          Busqué «{consulta.termino}» en {dondeBusco} y no encontré nada{consulta.dato ? "" : " con ese nombre"}.{" "}
          {consulta.dato
            ? "Revise el número; recuerde que solo le muestro lo que su usuario tiene permiso de ver."
            : donde.includes("RED_MONITOREO")
              ? `Si buscaba una estación, pruebe con ${claveDeBusqueda("RED_MONITOREO")}.`
              : "Si buscaba un dato, pruebe con el número de cédula, NIT, expediente o radicado."}
        </p>
        {(respaldo?.tipo === "sin-respuesta" || respaldo?.tipo === "aclarar") && respaldo.opciones.length > 0 && (
          <>
            <p className="mt-2">Si lo que quería era saber cómo hacer algo, quizás sea uno de estos temas:</p>
            <OpcionesGuia guias={respaldo.opciones} onGuia={onGuia} />
          </>
        )}
      </>
    );
  }

  const total = grupos.reduce((s, g) => s + g.resultados.length, 0);
  return (
    <>
      <p className="mb-1 flex items-center gap-1.5 font-semibold text-stone-900">
        <IconSearch className="h-4 w-4" stroke={2} aria-hidden /> Esto encontré con «{consulta.termino}»
      </p>
      <p className="text-[12px] text-stone-500">
        {total === 1 ? "Un resultado" : `${total} resultados`} entre lo que su usuario puede ver. Toque uno para abrir la ficha.
      </p>
      {grupos.map((g, i) => (
        <div key={`${g.modulo}-${i}`} className="mt-2">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-stone-500">{g.titulo}</p>
          <ul className="mt-1 space-y-1">
            {g.resultados.map((r) => (
              <li key={r.href}>
                <Link
                  prefetch={false}
                  href={r.href}
                  onClick={onNavegar}
                  className="flex items-center gap-2 rounded-lg border border-stone-200 px-2.5 py-1.5 hover:border-cdmb-300 hover:bg-cdmb-50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-stone-900">{r.titulo}</span>
                    {r.detalle && <span className="block truncate text-[11.5px] text-stone-500">{r.detalle}</span>}
                  </span>
                  <IconArrowRight className="h-4 w-4 flex-none text-stone-400" stroke={1.75} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          {g.resultados.length >= 5 && (
            <Link prefetch={false} href={g.verTodos} onClick={onNavegar} className="mt-1 inline-block text-[12px] font-medium text-cdmb-700 hover:underline">
              Ver todos en el listado →
            </Link>
          )}
        </div>
      ))}
    </>
  );
}
