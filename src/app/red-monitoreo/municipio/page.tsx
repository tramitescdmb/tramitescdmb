import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ClipboardCheck, MapPin, Target } from "lucide-react";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-formato";
import { panorama } from "@/lib/red-monitoreo-panorama";
import { cifrasPanel, subtitulo } from "@/lib/red-monitoreo-panorama-cifras";
import { claseAgua } from "@/lib/red-monitoreo-panorama-vistas";
import { TarjetaTablero } from "@/components/tablero";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { EncabezadoImpreso } from "@/components/red-monitoreo/EncabezadoInforme";
import { Icono } from "@/components/red-monitoreo/iconos";
import { MapaMunicipio } from "@/components/red-monitoreo/MapaMunicipio";
import { HOJA } from "@/components/red-monitoreo/Marco";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

export const metadata: Metadata = { title: "Ficha ambiental municipal — Red de monitoreo — CDMB" };

export default async function MunicipioPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  if (!(await accesoRedMonitoreo()).puede) return null;
  const { nombre } = await searchParams;
  const p = await panorama();
  const f = p.municipios.find((x) => x.municipio === nombre) ?? p.municipios.find((x) => x.municipio === "Bucaramanga")!;
  const m = f.municipio;
  const puntos = p.puntos.filter((x) => x.municipio === m);
  const focos = p.focos.filter((x) => x.municipio === m);
  const tramos = p.prioridades.filter((x) => x.municipio === m);
  const categorias = [...new Map(puntos.map((x) => [x.categoria.nombre, x.categoria])).values()];

  return (
    <div className={HOJA}>
      <nav aria-label="Municipios" className="flex flex-wrap gap-1 rounded-md border border-stone-200 bg-white p-1 print:hidden">
        {p.municipios.map((x) => (
          <Link key={x.municipio} prefetch={false} href={`/red-monitoreo/municipio?nombre=${encodeURIComponent(x.municipio)}`} aria-current={x.municipio === m ? "page" : undefined} className={`rounded px-2.5 py-1.5 text-[13px] font-medium ${x.municipio === m ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
            {x.municipio}
          </Link>
        ))}
      </nav>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link prefetch={false} href="/red-monitoreo/panorama" className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline print:hidden">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Panorama de la jurisdicción
          </Link>
          <h1 className="text-3xl font-semibold text-stone-900">Ficha ambiental de {m}</h1>
          <p className="text-sm text-stone-600">{subtitulo(f)}</p>
        </div>
        <div className="print:hidden"><BotonImprimir texto="Ficha (PDF)" /></div>
      </header>
      <EncabezadoImpreso filas={[["Municipio", m], ["Fuentes", "Red de monitoreo de la CDMB, NASA IMERG, NASA FIRMS, IDEAM"]]} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] print:grid-cols-2">
        <TarjetaTablero icon={MapPin} titulo="Red de monitoreo en el municipio">
          <MapaMunicipio municipio={m} puntos={puntos} focos={focos} />
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
            <li className="flex items-center gap-1.5"><span className="h-3 w-3 border border-stone-900 bg-white" aria-hidden />Estación de aire</li>
            <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border border-stone-900 bg-white" aria-hidden />Punto de agua</li>
            {focos.length > 0 && <li className="flex items-center gap-1.5"><svg viewBox="0 0 8 7" className="h-3 w-3" aria-hidden><path d="M4,0l4,7h-8z" fill="#c2410c" /></svg>Punto de incendio</li>}
            {categorias.map((c) => (
              <li key={c.nombre} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: c.fondo }} aria-hidden />{c.nombre}</li>
            ))}
          </ul>
        </TarjetaTablero>
        <dl className="grid auto-rows-fr gap-2">
          {cifrasPanel(p, f).map((d) => (
            <div key={d.rotulo} className="flex overflow-hidden rounded-md border border-stone-200 bg-white">
              <span className="w-2 flex-none [print-color-adjust:exact]" style={{ backgroundColor: d.color?.fondo ?? "#d6d3c9" }} aria-hidden />
              <div className="grid flex-1 items-center gap-x-4 px-4 py-2 sm:grid-cols-[13rem_minmax(0,1fr)] print:grid-cols-[11rem_minmax(0,1fr)]">
                <div>
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-stone-600"><Icono de={d.icono} className="h-4 w-4 text-cdmb-600" />{d.rotulo}</dt>
                  <dd className="text-xl font-semibold leading-tight tabular-nums text-stone-900">{d.valor}</dd>
                </div>
                <dd className="text-xs leading-snug text-stone-600">{d.detalle}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>

      {tramos.length > 0 && p.rangoAgua && (
        <TarjetaTablero icon={Target} titulo="Cumplimiento de los objetivos de calidad por punto" descripcion={intervalo(p.rangoAgua.desde, p.rangoAgua.hasta)} detalle={<Presentacion item={{ algoritmo: "Porcentaje de resultados que cumplen el objetivo de calidad del tramo", mide: "Resultados de laboratorio y de campo que cumplen, sobre los evaluados, de menor a mayor.", objetivo: "Mostrar al municipio qué puntos de sus corrientes requieren atención y por cuál parámetro." }} />}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
                <tr><th scope="col" className="py-2 pr-3 font-medium">Punto</th><th scope="col" className="px-3 font-medium">Corriente y uso</th><th scope="col" className="w-48 px-3 font-medium">Cumple</th><th scope="col" className="pl-3 font-medium">Parámetro más alejado de su objetivo</th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {tramos.map((t) => (
                  <tr key={t.id}>
                    <th scope="row" className="py-2 pr-3 text-left font-medium text-stone-900">{t.nombre.includes(t.codigo) ? t.nombre : `${t.codigo} · ${t.nombre}`}</th>
                    <td className="px-3 text-stone-700">{t.corriente}, {t.uso.toLowerCase()}</td>
                    <td className="px-3">
                      <span className="flex items-center gap-2">
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100"><span className="block h-full rounded-full [print-color-adjust:exact]" style={{ width: `${(t.cumplen / t.evaluados) * 100}%`, backgroundColor: claseAgua(t.cumplen / t.evaluados).fondo }} /></span>
                        <span className="w-20 flex-none text-right text-xs tabular-nums text-stone-900">{t.cumplen} de {t.evaluados}</span>
                      </span>
                    </td>
                    <td className="pl-3 text-stone-700">{t.peor ? <>{t.peor.parametro}: <strong className="font-semibold text-stone-900">{numero(t.peor.valor)}</strong> frente a {t.peor.objetivo} {t.peor.unidad}</> : "Ninguno por fuera de su objetivo"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-stone-600">El valor de cada parámetro es el central (mediana) de sus muestras en el periodo.</p>
        </TarjetaTablero>
      )}

      {puntos.length > 0 && (
        <TarjetaTablero icon={ClipboardCheck} titulo="Última medición de cada punto">
          <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3">
            {puntos.map((x) => (
              <li key={x.id} className="flex items-center gap-3 border-b border-stone-100 py-2">
                <span className="flex h-8 w-12 flex-none items-center justify-center rounded text-sm font-semibold [print-color-adjust:exact]" style={{ backgroundColor: x.categoria.fondo, color: x.categoria.texto }}>{x.valor}</span>
                <span className="min-w-0 text-xs text-stone-600"><span className="block truncate text-sm font-medium text-stone-900" title={x.nombre}>{x.nombre.includes(x.codigo) ? x.nombre : `${x.codigo} · ${x.nombre}`}</span>{x.red === "AIRE" ? "ICA del aire" : "ICA7 del agua"}, {fechaTexto(x.fecha)}</span>
              </li>
            ))}
          </ul>
        </TarjetaTablero>
      )}
    </div>
  );
}
