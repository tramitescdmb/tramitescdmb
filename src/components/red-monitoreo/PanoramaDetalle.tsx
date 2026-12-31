import { useState } from "react";
import { loPermitido } from "@/lib/red-monitoreo-rios";
import Link from "next/link";
import { ArrowRight, Flame, CloudRain, Mountain, Target } from "lucide-react";
import type { Rango } from "@/lib/red-monitoreo";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { intervalo } from "@/lib/red-monitoreo-formato";
import { textoMeses } from "@/lib/red-monitoreo-cargas-texto";
import type { FilaMunicipio, Prioridad, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { claseAgua, VISTAS_RELIEVE, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { TarjetaTablero } from "@/components/tablero";
import { type Permisos, type PuntoCruce, type Radio } from "@/lib/red-monitoreo-cruce";
import { resumirDecision } from "@/lib/red-monitoreo-decision";
import { CargaLugar } from "@/components/red-monitoreo/CargaLugar";
import { DecisionCarga } from "@/components/red-monitoreo/DecisionCarga";
import { EscenarioCarga } from "@/components/red-monitoreo/EscenarioCarga";
import { CrucePermisos } from "@/components/red-monitoreo/CrucePermisos";
import { RecorridoCargas } from "@/components/red-monitoreo/RecorridoCargas";
import type { Recorridos } from "@/lib/red-monitoreo-recorridos";
import { PasosCarga, type Paso } from "@/components/red-monitoreo/PasosCarga";
import type { Resultado } from "@/components/red-monitoreo/UnoALaVez";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

const PRIORIDADES = 8;

export const paraCruce = (p: PuntoPanorama): PuntoCruce[] => (p.carga ? [{ codigo: p.codigo, lugar: [p.carga.corriente, p.municipio].filter(Boolean).join(", "), lat: p.lat, lon: p.lon, kg: p.carga.kg, admite: p.carga.admite, menorQue: p.carga.menorQue }] : []);

function Foco({ p, i, periodo }: { p: Prioridad; i: number; periodo: Rango | null }) {
  const parte = Math.floor((p.cumplen / p.evaluados) * 100);
  return (
    <li className="flex gap-3 rounded-md border border-stone-200 bg-white p-3">
      <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-sm font-semibold text-stone-900" style={{ backgroundColor: claseAgua(p.cumplen / p.evaluados).fondo }}>
        {i + 1}
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold leading-snug text-stone-900">{p.nombre.includes(p.codigo) ? p.nombre : `${p.codigo} · ${p.nombre}`}</p>
        <p className="text-xs text-stone-600">
          {[p.corriente, p.municipio, `tramo ${p.tramo}, ${p.uso.toLowerCase()}`].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-1.5 flex items-center gap-2" title={`${p.cumplen} de ${p.evaluados} resultados cumplen`}>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
            <span className="block h-full rounded-full" style={{ width: `${parte}%`, backgroundColor: claseAgua(p.cumplen / p.evaluados).fondo }} />
          </span>
          <span className="flex-none text-xs font-semibold tabular-nums text-stone-900">
            {p.cumplen === 1 ? "cumple" : "cumplen"} {p.cumplen} de {p.evaluados}
          </span>
        </div>
        {p.peor && (
          <p className="mt-1.5 text-xs text-stone-700">
            {p.peor.parametro}: <strong className="font-semibold text-stone-900">{`${numero(p.peor.valor)} ${p.peor.unidad}`.trim()}</strong>; {loPermitido(p.peor.objetivo, p.peor.unidad)}. No cumple.
          </p>
        )}
        {p.rio && (
          <Link prefetch={false} href={`/red-monitoreo/rios?${new URLSearchParams({ rio: p.rio, ...periodo })}`} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline">
            Ver la corriente
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </div>
    </li>
  );
}

const porciento = (n: number) => `${numero(Math.round(n * 1000) / 10)} %`;
type Barra = { valor: number; texto: string; nota: string };
/** Cómo se comparan los municipios en las vistas que no tienen puntos de muestreo. */
const COMPARACION: Partial<Record<ClaveVista, { icono: typeof Flame; titulo: string; algoritmo: string; mide: string; objetivo: string; barra: (f: FilaMunicipio) => Barra | null }>> = {
  lluvia: {
    icono: CloudRain,
    titulo: "Lluvia de cada municipio frente a lo normal",
    algoritmo: "Anomalía porcentual de la lluvia estimada por satélite",
    mide: "Lluvia del periodo como porcentaje de la normal 1991-2020 de los mismos meses. 100 % es lo normal.",
    objetivo: "Identificar en qué municipios llovió menos o más de lo que corresponde a la época.",
    barra: (f) => f.lluvia && { valor: f.lluvia.mm / f.lluvia.normal, texto: `${Math.round((f.lluvia.mm / f.lluvia.normal) * 100)} %`, nota: `${Math.round(f.lluvia.mm).toLocaleString("es-CO")} mm de ${Math.round(f.lluvia.normal).toLocaleString("es-CO")}` },
  },
  incendios: {
    icono: Flame,
    titulo: "Puntos de calor de cada municipio",
    algoritmo: "Conteo de detecciones satelitales dentro del límite municipal",
    mide: "Puntos de calor del periodo y su número por cada 10.000 hectáreas, que permite comparar municipios de distinto tamaño.",
    objetivo: "Identificar en qué municipios se concentran los puntos de calor.",
    barra: (f) => (f.incendios === null ? null : { valor: f.incendios, texto: f.incendios.toLocaleString("es-CO"), nota: `${numero(Math.round((f.incendios / f.hectareas) * 100_000) / 10)} por 10.000 ha` }),
  },
  territorio: {
    icono: Mountain,
    titulo: "Páramo y áreas protegidas de cada municipio",
    algoritmo: "Superposición de las capas de conservación con el límite municipal",
    mide: "Parte del municipio en páramo o en área protegida. Donde se cruzan se cuenta una sola vez.",
    objetivo: "Mostrar qué parte del territorio de cada municipio es de conservación.",
    barra: (f) => ({ valor: f.conservacion / f.hectareas, texto: porciento(f.conservacion / f.hectareas), nota: `Páramo ${porciento(f.paramo / f.hectareas)}, protegida ${porciento(f.protegida / f.hectareas)}` }),
  },
};

type Props = { pasado?: boolean; vista: ClaveVista; elegido: string | null; municipios: FilaMunicipio[]; puntos: PuntoPanorama[]; prioridades: Prioridad[]; frasesCarga: string[]; rangoAgua: Rango | null; rangoLluvia: Rango | null; rangoIncendios: Rango | null; periodo: Rango | null; interno: boolean; /** Null para quien no puede consultar SINCA. */ permisos: Permisos | null; /** El punto tocado en el mapa. */ punto?: PuntoPanorama; radio: { km: Radio; cambiar: (km: Radio) => void }; pasos: { paso: Paso; cambiar: (p: Paso) => void }; recorridos: Recorridos; /** Análisis propios del municipio, al final de la lista de la carga. */ extras: Resultado[]; inicio?: { parametro?: string; rio?: string } };

/** Lo que va debajo del mapa: el detalle de la vista elegida, en la jurisdicción o en el municipio que se toque. */
export function PanoramaDetalle({ pasado, vista, elegido, municipios, puntos, prioridades, frasesCarga, rangoAgua, rangoLluvia, rangoIncendios, periodo, interno, permisos, punto, radio, pasos, recorridos, extras, inicio }: Props) {
  // La corriente abierta desde el resumen vale mientras no cambie el lugar ni el punto.
  const donde = `${elegido}|${punto?.codigo}`;
  const [abierta, setAbierta] = useState<{ donde: string; rio: string } | null>(null);
  const rio = abierta?.donde === donde ? abierta.rio : undefined;
  const lugar = elegido ?? "la jurisdicción";
  const propios = <T extends { municipio: string | null }>(xs: T[]) => xs.filter((x) => (elegido ? x.municipio === elegido : x.municipio));
  const carga = { lugar, puntos: propios(puntos), frases: frasesCarga, interno, conMunicipio: !elegido, foco: punto?.codigo };
  if (vista === "carga")
    return (
      <PasosCarga
        paso={pasos.paso}
        alCambiar={pasos.cambiar}
        extras={extras}
        contenidos={{
          0: resumirDecision(propios(puntos), permisos, radio.km, punto?.codigo) && (
        <DecisionCarga
          pasado={pasado}
          lugar={lugar}
          puntos={propios(puntos)}
          permisos={permisos}
          km={radio.km}
          foco={punto?.codigo}
          verCorriente={(corriente) => {
            const c = recorridos.DBO5.find((x) => x.nombre === corriente && (!elegido || Object.values(x.municipios).includes(elegido)));
            return c ? () => {
              setAbierta({ donde, rio: c.clave });
              pasos.cambiar(2);
              requestAnimationFrame(() => document.getElementById("pasos")?.scrollIntoView({ behavior: "smooth" }));
            } : null;
          }}
        />
          ),
          1: <CargaLugar parte="comparacion" {...carga} />,
          5: <CargaLugar parte="calculo" {...carga} />,
          2: <RecorridoCargas key={`${donde}|${rio}`} {...{ recorridos, interno }} inicio={rio ? { rio } : inicio} municipio={elegido} punto={punto?.codigo} />,
          3: permisos && <CrucePermisos lugar={punto?.codigo ?? lugar} datos={permisos} puntos={(punto ? [punto] : propios(puntos)).flatMap(paraCruce)} radio={radio} unico={Boolean(punto)} />,
          4: <EscenarioCarga lugar={lugar} puntos={propios(puntos)} foco={punto?.codigo} />,
        }}
      />
    );
  if (vista === "agua") {
    const suyos = propios(prioridades).slice(0, PRIORIDADES);
    if (!suyos.length || !rangoAgua)
      return (
        <TarjetaTablero icon={Target} titulo={`Objetivos de calidad del agua en ${lugar}`}>
          <p className="text-sm text-stone-700">{elegido ?? "La jurisdicción"} no tiene en estas fechas puntos de monitoreo con objetivo de calidad.</p>
        </TarjetaTablero>
      );
    return (
      <TarjetaTablero
        icon={Target}
        titulo={`Puntos de ${lugar} con menor cumplimiento de los objetivos de calidad`}
        descripcion={intervalo(rangoAgua.desde, rangoAgua.hasta)}
        detalle={
          <Presentacion
            item={{
              algoritmo: "Ordenamiento por porcentaje de cumplimiento del objetivo de calidad del tramo",
              mide: "Resultados de laboratorio y de campo que cumplen el objetivo de su tramo, sobre los evaluados. Debajo, el parámetro más alejado de su objetivo.",
              objetivo: "Mostrar en qué tramos el agua se aparta más de su objetivo de calidad.",
            }}
          />
        }
      >
        <ol className="grid gap-3 md:grid-cols-2">{suyos.map((x, i) => <Foco key={x.id} p={x} i={i} periodo={periodo} />)}</ol>
      </TarjetaTablero>
    );
  }
  const c = COMPARACION[vista];
  const barras = c ? municipios.flatMap((f) => { const b = c.barra(f); return b ? [{ f, ...b }] : []; }).sort((a, b) => b.valor - a.valor) : [];
  if (!c || !barras.length) return null;
  const tope = Math.max(...barras.map((b) => b.valor), vista === "lluvia" ? 1 : 0) || 1;
  const fechas = vista === "lluvia" ? rangoLluvia && textoMeses(rangoLluvia) : vista === "incendios" ? rangoIncendios && intervalo(rangoIncendios.desde, rangoIncendios.hasta) : null;
  return (
    <TarjetaTablero icon={c.icono} titulo={c.titulo} descripcion={fechas ?? undefined} detalle={<Presentacion item={c} />}>
      <ol className="space-y-1.5">
        {barras.map(({ f, valor, texto, nota }) => (
          <li key={f.municipio} aria-current={f.municipio === elegido ? "true" : undefined} className={`grid grid-cols-[7rem_minmax(0,1fr)_4.5rem] items-center gap-x-3 rounded px-2 py-1 text-sm sm:grid-cols-[8rem_minmax(0,1fr)_5rem_15rem] ${f.municipio === elegido ? "bg-cdmb-100" : ""}`}>
            <span className={`text-stone-900 ${f.municipio === elegido ? "font-semibold" : "font-medium"}`}>{f.municipio}</span>
            <span className="relative block h-4 rounded bg-stone-100 [print-color-adjust:exact]">
              <span className="absolute inset-y-0 left-0 rounded" style={{ width: `${Math.max((valor / tope) * 100, valor ? 0.5 : 0)}%`, backgroundColor: VISTAS_RELIEVE[vista].de!(f, { rangoIncendios })?.fondo }} />
              {vista === "lluvia" && <span className="absolute -inset-y-0.5 w-0.5 bg-stone-900" style={{ left: `${100 / tope}%` }} title="Lo normal" />}
            </span>
            <span className="text-right font-semibold tabular-nums text-stone-900">{texto}</span>
            <span className="col-span-3 text-xs tabular-nums text-stone-600 sm:col-span-1">{nota}</span>
          </li>
        ))}
      </ol>
      {vista === "lluvia" && <p className="mt-2 flex items-center gap-1.5 text-xs text-stone-600"><span className="h-3.5 w-0.5 bg-stone-900" aria-hidden />Lo normal, 100 %</p>}
    </TarjetaTablero>
  );
}
