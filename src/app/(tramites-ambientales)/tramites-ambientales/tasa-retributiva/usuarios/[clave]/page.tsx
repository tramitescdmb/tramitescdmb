import Link from "next/link";
import { notFound } from "next/navigation";
import { Banknote, Building2, MapPin, Percent, Waves } from "lucide-react";
import { CabeceraTablero, Chip, Indicador, TarjetaTablero } from "@/components/tablero";
import { BotonImprimir } from "@/components/BotonImprimir";
import { BarrasValor, LeyendaParametros, SinAccesoTasa } from "@/components/tasa-retributiva/partes";
import { accesoTasa } from "@/lib/tasa-retributiva-acceso";
import { RUTA_TASA, aniosTasa, etiquetaPunto, nombreLugar, promedioFactor, puntosDelUsuario } from "@/lib/tasa-retributiva-datos";
import { fijo, numero, pesos, pesosCortos, pesosEnteros } from "@/lib/tasa-retributiva";

export const dynamic = "force-dynamic";

export default async function UsuarioTasaPage({ params, searchParams }: { params: Promise<{ clave: string }>; searchParams: Promise<{ anio?: string }> }) {
  if (!(await accesoTasa()).ver) return <SinAccesoTasa />;
  const [{ clave }, sp, anios] = await Promise.all([params, searchParams, aniosTasa()]);
  const anio = Number(sp.anio) || anios[0]?.anio;
  const puntos = anio ? await puntosDelUsuario(anio, clave) : [];
  if (!puntos.length) notFound();

  const u = puntos[0]!;
  const total = puntos.reduce((s, p) => s + p.valor, 0);
  const sinDetalle = puntos.some((p) => p.factor === null);
  const suma = (de: (p: (typeof puntos)[number]) => number | null) => puntos.reduce((s, p) => s + (de(p) ?? 0), 0);
  const factor = promedioFactor(puntos);

  return (
    <div className="space-y-3">
      <CabeceraTablero
        icon={Building2}
        antetitulo={`Tasa retributiva ${anio}`}
        titulo={u.usuario}
        descripcion={`NIT o cédula ${u.nit}${u.tipoUsuario ? `. ${u.tipoUsuario}` : ""}`}
        acciones={<BotonImprimir variante="secundario" />}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Indicador icon={Banknote} valor={pesosCortos(total)} etiqueta="Valor facturado" detalle={pesos(total)} />
        <Indicador icon={MapPin} tono="cielo" valor={puntos.length} etiqueta={puntos.length === 1 ? "Punto de vertimiento" : "Puntos de vertimiento"} />
        <Indicador icon={Waves} valor={sinDetalle ? "Por cargar" : `${numero(suma((p) => p.cargaDbo5), 0)} kg`} etiqueta="DBO5 en el año" />
        <Indicador icon={Waves} tono="cielo" valor={sinDetalle ? "Por cargar" : `${numero(suma((p) => p.cargaSst), 0)} kg`} etiqueta="SST en el año" />
        <Indicador icon={Percent} tono="neutro" valor={factor === null ? "Por cargar" : fijo(factor)} etiqueta="Factor regional" detalle={puntos.length > 1 ? "Promedio de sus puntos" : undefined} />
      </div>

      {puntos.length > 1 && (
        <TarjetaTablero icon={Banknote} titulo="Valor de cada punto" detalle="Compara los puntos del usuario. El color muestra qué parte del valor se debe a cada contaminante.">
          <LeyendaParametros />
          <div className="mt-2">
            <BarrasValor
              total={total}
              vacio=""
              datos={puntos.map((p) => ({ clave: p.id, etiqueta: etiquetaPunto(p), detalle: `${nombreLugar(p.fuente)}, ${nombreLugar(p.municipio)}`, valor: p.valor, dbo5: p.valorDbo5 ?? undefined, sst: p.valorSst ?? undefined, href: `${RUTA_TASA}/puntos/${p.id}` }))}
            />
          </div>
        </TarjetaTablero>
      )}

      <TarjetaTablero icon={MapPin} titulo="Puntos de vertimiento" detalle="Cada fila es un punto con su factura. Ábralo para ver el cálculo paso a paso." sinRelleno>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] text-sm">
            <thead>
              <tr className="border-y border-stone-200 bg-stone-50 text-left text-xs font-medium text-stone-600">
                <th className="px-5 py-2.5">Punto</th>
                <th className="px-2 py-2.5">Corriente y municipio</th>
                <th className="px-2 py-2.5 text-right">Caudal (L/s)</th>
                <th className="px-2 py-2.5 text-right">DBO5 (kg)</th>
                <th className="px-2 py-2.5 text-right">SST (kg)</th>
                <th className="px-2 py-2.5 text-right">Factor</th>
                <th className="px-2 py-2.5 text-right">Valor</th>
                <th className="px-2 py-2.5">Factura</th>
              </tr>
            </thead>
            <tbody>
              {puntos.map((p) => (
                <tr key={p.id} className="border-b border-stone-100 hover:bg-stone-50">
                  <td className="max-w-[17rem] px-5 py-2.5">
                    <Link href={`${RUTA_TASA}/puntos/${p.id}`} className="font-medium text-cdmb-700 hover:underline">{etiquetaPunto(p)}</Link>
                    <span className="block text-xs text-stone-500">{p.establecimiento}</span>
                  </td>
                  <td className="px-2 py-2.5 text-stone-700">{nombreLugar(p.fuente)}<span className="block text-xs text-stone-500">{nombreLugar(p.municipio)}</span></td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{numero(p.caudal, 3)}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{p.cargaDbo5 === null ? "Por cargar" : numero(p.cargaDbo5, 0)}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{p.cargaSst === null ? "Por cargar" : numero(p.cargaSst, 0)}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{p.factor === null ? "Por cargar" : fijo(p.factor)}</td>
                  <td className="px-2 py-2.5 text-right font-semibold tabular-nums text-stone-900">{pesosEnteros(p.valor)}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-stone-700">{p.factura}{p.valorInicial !== null && <span className="block"><Chip tono="ambar">Corregida</Chip></span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TarjetaTablero>
    </div>
  );
}
