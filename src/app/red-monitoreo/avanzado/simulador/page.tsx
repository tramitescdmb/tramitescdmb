import type { Metadata } from "next";
import { accesoRedMonitoreo, catalogoRed, disponibilidad, type Busqueda } from "@/lib/red-monitoreo-datos";
import { leerPeriodo, parametroDe } from "@/lib/red-monitoreo";
import { intervalo } from "@/lib/red-monitoreo-formato";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { codigoPunto, CORRIENTES, tramoDe } from "@/lib/red-monitoreo-rios";
import { municipioEstacion } from "@/lib/red-monitoreo-visor-datos";
import { leerReducciones, REDUCIBLES } from "@/lib/red-monitoreo-simulador";
import { datosSimulador } from "@/lib/red-monitoreo-simulador-datos";
import { BotonConsultar, CoberturaPeriodo, SelectorConDatos } from "@/components/red-monitoreo/Cobertura";
import { coberturaRed } from "@/lib/red-monitoreo-cobertura";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { FichaPlegada, PresentacionMetodo } from "@/components/red-monitoreo/FichaMetodo";
import { Simulador } from "@/components/red-monitoreo/Simulador";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

export const metadata: Metadata = { title: "Simulador del ICA7 — Red de monitoreo — CDMB" };

const RESUELTOS = ["categoria", "objetivos", "medido"] as const;
const CON_OBJETIVO = REDUCIBLES.flatMap((r) => r.parametros as readonly string[]).filter((p) => p !== "SATURACION");

const UNIDADES = Object.fromEntries(REDUCIBLES.map((r) => [r.parametros[0], parametroDe("MDC", r.parametros[0])?.unidad ?? ""]));

export default async function SimuladorPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  if (!(await accesoRedMonitoreo()).mineria) return null;
  const sp = await searchParams;
  const uno = (k: string) => [sp[k]].flat()[0]?.trim() || undefined;
  const { estaciones, series, meses } = await catalogoRed();
  const conIca = new Set(series.filter((s) => s.parametro === "ICA7").map((s) => s.estacionId));
  const agua = new Map(estaciones.filter((e) => conIca.has(e.id)).map((e) => [codigoPunto(e.codigo), e]));
  const rios = CORRIENTES.filter((r) => r.puntos.filter((p) => agua.has(p)).length > 1);
  const rio = rios.find((r) => r.clave === uno("rio")) ?? rios[0];
  const m = metodo("simulador");
  const disponible = rio && disponibilidad(series.filter((s) => s.parametro === "ICA7" && rio.puntos.some((p) => agua.get(p)?.id === s.estacionId)));
  if (!rio || !disponible) return <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin muestras con ICA7.</p>;

  const periodo = leerPeriodo({ periodo: uno("periodo"), desde: uno("desde"), hasta: uno("hasta") }, disponible, "2");
  const delRio = rio.puntos.flatMap((codigo) => (agua.has(codigo) ? [{ codigo, estacion: agua.get(codigo)! }] : []));
  const { muestras, enlazarTodos } = await datosSimulador(delRio.map((p) => p.estacion.id));
  const puntos = delRio.flatMap(({ codigo, estacion }) => {
    const propias = (muestras.get(estacion.id) ?? []).filter((x) => x.fecha >= periodo.desde && x.fecha <= periodo.hasta).map(({ fecha, valores }) => ({ fecha, valores }));
    const objetivos = tramoDe(codigo)?.objetivos ?? {};
    return propias.length === 0
      ? []
      : [
          {
            id: estacion.id,
            codigo,
            nombre: [estacion.nombre.replace(estacion.codigo, "").replace(codigo, "").trim(), municipioEstacion(estacion)].filter(Boolean).join(", "),
            muestras: propias,
            objetivos: CON_OBJETIVO.flatMap((p) => {
              const max = objetivos[p]?.max;
              const definicion = parametroDe("MDC", p)!;
              return max === undefined ? [] : [{ parametro: p, nombre: definicion.nombre.replace(/^Demanda .*\((.+)\)$/, "$1"), unidad: definicion.unidad ?? "", max }];
            }),
          },
        ];
  });

  const limites = disponibilidad(series.filter((s) => s.parametro === "ICA7" && s.estacionId.startsWith("MDC:")))!;
  const consultado = periodo.clave === "todo" ? limites : { desde: periodo.desde, hasta: periodo.hasta };
  const cubiertas = await coberturaRed("MDC", consultado);

  // Las reducciones propias son del punto en que se eligieron: en otra corriente no aplican.
  const mismaCorriente = puntos.some((p) => p.codigo === uno("punto"));

  return (
    <>
      <PresentacionMetodo metodo={m} />
      <Presentacion item={{ algoritmo: m.algoritmo! }} />
      <CoberturaPeriodo key={`${rio.clave}|${periodo.desde}|${periodo.hasta}`} red="MDC" inicial={cubiertas} periodo={consultado} parametros={["ICA7"]}>
        <form id="consulta-simulador" className="grid gap-3 rounded-md border border-stone-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
          <CampoPeriodo desde={periodo.desde} hasta={periodo.hasta} clave={periodo.clave} disponible={disponible} limites={limites} meses={meses.MDC} />
          <SelectorConDatos name="rio" rotulo="Corriente" defecto={rio.clave} opciones={rios.map((r) => ({ valor: r.clave, nombre: r.nombre, estaciones: r.puntos.flatMap((p) => agua.get(p)?.id ?? []) }))} />
          <BotonConsultar />
        </form>
      </CoberturaPeriodo>
      {puntos.length === 0 ? (
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin muestras en el periodo.</p>
      ) : (
        <Simulador key={`simulador|${rio.clave}|${periodo.desde}|${periodo.hasta}`} puntos={puntos} enlaces={enlazarTodos(puntos.map((p) => p.id))} rio={rio.nombre} lapso={intervalo(periodo.desde, periodo.hasta)} unidades={UNIDADES} formulario="consulta-simulador" punto={uno("punto")} escenario={mismaCorriente ? leerReducciones(uno("escenario")) : null} resuelto={RESUELTOS.find((x) => x === uno("escenario"))} />
      )}
      <FichaPlegada metodo={m} />
    </>
  );
}
