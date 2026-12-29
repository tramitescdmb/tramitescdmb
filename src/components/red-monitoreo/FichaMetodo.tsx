import type { ReactNode } from "react";
import Link from "next/link";
import { BookOpenCheck } from "lucide-react";
import type { Metodo } from "@/lib/red-monitoreo-metodos";
import { TarjetaTablero } from "@/components/tablero";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { Formula } from "@/components/red-monitoreo/Formula";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";
import { Enlace, FranjaFuente } from "@/components/red-monitoreo/Satelite";
import { Icono } from "@/components/red-monitoreo/iconos";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { TABLAS_METODO } from "@/lib/red-monitoreo-origen";
import { TablasBase } from "@/components/red-monitoreo/OrigenDatos";

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="break-inside-avoid">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
        <Icono de={titulo} className="h-4 w-4 text-cdmb-600" />
        {titulo}
      </h3>
      <div className="mt-1.5 text-sm leading-relaxed text-stone-700">{children}</div>
    </div>
  );
}

const Lista = ({ textos }: { textos: string[] }) => (
  <ul className="list-disc space-y-1 pl-5">
    {textos.map((t) => (
      <li key={t}>{t}</li>
    ))}
  </ul>
);

/** Las funciones que usan los puntos de incendio dicen arriba de dónde salen. */
const FuenteSatelital = () => (
  <FranjaFuente titulo={<>Datos satelitales: <Enlace href="https://firms.modaps.eosdis.nasa.gov/map/">NASA FIRMS</Enlace></>} detalle="Satélite NOAA-20 · sensor VIIRS de 375 m" />
);

/** Abre la pantalla con el nombre de la función y su objeto, en una frase. Lo demás va al final, para que el resultado se vea primero. */
export const PresentacionMetodo = ({ metodo: m }: { metodo: Metodo }) => (
  <>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 basis-72">
        <TituloVista titulo={m.nombre} muestra={m.objeto} />
      </div>
      <BotonImprimir />
    </div>
    {(m.clave === "incendios" || m.clave === "pronostico") && <FuenteSatelital />}
  </>
);

/** Al final de cada análisis, plegada. */
export const FichaPlegada = ({ metodo, enlace = true, children }: { metodo: Metodo; enlace?: boolean; children?: ReactNode }) => (
  <Plegado opcional id={metodo.clave} titulo="Sustento técnico: datos, método de cálculo, margen de error y limitaciones">
    <Ficha metodo={metodo} />
    {children && <div className="mt-5">{children}</div>}
    {enlace && (
      <Link prefetch={false} href="/red-monitoreo/avanzado/metodos" className="mt-4 inline-block text-sm font-medium text-cdmb-700 hover:underline print:hidden">
        Ver las fuentes y métodos de todos los análisis
      </Link>
    )}
  </Plegado>
);

/** La misma ficha, abierta, en «Fuentes y métodos». */
export const FichaMetodo = ({ metodo }: { metodo: Metodo }) => (
  <TarjetaTablero id={metodo.clave} icon={BookOpenCheck} titulo={metodo.nombre} className="print:break-inside-auto!">
    <Ficha metodo={metodo} />
  </TarjetaTablero>
);

async function Ficha({ metodo: m }: { metodo: Metodo }) {
  const tablas = TABLAS_METODO[m.clave];
  const { verTablas } = await accesoRedMonitoreo();
  return (
      <div className="space-y-5">
        {m.algoritmo && <Presentacion item={{ algoritmo: m.algoritmo }} />}
        <div className="overflow-x-auto rounded-md border border-stone-200">
          <table className="w-full min-w-[42rem] text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-left text-xs text-stone-600">
              <tr>
                {["Fuente", "Información consultada", "Actualización"].map((t) => (
                  <th key={t} scope="col" className="px-3 py-2 font-medium">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 align-top text-stone-700">
              {m.fuentes.map((f) => (
                <tr key={f.nombre}>
                  <th scope="row" className="w-1/3 px-3 py-2 text-left font-medium text-stone-900">
                    {f.enlace ? (
                      <a href={f.enlace} target="_blank" rel="noreferrer" className="text-cdmb-700 hover:underline">
                        {f.nombre}
                      </a>
                    ) : (
                      f.nombre
                    )}
                    <span className="block text-xs font-normal text-stone-600">{f.entidad}</span>
                    {f.condiciones && <span className="block text-xs font-normal text-stone-600">{f.condiciones}</span>}
                  </th>
                  <td className="px-3 py-2">{f.lee}</td>
                  <td className="px-3 py-2">{f.actualiza}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {tablas && verTablas && <TablasBase tablas={tablas} />}
        <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
          <Bloque titulo="Método de cálculo">
            <Lista textos={m.calculo} />
            {m.formulas?.map((f) => (
              <div key={f.latex} className="mt-2">
                <div className="rounded-md bg-stone-50 px-3 [print-color-adjust:exact]">
                  <Formula latex={f.latex} />
                </div>
                <p className="mt-1 text-xs text-stone-600">{f.explica}</p>
              </div>
            ))}
          </Bloque>
          <div className="space-y-5">
            <Bloque titulo="Lectura de la gráfica">{m.grafica}</Bloque>
            <Bloque titulo="Margen de error">
              <Lista textos={m.error} />
            </Bloque>
            <Bloque titulo="Limitaciones">
              <Lista textos={m.limitaciones} />
            </Bloque>
          </div>
        </div>
      </div>
  );
}
