"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { TarjetaTablero } from "@/components/tablero";
import { COLOR_DBO5, COLOR_SST, TablaFactor, componentesFactor } from "@/components/tasa-retributiva/partes";
import { CATEGORIAS_MUNICIPIO, RANGOS_NBI, coeficienteAvance, fijo, liquidar, numero, pesos, type EntradaLiquidacion } from "@/lib/tasa-retributiva";

const RUTA = "/tramites-ambientales/tasa-retributiva/liquidador";
const CAMPO = "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-cdmb-400 focus:outline-none focus:ring-2 focus:ring-cdmb-200";

export type UsuarioOpcion = { clave: string; nombre: string; puntos: { id: string; etiqueta: string }[] };

type Numericos = Exclude<keyof EntradaLiquidacion, "metodo" | "prestador" | "avances">;

/** Acepta coma o punto decimal. Vacío o inválido cuenta como 0, y el campo se marca. */
function leer(v: string): number | null {
  const n = Number(v.trim().replace(",", "."));
  return v.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null;
}
const escribir = (n: number) => String(n).replace(".", ",");

function Numero({ etiqueta, unidad, ayuda, valor, onChange, max }: { etiqueta: string; unidad?: string; ayuda?: string; valor: string; onChange: (v: string) => void; max?: number }) {
  const n = leer(valor);
  const mal = n === null || (max !== undefined && n > max);
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium text-stone-800">{etiqueta}</span>
      <span className="relative block">
        <input
          inputMode="decimal"
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={mal}
          className={`${CAMPO} ${unidad ? "pr-16" : ""} tabular-nums ${mal ? "border-red-400" : ""}`}
        />
        {unidad && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-stone-500">{unidad}</span>}
      </span>
      {mal ? (
        <span className="mt-0.5 block text-xs text-red-700">{max !== undefined ? `Escriba un número entre 0 y ${max}.` : "Escriba un número."}</span>
      ) : (
        ayuda && <span className="mt-0.5 block text-xs leading-snug text-stone-500">{ayuda}</span>
      )}
    </label>
  );
}

function Bloque({ titulo, detalle, children }: { titulo: string; detalle: string; children: ReactNode }) {
  return (
    <TarjetaTablero titulo={titulo} detalle={detalle}>
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">{children}</div>
    </TarjetaTablero>
  );
}

const NUMERICOS: Numericos[] = [
  "meses", "dias", "horas", "caudal", "dbo5", "sst", "habitantes", "factorHabitante", "ica", "caudalVertido", "caudalRio", "dbo5Relacion", "dqo", "ccm", "cnbi", "tarifaDbo5", "tarifaSst",
];
const AVANCES = [
  { k: "cci", t: "Interceptores y emisarios" },
  { k: "cev", t: "Puntos de vertimiento eliminados" },
  { k: "cds", t: "Estudios y diseños de tratamiento" },
  { k: "ccs", t: "Construcción del tratamiento" },
] as const;

