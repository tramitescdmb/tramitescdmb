"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, Eye, FileSpreadsheet, Type, Pencil, Plus, Printer, Save, X } from "lucide-react";
import { SelectorFecha } from "@/components/red-monitoreo/SelectorFecha";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { consultaDe, esperarConjuntos, useConjuntos } from "@/components/red-monitoreo/panel/conjuntos";
import { ajustar, EditorPieza } from "@/components/red-monitoreo/panel/EditorPieza";
import { descargarExcel } from "@/components/red-monitoreo/panel/excel";
import { PiezaPanel, type AccionPieza, type Tabla } from "@/components/red-monitoreo/panel/PiezaPanel";
import { MUNICIPIOS_JURISDICCION_CDMB } from "@/lib/municipios";
import { PERIODOS, rangoDe, type Rango } from "@/lib/red-monitoreo";
import { claveTexto, MAX_NOMBRE, sitioDe } from "@/lib/red-monitoreo-constructor";
import { MESES } from "@/lib/red-monitoreo-estadistica";
import { intervalo } from "@/lib/red-monitoreo-formato";
import { conUnAnioMas, filtrar, filtrosDePieza, MAX_PAGINAS, MAX_PIEZAS, MAX_VISTAS, mesesEnteros, PLANTILLAS, porPaginas, relacionar, type Filtros, type Origen, type Panel as Definicion, type Pieza } from "@/lib/red-monitoreo-panel";
import { usaDatos } from "@/lib/red-monitoreo-panel-texto";
import type { ParametroPanel } from "@/lib/red-monitoreo-panel-datos";

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm font-normal text-stone-900";
const ROTULO = "text-xs font-medium text-stone-600";
const SECUNDARIO = "inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50";
const VACIO: Definicion = { tipo: "tablero", periodo: { clave: "5" }, filtros: {}, piezas: [], vistas: [] };
const nuevoId = () => Math.random().toString(36).slice(2, 10);
const conId = (z: Pieza) => ({ ...z, id: nuevoId() });
const NOMBRE_FILTRO: Record<keyof Filtros, string> = { anio: "Año", mes: "Mes", temporada: "Mes del año", municipio: "Municipio", estacion: "Estación" };

