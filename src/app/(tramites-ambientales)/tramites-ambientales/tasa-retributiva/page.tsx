import Link from "next/link";
import { Banknote, Calculator, Droplets, MapPin, Percent, Users, Waves } from "lucide-react";
import { CabeceraTablero, EnlaceTablero, Indicador, TarjetaTablero } from "@/components/tablero";
import { Dona } from "@/components/charts/Dona";
import { BotonImprimir } from "@/components/BotonImprimir";
import { BarrasValor, COLOR_DBO5, COLOR_SST, FormulaVisual, LeyendaParametros, SinAccesoTasa, SinDatosTasa } from "@/components/tasa-retributiva/partes";
import { FiltrosTasa } from "@/components/tasa-retributiva/FiltrosTasa";
import { accesoTasa } from "@/lib/tasa-retributiva-acceso";
import { RUTA_TASA, agrupar, anioElegido, aniosTasa, nombreCorto, nombreLugar, promedioFactor, puntosDelAnio, usuariosTasa } from "@/lib/tasa-retributiva-datos";
import { RANGOS_FACTOR, fijo, numero, pesosCortos, pesosEnteros } from "@/lib/tasa-retributiva";

export const dynamic = "force-dynamic";

export default async function TasaRetributivaPage({ searchParams }: { searchParams: Promise<{ anio?: string; municipio?: string }> }) {
  const acceso = await accesoTasa();
  if (!acceso.ver) return <SinAccesoTasa />;
  const sp = await searchParams;
  const anios = await aniosTasa();
  const anio = anioElegido(anios, sp.anio);
  if (anio === null) return <SinDatosTasa cargar={acceso.cargar} />;

  const todos = await puntosDelAnio(anio);
  const porMunicipio = agrupar(todos, (p) => p.municipio ?? "-", (p) => nombreLugar(p.municipio));
  const municipio = porMunicipio.find((m) => m.clave === sp.municipio)?.clave;
  const puntos = municipio ? todos.filter((p) => (p.municipio ?? "-") === municipio) : todos;
  const zona = municipio ? nombreLugar(municipio) : "la jurisdicción";

  const total = puntos.reduce((s, p) => s + p.valor, 0);
  const usuarios = usuariosTasa(puntos);
  const [mayor, ...demas] = usuarios;
  const siguientes = demas.slice(0, 9);
  const resto = demas.slice(9);
  const fuentes = agrupar(puntos, (p) => nombreLugar(p.fuente), (p) => nombreLugar(p.fuente));
  const valorDbo5 = puntos.reduce((s, p) => s + (p.valorDbo5 ?? 0), 0);
  const valorSst = puntos.reduce((s, p) => s + (p.valorSst ?? 0), 0);
  const cargaDbo5 = puntos.reduce((s, p) => s + (p.cargaDbo5 ?? 0), 0);
  const cargaSst = puntos.reduce((s, p) => s + (p.cargaSst ?? 0), 0);
  const factor = promedioFactor(puntos);
  const sinDetalle = puntos.filter((p) => p.factor === null).length;
  const valorDe = (clave: string) => {
    const propios = puntos.filter((p) => p.usuarioClave === clave);
    const partido = propios.every((p) => p.valorDbo5 !== null);
    return partido ? { dbo5: propios.reduce((s, p) => s + p.valorDbo5!, 0), sst: propios.reduce((s, p) => s + p.valorSst!, 0) } : {};
  };
  const hrefUsuario = (clave: string) => `${RUTA_TASA}/usuarios/${clave}?anio=${anio}`;
  const tramos = [
    ...(mayor ? [{ t: nombreCorto(mayor.etiqueta), v: mayor.valor, c: "rgb(var(--marca-300))" }] : []),
    ...(siguientes.length ? [{ t: `Siguientes ${siguientes.length} usuarios`, v: siguientes.reduce((s, u) => s + u.valor, 0), c: "#bae6fd" }] : []),
    ...(resto.length ? [{ t: `Otros ${resto.length} usuarios`, v: resto.reduce((s, u) => s + u.valor, 0), c: "#d6d3d1" }] : []),
  ];
  const conAuto = puntos.filter((p) => p.autodeclaracion);
  const parametros = [
    { t: "DBO5 (materia orgánica)", c: COLOR_DBO5, v: valorDbo5, kg: cargaDbo5 },
    { t: "SST (sólidos suspendidos)", c: COLOR_SST, v: valorSst, kg: cargaSst },
  ];

  return (
    <div className="space-y-3">
      <CabeceraTablero
        icon={Droplets}
        titulo={`Tasa retributiva ${anio}`}
        descripcion="Lo facturado a quienes vierten aguas residuales, según la carga que vierten."
        acciones={
          <>
            <Link href={`${RUTA_TASA}/liquidador`} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 print:hidden">
              <Calculator className="h-4 w-4" aria-hidden />
              Liquidador
            </Link>
            <BotonImprimir variante="secundario" />
          </>
        }
      />

      <FiltrosTasa
        ruta={RUTA_TASA}
        anio={anio}
        anios={anios.map((a) => a.anio)}
        municipio={municipio ?? ""}
        municipios={porMunicipio.map((m) => ({ valor: m.clave, etiqueta: `${m.etiqueta} (${m.puntos})` })).sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"))}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Indicador icon={Banknote} valor={pesosCortos(total)} etiqueta="Valor facturado" detalle={pesosEnteros(total)} />
        <Indicador icon={Users} tono="cielo" valor={usuarios.length} etiqueta="Usuarios" href={`${RUTA_TASA}/usuarios?anio=${anio}${municipio ? `&municipio=${encodeURIComponent(municipio)}` : ""}`} />
        <Indicador icon={MapPin} tono="cielo" valor={puntos.length} etiqueta="Puntos de vertimiento" />
        <Indicador icon={Waves} valor={`${numero(cargaDbo5 / 1000, 0)} t`} etiqueta="Carga de DBO5" detalle="Toneladas en el año" />
        <Indicador icon={Waves} tono="cielo" valor={`${numero(cargaSst / 1000, 0)} t`} etiqueta="Carga de SST" detalle="Toneladas en el año" />
        <Indicador icon={Percent} tono="neutro" valor={factor === null ? "Sin dato" : fijo(factor)} etiqueta="Factor regional" detalle="Promedio de los puntos" />
      </div>

      <TarjetaTablero titulo="Cálculo del valor" detalle="La cuenta que se hace en cada punto de vertimiento, para la DBO5 y para los SST. El valor del punto es la suma de los dos.">
        <FormulaVisual
          pasos={[
            { titulo: "Carga contaminante", valor: "kg al año", detalle: "Caudal vertido por concentración y tiempo de vertimiento." },
            { titulo: "Factor regional", valor: "1,00 a 5,50", detalle: "Sube si la corriente está más afectada o el agua es difícil de degradar." },
            { titulo: "Tarifa mínima", valor: puntos[0] ? `$${fijo(puntos[0].tarifaDbo5)} y $${fijo(puntos[0].tarifaSst)}` : "$/kg", detalle: "Pesos por kilogramo de DBO5 y de SST." },
            { titulo: "Valor por pagar", valor: "$ al año", detalle: "Lo que se factura al usuario por ese punto." },
          ]}
        />
        <p className="mt-3 text-xs leading-relaxed text-stone-600">
          DBO5: oxígeno que consumen las bacterias para degradar la materia orgánica del agua. SST: partículas sólidas que quedan suspendidas en el agua.
        </p>
      </TarjetaTablero>

      <div className="grid gap-3 lg:grid-cols-12">
        <TarjetaTablero
          className="lg:col-span-7"
          icon={Users}
          titulo="Usuarios con mayor valor facturado"
          detalle={`Reparto del valor de ${zona} entre sus usuarios. El porcentaje es la parte de cada uno en el total.`}
          accion={<EnlaceTablero href={`${RUTA_TASA}/usuarios?anio=${anio}`}>Todos los usuarios</EnlaceTablero>}
        >
          <div className="mb-4">
            <div className="flex h-7 w-full gap-0.5 overflow-hidden rounded-sm">
              {tramos.map((t) => (
                <div key={t.t} title={`${t.t}: ${pesosEnteros(t.v)}`} style={{ width: `${(t.v / total) * 100}%`, backgroundColor: t.c }} />
              ))}
            </div>
            <ul className="mt-2 space-y-1 text-[13px]">
              {tramos.map((t) => (
                <li key={t.t} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 flex-none rounded-sm" style={{ backgroundColor: t.c }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-stone-800" title={t.t}>{t.t}</span>
                  <span className="flex-none font-semibold tabular-nums text-stone-900">{pesosCortos(t.v)}</span>
                  <span className="w-14 flex-none text-right tabular-nums text-stone-600">{numero((t.v / total) * 100, 1)} %</span>
                </li>
              ))}
            </ul>
          </div>
          {mayor && (
            <p className="mb-2 border-t border-stone-100 pt-3 text-xs text-stone-600">
              Mayor valor: <Link href={hrefUsuario(mayor.clave)} className="font-medium text-cdmb-700 hover:underline">{mayor.etiqueta}</Link>, con {mayor.puntos} {mayor.puntos === 1 ? "punto" : "puntos"}.
              {siguientes.length > 0 && " Las barras comparan a los que le siguen."}
            </p>
          )}
          {siguientes.length > 0 && (
            <>
              <LeyendaParametros />
              <div className="mt-2">
                <BarrasValor
                  total={total}
                  vacio=""
                  datos={siguientes.map((u) => ({ clave: u.clave, etiqueta: nombreCorto(u.etiqueta), valor: u.valor, ...valorDe(u.clave), href: hrefUsuario(u.clave) }))}
                />
              </div>
            </>
          )}
        </TarjetaTablero>

        <div className="space-y-3 lg:col-span-5">
          <TarjetaTablero icon={MapPin} titulo="Valor por municipio" detalle="Entre paréntesis, los puntos de vertimiento. Al elegir un municipio, todo el tablero muestra solo ese.">
            <BarrasValor
              total={todos.reduce((s, p) => s + p.valor, 0)}
              vacio="Sin datos"
              datos={porMunicipio.map((m) => ({ clave: m.clave, etiqueta: `${m.etiqueta} (${m.puntos})`, valor: m.valor, href: `${RUTA_TASA}?anio=${anio}&municipio=${encodeURIComponent(m.clave)}` }))}
            />
          </TarjetaTablero>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <TarjetaTablero className="lg:col-span-5" icon={Waves} titulo="Corrientes que reciben la carga" detalle="Las ocho corrientes con mayor valor facturado por los vertimientos que reciben.">
          <BarrasValor total={total} vacio="Sin datos" datos={fuentes.slice(0, 8).map((f) => ({ clave: f.clave, etiqueta: f.etiqueta, detalle: `${f.puntos} ${f.puntos === 1 ? "punto" : "puntos"}, ${numero((f.dbo5 + f.sst) / 1000, 1)} t de carga`, valor: f.valor }))} />
        </TarjetaTablero>

        <TarjetaTablero className="lg:col-span-7" icon={Banknote} titulo="Carga y valor por contaminante" detalle="Cuánto pesa cada contaminante en la carga vertida y en el valor facturado. El kilogramo de DBO5 tiene una tarifa mayor.">
          {[
            { t: "Carga vertida", de: (p: (typeof parametros)[number]) => p.kg, f: (n: number) => `${numero(n / 1000, 0)} t` },
            { t: "Valor facturado", de: (p: (typeof parametros)[number]) => p.v, f: pesosCortos },
          ].map((fila) => {
            const suma = parametros.reduce((s, p) => s + fila.de(p), 0) || 1;
            return (
              <div key={fila.t} className="mb-4">
                <p className="mb-1 text-[13px] font-medium text-stone-800">{fila.t}</p>
                <div className="flex h-7 gap-0.5 overflow-hidden rounded-sm">
                  {parametros.map((p) => (
                    <div key={p.t} title={`${p.t}: ${fila.f(fila.de(p))}`} style={{ width: `${(fila.de(p) / suma) * 100}%`, backgroundColor: p.c }} />
                  ))}
                </div>
                <div className="mt-1 flex justify-between text-xs tabular-nums text-stone-700">
                  {parametros.map((p) => (
                    <span key={p.t}>
                      {p.t.slice(0, 4).trim()} {fila.f(fila.de(p))} ({numero((fila.de(p) / suma) * 100, 0)} %)
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
          <LeyendaParametros />
          <div className="mt-5 grid gap-6 border-t border-stone-100 pt-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[13px] font-medium text-stone-800">Puntos según su factor regional</p>
              <Dona
                unidad="puntos"
                vacio="Sin datos"
                segmentos={RANGOS_FACTOR.map((r, i) => ({ etiqueta: r.etiqueta, valor: puntos.filter((p) => p.factor !== null && p.factor >= r.desde && p.factor < r.hasta).length, color: ["#d5eee3", "rgb(var(--marca-300))", "rgb(var(--marca-400))", "#2f8464"][i]! }))}
              />
            </div>
            <div>
              <p className="mb-2 text-[13px] font-medium text-stone-800">Autodeclaración del vertimiento</p>
              <Dona
                unidad="puntos"
                vacio="Sin datos"
                segmentos={[
                  { etiqueta: "Aceptada", valor: conAuto.filter((p) => p.aceptada).length, color: "rgb(var(--marca-400))" },
                  { etiqueta: "No aceptada", valor: conAuto.filter((p) => !p.aceptada).length, color: "#fbbf24" },
                  { etiqueta: "No presentada", valor: puntos.length - conAuto.length, color: "#d6d3d1" },
                ]}
              />
              <p className="mt-2 text-xs leading-snug text-stone-600">Autodeclaración: informe anual en el que el usuario reporta su caudal y la contaminación que vierte.</p>
            </div>
          </div>
        </TarjetaTablero>
      </div>

      <p className="px-1 text-xs text-stone-600">
        Origen de los datos: informes del sistema con el que se factura la tasa, con la última factura de cada usuario.
        {sinDetalle > 0 && ` En ${sinDetalle} ${sinDetalle === 1 ? "punto" : "puntos"} el valor facturado se corrigió y falta el nuevo detalle de carga: su valor está en el total, su carga no.`}
      </p>
    </div>
  );
}
