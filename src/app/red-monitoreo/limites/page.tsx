import { MESES } from "@/lib/red-monitoreo-estadistica";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, CalendarRange, ClipboardCheck, Search, TrendingUp } from "lucide-react";
import { REDES } from "@/lib/red-monitoreo";
import { accesoRedMonitoreo, catalogoRed, direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";
import { comentarioLimites, nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { FICHAS_LIMITES } from "@/lib/red-monitoreo-fichas";
import { comparar, consultarLimites, LIMITES, LIMITES_2030, type Comparacion, type Limite, type Resultado } from "@/lib/red-monitoreo-limites";
import { claseCumplimiento, CUMPLE, NO_CUMPLE, PARCIAL } from "@/lib/red-monitoreo-rios";
import { PALETA_TIPOS } from "@/lib/geovisor-capas-externas";
import { ColumnasApiladas } from "@/components/charts/ColumnasApiladas";
import { TarjetaTablero } from "@/components/tablero";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { resultadoComentario } from "@/components/red-monitoreo/Comentario";
import { EncabezadoCumplimiento } from "@/components/red-monitoreo/Cumplimiento";
import { BotonesDescarga } from "@/components/red-monitoreo/Descargas";
import { EncabezadoImpreso } from "@/components/red-monitoreo/EncabezadoInforme";
import { HOJA } from "@/components/red-monitoreo/Marco";
import { Rotulo } from "@/components/red-monitoreo/iconos";
import { OrigenDatos } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN } from "@/lib/red-monitoreo-origen";

import { SeriesRepetidas } from "@/components/red-monitoreo/SeriesRepetidas";
import { repetidasDe } from "@/lib/red-monitoreo-calidad";

export const metadata: Metadata = { title: "Niveles máximos permisibles del aire — CDMB" };

const COLOR: Record<Resultado, { nombre: string; fondo: string; texto: string }> = {
  cumple: { ...CUMPLE, nombre: "Cumple" },
  supera: { ...NO_CUMPLE, nombre: "Supera el límite" },
  insuficiente: { nombre: "Datos insuficientes", fondo: "#e7e5e4", texto: "#1c1917" },
};
const CORTOS = LIMITES.filter((l) => !l.anual);
const entero = (n: number) => n.toLocaleString("es-CO");
/** Con dos decimales: 25,04 no debe leerse como 25 cuando el límite es 25. */
const exacta = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 2 });

function Leyenda({ items }: { items: { nombre: string; fondo: string }[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
      {items.map((x) => (
        <li key={x.nombre} className="flex items-center gap-1.5">
          <span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: x.fondo }} aria-hidden />
          {x.nombre}
        </li>
      ))}
    </ul>
  );
}

