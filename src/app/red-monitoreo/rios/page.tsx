import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, ClipboardCheck, MapPin, TrendingDown, Waves } from "lucide-react";
import { db } from "@/lib/db";
import { accesoRedMonitoreo, catalogoRed, direccionRed, filtrosDe, leerConsulta, serieConsulta, type Busqueda } from "@/lib/red-monitoreo-datos";
import { CATEGORIAS_AGUA, categoriaAgua, mediana, numero, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { nombreConUnidad, PARAMETROS } from "@/lib/red-monitoreo";
import { intervalo, plural } from "@/lib/red-monitoreo-formato";
import { claseCumplimiento, codigoPunto, CORRIENTES, cumple, CUMPLE, cumplimiento, mayorDeterioro, medianasAnuales, NO_CUMPLE, PARCIAL, puntosDeUnidad, textoObjetivo, tramoDe } from "@/lib/red-monitoreo-rios";
import { citaActo } from "@/lib/red-monitoreo-normas";
import { detalleCorriente } from "@/lib/red-monitoreo-detalle-datos";
import { comentarioRios } from "@/lib/red-monitoreo-comentarios";
import { Indicador, TarjetaTablero } from "@/components/tablero";
import { resultadoComentario } from "@/components/red-monitoreo/Comentario";
import { BotonConsultar, CoberturaPeriodo, SelectorConDatos } from "@/components/red-monitoreo/Cobertura";
import { coberturaRed } from "@/lib/red-monitoreo-cobertura";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { Columnas } from "@/components/red-monitoreo/Columnas";
import { Descargas } from "@/components/red-monitoreo/Descargas";
import { ExplicacionParametro } from "@/components/red-monitoreo/ExplicacionParametro";
import { EncabezadoInforme } from "@/components/red-monitoreo/EncabezadoInforme";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { MapaEstaciones } from "@/components/red-monitoreo/MapaEstaciones";
import { FICHAS_RIOS } from "@/lib/red-monitoreo-fichas";
import { EncabezadoCumplimiento } from "@/components/red-monitoreo/Cumplimiento";
import { HOJA } from "@/components/red-monitoreo/Marco";
import { resultadosDetalle } from "@/components/red-monitoreo/DetalleMunicipio";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { OrigenDatos } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN, partesDetalle, type Parte } from "@/lib/red-monitoreo-origen";

export const metadata: Metadata = { title: "Objetivos de calidad del recurso hídrico — Red de monitoreo — CDMB" };

const MAX_ANIOS = 12;

