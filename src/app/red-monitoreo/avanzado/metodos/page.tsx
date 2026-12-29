import type { Metadata } from "next";
import Link from "next/link";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { METODOS } from "@/lib/red-monitoreo-metodos";
import { FichaMetodo } from "@/components/red-monitoreo/FichaMetodo";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";

export const metadata: Metadata = { title: "Fuentes y métodos — Red de monitoreo — CDMB" };

export default async function MetodosPage() {
  if (!(await accesoRedMonitoreo()).mineria) return null;
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <TituloVista titulo="Fuentes y métodos" muestra="Origen de la información de los hallazgos, los incendios, el pronóstico, el simulador y los datos satelitales, con su cálculo, margen de error y limitaciones." />
        <BotonImprimir texto="Guardar en PDF" />
      </div>
      <UnoALaVez
        rotulo="Análisis y sus fuentes"
        resultados={[
          { nombre: "Resumen de fuentes", icono: "Alcance de los datos", contenido: (
      <div className="overflow-x-auto rounded-md border border-stone-200 bg-white">
        <table className="w-full min-w-[42rem] text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-left text-xs text-stone-600">
            <tr>
              {["Función", "Objeto", "Fuentes"].map((t) => (
                <th key={t} scope="col" className="px-4 py-2 font-medium">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 align-top text-stone-700">
            {METODOS.map((m) => (
              <tr key={m.clave}>
                <th scope="row" className="px-4 py-2 text-left font-medium">
                  <Link prefetch={false} href={m.ruta} className="text-cdmb-700 hover:underline">
                    {m.nombre}
                  </Link>
                </th>
                <td className="px-4 py-2">{m.objeto}</td>
                <td className="px-4 py-2">{m.fuentes.map((f) => f.nombre).join("; ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
          ) },
          ...METODOS.map((m) => ({ nombre: m.nombre, contenido: <FichaMetodo metodo={m} /> })),
        ]}
      />
    </>
  );
}