export function Liquidador({
  usuarios,
  usuarioInicial,
  puntoInicial,
  entrada,
  facturado,
}: {
  usuarios: UsuarioOpcion[];
  usuarioInicial: string;
  puntoInicial: string;
  entrada: EntradaLiquidacion;
  /** Valor facturado del punto elegido; null si se empieza sin punto. */
  facturado: number | null;
}) {
  const router = useRouter();
  const inicial = () => Object.fromEntries(NUMERICOS.map((k) => [k, escribir(entrada[k])])) as Record<Numericos, string>;
  const avancesIniciales = () => Object.fromEntries(AVANCES.map(({ k }) => [k, escribir(entrada.avances[k])])) as Record<"cci" | "cev" | "cds" | "ccs", string>;
  const [usuario, setUsuario] = useState(usuarioInicial);
  const [t, setT] = useState(inicial);
  const [av, setAv] = useState(avancesIniciales);
  const [metodo, setMetodo] = useState(entrada.metodo);
  const [prestador, setPrestador] = useState(entrada.prestador);
  // Al empezar sin punto, el caudal y la DBO5 se repiten en el factor regional hasta que se escriban aparte.
  const poner = (k: Numericos) => (v: string) =>
    setT((a) => ({
      ...a,
      [k]: v,
      ...(k === "caudal" && a.caudalVertido === a.caudal ? { caudalVertido: v } : {}),
      ...(k === "dbo5" && a.dbo5Relacion === a.dbo5 ? { dbo5Relacion: v } : {}),
    }));

  const datos = useMemo<EntradaLiquidacion>(
    () => ({
      ...(Object.fromEntries(NUMERICOS.map((k) => [k, leer(t[k]) ?? 0])) as Record<Numericos, number>),
      metodo,
      prestador,
      avances: { cci: leer(av.cci) ?? 0, cev: leer(av.cev) ?? 0, cds: leer(av.cds) ?? 0, ccs: leer(av.ccs) ?? 0 },
    }),
    [t, av, metodo, prestador],
  );
  const r = useMemo(() => liquidar(datos), [datos]);
  const faltan = datos.caudalRio <= 0 || datos.dqo <= 0 || (metodo === "FACTOR" ? datos.habitantes <= 0 : datos.caudal <= 0);
  const diferencia = facturado === null ? null : Math.round((r.valor - facturado) * 100) / 100;
  const puntos = usuarios.find((u) => u.clave === usuario)?.puntos ?? [];

  function restablecer() {
    setT(inicial());
    setAv(avancesIniciales());
    setMetodo(entrada.metodo);
    setPrestador(entrada.prestador);
  }
  const irA = (id: string) => router.push(id ? `${RUTA}?punto=${id}` : RUTA);

  return (
    <div className="grid items-start gap-3 lg:grid-cols-12">
      <div className="space-y-3 lg:col-span-7">
        <Bloque titulo="Punto de partida" detalle="Elija un usuario y uno de sus puntos para traer sus datos, o escriba los suyos desde cero.">
          <label>
            <span className="mb-1 block text-[13px] font-medium text-stone-800">Usuario</span>
            <select
              value={usuario}
              onChange={(e) => {
                setUsuario(e.target.value);
                const u = usuarios.find((x) => x.clave === e.target.value);
                if (!u) irA("");
                else if (u.puntos.length === 1) irA(u.puntos[0]!.id);
              }}
              className={CAMPO}
            >
              <option value="">Datos propios, sin usuario</option>
              {usuarios.map((u) => (
                <option key={u.clave} value={u.clave}>{u.nombre}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-[13px] font-medium text-stone-800">Punto de vertimiento</span>
            <select value={usuario === usuarioInicial ? puntoInicial : ""} disabled={!usuario} onChange={(e) => e.target.value && irA(e.target.value)} className={`${CAMPO} disabled:bg-stone-100`}>
              <option value="">{usuario ? "Elija un punto" : "Primero elija el usuario"}</option>
              {puntos.map((p) => (
                <option key={p.id} value={p.id}>{p.etiqueta}</option>
              ))}
            </select>
          </label>
        </Bloque>

        <Bloque titulo="1. Carga contaminante" detalle="Con cuánta agua y con cuánta contaminación se vierte, y durante cuánto tiempo.">
          <fieldset className="sm:col-span-2">
            <legend className="mb-1 text-[13px] font-medium text-stone-800">Forma de calcular la carga</legend>
            <div className="flex flex-wrap gap-2">
              {[
                { v: "CARACTERIZACION" as const, t: "Con medición del vertimiento" },
                { v: "FACTOR" as const, t: "Por número de habitantes" },
              ].map((o) => (
                <label key={o.v} className={`cursor-pointer rounded-md border px-3 py-2 text-sm ${metodo === o.v ? "border-cdmb-400 bg-cdmb-100 font-medium text-cdmb-950" : "border-stone-300 bg-white text-stone-700"}`}>
                  <input type="radio" name="metodo" className="sr-only" checked={metodo === o.v} onChange={() => setMetodo(o.v)} />
                  {o.t}
                </label>
              ))}
            </div>
          </fieldset>
          {metodo === "FACTOR" ? (
            <>
              <Numero etiqueta="Habitantes" valor={t.habitantes} onChange={poner("habitantes")} />
              <Numero etiqueta="Aporte por habitante" unidad="g/día" valor={t.factorHabitante} onChange={poner("factorHabitante")} ayuda="Contaminante que aporta una persona al día." />
            </>
          ) : (
            <>
              <Numero etiqueta="Caudal vertido" unidad="L/s" valor={t.caudal} onChange={poner("caudal")} ayuda="Litros de agua residual por segundo." />
              <Numero etiqueta="Horas de vertimiento" unidad="h/día" max={24} valor={t.horas} onChange={poner("horas")} />
              <Numero etiqueta="Concentración de DBO5" unidad="mg/L" valor={t.dbo5} onChange={poner("dbo5")} ayuda="Materia orgánica en el agua vertida." />
              <Numero etiqueta="Concentración de SST" unidad="mg/L" valor={t.sst} onChange={poner("sst")} ayuda="Sólidos suspendidos en el agua vertida." />
            </>
          )}
          <Numero etiqueta="Días por mes" unidad="días" max={31} valor={t.dias} onChange={poner("dias")} ayuda="Un mes completo se toma como 30,4 días." />
          <Numero etiqueta="Meses" unidad="meses" max={12} valor={t.meses} onChange={poner("meses")} />
        </Bloque>

        <Bloque titulo="2. Factor regional" detalle="El estado de la corriente, el tipo de vertimiento y las condiciones del municipio.">
          <Numero etiqueta="Índice de calidad del agua (ICA)" valor={t.ica} max={1} onChange={poner("ica")} ayuda="De 0 (muy mala) a 1 (buena), en el punto de monitoreo de la corriente." />
          <Numero etiqueta="Caudal de la corriente" unidad="L/s" valor={t.caudalRio} onChange={poner("caudalRio")} />
          <Numero etiqueta="Caudal vertido que se compara" unidad="L/s" valor={t.caudalVertido} onChange={poner("caudalVertido")} ayuda="Normalmente es el mismo caudal vertido." />
          <Numero etiqueta="DQO del vertimiento" unidad="mg/L" valor={t.dqo} onChange={poner("dqo")} ayuda="Oxígeno necesario para oxidar todo lo que lleva el agua." />
          <Numero etiqueta="DBO5 que se compara con la DQO" unidad="mg/L" valor={t.dbo5Relacion} onChange={poner("dbo5Relacion")} ayuda="Si es baja frente a la DQO, el agua es difícil de degradar." />
          <label>
            <span className="mb-1 block text-[13px] font-medium text-stone-800">Categoría del municipio</span>
            <select value={datos.ccm} onChange={(e) => poner("ccm")(escribir(Number(e.target.value)))} className={CAMPO}>
              {!CATEGORIAS_MUNICIPIO.some((c) => c.coeficiente === datos.ccm) && <option value={datos.ccm}>Sin categoría asignada</option>}
              {CATEGORIAS_MUNICIPIO.map((c) => (
                <option key={c.etiqueta} value={c.coeficiente}>{c.etiqueta} ({numero(c.coeficiente)})</option>
              ))}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-[13px] font-medium text-stone-800">Necesidades básicas insatisfechas</span>
            <select value={datos.cnbi} onChange={(e) => poner("cnbi")(escribir(Number(e.target.value)))} className={CAMPO}>
              {RANGOS_NBI.map((c) => (
                <option key={c.etiqueta} value={c.coeficiente}>{c.etiqueta} ({numero(c.coeficiente)})</option>
              ))}
            </select>
          </label>
          <label className="flex items-start gap-2 text-sm text-stone-800 sm:col-span-2">
            <input type="checkbox" checked={prestador} onChange={(e) => setPrestador(e.target.checked)} className="mt-0.5 h-4 w-4 accent-cdmb-400" />
            Es prestador del servicio de alcantarillado: se resta el avance de sus obras.
          </label>
          {prestador && AVANCES.map(({ k, t: etiqueta }) => <Numero key={k} etiqueta={etiqueta} unidad="%" max={100} valor={av[k]} onChange={(v) => setAv((a) => ({ ...a, [k]: v }))} />)}
        </Bloque>

        <Bloque titulo="3. Tarifa mínima" detalle="Pesos por kilogramo de cada contaminante. La fija el Ministerio de Ambiente para cada año.">
          <Numero etiqueta="Tarifa de DBO5" unidad="$/kg" valor={t.tarifaDbo5} onChange={poner("tarifaDbo5")} />
          <Numero etiqueta="Tarifa de SST" unidad="$/kg" valor={t.tarifaSst} onChange={poner("tarifaSst")} />
        </Bloque>
      </div>

      <div className="space-y-3 lg:sticky lg:top-4 lg:col-span-5">
        <section aria-live="polite" className="rounded-md border border-cdmb-300 bg-cdmb-100 px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-stone-700">Valor calculado</p>
            <button type="button" onClick={restablecer} className="inline-flex items-center gap-1 rounded-md border border-cdmb-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 print:hidden">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              Restablecer
            </button>
          </div>
          {faltan ? (
            <p className="mt-2 text-sm text-stone-800">
              Para ver el resultado escriba {metodo === "FACTOR" ? "los habitantes" : "el caudal vertido"}, el caudal de la corriente y la DQO.
            </p>
          ) : (
            <>
              <p className="text-3xl font-semibold tabular-nums text-stone-900">{pesos(r.valor)}</p>
              {diferencia !== null && (
                <p className="mt-1 text-sm text-stone-800">
                  {Math.abs(diferencia) < 0.02 ? "Es igual a lo facturado." : `Lo facturado es ${pesos(facturado!)}. Con estos datos serían ${pesos(Math.abs(diferencia))} ${diferencia > 0 ? "más" : "menos"}.`}
                </p>
              )}
              <dl className="mt-3 space-y-3 border-t border-cdmb-300 pt-3">
                {[
                  { n: "DBO5", c: COLOR_DBO5, kg: r.cargaDbo5, v: r.valorDbo5 },
                  { n: "SST", c: COLOR_SST, kg: r.cargaSst, v: r.valorSst },
                ].map((x) => (
                  <div key={x.n}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <dt className="text-stone-800">
                        <span className="font-semibold">{x.n}</span> {numero(x.kg)} kg
                      </dt>
                      <dd className="font-semibold tabular-nums text-stone-900">{pesos(x.v)}</dd>
                    </div>
                    <div className="mt-1 h-2.5 rounded-sm bg-white">
                      <div className="h-full rounded-sm" style={{ width: `${r.valor > 0 ? (x.v / r.valor) * 100 : 0}%`, backgroundColor: x.c }} />
                    </div>
                  </div>
                ))}
              </dl>
              <p className="mt-3 flex items-baseline justify-between text-sm text-stone-800">
                Factor regional <span className="text-lg font-semibold tabular-nums text-stone-900">{fijo(r.factor)}</span>
              </p>
            </>
          )}
        </section>
        {!faltan && (
          <TarjetaTablero titulo="Composición del factor regional" detalle="Cuánto aporta cada componente.">
            <TablaFactor
              compacta
              factor={r.factor}
              suma={r.va + r.vs - r.ve}
              componentes={componentesFactor({
                ...datos,
                cica: r.cica,
                cr: r.cr,
                cb: r.cb,
                coefAvances: { cci: coeficienteAvance(datos.avances.cci), cev: coeficienteAvance(datos.avances.cev), cds: coeficienteAvance(datos.avances.cds), ccs: coeficienteAvance(datos.avances.ccs) },
                categoria: "",
                nbi: "",
              })}
            />
          </TarjetaTablero>
        )}
        <p className="px-1 text-xs leading-relaxed text-stone-600">Este cálculo es una consulta: no se guarda, no genera factura y no cambia lo facturado.</p>
      </div>
    </div>
  );
}