export default async function RiosPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { puede, descarga, esAdmin } = await accesoRedMonitoreo();
  if (!puede) return null;
  const sp = await searchParams;
  const { estaciones } = await catalogoRed();
  const agua = new Map(estaciones.filter((e) => e.red === "MDC").map((e) => [codigoPunto(e.codigo), e]));
  const rios = CORRIENTES.filter((r) => r.puntos.filter((p) => agua.has(p)).length > 1);
  const rio = rios.find((r) => r.clave === sp.rio) ?? rios[0];
  if (!rio) return <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin puntos registrados.</p>;

  const ids = new Map(rio.puntos.flatMap((codigo) => (agua.has(codigo) ? [[agua.get(codigo)!.id, codigo] as const] : [])));
  const c = await leerConsulta({ ...sp, red: "MDC", estacion: [...ids.keys()] }, esAdmin, "2");
  const hay = c.elegidas.some((e) => ids.has(e.id));
  const consultado = c.clave === "todo" ? c.limites : { desde: c.desde, hasta: c.hasta };
  const cubiertas = await coberturaRed("MDC", consultado);
  const series = hay ? await serieConsulta(c) : new Map<string, never[]>();
  const puntos = [...ids].flatMap(([id, codigo]) => {
    const s = series.get(id);
    if (!s?.length) return [];
    return [{ id, codigo, nombre: agua.get(codigo)!.nombre, valor: mediana(s.map((p) => p.valor)), muestras: s.length, anuales: medianasAnuales(s) }];
  });
  const esIca = c.parametro.codigo === "ICA7";
  const unidad = c.parametro.unidad ?? "";
  const cambio = mayorDeterioro(puntos, c.parametro.mejor);
  const objetivoDe = (codigo: string) => tramoDe(codigo)?.objetivos[c.parametro.codigo];
  const conObjetivo = puntos.some((p) => objetivoDe(p.codigo));
  /** Color de un valor: la categoría si es el ICA7; si el tramo tiene objetivo, si lo cumple. */
  const clase = (codigo: string, valor: number) => {
    if (esIca) return CATEGORIAS_AGUA[categoriaAgua(valor)];
    const o = objetivoDe(codigo);
    return o ? (cumple(valor, o) ? CUMPLE : NO_CUMPLE) : null;
  };
  const leyenda = esIca ? CATEGORIAS_AGUA.map((x) => ({ fondo: x.fondo, nombre: `${x.nombre} (${x.rango})` })) : conObjetivo ? [CUMPLE, NO_CUMPLE] : [];

  const evaluados = [...new Set([...rio.puntos, ...(rio.unidad ? puntosDeUnidad(rio.unidad) : [])])].flatMap((codigo) => {
    const e = agua.get(codigo);
    const tramo = tramoDe(codigo);
    return e && tramo ? [{ codigo, id: e.id, nombre: e.nombre, tramo, afluente: !rio.puntos.includes(codigo) }] : [];
  });
  const detalle = await detalleCorriente(rio.nombre, [...rio.puntos, ...evaluados.map((e) => e.codigo)], c);
  const evaluables = PARAMETROS.filter((p) => p.red === "MDC" && evaluados.some((e) => e.tramo.objetivos[p.codigo]));
  const muestras = await db.monitoreoDato.findMany({
    where: { estacionId: { in: evaluados.map((e) => e.id) }, parametro: { in: evaluables.map((p) => p.codigo) }, fecha: { gte: new Date(c.desde), lte: new Date(c.hasta) } },
    select: { estacionId: true, parametro: true, valor: true, menorQue: true },
  });
  const porCelda = Map.groupBy(muestras, (m) => `${m.estacionId}|${m.parametro}`);
  const filas = evaluados
    .map((e) => ({
      ...e,
      celdas: evaluables.map((p) => {
        const objetivo = e.tramo.objetivos[p.codigo];
        const lista = porCelda.get(`${e.id}|${p.codigo}`);
        if (!objetivo || !lista) return null;
        const r = cumplimiento(lista, objetivo);
        return r.total ? { ...r, objetivo: textoObjetivo(objetivo) } : null;
      }),
    }))
    .filter((f) => f.celdas.some(Boolean));
  const normas = [...new Set(filas.map((f) => citaActo(f.tramo.norma)))].join("; ");

  const [cumplen, evaluadas] = filas.flatMap((f) => f.celdas).reduce(([a, b], x) => (x ? [a + x.cumplen, b + x.total] : [a, b]), [0, 0]);

  const anios = [...new Set(puntos.flatMap((p) => [...p.anuales.keys()]))].sort((a, b) => a - b).slice(-MAX_ANIOS);
  const lapso = intervalo(c.desde, c.hasta);
  const enlace = (id: string) => `/red-monitoreo?${direccionRed({ ...filtrosDe(c), estacion: id })}`;
  const ubicados = puntos.flatMap((p) => {
    const e = agua.get(p.codigo)!;
    if (e.latitud === null || e.longitud === null) return [];
    const cat = clase(p.codigo, p.valor);
    return [{ id: p.id, nombre: p.nombre.includes(p.codigo) ? p.nombre : `${p.codigo} · ${p.nombre}`, parametro: c.parametro.codigo, cifra: { rotulo: `${nombreConUnidad(c.parametro)}, mediana del ${lapso.replace(" a ", " al ")}`, texto: esIca ? textoIca7(p.valor) : numero(p.valor), categoria: cat ?? undefined }, lat: e.latitud, lon: e.longitud, href: enlace(p.id), elegida: false }];
  });

  const partesCumplimiento = [
    { nombre: "Cumplimiento de los objetivos", titulo: "Cumplimiento de los objetivos de calidad", filas: filas.filter((f) => !f.afluente) },
    { nombre: "Cumplimiento en los afluentes", titulo: "Cumplimiento de los objetivos de calidad en los afluentes", filas: filas.filter((f) => f.afluente) },
  ].filter((x) => x.filas.length > 0);
  const tarjetaCumplimiento = ({ titulo, filas }: (typeof partesCumplimiento)[number]) => (
    <TarjetaTablero
      icon={ClipboardCheck}
      key={titulo}
      titulo={titulo}
      descripcion={`${normas}. ${lapso}`}
      detalle={FICHAS_RIOS.cumplimiento}
    >
      <Extenso total={plural(filas.length, "punto", "puntos")}>
        <table className="w-full border-separate border-spacing-0.5 text-xs">
          <thead className="text-stone-500">
            <tr>
              <th scope="col" className="pr-3 text-left font-medium">
                Punto
              </th>
              <th scope="col" className="pr-3 text-left font-medium">
                Tramo y uso
              </th>
              {evaluables.map((p) => (
                <th key={p.codigo} scope="col" className="min-w-16 px-1 align-bottom font-medium">
                  {p.nombre.replace(/^Demanda .*\((.+)\)$/, "$1")}
                  {p.unidad && <span className="block font-normal">{p.unidad}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
                <tr key={f.id}>
                  <th scope="row" className="pr-3 leading-snug text-left text-sm font-normal text-stone-800">
                    <span className="font-medium">{f.codigo}</span> {f.nombre.replace(f.codigo, "").trim()}
                  </th>
                  <td className="pr-3 text-stone-600">
                    {f.tramo.clave}, {f.tramo.uso.toLowerCase()}
                  </td>
                  {f.celdas.map((x, j) => {
                    const k = x && claseCumplimiento(x.cumplen, x.total);
                    return (
                      <td key={evaluables[j].codigo} title={x ? `Objetivo ${x.objetivo}. ${x.cumplen} de ${x.total} muestras cumplen.` : undefined} className="rounded bg-stone-50 px-1 py-1 text-center tabular-nums text-stone-900 [print-color-adjust:exact]" style={k ? { backgroundColor: k.fondo, color: k.texto } : undefined}>
                        {x && (
                          <>
                            <span className="font-semibold">{Math.floor((x.cumplen / x.total) * 100)} %</span>
                            <span className="block text-[11px]">{x.cumplen} de {x.total}</span>
                            <span className="block text-[11px]">{x.objetivo}</span>
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
            ))}
          </tbody>
        </table>
      </Extenso>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
        {[
          [CUMPLE, "Todas las muestras cumplen"],
          [PARCIAL, "Cumple la mitad o más"],
          [NO_CUMPLE, "Cumple menos de la mitad"],
        ].map(([k, texto]) => (
          <li key={texto as string} className="flex items-center gap-1.5">
            <span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: (k as typeof CUMPLE).fondo }} aria-hidden />
            {texto as string}
          </li>
        ))}
      </ul>
    </TarjetaTablero>
  );

  return (
    <div className={HOJA}>
      <EncabezadoCumplimiento vista="rios" episodios={descarga} acciones={hay && <Descargas consulta={c} descarga={descarga} />} />
      <CoberturaPeriodo key={`${rio.clave}|${direccionRed(filtrosDe(c))}`} red="MDC" inicial={cubiertas} periodo={consultado} parametros={[c.parametro.codigo]}>
        <form action="/red-monitoreo/rios" className="grid gap-3 rounded-md border border-stone-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.7fr)_minmax(0,0.8fr)] print:hidden">
          <CampoPeriodo desde={c.desde} hasta={c.hasta} clave={c.clave} disponible={c.disponible ?? { desde: c.desde, hasta: c.hasta }} limites={c.limites} meses={c.meses} />
          <SelectorConDatos name="rio" rotulo="Corriente" defecto={rio.clave} opciones={rios.map((r) => ({ valor: r.clave, nombre: r.nombre, estaciones: r.puntos.flatMap((codigo) => agua.get(codigo)?.id ?? []) }))} />
          <SelectorConDatos name="parametro" rotulo="Parámetro" defecto={c.parametro.codigo} opciones={c.parametros.map((p) => ({ valor: p.codigo, nombre: p.nombre, parametros: [p.codigo] }))} />
          <BotonConsultar />
          <ExplicacionParametro red="MDC" parametro={c.parametro.codigo} />
        </form>
      </CoberturaPeriodo>

      <EncabezadoInforme consulta={c} estaciones={puntos.map((p) => `${p.codigo} ${p.nombre}`)} />
      <h2 className="sr-only">{rio.nombre}</h2>

      {puntos.length === 0 ? (
        <>
          <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos en el periodo.</p>
          {partesCumplimiento.map(tarjetaCumplimiento)}
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 print:grid-cols-4">
            <Indicador icon={MapPin} valor={puntos.length} etiqueta="Puntos con muestras" tono="cielo" />
            {evaluadas > 0 && <Indicador icon={ClipboardCheck} valor={`${Math.floor((cumplen / evaluadas) * 100)} %`} etiqueta={`Resultados que cumplen su objetivo, con todos los parámetros y afluentes (${cumplen.toLocaleString("es-CO")} de ${evaluadas.toLocaleString("es-CO")})`} tono="cdmb" />}
            <Indicador icon={Waves} valor={`${numero(puntos[0].valor)} a ${numero(puntos[puntos.length - 1].valor)}`} etiqueta={`Mediana del primer punto al último, ${puntos[0].codigo} a ${puntos[puntos.length - 1].codigo} (${unidad})`} tono="neutro" />
            {cambio && <Indicador icon={TrendingDown} valor={`${cambio.de.codigo} a ${cambio.a.codigo}`} etiqueta={`Mayor deterioro entre puntos seguidos (${cambio.cambio > 0 ? "+" : "−"}${numero(Math.abs(cambio.cambio))} ${unidad})`} tono="rojo" />}
          </div>
          {ubicados.length > 0 && (
            <TarjetaTablero icon={MapPin} titulo="Ubicación de los puntos" descripcion={rio.nombre} detalle={FICHAS_RIOS.ubicacion} className="print:hidden">
              <MapaEstaciones puntos={ubicados} alto="h-[32rem]" />
            </TarjetaTablero>
          )}
          <UnoALaVez
            rotulo="Resultados de la corriente"
            resultados={[
              ...partesCumplimiento.map((x) => ({ nombre: x.nombre, icono: "Objetivos de calidad", contenido: tarjetaCumplimiento(x) })),
              ...resultadoComentario(comentarioRios({ p: c.parametro, puntos, parametros: evaluables, filas })),
              { nombre: "Perfil longitudinal", icono: "De aguas arriba a aguas abajo", contenido: (
          <TarjetaTablero
            icon={Waves}
            titulo="Perfil longitudinal"
            descripcion={nombreConUnidad(c.parametro)}
            detalle={FICHAS_RIOS.recorrido(esIca, conObjetivo)}
          >
            <Columnas datos={puntos.map((p) => ({ etiqueta: p.codigo, titulo: `${p.codigo} ${p.nombre}, ${p.muestras} ${p.muestras === 1 ? "muestra" : "muestras"}`, valor: p.valor, color: clase(p.codigo, p.valor)?.fondo }))} unidad={unidad} alto={220} />
            <p className="mt-2 flex items-center justify-between text-xs text-stone-500">
              <span>Aguas arriba</span>
              <ArrowRight className="h-4 w-4" aria-hidden />
              <span>Aguas abajo</span>
            </p>
            {leyenda.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
                {leyenda.map((x) => (
                  <li key={x.nombre} className="flex items-center gap-1.5">
                    <span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: x.fondo }} aria-hidden />
                    {x.nombre}
                  </li>
                ))}
              </ul>
            )}
          </TarjetaTablero>
              ) },
              { nombre: "Mediana por año", icono: "Evolución anual", contenido: (
          <TarjetaTablero icon={CalendarDays} titulo="Mediana por año" descripcion={`${nombreConUnidad(c.parametro)}${anios.length === MAX_ANIOS ? `, últimos ${MAX_ANIOS} años con muestras` : ""}`} detalle={FICHAS_RIOS.anual}>
            <div className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-0.5 text-xs">
                <thead className="text-stone-500">
                  <tr>
                    <th scope="col" className="pr-3 text-left font-medium">
                      Punto
                    </th>
                    {conObjetivo && (
                      <th scope="col" className="min-w-16 font-medium">
                        Objetivo
                      </th>
                    )}
                    {anios.map((a) => (
                      <th key={a} scope="col" className="min-w-12 font-medium">
                        {a}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {puntos.map((p) => (
                    <tr key={p.id}>
                      <th scope="row" className="whitespace-nowrap pr-3 text-left text-sm font-normal text-stone-800">
                        <Link prefetch={false} href={enlace(p.id)} className="hover:underline">
                          <span className="font-medium">{p.codigo}</span> {p.nombre.replace(p.codigo, "").trim()}
                        </Link>
                      </th>
                      {conObjetivo && <td className="whitespace-nowrap px-2 text-center tabular-nums text-stone-600">{objetivoDe(p.codigo) ? textoObjetivo(objetivoDe(p.codigo)!) : ""}</td>}
                      {anios.map((a) => {
                        const v = p.anuales.get(a);
                        const cat = v === undefined ? null : clase(p.codigo, v);
                        return (
                          <td key={a} title={cat?.nombre} className="rounded bg-stone-50 py-1.5 text-center tabular-nums text-stone-900 [print-color-adjust:exact]" style={cat ? { backgroundColor: cat.fondo, color: cat.texto } : undefined}>
                            {v === undefined ? "" : numero(v)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TarjetaTablero>
              ) },
              ...resultadosDetalle(detalle),
            ]}
          />
          <OrigenDatos
            partes={[
              ...partesCumplimiento.map((q): Parte => [q.nombre, ORIGEN.objetivos()]),
              ["Mapa y perfil longitudinal", ORIGEN.perfil(c.parametro)],
              ["Datos técnicos", ORIGEN.perfil(c.parametro)],
              ["Mediana por año", ORIGEN.medianaAnio(c.parametro)],
              ...partesDetalle(detalle),
            ]}
          />
        </>
      )}
    </div>
  );
}
