import type { Metadata } from "next";
import Link from "next/link";
import { Droplets, ExternalLink, FlaskConical, Scale, Wind } from "lucide-react";
import { PARAMETROS } from "@/lib/red-monitoreo";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { FICHAS_NORMATIVA } from "@/lib/red-monitoreo-fichas";
import { ACTOS_OBJETIVOS, METODOS_SIN_LIMITE, NORMAS_AGUA, NORMAS_AIRE, type Norma } from "@/lib/red-monitoreo-normas";
import { textoObjetivo, UNIDADES, type Objetivo } from "@/lib/red-monitoreo-rios";
import { TarjetaTablero } from "@/components/tablero";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { EncabezadoCumplimiento } from "@/components/red-monitoreo/Cumplimiento";
import { HOJA } from "@/components/red-monitoreo/Marco";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { Icono } from "@/components/red-monitoreo/iconos";

export const metadata: Metadata = { title: "Marco normativo — Red de monitoreo — CDMB" };

/** Vistas que exigen permiso de descarga. */
const RESTRINGIDAS = ["/red-monitoreo/niveles", "/red-monitoreo/informes", "/red-monitoreo/estado"];

/** En pantallas anchas y en el PDF, tres columnas; en el teléfono, una debajo de otra. */
const FILA = "gap-x-6 md:grid md:grid-cols-[1fr_2fr_1.4fr] print:grid print:grid-cols-[1fr_2fr_1.4fr]";

function Normas({ normas, descarga }: { normas: Norma[]; descarga: boolean }) {
  return (
    <div className="divide-y divide-stone-200">
      {normas.map((n) => (
        <section key={n.nombre} className="px-5 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900"><Icono de="Norma" className="h-5 w-5 text-cdmb-600" />{n.nombre}</h3>
            <a href={n.enlace.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-cdmb-700 hover:underline print:hidden">
              {n.enlace.texto}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          </div>
          <p className="text-xs text-stone-600">{n.fecha}</p>
          <p className="mt-1 text-sm text-stone-800">{n.objeto}</p>
          <div className={`mt-3 hidden border-b border-stone-200 pb-2 text-xs font-medium text-stone-500 ${FILA}`}>
            <span>Referencia</span>
            <span>Disposición</span>
            <span>Uso en el SIC</span>
          </div>
          <ul className="divide-y divide-stone-100 text-sm text-stone-800">
            {n.disposiciones.map((d) => (
              <li key={d.cita} className={`space-y-1 py-2.5 md:space-y-0 print:space-y-0 ${FILA}`}>
                <p className="font-medium text-stone-900">{d.cita}</p>
                <p>{d.dispone}</p>
                <p className="text-stone-600 md:text-stone-800 print:text-stone-800">
                  {d.uso.texto}
                  {d.uso.ruta && (descarga || !RESTRINGIDAS.includes(d.uso.ruta)) && (
                    <Link prefetch={false} href={d.uso.ruta} className="block font-medium text-cdmb-700 hover:underline">
                      {d.uso.vista}
                    </Link>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const TRAMOS = Object.values(UNIDADES).map((u) => ({ ...u, tramos: Object.entries(u.tramos).map(([clave, t]) => ({ clave, uso: t.uso, objetivos: t.objetivos as Record<string, Objetivo> })) }));
const CON_OBJETIVO = PARAMETROS.filter((p) => p.red === "MDC" && TRAMOS.some((u) => u.tramos.some((t) => t.objetivos[p.codigo])));

export default async function NormativaPage() {
  const { puede, descarga } = await accesoRedMonitoreo();
  if (!puede) return null;
  return (
    <div className={HOJA}>
      <EncabezadoCumplimiento vista="normativa" episodios={descarga} />
      <div className="flex justify-end print:hidden">
        <BotonImprimir texto="Guardar en PDF" />
      </div>

      <UnoALaVez
        rotulo="Normas por tema"
        resultados={[
          { nombre: "Calidad del aire", contenido: (
      <TarjetaTablero icon={Wind} titulo="Calidad del aire" detalle={FICHAS_NORMATIVA.aire} sinRelleno className="print:break-inside-auto!">
        <Normas normas={NORMAS_AIRE} descarga={descarga} />
      </TarjetaTablero>
          ) },
          { nombre: "Recurso hídrico", icono: "Corrientes hídricas", contenido: (
      <TarjetaTablero icon={Droplets} titulo="Recurso hídrico" detalle={FICHAS_NORMATIVA.agua} sinRelleno>
        <Normas normas={NORMAS_AGUA} descarga={descarga} />
      </TarjetaTablero>
          ) },
          { nombre: "Objetivos de calidad por tramo", icono: "Objetivos de calidad", contenido: (
      <TarjetaTablero icon={Scale} titulo="Objetivos de calidad por tramo" descripcion="Actos administrativos de la CDMB" detalle={FICHAS_NORMATIVA.objetivos} className="print:break-inside-auto!">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-stone-200 text-left text-stone-500">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Tramo
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Uso
                </th>
                {CON_OBJETIVO.map((p) => (
                  <th key={p.codigo} scope="col" className="px-2 py-2 text-center align-bottom font-medium">
                    {p.nombre.replace(/^Demanda .*\((.+)\)$/, "$1")}
                    {p.unidad && <span className="block font-normal whitespace-nowrap">{p.unidad}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            {TRAMOS.map((u) => {
              const acto = ACTOS_OBJETIVOS[u.norma];
              return (
                <tbody key={u.nombre} className="break-inside-avoid divide-y divide-stone-100 border-b border-stone-200">
                  <tr>
                    <th colSpan={2 + CON_OBJETIVO.length} scope="colgroup" className="bg-stone-50 px-2 py-1.5 text-left text-sm font-semibold text-stone-900 [print-color-adjust:exact]">
                      {u.nombre}
                      <span className="block text-xs font-normal text-stone-600">
                        {u.norma}, {acto.cita}. {acto.objeto}. Expedido el {acto.fecha}.
                      </span>
                    </th>
                  </tr>
                  {u.tramos.map((t) => (
                    <tr key={t.clave}>
                      <th scope="row" className="py-1.5 pr-3 pl-2 text-left font-medium whitespace-nowrap text-stone-800">
                        {t.clave}
                      </th>
                      <td className="py-1.5 pr-3 text-stone-700">{t.uso}</td>
                      {CON_OBJETIVO.map((p) => (
                        <td key={p.codigo} className="px-2 py-1.5 text-center whitespace-nowrap tabular-nums text-stone-800">
                          {t.objetivos[p.codigo] && textoObjetivo(t.objetivos[p.codigo])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              );
            })}
          </table>
        </div>
      </TarjetaTablero>
          ) },
          { nombre: "Índices técnicos del agua", icono: "Resultado", contenido: (
      <TarjetaTablero icon={FlaskConical} titulo="Índices técnicos del agua sin límite de cumplimiento" detalle={FICHAS_NORMATIVA.metodos}>
        <ul className="grid gap-x-8 gap-y-3 text-sm md:grid-cols-3 print:grid-cols-3">
          {METODOS_SIN_LIMITE.map((m) => (
            <li key={m.nombre}>
              <p className="font-semibold text-stone-900">{m.nombre}</p>
              <p className="text-xs text-stone-600">{m.fuente}</p>
              <p className="mt-1 text-stone-800">{m.alcance}</p>
            </li>
          ))}
        </ul>
      </TarjetaTablero>
          ) },
        ]}
      />
    </div>
  );
}
