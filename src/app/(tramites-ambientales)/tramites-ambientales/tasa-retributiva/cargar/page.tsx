import { FileSpreadsheet, History } from "lucide-react";
import { CabeceraTablero, TarjetaTablero } from "@/components/tablero";
import { SinAccesoTasa } from "@/components/tasa-retributiva/partes";
import { CargarInformes } from "@/components/tasa-retributiva/CargarInformes";
import { accesoTasa } from "@/lib/tasa-retributiva-acceso";
import { aniosTasa } from "@/lib/tasa-retributiva-datos";
import { formatearFechaHora } from "@/lib/fecha";
import { pesos } from "@/lib/tasa-retributiva";

export const dynamic = "force-dynamic";

export default async function CargarTasaPage() {
  if (!(await accesoTasa()).cargar) return <SinAccesoTasa />;
  const anios = await aniosTasa();
  return (
    <div className="space-y-3">
      <CabeceraTablero icon={FileSpreadsheet} titulo="Cargar informes de tasa retributiva" descripcion="Trae al SIC lo facturado en un año, para consultarlo por usuario y por punto." />
      <div className="grid items-start gap-3 lg:grid-cols-12">
        <TarjetaTablero className="lg:col-span-7" titulo="Archivos del año" detalle="Son los informes que exporta el sistema con el que se factura. Se seleccionan todos a la vez y se pueden dejar con el nombre que traen.">
          <ul className="mb-4 space-y-2 text-sm text-stone-700">
            <li><span className="font-medium text-stone-900">LSA_TRV_006, liquidaciones generadas.</span> Un archivo con el caudal, la carga y el valor de cada punto.</li>
            <li><span className="font-medium text-stone-900">LSA_TRV_007, reporte.</span> Un archivo con el municipio, la corriente y el factor regional.</li>
            <li><span className="font-medium text-stone-900">LSA_LQ_005, relación de liquidaciones y facturas.</span> Uno por cada lote facturado, incluidas las correcciones.</li>
          </ul>
          <CargarInformes anioInicial={new Date().getFullYear() - 1} aniosCargados={anios.map((a) => a.anio)} />
        </TarjetaTablero>
        <TarjetaTablero className="lg:col-span-5" icon={History} titulo="Años cargados" detalle="Lo que hoy se consulta en el tablero." sinRelleno>
          {anios.length === 0 ? (
            <p className="px-5 pb-6 text-sm text-stone-500">Ninguno todavía.</p>
          ) : (
            <ul className="divide-y divide-stone-100 border-t border-stone-100">
              {anios.map((a) => (
                <li key={a.anio} className="px-5 py-3 text-sm">
                  <span className="flex justify-between gap-3 font-semibold text-stone-900">{a.anio}<span className="tabular-nums">{pesos(a.valor)}</span></span>
                  <span className="text-xs text-stone-600">{a.puntos} puntos{a.cargadoEn && `, cargados el ${formatearFechaHora(a.cargadoEn)}`}</span>
                </li>
              ))}
            </ul>
          )}
        </TarjetaTablero>
      </div>
    </div>
  );
}
