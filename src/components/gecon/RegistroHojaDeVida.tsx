"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Pencil, X } from "lucide-react";
import {
  ETIQUETA_NIVEL,
  ETIQUETA_TIPO_REGISTRO,
  NIVELES_FORMAL,
  NIVELES_IDIOMA,
  TIPOS_POR_RANURA,
  type DatosRegistro,
  type RanuraConRegistro,
  type TipoRegistro,
} from "@/lib/gecon-registros-hv";

type Campos = Record<string, string | boolean>;

type Opcion = { codigo: string; nombre: string; detalle: string };

/**
 * Campo con sugerencias del catálogo del MEN (colegios, instituciones y programas, de datos.gov.co). Se puede elegir una
 * sugerencia o escribir el nombre a mano (título del exterior, institución cerrada…): en ese caso queda sin código.
 */
function Autocompletar({
  etiqueta,
  valor,
  onCambio,
  consulta,
  minimo,
  placeholder,
}: {
  etiqueta: string;
  valor: string;
  onCambio: (nombre: string, codigo: string | null) => void;
  /** Parámetros de /api/contratacion/catalogo-educacion para lo escrito; null si aún no se puede buscar. */
  consulta: (q: string) => URLSearchParams | null;
  /** Letras mínimas para buscar (0: sugiere al entrar al campo). */
  minimo: number;
  placeholder?: string;
}) {
  const [opciones, setOpciones] = useState<Opcion[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(-1);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idLista = useId();
  const contenedor = useRef<HTMLLabelElement | null>(null);

  function buscar(q: string) {
    if (temporizador.current) clearTimeout(temporizador.current);
    const params = q.trim().length >= minimo ? consulta(q) : null;
    if (!params) {
      setOpciones([]);
      return;
    }
    temporizador.current = setTimeout(async () => {
      const res = await fetch(`/api/contratacion/catalogo-educacion?${params}`).catch(() => null);
      const body = res?.ok ? ((await res.json().catch(() => null)) as { opciones?: Opcion[] } | null) : null;
      setOpciones(body?.opciones ?? []);
      setActiva(-1);
    }, 250);
  }
  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current);
  }, []);

  const elegir = (o: Opcion) => {
    onCambio(o.nombre, o.codigo);
    setAbierto(false);
  };

  return (
    <label ref={contenedor} className="relative block text-[11px] text-stone-600">
      {etiqueta}
      <input
        className={ENTRADA}
        value={valor}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-controls={idLista}
        aria-expanded={abierto && opciones.length > 0}
        onFocus={() => {
          setAbierto(true);
          buscar(valor);
        }}
        onBlur={() =>
          setTimeout(() => {
            // Solo se cierra si el foco salió del campo y de su lista (en pantallas táctiles el desplazamiento puede quitarlo).
            if (!contenedor.current?.contains(document.activeElement)) setAbierto(false);
          }, 150)
        }
        onChange={(e) => {
          onCambio(e.target.value, null);
          setAbierto(true);
          buscar(e.target.value);
        }}
        onKeyDown={(e) => {
          if (!abierto || opciones.length === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiva((i) => Math.min(i + 1, opciones.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiva((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && activa >= 0) {
            e.preventDefault();
            elegir(opciones[activa]!);
          } else if (e.key === "Escape") setAbierto(false);
        }}
      />
      {abierto && opciones.length > 0 && (
        <ul
          id={idLista}
          role="listbox"
          // Al tocar la lista (también su barra de desplazamiento) el campo no pierde el foco, así la lista no se cierra
          // mientras se baja buscando (23-dic-2026).
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-20 mt-0.5 max-h-56 w-full overflow-auto overscroll-contain rounded-md border border-stone-200 bg-white py-1 shadow-lg"
        >
          {opciones.map((o, i) => (
            <li
              key={`${o.codigo}-${o.nombre}`}
              role="option"
              aria-selected={i === activa}
              onMouseDown={(e) => {
                e.preventDefault();
                elegir(o);
              }}
              className={`cursor-pointer px-2 py-1 ${i === activa ? "bg-cdmb-50" : "hover:bg-stone-50"}`}
            >
              <span className="block text-xs text-stone-800">{o.nombre}</span>
              <span className="block text-[10px] text-stone-400">{o.detalle}</span>
            </li>
          ))}
          {opciones.length >= 20 && <li className="px-2 py-1 text-[10px] text-stone-400">Hay más resultados: escriba más palabras (por ejemplo, el municipio) para afinar.</li>}
        </ul>
      )}
    </label>
  );
}

function camposIniciales(ranura: RanuraConRegistro, d: DatosRegistro | null): Campos {
  if (!d) return { tipo: TIPOS_POR_RANURA[ranura].length === 1 ? TIPOS_POR_RANURA[ranura][0]! : "" };
  const c: Campos = {};
  for (const [k, v] of Object.entries(d)) c[k] = typeof v === "boolean" ? v : v === null ? "" : String(v);
  return c;
}

const ENTRADA = "w-full rounded-md border border-stone-300 bg-white px-2 py-1 text-xs focus:border-cdmb-500 focus:outline-none";

/**
 * Datos de un registro de la hoja de vida (educación, idiomas o experiencia), como en el SIGEP II: muestra si faltan y
 * abre el formulario para diligenciarlos o corregirlos (23-dic-2026).
 */
export function RegistroHojaDeVida({
  documentoId,
  ranura,
  datos,
  puedeEditar,
}: {
  documentoId: string;
  ranura: RanuraConRegistro;
  datos: DatosRegistro | null;
  puedeEditar: boolean;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [campos, setCampos] = useState<Campos>(() => camposIniciales(ranura, datos));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tipos = TIPOS_POR_RANURA[ranura];
  const tipo = String(campos.tipo ?? "") as TipoRegistro;
  const valor = (k: string) => String(campos[k] ?? "");
  const poner = (k: string, v: string | boolean) => setCampos((c) => ({ ...c, [k]: v }));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/contratacion/documentos/${documentoId}/registro`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(campos),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudieron guardar los datos.");
      setAbierto(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado.");
    } finally {
      setGuardando(false);
    }
  }

  const texto = (k: string, etiqueta: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block text-[11px] text-stone-600">
      {etiqueta}
      <input className={ENTRADA} value={valor(k)} onChange={(e) => poner(k, e.target.value)} {...props} />
    </label>
  );
  const fecha = (k: string, etiqueta: string, deshabilitado = false) => texto(k, etiqueta, { type: "date", disabled: deshabilitado });
  const marca = (k: string, etiqueta: string) => (
    <label className="flex items-center gap-1.5 self-end pb-1 text-[11px] text-stone-600">
      <input type="checkbox" checked={campos[k] === true || campos[k] === "true"} onChange={(e) => poner(k, e.target.checked)} />
      {etiqueta}
    </label>
  );
  const lista = (k: string, etiqueta: string, opciones: readonly (readonly [string, string])[]) => (
    <label className="block text-[11px] text-stone-600">
      {etiqueta}
      <select className={ENTRADA} value={valor(k)} onChange={(e) => poner(k, e.target.value)}>
        <option value="">Elija…</option>
        {opciones.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
  const marcado = (k: string) => campos[k] === true || campos[k] === "true";

  return (
    <div className="mt-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {datos ? (
          <span className="rounded-full bg-cdmb-50 px-2 py-0.5 text-[10px] font-medium text-cdmb-700 ring-1 ring-inset ring-cdmb-100">{ETIQUETA_TIPO_REGISTRO[datos.tipo]}</span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
            <AlertTriangle className="h-3 w-3" aria-hidden />
            Faltan los datos del registro
          </span>
        )}
        {puedeEditar && !abierto && (
          <button
            type="button"
            onClick={() => setAbierto(true)}
            className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
          >
            <Pencil className="h-3 w-3" aria-hidden />
            {datos ? "Editar datos" : "Completar datos"}
          </button>
        )}
      </div>

      {abierto && (
        <form onSubmit={guardar} className="mt-1.5 space-y-2 rounded-md border border-stone-200 bg-stone-50 p-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold text-stone-700">Datos del registro (como en el SIGEP II)</p>
            <button type="button" onClick={() => setAbierto(false)} className="text-stone-400 hover:text-stone-600" aria-label="Cerrar">
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
          {tipos.length > 1 && lista("tipo", "Tipo", tipos.map((t) => [t, ETIQUETA_TIPO_REGISTRO[t]] as const))}
          <div className="grid gap-2 sm:grid-cols-2">
            {tipo === "FORMAL" && (
              <>
                {lista("nivel", "Nivel de formación", NIVELES_FORMAL.map((n) => [n, ETIQUETA_NIVEL[n]] as const))}
                {valor("nivel") ? (
                  <>
                    <Autocompletar
                      etiqueta={valor("nivel") === "BACHILLER" ? "Colegio (catálogo del MEN)" : "Institución (catálogo del MEN · SNIES)"}
                      valor={valor("institucion")}
                      minimo={3}
                      placeholder="Escriba al menos 3 letras"
                      consulta={(q) => new URLSearchParams({ tipo: "institucion", nivel: valor("nivel"), q })}
                      onCambio={(nombre, codigo) =>
                        setCampos((c) => ({ ...c, institucion: nombre, codigoInstitucion: codigo ?? "", ...(codigo !== String(c.codigoInstitucion ?? "") ? { codigoPrograma: "" } : {}) }))
                      }
                    />
                    {valor("nivel") === "BACHILLER" ? (
                      texto("titulo", "Título obtenido", { placeholder: "Bachiller académico, técnico…" })
                    ) : (
                      <Autocompletar
                        etiqueta={valor("codigoInstitucion") ? "Programa o título (de esa institución)" : "Programa o título"}
                        valor={valor("titulo")}
                        minimo={0}
                        placeholder={valor("codigoInstitucion") ? "Elija o escriba" : "Elija primero la institución, o escriba"}
                        consulta={(q) => (valor("codigoInstitucion") ? new URLSearchParams({ tipo: "programa", nivel: valor("nivel"), institucion: valor("codigoInstitucion"), q }) : null)}
                        onCambio={(nombre, codigo) => setCampos((c) => ({ ...c, titulo: nombre, codigoPrograma: codigo ?? "" }))}
                      />
                    )}
                    <p className="text-[10px] text-stone-400 sm:col-span-2">
                      Si no aparece (título del exterior o institución cerrada), escríbalo tal como dice el diploma.
                    </p>
                  </>
                ) : (
                  <p className="self-end pb-1 text-[11px] text-stone-400">Elija el nivel para buscar la institución.</p>
                )}
                {fecha("fechaGrado", "Fecha de grado", marcado("enCurso"))}
                {marca("enCurso", "En curso")}
              </>
            )}
            {(tipo === "ETDH" || tipo === "INFORMAL") && (
              <>
                {texto("titulo", "Nombre del curso o programa")}
                {texto("institucion", "Institución")}
                {texto("horas", tipo === "ETDH" ? "Número de horas" : "Número de horas (si lo dice)", { inputMode: "numeric" })}
                {fecha("fechaFin", "Fecha de finalización")}
              </>
            )}
            {tipo === "IDIOMA" && (
              <>
                {texto("idioma", "Idioma")}
                {lista("nivel", "Nivel", NIVELES_IDIOMA.map((n) => [n, n === "NATIVO" ? "Lengua nativa" : n] as const))}
                {texto("institucion", "Institución que certifica (opcional)")}
              </>
            )}
            {(tipo === "LABORAL" || tipo === "DOCENTE") && (
              <>
                {texto("entidad", tipo === "DOCENTE" ? "Institución educativa" : "Entidad o empresa")}
                {texto("cargo", tipo === "DOCENTE" ? "Materia impartida o cargo" : "Cargo")}
                {fecha("fechaIngreso", "Fecha de ingreso")}
                {fecha("fechaRetiro", "Fecha de retiro", marcado("trabajoActual"))}
                {marca("trabajoActual", "Trabajo actual")}
              </>
            )}
          </div>
          {error && <p className="text-[11px] text-red-700">{error}</p>}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={guardando || !tipo}
              className="rounded-md bg-cdmb-200 px-3 py-1 text-[11px] font-semibold text-cdmb-950 hover:bg-cdmb-300 disabled:opacity-50"
            >
              {guardando ? "Guardando…" : "Guardar datos"}
            </button>
            <button type="button" onClick={() => setAbierto(false)} className="rounded-md border border-stone-200 bg-white px-3 py-1 text-[11px] text-stone-600">
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
