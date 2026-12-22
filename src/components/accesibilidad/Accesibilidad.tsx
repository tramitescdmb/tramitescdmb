"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IconAccessible, IconKeyboard, IconVolume, IconPlayerStop, IconX, IconZoomIn } from "@tabler/icons-react";
import {
  ACCIONES_ATAJO,
  COOKIE_PREFERENCIAS,
  MATRICES_DALTONISMO,
  MODOS_COLOR,
  PREFERENCIAS_PREDETERMINADAS,
  TAMANOS_TEXTO,
  atributosPagina,
  filtroPagina,
  teclaDe,
  valorCookiePreferencias,
  type AccionAtajo,
  type ModoColor,
  type Preferencias,
} from "@/lib/preferencias-ui";

/** Filtros SVG de corrección de color para daltonismo; los usa el filtro CSS de <html>. */
export function FiltrosDaltonismo() {
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
      {(Object.keys(MATRICES_DALTONISMO) as (keyof typeof MATRICES_DALTONISMO)[]).map((id) => (
        <filter key={id} id={`a11y-${id}`} colorInterpolationFilters="linearRGB">
          <feColorMatrix type="matrix" values={MATRICES_DALTONISMO[id]} />
        </filter>
      ))}
    </svg>
  );
}

const ATRIBUTOS_A11Y = ["data-a11y-texto", "data-a11y-invertido", "data-a11y-enlaces", "data-a11y-legible", "data-a11y-cursor", "data-a11y-quieto"];

