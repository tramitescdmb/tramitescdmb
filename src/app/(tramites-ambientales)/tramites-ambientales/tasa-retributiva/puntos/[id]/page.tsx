import Link from "next/link";
import { notFound } from "next/navigation";
import { Banknote, Calculator, FileText, MapPin, Percent, Waves } from "lucide-react";
import { CabeceraTablero, TarjetaTablero } from "@/components/tablero";
import { BotonImprimir } from "@/components/BotonImprimir";
import { COLOR_DBO5, COLOR_SST, SinAccesoTasa, TablaFactor, componentesFactor, FormulaVisual } from "@/components/tasa-retributiva/partes";
import { accesoTasa } from "@/lib/tasa-retributiva-acceso";
import { RUTA_TASA, etiquetaPunto, nombreLugar, puntoTasa } from "@/lib/tasa-retributiva-datos";
import { CATEGORIAS_MUNICIPIO, RANGOS_NBI, cargaDiaria, coeficienteAvance, fijo, numero, pesos, redondear } from "@/lib/tasa-retributiva";

export const dynamic = "force-dynamic";

export default async function PuntoTasaPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await accesoTasa()).ver) return <SinAccesoTasa />;
  const p = await puntoTasa((await params).id);
  if (!p) notFound();
  const completo = p.factor !== null && p.cargaDbo5 !== null && p.cargaSst !== null && p.valorDbo5 !== null && p.valorSst !== null;
  const porHabitantes = p.metodo === "FACTOR";
  const dias = p.meses * p.dias;
  const parametros = [
    { nombre: "DBO5", color: COLOR_DBO5, concentracion: p.dbo5, carga: p.cargaDbo5, tarifa: p.tarifaDbo5, valor: p.valorDbo5 },
    { nombre: "SST", color: COLOR_SST, concentracion: p.sst, carga: p.cargaSst, tarifa: p.tarifaSst, valor: p.valorSst },
  ];
  const maxCarga = Math.max(p.cargaDbo5 ?? 0, p.cargaSst ?? 0, 1);
  const avances = { cci: p.avanceCci, cev: p.avanceCev, cds: p.avanceCds, ccs: p.avanceCcs };
  const categoria = CATEGORIAS_MUNICIPIO.find((c) => c.coeficiente === p.ccm);
  const datos: [string, string][] = [
    ["Establecimiento", p.establecimiento],
    ["Corriente que recibe", nombreLugar(p.fuente)],
    ["Municipio", nombreLugar(p.municipio)],
    ["Punto de monitoreo", p.puntoMonitoreo ?? "Sin dato"],
    ["Autodeclaración", p.autodeclaracion ? (p.aceptada ? "Presentada y aceptada" : "Presentada, no aceptada") : "No presentada"],
    ["Liquidación", p.liquidacionFinal],
    ["Factura", p.factura],
  ];

  return (
    <div className="space-y-3">
      <CabeceraTablero
        icon={MapPin}
        antetitulo={<Link href={`${RUTA_TASA}/usuarios/${p.usuarioClave}?anio=${p.anio}`} className="text-cdmb-700 hover:underline">{p.usuario}</Link>}
        titulo={etiquetaPunto(p)}
        descripcion={`Cálculo de la tasa retributiva de ${p.anio}, paso a paso.`}
        acciones={
          <>
            {completo && (
              <Link href={`${RUTA_TASA}/liquidador?punto=${p.id}`} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 print:hidden">
                <Calculator className="h-4 w-4" aria-hidden />
                Abrir en el liquidador
              </Link>
            )}
            <BotonImprimir variante="secundario" />
          </>
        }
      />

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="flex flex-col justify-center rounded-md border border-cdmb-300 bg-cdmb-100 px-5 py-4 lg:col-span-4">
          <p className="text-sm text-stone-700">Valor facturado</p>
          <p className="break-words text-2xl font-semibold tabular-nums text-stone-900">{pesos(p.valor)}</p>
          <p className="mt-1 text-sm text-stone-700">Factura {p.factura}</p>
          {p.valorInicial !== null && <p className="mt-2 text-xs text-stone-700">Factura corregida. El valor inicial fue {pesos(p.valorInicial)}.</p>}
        </div>
        <TarjetaTablero className="lg:col-span-8" icon={FileText} titulo="Datos del punto">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 md:grid-cols-4">
            {datos.map(([t, d]) => (
              <div key={t}>
                <dt className="text-xs text-stone-500">{t}</dt>
                <dd className="text-sm font-medium text-stone-900">{d}</dd>
              </div>
            ))}
          </dl>
        </TarjetaTablero>
      </div>

      {!completo ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-stone-800">
          Este valor se corrigió con una factura posterior y los informes cargados no traen la nueva carga ni el nuevo factor. El cálculo aparecerá al cargar un informe de liquidaciones actualizado.
        </div>
      ) : (
        <>
          <TarjetaTablero icon={Waves} titulo="1. Carga contaminante" detalle={porHabitantes ? "Kilogramos que se vierten en el año. En este punto se estimaron por el número de habitantes, porque no hay medición del vertimiento." : "Kilogramos que se vierten en el año: el caudal por la concentración de cada contaminante y por el tiempo de vertimiento."}>
            <div className="space-y-4">
              {parametros.map((x) => (
                <div key={x.nombre}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                    <span className="text-stone-700">
                      <span className="mr-2 font-semibold text-stone-900">{x.nombre}</span>
                      {porHabitantes
                        ? `${numero(p.habitantes, 0)} habitantes × ${numero(p.factorHabitante)} g al día × ${numero(dias, 1)} días`
                        : `${numero(p.caudal, 3)} L/s × ${numero(x.concentracion)} mg/L × 0,0036 × ${numero(p.horas)} h × ${numero(dias, 1)} días`}
                    </span>
                    <span className="text-base font-semibold tabular-nums text-stone-900">{fijo(x.carga!)} kg</span>
                  </div>
                  <div className="mt-1 h-3 rounded-sm bg-stone-100">
                    <div className="h-full rounded-sm" style={{ width: `${(x.carga! / maxCarga) * 100}%`, backgroundColor: x.color }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-stone-600">
              {porHabitantes
                ? "Cada habitante aporta en promedio esa cantidad de contaminante al día. La carga se divide entre 1.000 para pasar de gramos a kilogramos."
                : `En un día son ${numero(redondear(cargaDiaria(p.caudal, p.dbo5, p.horas)))} kg de DBO5 y ${numero(redondear(cargaDiaria(p.caudal, p.sst, p.horas)))} kg de SST. El 0,0036 convierte litros por segundo y miligramos por litro en kilogramos por hora.`}
            </p>
          </TarjetaTablero>

          <TarjetaTablero icon={Percent} titulo="2. Factor regional" detalle="Multiplica la tarifa según el estado de la corriente, el tipo de vertimiento y el municipio. A los prestadores de alcantarillado se les resta el avance de sus obras.">
            <TablaFactor
              factor={p.factor!}
              suma={(p.va ?? 0) + (p.vs ?? 0) - (p.ve ?? 0)}
              componentes={componentesFactor({
                ica: p.ica ?? 0,
                caudalVertido: p.caudalVertido ?? 0,
                caudalRio: p.caudalRio ?? 0,
                dbo5Relacion: p.dbo5Relacion ?? 0,
                dqo: p.dqo ?? 0,
                cica: p.cica ?? 0,
                cr: p.cr ?? 0,
                cb: p.cb ?? 0,
                ccm: p.ccm ?? 0,
                cnbi: p.cnbi ?? 0,
                prestador: (p.ve ?? 0) > 0,
                avances,
                coefAvances: { cci: coeficienteAvance(avances.cci), cev: coeficienteAvance(avances.cev), cds: coeficienteAvance(avances.cds), ccs: coeficienteAvance(avances.ccs) },
                categoria: categoria ? `Categoría ${categoria.etiqueta.toLowerCase()}` : "Sin categoría asignada",
                nbi: RANGOS_NBI.find((c) => c.coeficiente === p.cnbi)?.etiqueta ?? "Sin dato",
              })}
            />
          </TarjetaTablero>

          <TarjetaTablero icon={Banknote} titulo="3. Valor" detalle="La carga por el factor regional y por la tarifa mínima de cada contaminante.">
            <div className="space-y-3">
              {parametros.map((x) => (
                <FormulaVisual
                  key={x.nombre}
                  pasos={[
                    { titulo: `Carga de ${x.nombre}`, valor: `${fijo(x.carga!)} kg`, detalle: "Paso 1" },
                    { titulo: "Factor regional", valor: fijo(p.factor!), detalle: "Paso 2" },
                    { titulo: "Tarifa mínima", valor: `$${fijo(x.tarifa)}`, detalle: "Por kilogramo" },
                    { titulo: `Valor por ${x.nombre}`, valor: pesos(x.valor!), detalle: `${p.valor > 0 ? numero((x.valor! / p.valor) * 100, 1) : 0} % del total` },
                  ]}
                />
              ))}
            </div>
            <p className="mt-4 flex flex-wrap items-baseline justify-end gap-3 border-t border-stone-200 pt-3 text-sm text-stone-700">
              Total del punto <span className="text-xl font-semibold tabular-nums text-stone-900">{pesos(p.valor)}</span>
            </p>
          </TarjetaTablero>
        </>
      )}
    </div>
  );
}