export function Panel({ inicial, informe, parametros: lista, limites, meses }: { inicial: Definicion | null; informe: { id: string; nombre: string } | null; parametros: ParametroPanel[]; limites: Rango; meses: string[] }) {
  const parametros = useMemo(() => new Map(lista.map((p) => [`${p.red}|${p.codigo}`, p])), [lista]);
  const [d, setD] = useState<Definicion>(() => (inicial ? { ...inicial, piezas: inicial.piezas.map((z) => (z.id ? z : conId(z))) } : VACIO));
  const [filtros, setFiltros] = useState<Filtros>(d.filtros);
  const [origen, setOrigen] = useState<Origen>({});
  const [edicion, setEdicion] = useState(!informe);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [arrastrada, setArrastrada] = useState<string | null>(null);
  const [destino, setDestino] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(informe);
  const [nombre, setNombre] = useState(informe?.nombre ?? "");
  const [nombreVista, setNombreVista] = useState<string | null>(null);
  const [estado, setEstado] = useState<{ tipo: "listo" | "guardando" | "error" | "guardado"; texto?: string }>({ tipo: "listo" });
  const [cambios, setCambios] = useState(false);
  const [enPagina, setEnPagina] = useState<string | null>(null);
  const [salida, setSalida] = useState<"pdf" | "excel" | null>(null);
  const tablas = useRef(new Map<string, { titulo: string; tabla: Tabla | null }>());
  const alCalcular = useCallback((id: string, titulo: string, tabla: Tabla | null) => void tablas.current.set(id, { titulo, tabla }), []);

  const rango = useMemo(() => mesesEnteros("clave" in d.periodo ? rangoDe(d.periodo.clave, limites) : d.periodo), [d.periodo, limites]);
  const cambiar = (parte: Partial<Definicion>) => {
    setD((x) => ({ ...x, ...parte }));
    setCambios(true);
    setEstado({ tipo: "listo" });
  };
  // Sobre lo más reciente: una imagen puede terminar de subir después de otros cambios.
  const conPiezas = (f: (zs: Pieza[]) => Pieza[]) => {
    setD((x) => ({ ...x, piezas: f(x.piezas) }));
    setCambios(true);
    setEstado({ tipo: "listo" });
  };

  useEffect(() => {
    if (!cambios) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [cambios]);

  // ── Filtros ──
  /** Un segundo clic en lo mismo quita el filtro. Un año y un mes suelto se reemplazan entre sí. */
  const elegir = useCallback((pieza: string | null, campo: keyof Filtros, valor: string) => {
    const quitar = (f: Record<string, string | undefined>) => {
      const n = { ...f, [campo]: undefined };
      if (campo === "mes") n.anio = n.temporada = undefined;
      if (campo === "anio" || campo === "temporada") n.mes = undefined;
      return n;
    };
    setFiltros((f) => ({ ...quitar(f), [campo]: valor && f[campo] !== valor ? valor : undefined }));
    setOrigen((o) => ({ ...quitar(o), [campo]: pieza ?? undefined }));
  }, []);
  const elegirDe = useMemo(() => new Map(d.piezas.map((z) => [z.id, (campo: keyof Filtros, valor: string) => elegir(z.id, campo, valor)])), [d.piezas, elegir]);
  const limpiar = () => {
    setFiltros({});
    setOrigen({});
  };
  const activos = (Object.keys(NOMBRE_FILTRO) as (keyof Filtros)[]).filter((k) => filtros[k]);

  // ── Datos para las listas de municipios y estaciones, y para decir cómo se relacionan ──
  const usados = [...new Set(d.piezas.flatMap((z) => (z.tipo === "texto" && !usaDatos(z) ? [] : [`${z.red}|${z.parametro}`, ...(z.tipo === "dispersion" && z.parametro2 ? [`${z.red2}|${z.parametro2}`] : [])])))].flatMap((k) => parametros.get(k) ?? []);
  const leidos = useConjuntos(usados.map((p) => consultaDe(p, conUnAnioMas(rango))));
  const municipiosConDatos = new Set<string>();
  const lugares = new Map<string, { nombre: string; municipio: string | null; conDatos: boolean }>();
  for (const [k, c] of leidos.entries()) {
    if (!c) continue;
    if (usados[k].porMunicipio) {
      for (const f of filtrar(c, {}, rango)) municipiosConDatos.add(c.estaciones[f.e].nombre);
      continue;
    }
    const con = new Set(filtrar(c, {}, rango).map((f) => f.e));
    c.estaciones.forEach((e, i) => {
      const previo = lugares.get(sitioDe(e.id));
      lugares.set(sitioDe(e.id), { nombre: e.nombre, municipio: e.municipio, conDatos: con.has(i) || previo?.conDatos === true });
    });
  }
  const estaciones = [...lugares].sort((a, b) => Number(b[1].conDatos) - Number(a[1].conDatos) || a[1].nombre.localeCompare(b[1].nombre, "es"));
  const conMunicipio = Map.groupBy([...lugares.values()].filter((l) => l.municipio), (l) => l.municipio!);
  // Los 13 municipios siempre están en la lista; los que no tienen datos en el periodo salen en gris.
  const municipios = [...new Set<string>([...MUNICIPIOS_JURISDICCION_CDMB, ...conMunicipio.keys()])].map((m) => ({ nombre: m, conDatos: municipiosConDatos.has(m) || (conMunicipio.get(m)?.some((l) => l.conDatos) ?? false) })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const textoFiltro = (k: keyof Filtros) => (k === "mes" ? claveTexto(filtros.mes!) : k === "temporada" ? MESES[Number(filtros.temporada) - 1] : k === "estacion" ? (lugares.get(filtros.estacion!)?.nombre ?? filtros.estacion) : filtros[k]);

  // ── Páginas ──
  const paginas = porPaginas(d);
  const pagina = paginas.find((x) => x.id === enPagina) ?? paginas[0];
  const conPaginas = (ps: { id: string; nombre: string }[]) => ps.map(({ id, nombre }) => ({ id, nombre }));
  const agregarPagina = () => {
    const id = nuevoId();
    // Lo que había sin página queda en la primera.
    cambiar({ paginas: [...conPaginas(paginas), { id, nombre: `Página ${paginas.length + 1}` }], piezas: d.piezas.map((z) => ({ ...z, pagina: paginas.find((x) => x.piezas.includes(z))!.id })) });
    setEnPagina(id);
    setAbierta(null);
  };
  const quitarPagina = () => {
    if (pagina.piezas.length && !window.confirm(`¿Quitar «${pagina.nombre}» y todo su contenido?`)) return;
    const quitadas = new Set(pagina.piezas.map((z) => z.id));
    cambiar({ paginas: conPaginas(paginas.filter((x) => x.id !== pagina.id)), piezas: d.piezas.filter((z) => !quitadas.has(z.id)) });
    setEnPagina(null);
    setAbierta(null);
  };

  // Para el PDF y el Excel se dibujan todas las páginas y se espera a que lleguen sus datos.
  const descargar = async (tipo: "pdf" | "excel") => {
    if (tipo === "excel") {
      const hojas = paginas.flatMap((x) => x.piezas.flatMap((z) => {
        const t = tablas.current.get(z.id);
        return t?.tabla ? [{ nombre: t.titulo, ...t.tabla }] : [];
      }));
      await descargarExcel(nombre || "Informe", [["Informe", nombre || "Sin nombre"], ["Periodo", intervalo(rango.desde, rango.hasta)], ...activos.map((k): [string, string] => [NOMBRE_FILTRO[k], textoFiltro(k) ?? ""]), ["Fuente", "Red de monitoreo, CDMB"]], hojas);
      setSalida(null);
    } else {
      window.addEventListener("afterprint", () => setSalida(null), { once: true });
      window.print();
    }
  };
  const ejecutar = useRef(descargar);
  useEffect(() => {
    ejecutar.current = descargar;
  });
  useEffect(() => {
    if (!salida) return;
    let vigente = true;
    void esperarConjuntos()
      .then(() => new Promise((r) => setTimeout(r, 1500)))
      // Las imágenes de los textos también deben estar antes de imprimir; una que no llegue no lo detiene.
      .then(() => Promise.race([Promise.allSettled([...document.querySelectorAll<HTMLImageElement>("[data-imagen] img")].map((i) => i.decode())), new Promise((r) => setTimeout(r, 10_000))]))
      .then(() => (vigente ? ejecutar.current(salida) : undefined))
      .catch(() => {
        setSalida(null);
        setEstado({ tipo: "error", texto: "No se pudo descargar. Inténtelo de nuevo." });
      });
    return () => void (vigente = false);
  }, [salida]);

  // ── Piezas ──
  const agregarTexto = (antesDe?: string) => {
    const base = parametros.get(`${pagina.piezas[0]?.red}|${pagina.piezas[0]?.parametro}`) ?? lista[0];
    const z: Pieza = { id: nuevoId(), tipo: "texto", red: base.red, parametro: base.codigo, medida: "usual", ancho: 3, pagina: pagina.id, renglones: [] };
    ordenar((zs) => zs.toSpliced(antesDe ? zs.findIndex((x) => x.id === antesDe) : zs.length, 0, z));
    setAbierta(null);
    // El cursor queda en el bloque nuevo.
    setTimeout(() => document.querySelector<HTMLElement>(`#pieza-${CSS.escape(z.id)} [contenteditable]`)?.focus(), 50);
  };
  const agregar = () => {
    const ultima = d.piezas[d.piezas.length - 1];
    const base = parametros.get(`${ultima?.red}|${ultima?.parametro}`) ?? lista[0];
    const z = ajustar({ id: nuevoId(), tipo: "columnas", red: base.red, parametro: base.codigo, medida: "usual", ancho: 1, pagina: pagina.id }, parametros);
    conPiezas((zs) => [...zs, z]);
    setEdicion(true);
    setAbierta(z.id);
  };
  /** Ordena las de esta página; las demás quedan donde estaban. */
  const ordenar = (f: (zs: Pieza[]) => Pieza[]) => conPiezas((zs) => [...zs.filter((z) => !pagina.piezas.includes(z)), ...f(pagina.piezas)]);
  const accion = (z: Pieza, a: AccionPieza) => {
    if (a === "editar") return setAbierta(z.id);
    if (a === "quitar") {
      if (abierta === z.id) setAbierta(null);
      return conPiezas((zs) => zs.filter((x) => x.id !== z.id));
    }
    ordenar((zs) => {
      const i = zs.findIndex((x) => x.id === z.id);
      if (a === "duplicar") return [...zs.slice(0, i + 1), conId(z), ...zs.slice(i + 1)];
      const otras = zs.filter((x) => x.id !== z.id);
      return [...otras.slice(0, a === "antes" ? i - 1 : i + 1), z, ...otras.slice(a === "antes" ? i - 1 : i + 1)];
    });
  };
  /** Se mueve al soltar: si se moviera al pasar, las piezas de distinto tamaño saltarían bajo el cursor. */
  const soltar = (en: string) => {
    const [de, a] = [arrastrada, en].map((x) => pagina.piezas.findIndex((z) => z.id === x));
    if (de >= 0 && a >= 0 && de !== a)
      ordenar((zs) => {
        const otras = zs.filter((_, k) => k !== de);
        return [...otras.slice(0, a), zs[de], ...otras.slice(a)];
      });
    terminar();
  };
  const terminar = () => {
    setArrastrada(null);
    setDestino(null);
  };
  const editada = d.piezas.find((z) => z.id === abierta);
  // La pieza que se edita queda a la vista para notar cada cambio.
  useEffect(() => {
    if (abierta) document.getElementById(`pieza-${abierta}`)?.scrollIntoView({ block: "center" });
  }, [abierta]);
  const cerrarEditor = useCallback(() => setAbierta(null), []);

  async function guardar(id?: string) {
    if (!nombre.trim()) return setEstado({ tipo: "error", texto: "Escriba un nombre para el informe." });
    setEstado({ tipo: "guardando" });
    const consulta = JSON.stringify({ ...d, filtros, ...(d.paginas && { paginas: conPaginas(paginas).map((x, i) => ({ ...x, nombre: x.nombre.trim() || `Página ${i + 1}` })) }) });
    const res = await fetch("/api/red-monitoreo/mis-informes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, nombre, consulta }) }).catch(() => null);
    const r = (await res?.json().catch(() => null)) as { id?: string; error?: string } | null;
    if (!res?.ok || !r?.id) return setEstado({ tipo: "error", texto: r?.error ?? "No se pudo guardar. Si la sesión venció, ingrese en otra pestaña y vuelva a pulsar «Guardar»." });
    setGuardado({ id: r.id, nombre: nombre.trim() });
    setCambios(false);
    setEstado({ tipo: "guardado", texto: "Guardado en «Mis informes»." });
    window.history.replaceState(null, "", `/red-monitoreo/mis-informes/tablero?informe=${r.id}`);
  }

  const escogerMes = (k: "desde" | "hasta", mes: string) => {
    const n = { desde: rango.desde.slice(0, 7), hasta: rango.hasta.slice(0, 7), [k]: mes };
    if (n.desde > n.hasta) n[k === "desde" ? "hasta" : "desde"] = (k === "desde" ? limites.hasta : limites.desde).slice(0, 7);
    cambiar({ periodo: mesesEnteros({ desde: `${n.desde}-01`, hasta: `${n.hasta}-01` }) });
  };

  if (d.piezas.length === 0 && !cambios) {
    return (
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-stone-900">Elija cómo empezar</h2>
        <div data-guia="plantillas" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PLANTILLAS.map((t) => (
            <button key={t.nombre} type="button" onClick={() => cambiar({ periodo: { clave: t.periodo }, piezas: t.piezas.filter((z) => parametros.has(`${z.red}|${z.parametro}`)).map((z) => conId(ajustar(z, parametros))) })} className="rounded-md border border-stone-200 bg-white p-4 text-left hover:border-cdmb-600">
              <span className="block font-semibold text-stone-900">{t.nombre}</span>
              <span className="mt-1 block text-sm text-stone-600">{t.detalle}</span>
            </button>
          ))}
          <button type="button" onClick={agregar} className="rounded-md border border-dashed border-stone-400 bg-white p-4 text-left hover:border-cdmb-600">
            <span className="block font-semibold text-stone-900">En blanco</span>
            <span className="mt-1 block text-sm text-stone-600">Agregue gráficas y texto uno por uno.</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <div className="hidden print:block">
        <h1 className="text-xl font-semibold">{nombre || "Informe"}</h1>
        <p className="text-sm">
          Red de monitoreo, CDMB. Periodo: {intervalo(rango.desde, rango.hasta)}.{filtros.municipio || filtros.estacion ? "" : " Toda la jurisdicción."}{activos.map((k) => ` ${NOMBRE_FILTRO[k]}: ${textoFiltro(k)}.`)}
        </p>
      </div>

      {guardado && <h2 className="text-lg font-semibold text-stone-900 print:hidden">{nombre || guardado.nombre}</h2>}
      <section aria-label="Periodo y filtros" className="space-y-3 rounded-md border border-stone-200 bg-white p-4 print:hidden">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SelectorFecha rotulo="Desde" valor={rango.desde.slice(0, 7)} limites={limites} meses={meses} soloMes onChange={(m) => escogerMes("desde", m)} />
          <SelectorFecha rotulo="Hasta" valor={rango.hasta.slice(0, 7)} limites={limites} meses={meses} extremo="hasta" soloMes onChange={(m) => escogerMes("hasta", m)} />
          <label className={ROTULO}>
            Municipio
            <select value={filtros.municipio ?? ""} onChange={(e) => elegir(null, "municipio", e.target.value)} className={CAMPO}>
              <option value="">Toda la jurisdicción</option>
              {municipios.map((m) => (
                <option key={m.nombre} value={m.nombre} disabled={!m.conDatos}>
                  {m.nombre}
                  {m.conDatos ? "" : " (sin datos en el periodo)"}
                </option>
              ))}
            </select>
          </label>
          <label className={ROTULO}>
            Estación
            <select value={filtros.estacion ?? ""} onChange={(e) => elegir(null, "estacion", e.target.value)} className={CAMPO}>
              <option value="">Todas</option>
              {estaciones.map(([id, e]) => (
                <option key={id} value={id} disabled={!e.conDatos}>
                  {e.nombre}
                  {e.municipio ? `, ${e.municipio}` : ""}
                  {e.conDatos ? "" : " (sin datos en el periodo)"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PERIODOS.map((x) => {
            const activo = "clave" in d.periodo && d.periodo.clave === x.clave;
            return (
              <button key={x.clave} type="button" aria-pressed={activo} onClick={() => cambiar({ periodo: { clave: x.clave } })} className={`rounded-full px-3 py-1 text-xs font-medium ${activo ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"}`}>
                {x.nombre}
              </button>
            );
          })}
        </div>
        {(d.vistas.length > 0 || activos.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3 text-sm">
            {d.vistas.map((v, i) => (
              <span key={`${v.nombre}${i}`} className="inline-flex items-center rounded-md border border-stone-300">
                <button
                  type="button"
                  onClick={() => {
                    setFiltros(v.filtros);
                    setOrigen({});
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 font-medium text-stone-800 hover:bg-stone-50"
                >
                  <Bookmark className="h-3.5 w-3.5" aria-hidden />
                  {v.nombre}
                </button>
                {edicion && (
                  <button type="button" aria-label={`Quitar la vista ${v.nombre}`} onClick={() => cambiar({ vistas: d.vistas.filter((_, k) => k !== i) })} className="px-1.5 py-1 text-stone-500 hover:text-stone-900">
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
              </span>
            ))}
            {activos.map((k) => (
              <button key={k} type="button" onClick={() => elegir(null, k, "")} className="inline-flex items-center gap-1.5 rounded-full bg-cdmb-50 px-3 py-1 text-xs font-medium text-cdmb-800 ring-1 ring-cdmb-600 hover:bg-white">
                {NOMBRE_FILTRO[k]}: {textoFiltro(k)}
                <X className="h-3.5 w-3.5" aria-label="Quitar" />
              </button>
            ))}
            {activos.length > 0 && (
              <button type="button" onClick={limpiar} className="text-xs font-medium text-cdmb-700 hover:underline">
                Quitar filtros
              </button>
            )}
            {activos.length > 0 && d.vistas.length < MAX_VISTAS && nombreVista === null && (
              <button type="button" onClick={() => setNombreVista("")} className="text-xs font-medium text-cdmb-700 hover:underline">
                Guardar como vista
              </button>
            )}
            {nombreVista !== null && (
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (nombreVista.trim()) cambiar({ vistas: [...d.vistas, { nombre: nombreVista.trim(), filtros: JSON.parse(JSON.stringify(filtros)) }] });
                  setNombreVista(null);
                }}
              >
                <input autoFocus value={nombreVista} maxLength={60} onChange={(e) => setNombreVista(e.target.value)} aria-label="Nombre de la vista" placeholder="Nombre de la vista" className="rounded-md border border-stone-300 px-2 py-1 text-sm" />
                <button type="submit" className="text-xs font-medium text-cdmb-700 hover:underline">
                  Agregar
                </button>
              </form>
            )}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-stone-600">{edicion ? "Arrastre para ordenar, o edite con el lápiz." : "Haga clic en una barra, un punto o un año para filtrar las demás gráficas."}</p>
        <div data-guia="acciones" className="flex flex-wrap gap-2">
          {edicion && (
            <button type="button" onClick={agregar} disabled={d.piezas.length >= MAX_PIEZAS} className={SECUNDARIO}>
              <Plus className="h-4 w-4" aria-hidden />
              Agregar gráfica
            </button>
          )}
          {edicion && (
            <button type="button" onClick={() => agregarTexto()} disabled={d.piezas.length >= MAX_PIEZAS} className={SECUNDARIO}>
              <Type className="h-4 w-4" aria-hidden />
              Agregar texto
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEdicion(!edicion);
              setAbierta(null);
            }}
            className={SECUNDARIO}
          >
            {edicion ? <Eye className="h-4 w-4" aria-hidden /> : <Pencil className="h-4 w-4" aria-hidden />}
            {edicion ? "Ver sin editar" : "Editar"}
          </button>
          <button type="button" disabled={salida !== null} onClick={() => setSalida("excel")} className={SECUNDARIO}>
            <FileSpreadsheet className="h-4 w-4" aria-hidden />
            Excel
          </button>
          <button type="button" disabled={salida !== null} onClick={() => setSalida("pdf")} className={SECUNDARIO}>
            <Printer className="h-4 w-4" aria-hidden />
            PDF
          </button>
        </div>
      </div>

      {(paginas.length > 1 || edicion) && (
        <nav aria-label="Páginas" className="flex flex-wrap items-center gap-1 border-b border-stone-300 print:hidden">
          {paginas.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-current={x.id === pagina.id ? "page" : undefined}
              onClick={() => {
                setEnPagina(x.id);
                setAbierta(null);
              }}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${x.id === pagina.id ? "border-cdmb-600 text-stone-900" : "border-transparent text-stone-600 hover:text-stone-900"}`}
            >
              {x.nombre}
            </button>
          ))}
          {edicion && paginas.length < MAX_PAGINAS && (
            <button type="button" onClick={agregarPagina} className="inline-flex items-center gap-1 px-3 py-2 text-sm font-medium text-cdmb-700 hover:underline">
              <Plus className="h-4 w-4" aria-hidden />
              Página
            </button>
          )}
        </nav>
      )}
      {edicion && paginas.length > 1 && (
        <div className="flex flex-wrap items-end gap-3 print:hidden">
          <label className={ROTULO}>
            Nombre de la página
            <input value={pagina.nombre} maxLength={60} onChange={(e) => cambiar({ paginas: conPaginas(paginas).map((x) => (x.id === pagina.id ? { ...x, nombre: e.target.value } : x)) })} className={CAMPO} />
          </label>
          <button type="button" onClick={quitarPagina} className="py-2 text-sm font-medium text-red-700 hover:underline">
            Quitar página
          </button>
        </div>
      )}

      {(salida ? paginas : [pagina]).map((x, k) => (
        <section data-guia="graficas" key={x.id} aria-label={x.nombre} className={k ? "print:break-before-page" : ""}>
          {paginas.length > 1 && <h2 className="mb-3 hidden text-base font-semibold print:block">{x.nombre}</h2>}
          {x.piezas.length === 0 && <p className="rounded-md border border-dashed border-stone-300 px-4 py-10 text-center text-sm text-stone-600">Esta página está vacía.{edicion ? " Pulse «Agregar gráfica» o «Agregar texto»." : ""}</p>}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 print:grid-cols-3">
            {x.piezas.map((z, i) => (
              <PiezaPanel
                key={z.id}
                z={z}
                parametros={parametros}
                rango={rango}
                {...repartirFiltros(filtros, origen, z.id)}
                elegir={elegirDe.get(z.id)!}
                edicion={edicion}
                accion={(a) => accion(z, a)}
                arrastre={{ activa: arrastrada === z.id, destino: arrastrada !== null && arrastrada !== z.id && destino === z.id, empezar: () => setArrastrada(z.id), pasar: () => arrastrada && setDestino(z.id), soltar: () => soltar(z.id), terminar }}
                orden={{ primera: i === 0, ultima: i === x.piezas.length - 1 }}
                alCalcular={alCalcular}
                imprimir={salida === "pdf"}
                escribir={(renglones) => conPiezas((zs) => zs.map((y) => (y.id === z.id ? { ...y, renglones, texto: undefined } : y)))}
                textoAntes={d.piezas.length < MAX_PIEZAS ? () => agregarTexto(z.id) : undefined}
              />
            ))}
          </div>
        </section>
      ))}

      {usados.length > 1 && (
        <Plegado titulo="Cómo se relacionan los datos">
          <ul className="space-y-1.5 text-sm text-stone-700">
            {usados.flatMap((a, i) =>
              usados.slice(i + 1).map((b, j) => {
                const [x, y] = [leidos[i], leidos[i + 1 + j]];
                if (!x || !y) return null;
                const r = relacionar(x, y);
                return (
                  <li key={`${a.red}${a.codigo}${b.red}${b.codigo}`}>
                    <span className="font-medium text-stone-900">
                      {a.nombre} y {b.nombre}:
                    </span>{" "}
                    {r.estaciones ? `se unen por ${r.estaciones === 1 ? "1 estación" : `${r.estaciones} estaciones`} y por fecha.` : r.municipios ? `no comparten estaciones; se unen por ${r.municipios === 1 ? "1 municipio" : `${r.municipios} municipios`} y por fecha.` : "no comparten estaciones ni municipios; solo se unen por fecha."}
                  </li>
                );
              }),
            )}
          </ul>
        </Plegado>
      )}

      <form
        data-guia="guardar"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar(guardado?.id);
        }}
        className="flex flex-wrap items-end gap-3 rounded-md border border-stone-200 bg-white p-4 print:hidden"
      >
        <label className={`min-w-0 flex-1 basis-64 ${ROTULO}`}>
          Nombre del informe
          <input
            value={nombre}
            maxLength={MAX_NOMBRE}
            required
            onChange={(e) => {
              setNombre(e.target.value);
              setCambios(true);
            }}
            className={CAMPO}
          />
        </label>
        <button type="submit" disabled={estado.tipo === "guardando" || d.piezas.length === 0} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:opacity-60">
          <Save className="h-4 w-4" aria-hidden />
          {guardado ? "Guardar cambios" : "Guardar"}
        </button>
        {guardado && (
          <button type="button" disabled={estado.tipo === "guardando"} onClick={() => guardar()} className={SECUNDARIO}>
            Guardar como nuevo
          </button>
        )}
        <p role="status" className={`basis-full text-xs ${estado.tipo === "error" ? "text-red-700" : "text-stone-600"}`}>
          {estado.texto ?? (cambios ? "Hay cambios sin guardar." : "Solo usted lo ve. Los datos se leen de nuevo cada vez que lo abra.")}
        </p>
      </form>
      {editada && <EditorPieza z={editada} paginas={paginas} parametros={parametros} rango={rango} cambiar={(z) => conPiezas((zs) => zs.map((x) => (x.id === z.id ? z : x)))} cerrar={cerrarEditor} />}
    </div>
  );
}

function repartirFiltros(f: Filtros, origen: Origen, id: string): { filtros: Filtros; propios: Filtros } {
  return { filtros: filtrosDePieza(f, origen, id), propios: Object.fromEntries((Object.keys(f) as (keyof Filtros)[]).flatMap((k) => (f[k] && origen[k] === id ? [[k, f[k]]] : []))) };
}