function Tabla({ limites, estaciones, comparaciones, con2030, anio }: { limites: Limite[]; estaciones: { id: string; nombre: string; corto: string }[]; comparaciones: Comparacion[]; con2030?: boolean; anio: number }) {
  const de = new Map(comparaciones.map((c) => [`${c.dato.estacionId}|${c.limite.clave}`, c]));
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0.5 text-xs">
          <thead className="text-stone-500">
            <tr>
              <th scope="col" className="pr-3 text-left align-bottom font-medium">
                Estación
              </th>
              {limites.map((l) => (
                <th key={l.clave} scope="col" className="min-w-14 px-0.5 align-bottom font-medium">
                  <span className="block font-semibold text-stone-800">{l.contaminante}</span>
                  <span className="block font-normal">{l.tiempo}</span>
                  <span className="block font-normal">{entero(con2030 ? l.desde2030! : l.valor)} <span className="whitespace-nowrap">µg/m³</span></span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {estaciones.map((e) => (
              <tr key={e.id}>
                <th scope="row" title={e.nombre} className="pr-3 text-left text-sm font-normal text-stone-800">
                  {e.corto}
                </th>
                {limites.map((l) => {
                  const c = de.get(`${e.id}|${l.clave}`);
                  if (!c) return <td key={l.clave} className="rounded bg-stone-50" title="No se mide" />;
                  const { dato: d } = c;
                  const color = COLOR[con2030 ? c.resultado2030! : c.resultado];
                  const dias = con2030 ? d.sobre2030 : d.sobre;
                  return (
                    <td key={l.clave} className="rounded p-0 text-center tabular-nums [print-color-adjust:exact]" style={{ backgroundColor: color.fondo, color: color.texto }}>
                      <Link
                        prefetch={false}
                        href={`/red-monitoreo?${direccionRed({ red: "AIRE", parametro: l.parametro, estacion: e.id, desde: `${anio}-01-01`, hasta: `${anio}-12-31` })}`}
                        title={`${color.nombre}. ${l.anual ? `${entero(d.n)} días con dato válido` : `Valor más alto: ${exacta(d.maximo)} µg/m³, el ${fechaTexto(d.fechaMaximo)}`}`}
                        className="block px-1 py-1 hover:underline"
                      >
                        <span className="block font-semibold">{l.anual ? exacta(d.media) : `${entero(dias)} ${dias === 1 ? "día" : "días"}`}</span>
                        <span className="block text-[11px]">{l.anual ? `${entero(d.n)} ${d.n === 1 ? "día" : "días"}` : `de ${entero(d.n)}`}</span>
                      </Link>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Leyenda items={[COLOR.cumple, COLOR.supera, COLOR.insuficiente]} />
    </>
  );
}

export default async function LimitesPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { puede, descarga } = await accesoRedMonitoreo();
  if (!puede) return null;
  const sp = await searchParams;
  const [catalogo, datos] = await Promise.all([catalogoRed(), consultarLimites()]);
  const anios = [...new Set(datos.map((d) => d.anio))].sort((a, b) => a - b);
  if (anios.length === 0) {
    return (
      <div className={HOJA}>
        <EncabezadoCumplimiento vista="limites" episodios={descarga} />
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos registrados.</p>
      </div>
    );
  }

  const anio = anios.find((a) => String(a) === sp.anio) ?? anios[anios.length - 1];
  const todas = comparar(datos);
  const delAnio = todas.filter((c) => c.dato.anio === anio);
  const conDatos = new Set(delAnio.map((c) => c.dato.estacionId));
  const estaciones = catalogo.estaciones.filter((e) => conDatos.has(e.id)).map((e) => ({ ...e, corto: nombreCorto(e) }));
  const cortos = new Map(estaciones.map((e) => [e.id, e.corto]));
  const parametros = new Set(LIMITES.map((l) => l.parametro));
  const ultimo = catalogo.series.filter((s) => s.estacionId.startsWith("AIRE:") && parametros.has(s.parametro)).reduce((m, s) => (s.hasta > m ? s.hasta : m), "");
  const parcial = ultimo.startsWith(String(anio)) && !ultimo.endsWith("12-31") ? ultimo : null;
  const alcance = `Año ${anio}${parcial ? `, con datos hasta el ${fechaTexto(parcial)}` : ""}`;
  const repetidas = await repetidasDe({ desde: `${anio}-01-01`, hasta: `${anio}-12-31` }, [...parametros], [...conDatos]);
  const con2030 = LIMITES_2030.filter((l) => delAnio.some((c) => c.limite === l));
  const superados = CORTOS.map((l, i) => ({ l, color: PALETA_TIPOS[i % PALETA_TIPOS.length] })).filter(({ l }) => todas.some((c) => c.limite === l && c.dato.sobre > 0));

  return (
    <div className={HOJA}>
      <EncabezadoCumplimiento vista="limites" episodios={descarga} />
      <form action="/red-monitoreo/limites" className="flex flex-wrap items-end gap-3 rounded-md border border-stone-200 bg-white p-4 print:hidden">
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Año</Rotulo>
          <select key={anio} name="anio" defaultValue={anio} className="mt-1 block w-40 rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900">
            {anios.toReversed().map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <button className="inline-flex items-center justify-center gap-1.5 rounded-md bg-cdmb-200 px-6 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300"><Search className="h-4 w-4" aria-hidden />Consultar</button>
        <div className="ml-auto">
          <BotonesDescarga csv={descarga ? "/api/red-monitoreo/limites" : undefined} />
        </div>
      </form>
      <EncabezadoImpreso
        filas={[
          ["Red", REDES.AIRE.nombre],
          ["Norma", "Resolución 2254 de 2017, artículos 2 y 3"],
          ["Periodo", alcance],
          ["Fuente", REDES.AIRE.fuente],
        ]}
      />

      <UnoALaVez
        rotulo="Resultados de la norma"
        resultados={[
          { nombre: "Cumplimiento por estación", icono: "Por estación", contenido: (
      <TarjetaTablero icon={ClipboardCheck} titulo="Cumplimiento por estación" descripcion={`Resolución 2254 de 2017, artículo 2 y tabla 1. ${alcance}`} detalle={FICHAS_LIMITES.estaciones}>
        <Tabla limites={LIMITES.filter((l) => delAnio.some((c) => c.limite === l))} estaciones={estaciones} comparaciones={delAnio} anio={anio} />
        <div className="mt-3">
          <SeriesRepetidas series={repetidas} nombre={(id) => cortos.get(id) ?? id} completas={descarga} />
        </div>
      </TarjetaTablero>
          ) },
          ...resultadoComentario(comentarioLimites({ comparaciones: delAnio, anio, parcial, nombre: (id) => cortos.get(id) ?? id })),
          ...(con2030.length > 0 ? [{ nombre: "Comparación con los niveles de 2030", icono: "Frente a los niveles de 2030", contenido: (
        <TarjetaTablero icon={CalendarRange} titulo="Comparación con los niveles de 2030" descripcion={`Resolución 2254 de 2017, artículo 3 y tabla 2. ${alcance}`} detalle={FICHAS_LIMITES.desde2030}>
          <Tabla limites={con2030} estaciones={estaciones.filter((e) => delAnio.some((c) => c.dato.estacionId === e.id && c.resultado2030))} comparaciones={delAnio} con2030 anio={anio} />
        </TarjetaTablero>
          ) }] : []),
          { nombre: "Cumplimiento por año", icono: "Evolución anual", contenido: (
      <TarjetaTablero icon={CalendarDays} titulo="Cumplimiento por año" descripcion={`Resolución 2254 de 2017, tabla 1. ${anios[0]} a ${anios[anios.length - 1]}`} detalle={FICHAS_LIMITES.anios}>
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0.5 text-xs">
            <thead className="text-stone-500">
              <tr>
                <th scope="col" className="pr-3 text-left font-medium">
                  Límite
                </th>
                {anios.map((a) => (
                  <th key={a} scope="col" className="min-w-14 font-medium">
                    {a}
                    {ultimo.startsWith(String(a)) && !ultimo.endsWith("12-31") && <span className="block font-normal">hasta {MESES[Number(ultimo.slice(5, 7)) - 1]}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {LIMITES.filter((l) => todas.some((c) => c.limite === l)).map((l) => (
                <tr key={l.clave}>
                  <th scope="row" className="pr-3 text-left text-sm font-normal whitespace-nowrap text-stone-800">
                    <span className="font-medium">{l.contaminante}</span>, {l.tiempo} ({entero(l.valor)} µg/m³)
                  </th>
                  {anios.map((a) => {
                    const evaluadas = todas.filter((c) => c.limite === l && c.dato.anio === a && c.resultado !== "insuficiente");
                    const cumplen = evaluadas.filter((c) => c.resultado === "cumple").length;
                    const color = evaluadas.length ? claseCumplimiento(cumplen, evaluadas.length) : null;
                    return (
                      <td key={a} className="rounded bg-stone-50 py-1.5 text-center tabular-nums [print-color-adjust:exact]" style={color ? { backgroundColor: color.fondo, color: color.texto } : undefined}>
                        {color && `${cumplen} de ${evaluadas.length}`}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Leyenda
          items={[
            { fondo: CUMPLE.fondo, nombre: "Todas las estaciones cumplen" },
            { fondo: PARCIAL.fondo, nombre: "Cumple la mitad o más" },
            { fondo: NO_CUMPLE.fondo, nombre: "Cumple menos de la mitad" },
          ]}
        />
      </TarjetaTablero>
          ) },
          ...(superados.length > 0 ? [{ nombre: "Excedencias anuales del límite", icono: "Excedencias del límite diario", contenido: (
        <TarjetaTablero icon={TrendingUp} titulo="Excedencias anuales del límite" descripcion={`Límites de 1, 8 y 24 horas, ${anios[0]} a ${anios[anios.length - 1]}`} detalle={FICHAS_LIMITES.dias}>
          <ColumnasApiladas
            ancho={1100}
            alto={220}
            datos={anios.map((a) => ({ etiqueta: String(a), valores: superados.map(({ l }) => todas.filter((c) => c.limite === l && c.dato.anio === a).reduce((s, c) => s + c.dato.sobre, 0)) }))}
            series={superados.map(({ l, color }) => ({ nombre: `${l.contaminante}, ${l.tiempo}`, color }))}
            vacio="Ningún día superó un límite."
          />
          {superados.length === 1 && <p className="mt-2 text-xs text-stone-600">Todos corresponden a {superados[0].l.contaminante} en {superados[0].l.tiempo}.</p>}
        </TarjetaTablero>
          ) }] : []),
        ]}
      />
      <OrigenDatos
        partes={[
          ["Cumplimiento por estación", ORIGEN.limites()],
          ["Datos técnicos", ORIGEN.limites()],
          con2030.length > 0 && ["Comparación con los niveles de 2030", ORIGEN.limites()],
          ["Cumplimiento por año", ORIGEN.limitesAnio()],
          superados.length > 0 && ["Excedencias anuales del límite", ORIGEN.limitesExcedencias()],
        ]}
      />
    </div>
  );
}