function aplicarEnPagina(p: Preferencias) {
  const html = document.documentElement;
  for (const a of ATRIBUTOS_A11Y) html.removeAttribute(a);
  for (const [a, v] of Object.entries(atributosPagina(p))) html.setAttribute(a, v);
  html.style.filter = filtroPagina(p) ?? "";
  const segura = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${COOKIE_PREFERENCIAS}=${valorCookiePreferencias(p)}; path=/; max-age=31536000; samesite=lax${segura}`;
}

// ── Lectura en voz alta (síntesis de voz del propio navegador) ───────────────────────────────────
function vozEspanol(): SpeechSynthesisVoice | undefined {
  const voces = window.speechSynthesis?.getVoices() ?? [];
  return voces.find((v) => v.lang === "es-CO") ?? voces.find((v) => v.lang.startsWith("es-4")) ?? voces.find((v) => v.lang.startsWith("es"));
}

function leer(texto: string, velocidad: number) {
  const s = window.speechSynthesis;
  if (!s) return false;
  s.cancel();
  const limpio = texto.replace(/\s+/g, " ").trim().slice(0, 4000);
  if (!limpio) return false;
  const u = new SpeechSynthesisUtterance(limpio);
  u.lang = "es-CO";
  const v = vozEspanol();
  if (v) u.voice = v;
  u.rate = velocidad;
  s.speak(u);
  return true;
}

function detenerLectura() {
  window.speechSynthesis?.cancel();
}

const SELECTOR_TEXTO = "p, li, td, th, dt, dd, label, h1, h2, h3, h4, h5, h6, a, button, span, figcaption, blockquote, summary, legend, option";

function textoBajo(el: EventTarget | null): { texto: string; caja: DOMRect } | null {
  if (!(el instanceof Element)) return null;
  if (el.closest("[data-a11y-panel]")) return null;
  const bloque = el.closest(SELECTOR_TEXTO);
  if (!bloque) return null;
  const texto = (bloque as HTMLElement).innerText?.replace(/\s+/g, " ").trim() ?? "";
  if (!texto || texto.length > 600) return null;
  return { texto, caja: bloque.getBoundingClientRect() };
}

function esCampoEditable(el: EventTarget | null) {
  return el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

type Props = { inicial: Preferencias; conSesion: boolean };

export function Accesibilidad({ inicial, conSesion }: Props) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<Preferencias>(inicial);
  const [abierto, setAbierto] = useState(false);
  const [ayudaAtajos, setAyudaAtajos] = useState(false);
  const [lupa, setLupa] = useState<{ texto: string; x: number; y: number } | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [guardado, setGuardado] = useState<"" | "guardando" | "guardado" | "local">("");
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefsRef = useRef(prefs);
  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  const cambiar = useCallback(
    (cambio: Partial<Preferencias>) => {
      setPrefs((anterior) => {
        const nuevas = { ...anterior, ...cambio };
        aplicarEnPagina(nuevas);
        if (temporizador.current) clearTimeout(temporizador.current);
        if (conSesion) {
          setGuardado("guardando");
          temporizador.current = setTimeout(() => {
            fetch("/api/mi-cuenta/preferencias", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(nuevas) })
              .then((r) => setGuardado(r.ok ? "guardado" : "local"))
              .catch(() => setGuardado("local"));
          }, 700);
        } else {
          setGuardado("local");
        }
        return nuevas;
      });
    },
    [conSesion]
  );

  // El color y el estado del menú lateral también se guardan en el perfil.
  useEffect(() => {
    const menu = (e: Event) => cambiar({ menuContraido: Boolean((e as CustomEvent).detail?.contraido) });
    const tema = (e: Event) => cambiar({ temaMenu: (e as CustomEvent).detail?.tema ?? null });
    const paleta = (e: Event) => cambiar({ paletaSgdea: (e as CustomEvent).detail?.paleta ?? null });
    window.addEventListener("preferencias:menu", menu);
    window.addEventListener("preferencias:tema", tema);
    window.addEventListener("preferencias:paleta-sgdea", paleta);
    return () => {
      window.removeEventListener("preferencias:menu", menu);
      window.removeEventListener("preferencias:tema", tema);
      window.removeEventListener("preferencias:paleta-sgdea", paleta);
    };
  }, [cambiar]);

  // Estado de la lectura en voz alta.
  useEffect(() => {
    const id = setInterval(() => setLeyendo(Boolean(window.speechSynthesis?.speaking)), 500);
    return () => {
      clearInterval(id);
      detenerLectura();
    };
  }, []);

  // Lupa: muestra ampliado el texto que está bajo el puntero.
  useEffect(() => {
    if (!prefs.lupa) return;
    const mover = (e: MouseEvent) => {
      const t = textoBajo(e.target);
      setLupa(t ? { texto: t.texto, x: e.clientX, y: e.clientY } : null);
    };
    const salir = () => setLupa(null);
    document.addEventListener("mousemove", mover);
    document.addEventListener("mouseleave", salir);
    return () => {
      document.removeEventListener("mousemove", mover);
      document.removeEventListener("mouseleave", salir);
    };
  }, [prefs.lupa]);

  // Lectura al hacer clic sobre un texto.
  useEffect(() => {
    if (!prefs.lecturaAlClic) return;
    const clic = (e: MouseEvent) => {
      const t = textoBajo(e.target);
      if (t) leer(t.texto, prefsRef.current.velocidadVoz);
    };
    document.addEventListener("click", clic, true);
    return () => document.removeEventListener("click", clic, true);
  }, [prefs.lecturaAlClic]);

  const leerSeleccionOPagina = useCallback(() => {
    if (window.speechSynthesis?.speaking) {
      detenerLectura();
      return;
    }
    const seleccion = window.getSelection()?.toString() ?? "";
    const principal = document.getElementById("contenido");
    leer(seleccion.trim() ? seleccion : (principal?.innerText ?? document.body.innerText), prefsRef.current.velocidadVoz);
  }, []);

  const ejecutar = useCallback(
    (accion: AccionAtajo) => {
      const p = prefsRef.current;
      switch (accion) {
        case "ayuda":
          setAyudaAtajos((v) => !v);
          break;
        case "inicio":
          router.push("/");
          break;
        case "contenido":
          document.getElementById("contenido")?.focus();
          break;
        case "menu":
          window.dispatchEvent(new Event("atajo:menu"));
          break;
        case "accesibilidad":
          setAbierto((v) => !v);
          break;
        case "leer":
          leerSeleccionOPagina();
          break;
        case "lupa":
          cambiar({ lupa: !p.lupa });
          break;
        case "texto": {
          const i = TAMANOS_TEXTO.indexOf(p.texto);
          cambiar({ texto: TAMANOS_TEXTO[(i + 1) % TAMANOS_TEXTO.length] });
          break;
        }
        case "contraste":
          cambiar({ contraste: !p.contraste });
          break;
        case "cuenta":
          router.push(conSesion ? "/mi-cuenta" : "/login");
          break;
        case "volver":
          router.back();
          break;
      }
    },
    [cambiar, conSesion, leerSeleccionOPagina, router]
  );

  // Atajos: Alt + Mayús + letra (configurables). «?» fuera de un campo muestra la lista. Esc detiene la lectura.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const p = prefsRef.current;
      if (e.key === "Escape") {
        detenerLectura();
        setAyudaAtajos(false);
        setAbierto(false);
        return;
      }
      if (!p.atajosActivos) return;
      if (e.key === "?" && !e.altKey && !e.ctrlKey && !e.metaKey && !esCampoEditable(e.target)) {
        e.preventDefault();
        setAyudaAtajos((v) => !v);
        return;
      }
      if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
      const letra = e.code.startsWith("Key") ? e.code.slice(3).toLowerCase() : e.code.startsWith("Digit") ? e.code.slice(5) : "";
      if (!letra) return;
      const accion = ACCIONES_ATAJO.find((a) => teclaDe(p, a.id) === letra);
      if (!accion) return;
      e.preventDefault();
      ejecutar(accion.id);
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [ejecutar]);

  const hayCambios = JSON.stringify({ ...prefs, temaMenu: null, paletaSgdea: null, menuContraido: null, atajos: {}, atajosActivos: true }) !==
    JSON.stringify({ ...PREFERENCIAS_PREDETERMINADAS, temaMenu: null, paletaSgdea: null, menuContraido: null });

  const interruptor = (clave: keyof Preferencias, etiqueta: string, ayuda?: string) => (
    <label className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 hover:bg-stone-50">
      <input type="checkbox" checked={Boolean(prefs[clave])} onChange={(e) => cambiar({ [clave]: e.target.checked } as Partial<Preferencias>)} className="mt-0.5 h-4 w-4 accent-emerald-700" />
      <span className="text-sm leading-tight text-stone-800">
        {etiqueta}
        {ayuda && <span className="block text-xs text-stone-500">{ayuda}</span>}
      </span>
    </label>
  );

  return (
    <div data-a11y-panel className="print:hidden">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        aria-label="Accesibilidad"
        title="Accesibilidad (Alt + Mayús + A)"
        className={`fixed bottom-[4.75rem] right-5 z-[61] flex h-10 w-10 items-center justify-center rounded-full bg-sky-700 text-white shadow-lg ring-2 ring-white/70 transition hover:brightness-110 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-400 ${
          hayCambios ? "outline outline-2 outline-offset-2 outline-amber-400" : ""
        }`}
      >
        <IconAccessible className="h-5 w-5" aria-hidden="true" />
      </button>

      {abierto && (
        <div
          role="dialog"
          aria-label="Opciones de accesibilidad"
          className="fixed inset-x-2 bottom-[7.5rem] z-[62] max-h-[70vh] overflow-y-auto rounded-xl border border-stone-200 bg-white p-3 text-stone-900 shadow-2xl sm:inset-x-auto sm:right-5 sm:w-[22rem]"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold">Accesibilidad</p>
            <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar" className="rounded p-1 text-stone-500 hover:bg-stone-100">
              <IconX className="h-4 w-4" />
            </button>
          </div>

          <p className="mb-1 px-2 text-xs font-medium uppercase tracking-wide text-stone-500">Tamaño del texto</p>
          <div className="mb-2 flex gap-1 px-2">
            {TAMANOS_TEXTO.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => cambiar({ texto: t })}
                aria-pressed={prefs.texto === t}
                className={`flex-1 rounded-md border px-2 py-1 text-sm ${prefs.texto === t ? "border-sky-700 bg-sky-50 font-semibold text-sky-800" : "border-stone-200 hover:bg-stone-50"}`}
              >
                {t}%
              </button>
            ))}
          </div>

          <label className="mb-2 block px-2 text-sm">
            <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-stone-500">Colores</span>
            <select value={prefs.color} onChange={(e) => cambiar({ color: e.target.value as ModoColor })} className="w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm">
              {MODOS_COLOR.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </label>

          {interruptor("contraste", "Alto contraste")}
          {interruptor("saturacion", "Colores más intensos")}
          {interruptor("enlaces", "Resaltar enlaces y foco")}
          {interruptor("legible", "Texto más espaciado", "Más espacio entre letras, palabras y líneas")}
          {interruptor("cursor", "Cursor grande")}
          {interruptor("sinAnimaciones", "Detener animaciones")}
          {interruptor("lupa", "Lupa de lectura", "Muestra ampliado el texto bajo el puntero")}

          <p className="mt-2 mb-1 px-2 text-xs font-medium uppercase tracking-wide text-stone-500">Lectura en voz alta</p>
          {interruptor("lecturaAlClic", "Leer al hacer clic en un texto")}
          <div className="flex items-center gap-2 px-2 py-1">
            <button
              type="button"
              onClick={leerSeleccionOPagina}
              className="inline-flex items-center gap-1 rounded-md border border-stone-300 px-2 py-1 text-sm hover:bg-stone-50"
            >
              {leyendo ? <IconPlayerStop className="h-4 w-4" /> : <IconVolume className="h-4 w-4" />}
              {leyendo ? "Detener" : "Leer selección o página"}
            </button>
            <label className="flex items-center gap-1 text-xs text-stone-600">
              Velocidad
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                value={prefs.velocidadVoz}
                onChange={(e) => cambiar({ velocidadVoz: Number(e.target.value) })}
                className="w-20"
                aria-label="Velocidad de lectura"
              />
            </label>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-2 pt-2">
            <button type="button" onClick={() => setAyudaAtajos(true)} className="inline-flex items-center gap-1 text-sm text-sky-800 hover:underline">
              <IconKeyboard className="h-4 w-4" /> Atajos de teclado
            </button>
            <button
              type="button"
              onClick={() => {
                detenerLectura();
                cambiar({ ...PREFERENCIAS_PREDETERMINADAS, temaMenu: prefs.temaMenu, paletaSgdea: prefs.paletaSgdea, menuContraido: prefs.menuContraido, atajos: prefs.atajos, atajosActivos: prefs.atajosActivos });
              }}
              className="text-sm text-stone-600 hover:underline"
            >
              Restablecer
            </button>
          </div>
          <p className="mt-1 px-2 text-xs text-stone-500">
            {guardado === "guardando"
              ? "Guardando en su perfil…"
              : guardado === "guardado"
                ? "Guardado en su perfil: se aplica en cualquier equipo donde ingrese."
                : guardado === "local"
                  ? "Guardado en este navegador."
                  : conSesion
                    ? "Sus preferencias se guardan en su perfil."
                    : "Sus preferencias se guardan en este navegador."}
          </p>
        </div>
      )}

      {ayudaAtajos && (
        <div role="dialog" aria-label="Atajos de teclado" className="fixed inset-0 z-[63] flex items-center justify-center bg-black/40 p-4" onClick={() => setAyudaAtajos(false)}>
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-2 font-semibold">
                <IconKeyboard className="h-5 w-5" /> Atajos de teclado
              </p>
              <button type="button" onClick={() => setAyudaAtajos(false)} aria-label="Cerrar" className="rounded p-1 text-stone-500 hover:bg-stone-100">
                <IconX className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-sm text-stone-600">
              Presione <kbd className="rounded border px-1">Alt</kbd> + <kbd className="rounded border px-1">Mayús</kbd> + la letra. Puede cambiar la letra de cada atajo; la tecla{" "}
              <kbd className="rounded border px-1">?</kbd> muestra esta lista y <kbd className="rounded border px-1">Esc</kbd> detiene la lectura.
            </p>
            <label className="mb-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={prefs.atajosActivos} onChange={(e) => cambiar({ atajosActivos: e.target.checked })} className="h-4 w-4 accent-emerald-700" />
              Atajos de teclado activos
            </label>
            <table className="w-full text-sm">
              <tbody>
                {ACCIONES_ATAJO.map((a) => {
                  const actual = teclaDe(prefs, a.id);
                  const repetida = ACCIONES_ATAJO.some((b) => b.id !== a.id && teclaDe(prefs, b.id) === actual);
                  return (
                    <tr key={a.id} className="border-t border-stone-100">
                      <td className="py-1.5 pr-2">{a.nombre}</td>
                      <td className="whitespace-nowrap py-1.5 text-right">
                        <span className="text-xs text-stone-500">Alt + Mayús + </span>
                        <input
                          value={actual.toUpperCase()}
                          maxLength={1}
                          aria-label={`Letra del atajo: ${a.nombre}`}
                          onChange={(e) => {
                            const v = e.target.value.toLowerCase();
                            if (/^[a-z0-9]$/.test(v)) cambiar({ atajos: { ...prefs.atajos, [a.id]: v } });
                          }}
                          className={`w-9 rounded border px-1 py-0.5 text-center font-mono ${repetida ? "border-red-500 text-red-700" : "border-stone-300"}`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <button type="button" onClick={() => cambiar({ atajos: {} })} className="mt-3 text-sm text-stone-600 hover:underline">
              Volver a las letras predeterminadas
            </button>
          </div>
        </div>
      )}

      {prefs.lupa && lupa && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[64] max-w-md rounded-lg border-2 border-sky-700 bg-white px-3 py-2 text-2xl leading-snug text-stone-900 shadow-2xl"
          style={{ left: Math.min(lupa.x + 16, window.innerWidth - 460), top: lupa.y + 24 > window.innerHeight - 140 ? lupa.y - 140 : lupa.y + 24 }}
        >
          <IconZoomIn className="mb-1 h-4 w-4 text-sky-700" />
          {lupa.texto}
        </div>
      )}
    </div>
  );
}
