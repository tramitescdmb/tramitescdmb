import type { Metadata } from "next";
import { Barras, Columnas } from "@/components/ambiente/Graficas";
import { cifra, Entrada, mayuscula, Nota, PaginaAmbiente, SinDatos, Tarjeta } from "@/components/ambiente/PaginaAmbiente";
import { frenteANormal } from "@/lib/ambiente";
import { resumenLluvia } from "@/lib/ambiente-datos";
import { mesCorto, nombreMes, soloMes } from "@/lib/red-monitoreo-satelite-calculos";

export const metadata: Metadata = { title: "Clima" };

const contenido = async () => {
  const lluvia = await resumenLluvia();
  if (!lluvia) return <SinDatos />;
  const mayor = Math.max(lluvia.mm, lluvia.normal);
  const barras = [
    { rotulo: `Llovió en ${nombreMes(lluvia.mes)}`, mm: lluvia.mm, color: "#2f8fd0" },
    { rotulo: `Lo normal en ${soloMes(lluvia.mes)}`, mm: lluvia.normal, color: "#a9bccb" },
  ];
  return (
    <>
      <Entrada>La lluvia de {nombreMes(lluvia.mes)} en los 13 municipios de la CDMB, frente a lo que llueve normalmente en ese mes.</Entrada>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_25rem]">
        <Tarjeta className="sm:p-7">
          <p className="text-3xl font-bold tracking-tight text-cdmb-900 sm:text-4xl">{frenteANormal(lluvia.mm, lluvia.normal)}</p>
          <dl className="mt-7 space-y-6">
            {barras.map((b) => (
              <div key={b.rotulo}>
                <dt className="text-base text-stone-600">{b.rotulo}</dt>
                <dd className="mt-1.5 flex items-center gap-3">
                  <span className="h-9 rounded-r-md" style={{ width: `${(b.mm / mayor) * 75}%`, background: b.color }} aria-hidden />
                  <span className="flex-none whitespace-nowrap text-right text-2xl font-semibold tabular-nums text-stone-900">{cifra(b.mm)} mm</span>
                </dd>
              </div>
            ))}
          </dl>
        </Tarjeta>
        <div>
          <Nota>Un milímetro (mm) de lluvia es un litro de agua sobre cada metro cuadrado de terreno.</Nota>
          <Nota>«Lo normal» es el promedio de lluvia de ese mes entre 1991 y 2020.</Nota>
          <Nota>Es una estimación del satélite de la NASA para toda la jurisdicción, ajustada con los promedios del IDEAM, el Instituto de Hidrología, Meteorología y Estudios Ambientales.</Nota>
        </div>
      </div>
      <Tarjeta className="mt-6 sm:p-6">
        <h2 className="text-xl font-bold text-cdmb-900">Los últimos 12 meses</h2>
        <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-stone-600">
          {[
            { nombre: "Lo que llovió (mm)", color: "#2f8fd0" },
            { nombre: "Lo normal (mm)", color: "#a9bccb" },
          ].map((x) => (
            <span key={x.nombre} className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-sm" style={{ background: x.color }} aria-hidden />
              {x.nombre}
            </span>
          ))}
        </p>
        <div className="mt-4">
          <Columnas
            rotulos={lluvia.meses.map((m) => mesCorto(m.mes))}
            series={[
              { nombre: "Lluvia", color: "#2f8fd0", valores: lluvia.meses.map((m) => m.mm) },
              { nombre: "Normal", color: "#a9bccb", valores: lluvia.meses.map((m) => m.normal) },
            ]}
          />
        </div>
      </Tarjeta>
      <Tarjeta className="mt-6 sm:p-6">
        <h2 className="text-xl font-bold text-cdmb-900">{mayuscula(soloMes(lluvia.mes)!)} en cada municipio</h2>
        <p className="mt-1 text-sm text-stone-600">La barra es lo que llovió y la raya, lo normal.</p>
        <div className="mt-4 gap-x-10 sm:columns-2 [&_li]:break-inside-avoid">
          <Barras color="#2f8fd0" unidad="mm" filas={[...lluvia.municipios].sort((a, b) => b.mm - a.mm).map((m) => ({ nombre: m.municipio, valor: m.mm, marca: m.normal, detalle: frenteANormal(m.mm, m.normal) }))} />
        </div>
      </Tarjeta>
    </>
  );
};

export default function ClimaPage() {
  return <PaginaAmbiente modulo="clima" titulo="Lluvia del mes" contenido={contenido} />;
}
