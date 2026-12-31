import type { Metadata } from "next";
import Link from "next/link";
import { ChartColumn, CircleCheck, CircleSlash, Flame, ListChecks, Search, Undo2 } from "lucide-react";
import { accesoRedMonitoreo, direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";
import { leerPeriodo, sumarDias } from "@/lib/red-monitoreo";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { decimales, fechaTexto, intervalo, lista, mayuscula, plural, porcentaje, signo } from "@/lib/red-monitoreo-formato";
import { enFrase, lapso } from "@/lib/red-monitoreo-comentarios";
import { diasDeRed, episodiosDeRed, evidencia, FACTOR_ALTO, FACTOR_ESTACION, type EpisodioHumo, type Lectura } from "@/lib/red-monitoreo-humo";
import { agruparPuntos, ARCHIVO, conteo, DIAS_INCENDIOS, enJurisdiccion, enRegion, incendiosHasta, RADIO, separacion, sinArchivo, type Incendios, type PuntoIncendio } from "@/lib/red-monitoreo-incendios";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { PRONOSTICABLES, serieAire } from "@/lib/red-monitoreo-pronostico-datos";
import { TarjetaTablero } from "@/components/tablero";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { BarrasDivergentes } from "@/components/red-monitoreo/BarrasDivergentes";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { FichaPlegada, PresentacionMetodo } from "@/components/red-monitoreo/FichaMetodo";
import { MapaIncendios } from "@/components/red-monitoreo/MapaIncendios";
import { Rotulo } from "@/components/red-monitoreo/iconos";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { encadenadas } from "@/lib/red-monitoreo-partes";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

export const metadata: Metadata = { title: "Incendios y calidad del aire — Red de monitoreo — CDMB" };

const PARTICULAS = PRONOSTICABLES.filter((p) => p.codigo.startsWith("PM"));
const LECTURAS: Record<Lectura, [string, string]> = {
  compatible: ["Más puntos de lo usual", "bg-orange-100 text-orange-900"],
  dudosa: ["Cantidad usual", "bg-stone-100 text-stone-700"],
  "sin-senal": ["Menos puntos de lo usual", "bg-sky-100 text-sky-900"],
  "sin-archivo": ["Sin datos del satélite", "bg-white text-stone-500 ring-1 ring-stone-200"],
};
const QUINTOS = ["Muy pocos puntos", "Pocos puntos", "Cantidad usual", "Muchos puntos", "La mayor cantidad"];
/** Lo que dicen los incendios previos sobre un aumento del material particulado. */
const CIERRE = {
  compatible: { dato: "Coincide con más puntos de calor de lo usual en la región.", significado: "el aumento es compatible con humo de posibles incendios, según el viento de esos días.", seguimiento: "se recomienda evaluar el viento y verificar los puntos de calor de esas fechas." },
  dudosa: { dato: "En la región se registró la cantidad usual de puntos de calor.", significado: "no es posible atribuir el aumento al humo ni descartarlo.", seguimiento: "se recomienda revisar el viento y las fuentes locales de esas fechas." },
  "sin-senal": { dato: "En la región se registraron menos puntos de calor de lo usual.", significado: "los datos no muestran una relación del aumento con los incendios.", seguimiento: "se recomienda revisar las fuentes locales de esas fechas." },
};
const FUERZA = (rho: number) => (rho >= 0.7 ? "fuerte" : rho >= 0.4 ? "moderada" : rho >= 0.2 ? "débil" : "sin relación");

export default async function IncendiosPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  if (!(await accesoRedMonitoreo()).mineria) return null;
  const sp = await searchParams;
  const uno = (k: string) => [sp[k]].flat()[0]?.trim() || undefined;
  const m = metodo("incendios");
  const p = PARTICULAS.find((x) => x.codigo === uno("parametro")) ?? PARTICULAS[0];
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const [incendios, series] = await Promise.all([incendiosHasta(hoy), serieAire(p.codigo, hoy)]);
  const total = (dia: string) => {
    const c = conteo(incendios, dia);
    return c && c[0] + c[1];
  };
  const dias = diasDeRed(series.map((s) => s.dias), total);
  // El archivo de incendios empieza antes que la serie del aire, y la lectura reciente llega más acá.
  const fechas = [ARCHIVO.desde, incendios.reciente?.hasta ?? ARCHIVO.hasta, ...(dias.length ? [dias[0].fecha, dias[dias.length - 1].fecha] : [])].sort();
  const disponible = { desde: fechas[0], hasta: fechas[fechas.length - 1] };
  const periodo = leerPeriodo({ periodo: uno("periodo"), desde: uno("desde"), hasta: uno("hasta") }, disponible, "todo");
  const delPeriodo = dias.filter((d) => d.fecha >= periodo.desde && d.fecha <= periodo.hasta);
  const comparados = delPeriodo.filter((d) => d.incendios !== null);
  const prueba = evidencia(delPeriodo);
  const altos = episodiosDeRed(delPeriodo);
  const conArchivo = altos.filter((e) => e.lectura !== "sin-archivo");
  const de = (l: Lectura) => conArchivo.filter((e) => e.lectura === l).length;
  const contaminante = enFrase(p);
  const [baja, alza] = prueba ? [prueba.quintos[0].cambio, prueba.quintos[4].cambio] : [0, 0];
  const diferencia = alza - baja;

  const elegido = altos.find((e) => e.desde === uno("dia") && e.pico.incendios !== null);
  const mapa = elegido ? { desde: sumarDias(elegido.pico.fecha, 1 - DIAS_INCENDIOS), hasta: elegido.pico.fecha } : { desde: periodo.desde, hasta: periodo.hasta };
  const puntos = enJurisdiccion(incendios, mapa.desde, mapa.hasta);
  const fuera = enRegion(incendios, mapa.desde, mapa.hasta) - puntos.length;
  const consultado = periodo.clave ? { periodo: periodo.clave } : { desde: periodo.desde, hasta: periodo.hasta };
  const vista = (q: Record<string, string>) => `/red-monitoreo/avanzado/incendios?${direccionRed({ parametro: p.codigo, ...consultado, ...q })}#mapa`;
  const consulta = (dia: string) => vista({ dia });

  return (
    <>
      <PresentacionMetodo metodo={m} />

      <form key={`${p.codigo}|${periodo.desde}|${periodo.hasta}`} className="grid gap-3 rounded-md border border-stone-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <CampoPeriodo desde={periodo.desde} hasta={periodo.hasta} clave={periodo.clave} disponible={disponible} />
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Contaminante</Rotulo>
          <select name="parametro" defaultValue={p.codigo} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900">
            {PARTICULAS.map((x) => (
              <option key={x.codigo} value={x.codigo}>
                {x.nombre}
              </option>
            ))}
          </select>
        </label>
        <button className="self-end inline-flex items-center justify-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300"><Search className="h-4 w-4" aria-hidden />Consultar</button>
      </form>

      {delPeriodo.length === 0 && (<p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">El SIC no tiene mediciones de {contaminante} en dos estaciones o más en estas fechas, por lo que no se comparan con los incendios.{dias.length > 0 && ` La última es del ${fechaTexto(dias[dias.length - 1].fecha)}.`}</p>)}
      <TarjetaTablero
        id="mapa"
        icon={Flame}
        titulo="Puntos de calor en los 13 municipios de la jurisdicción"
        detalle={
          <Presentacion
            item={{
              algoritmo: "Cruce espacial de cada detección con el contorno de los municipios y conteo",
              mide: "Puntos de calor de vegetación que detectó el sensor VIIRS del satélite NOAA-20 en las fechas elegidas.",
              objetivo: "Establecer dónde y cuándo se presentaron posibles incendios en la jurisdicción, con vereda, fecha y hora.",
            }}
          />
        }
        descripcion={elegido ? `Cinco días hasta el aumento del ${contaminante}: ${intervalo(mapa.desde, mapa.hasta)}` : intervalo(mapa.desde, mapa.hasta)}
        accion={
          elegido && (
            <Link prefetch={false} scroll={false} href={vista({})} className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 px-3 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50 print:hidden">
              <Undo2 className="h-4 w-4" aria-hidden />
              Volver al periodo
            </Link>
          )
        }
      >
        <Interpretacion
          className="mb-4"
          lectura={
            elegido
              ? encadenadas(
                  `El ${fechaTexto(elegido.pico.fecha)} el ${contaminante} alcanzó ${numero(elegido.pico.valor)} ${p.unidad}, ${decimales(elegido.pico.veces, 1)} veces lo usual de ese mes. ${CIERRE[elegido.lectura as Exclude<Lectura, "sin-archivo">].dato}`,
                  CIERRE[elegido.lectura as Exclude<Lectura, "sin-archivo">].significado,
                  CIERRE[elegido.lectura as Exclude<Lectura, "sin-archivo">].seguimiento,
                )
              : puntos.length
                ? encadenadas(`El satélite detectó ${plural(puntos.length, "punto de calor", "puntos de calor")} dentro de los 13 municipios.`, "se presentaron posibles incendios en la jurisdicción, que no están confirmados.", "se recomienda verificar esos puntos con los municipios.")
                : encadenadas(`Del ${lapso(mapa)}, el satélite no detectó puntos de calor dentro de los 13 municipios.`, "no se detectaron posibles incendios en la jurisdicción en esas fechas.", "no se requiere una verificación; se recomienda mantener la consulta diaria.")
          }
        >
          <div className="mt-2 space-y-1 text-xs text-stone-600">
            {puntos.length > 0 && <p>{reparto(puntos, mapa, !elegido)}</p>}
            <p>
              Fuera de la jurisdicción, a {RADIO} km o menos, detectó {plural(fuera, "punto", "puntos")}. Son posibles fuentes de humo de la región. Su influencia en los 13 municipios depende del viento y del tiempo, y requiere una evaluación.
            </p>
            <p>Un punto de calor es un área de unos 375 m donde el satélite registró calor compatible con fuego. Es un posible incendio, no un incendio confirmado, y un mismo incendio puede registrarse como varios puntos.</p>
          </div>
        </Interpretacion>
        {!elegido && <Cobertura incendios={incendios} periodo={periodo} hoy={hoy} />}
        <div className={puntos.length ? "grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]" : ""}>
          <div>
            <MapaIncendios
              puntos={puntos.map((x) => ({ lat: x.lat, lon: x.lon, lugar: lugar(x), cuando: cuando(x) }))}
              municipios={Object.fromEntries(contar(puntos, (x) => x.municipio))}
              escala={puntos.length > MAX_LISTA ? ESCALA_MUNICIPIOS : undefined}
              estaciones={series.flatMap(({ estacion: e }) => (e.latitud !== null && e.longitud !== null ? [{ id: e.id, nombre: e.nombre, parametro: p.codigo, href: `/red-monitoreo?${direccionRed({ red: e.red, parametro: p.codigo, estacion: e.id })}`, lat: e.latitud, lon: e.longitud }] : []))}
            />
          </div>
          {puntos.length > 0 && (puntos.length > MAX_LISTA ? <PorMunicipio puntos={puntos} /> : <ListaIncendios puntos={puntos} />)}
        </div>
        {puntos.length > MAX_LISTA && (
          <Plegado opcional titulo={`Los ${puntos.length.toLocaleString("es-CO")} puntos, uno por uno: vereda, fecha y hora`} className="mt-4">
            <ListaIncendios puntos={puntos} />
          </Plegado>
        )}
      </TarjetaTablero>
      <UnoALaVez
        rotulo="Incendios y aire"
        resultados={[
          ...(prueba ? [{ nombre: "Aire según los puntos de calor", icono: "Calidad del aire", contenido: (
            <TarjetaTablero
              icon={ChartColumn}
              titulo={`${contaminante} según la cantidad de puntos de calor en la región`}
              descripcion={`${intervalo(comparados[0].fecha, comparados[comparados.length - 1].fecha)}, ${plural(prueba.dias, "día", "días")}`}
              detalle={
                <Presentacion
                  item={{
                    algoritmo: "Quintiles de días según los puntos de calor, anomalía frente a la mediana del mes y correlación de Spearman",
                    mide: `Diferencia del ${contaminante} medido frente a lo usual de su mes, en cinco grupos iguales de días, de menos a más puntos de calor en la región.`,
                    objetivo: `Establecer si los días con más puntos de calor en la región tuvieron más ${contaminante}.`,
                  }}
                />
              }
            >
              <Interpretacion
                className="mb-4"
                lectura={encadenadas(
                  `${
                    diferencia > 0.1
                      ? `Los días con más puntos de calor en la región coincidieron con más ${contaminante}: ${signo(alza, porcentaje(alza))} frente a lo usual en los días con más puntos y ${signo(baja, porcentaje(baja))} en los días con menos.`
                      : `El ${contaminante} no cambia de forma apreciable con la cantidad de puntos de calor en la región.`
                  } El ${porcentaje(prueba.altos.conIncendios)} de los días con ${contaminante} alto presentó un número alto de puntos de calor; en los demás días, el ${porcentaje(prueba.demas.conIncendios)}.`,
                  diferencia > 0.1 ? "los días con más puntos de calor coincidieron con concentraciones mayores, sin que esto demuestre que el humo sea la causa." : "la cantidad de puntos de calor no permite explicar las variaciones del contaminante.",
                  diferencia > 0.1 ? "se recomienda consultar los puntos de calor para anticipar posibles aumentos." : "se recomienda revisar otras explicaciones cuando se presente un aumento.",
                )}
              />
              <BarrasDivergentes etiquetas="w-32 sm:w-44" datos={prueba.quintos.map((q, i) => ({ clave: QUINTOS[i], etiqueta: QUINTOS[i], valor: q.cambio, texto: signo(q.cambio, porcentaje(q.cambio)), nota: plural(q.dias, "día", "días") }))} />
              <Plegado opcional titulo="Sustento técnico: correlación" className="mt-4">
                <p className="text-sm text-stone-700">
                  Descontada la temporada, la relación es {FUERZA(prueba.rho.seca)} de enero a abril (ρ de Spearman = {decimales(prueba.rho.seca)}) y {FUERZA(prueba.rho.resto)} de mayo a diciembre (ρ = {decimales(prueba.rho.resto)}).
                </p>
              </Plegado>
            </TarjetaTablero>
          ) }] : []),
          ...(delPeriodo.length > 0 ? [{ nombre: "Días con aumentos del contaminante", icono: "Días sobre el límite", contenido: (
          <TarjetaTablero
            icon={ListChecks}
            titulo={`Aumentos del ${contaminante} y puntos de calor en los cinco días previos`}
            descripcion={intervalo(periodo.desde, periodo.hasta)}
            detalle={
              <Presentacion
                item={{
                  algoritmo: `Detección por umbral (${Math.round((FACTOR_ALTO - 1) * 100)} % o más sobre la mediana del mes) y percentil 80 de puntos de calor`,
                  mide: `Días en que la red superó lo usual del mes, y los puntos de calor de ese día y de los ${DIAS_INCENDIOS - 1} anteriores.`,
                  objetivo: "Establecer en cuántos de esos aumentos el número de puntos de calor superó lo usual, para definir los que requieren evaluación.",
                }}
              />
            }
            sinRelleno
            className="print:break-inside-auto!"
          >
            {altos.length === 0 ? (
              <p className="px-5 py-6 text-sm text-stone-600">Ninguno en el periodo.</p>
            ) : (
              <>
                <Interpretacion
                  className="mx-5 my-4"
                  lectura={
                    conArchivo.length
                      ? encadenadas(
                          cuentaAumentos(contaminante, conArchivo.length, [[de("compatible"), "se registraron más puntos de calor de lo usual en la región"], [de("dudosa"), "la cantidad fue la usual"], [de("sin-senal"), "se registraron menos de lo usual"]]),
                          de("compatible") > 0 ? "una parte de los aumentos es compatible con humo de la región." : "los aumentos no coincidieron con un número alto de puntos de calor.",
                          de("compatible") > 0 ? "se recomienda evaluar con el viento los casos con más puntos de calor de lo usual." : "se recomienda revisar las fuentes locales de esas fechas.",
                        )
                      : encadenadas(`Se identificaron ${plural(altos.length, "aumento", "aumentos")} del ${contaminante} en fechas sin datos del satélite.`, "no es posible relacionar esos aumentos con incendios.", "se recomienda revisarlos cuando haya datos del satélite.")
                  }
                >
                  <p className="mt-2 text-xs text-stone-600">Un aumento no implica superar la norma. Al tocar la fecha, el mapa muestra los puntos de calor de los {DIAS_INCENDIOS} días previos.</p>
                </Interpretacion>
                {conArchivo.length > 0 && <TablaDias casos={conArchivo} elegido={elegido} consulta={consulta} unidad={p.unidad!} />}
                {altos.length > conArchivo.length && (
                  <details className="border-t border-stone-100" open={conArchivo.length === 0}>
                    <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-cdmb-700">{plural(altos.length - conArchivo.length, "caso", "casos")} en fechas sin datos del satélite</summary>
                    <TablaDias casos={altos.filter((e) => e.lectura === "sin-archivo")} unidad={p.unidad!} />
                  </details>
                )}
                <p className="border-t border-stone-100 px-5 py-3 text-xs text-stone-600">
                  Puntos de calor: detecciones a {RADIO} km o menos de la jurisdicción, incluidas las de los 13 municipios. Una estación cuenta como afectada si supera lo usual de su mes en {Math.round((FACTOR_ESTACION - 1) * 100)} % o más.
                </p>
              </>
            )}
          </TarjetaTablero>
          ) }] : []),
        ]}
      />
      <FichaPlegada metodo={m} />
    </>
  );
}

// Tonos claros: los puntos oscuros deben verse encima de todos.
const ESCALA_MUNICIPIOS = [
  { desde: 1, color: "#fff1e0" },
  { desde: 20, color: "#fed7aa" },
  { desde: 60, color: "#fdba74" },
  { desde: 120, color: "#fb923c" },
];
const lugar = (x: PuntoIncendio) => (x.vereda ? `Vereda ${x.vereda}, ${x.municipio}` : `${x.municipio}, sin vereda asignada`);
const horaTexto = (h: string) => new Date(`2000-01-01T${h}:00Z`).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
const cuando = (x: PuntoIncendio) => `${fechaTexto(x.fecha)}, ${horaTexto(x.hora)}`;
/** Cuántos hay de cada clave, de mayor a menor. */
const contar = (xs: PuntoIncendio[], clave: (x: PuntoIncendio) => string): [string, number][] =>
  [...Map.groupBy(xs, clave)].map(([k, ys]): [string, number] => [k, ys.length]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"));

/** Cuántos aumentos hubo y con qué cantidad de puntos de calor coincidieron. Un caso sin aumentos no se nombra. */
function cuentaAumentos(contaminante: string, total: number, casos: [number, string][]): string {
  const hay = casos.filter(([n]) => n > 0);
  if (hay.length === 1) return `Se identificaron ${plural(total, "aumento", "aumentos")} del ${contaminante}. En los cinco días previos ${hay[0][1]}.`;
  return `Se identificaron ${plural(total, "aumento", "aumentos")} del ${contaminante}. En los cinco días previos: ${lista(hay.map(([n, que]) => `en ${n} ${que}`))}.`;
}

/** En qué municipios se concentran y, con años completos, en qué meses. */
function reparto(puntos: PuntoIncendio[], { desde, hasta }: { desde: string; hasta: string }, conMeses: boolean): string {
  const municipios = contar(puntos, (x) => x.municipio);
  const mayores = municipios.slice(0, 3);
  const suma = mayores.reduce((s, x) => s + x[1], 0);
  const donde = municipios.length <= 3 ? `En ${lista(municipios.map(([m, n]) => `${m} (${n})`))}.` : `${lista(mayores.map(([m, n]) => `${m} (${n})`))} reúnen el ${porcentaje(suma / puntos.length)}.`;
  if (!conMeses || desde.slice(5) !== "01-01" || hasta < `${desde.slice(0, 4)}-12-31`) return donde;
  const completos = puntos.filter((x) => x.fecha <= ARCHIVO.hasta);
  return `${donde} El ${porcentaje(completos.filter((x) => x.fecha.slice(5, 7) <= "03").length / completos.length)} ocurrió de enero a marzo, en la época seca.`;
}

/** Qué días del periodo tienen datos de incendios y cuáles no, con la razón. */
function Cobertura({ incendios, periodo, hoy }: { incendios: Incendios; periodo: { desde: string; hasta: string }; hoy: string }) {
  const parte = (r: { desde: string; hasta: string } | null) => r && r.desde <= periodo.hasta && r.hasta >= periodo.desde && { desde: r.desde > periodo.desde ? r.desde : periodo.desde, hasta: r.hasta < periodo.hasta ? r.hasta : periodo.hasta };
  const [archivo, reciente, hueco] = [parte(ARCHIVO), parte(incendios.reciente), sinArchivo(incendios, periodo.desde, periodo.hasta)];
  // Con datos en todo el periodo no hay nada que aclarar.
  if (!hueco) return null;
  const porque = {
    clave: `la NASA abre al público los años terminados y los últimos siete días${incendios.reciente ? "" : ", que hoy no respondieron"}. Lo que falta de ${hueco.hasta.slice(0, 4)} se completa al terminar el año.`,
    cargando: "el SIC los está consultando en la NASA. Aparecen al abrir de nuevo la pantalla en un par de minutos.",
    nasa: "la NASA no los entregó. El SIC los vuelve a pedir en media hora.",
  };
  const tramos = [
    archivo && { con: true, fechas: archivo, nota: "Con datos: archivos anuales de la NASA." },
    hueco && { con: false, fechas: hueco, nota: `Sin datos: ${porque[incendios.falta ?? "nasa"]}` },
    reciente && { con: true, fechas: reciente, nota: `Con datos: últimos días completos. Hoy, ${fechaTexto(hoy).replace(/ de \d{4}$/, "")}, se suma cuando termine el día.` },
  ].filter((x) => !!x);
  return (
    <section className="mb-4">
      <h3 className="text-sm font-semibold text-stone-900">Días del periodo con datos del satélite</h3>
      <ul className="mt-2 grid gap-2 sm:grid-cols-3">
        {tramos.map((t) => (
          <li key={t.fechas.desde} className={`border-t-4 px-3 py-2 text-sm text-stone-700 [print-color-adjust:exact] ${t.con ? "border-cdmb-600 bg-cdmb-50" : "border-stone-400 bg-stone-100"}`}>
            <p className="flex items-start gap-1.5 font-semibold text-stone-900">
              {t.con ? <CircleCheck className="mt-0.5 h-4 w-4 flex-none text-cdmb-600" aria-hidden /> : <CircleSlash className="mt-0.5 h-4 w-4 flex-none text-stone-500" aria-hidden />}
              {mayuscula(lapso(t.fechas))}
            </p>
            <p className="mt-0.5">{t.nota}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Los puntos de la misma vereda, fecha y hora son detecciones vecinas: van en una sola fila, con cuántos son y qué distancia los separa. */
const ListaIncendios = ({ puntos }: { puntos: PuntoIncendio[] }) => (
  <Extenso total={plural(puntos.length, "punto", "puntos")}>
    <ul className="divide-y divide-stone-100 text-sm">
      {agruparPuntos(puntos).map((xs) => (
        <li key={`${xs[0].lat}|${xs[0].lon}|${xs[0].fecha}|${xs[0].hora}`} className="flex flex-wrap justify-between gap-x-4 py-2">
          <span className="font-medium text-stone-900">{lugar(xs[0])}</span>
          <span className="tabular-nums text-stone-600">{cuando(xs[0])}</span>
          {xs.length > 1 && <span className="basis-full text-xs text-stone-600">{xs.length} puntos distintos en el mismo paso del satélite, separados hasta {numero(Math.round(separacion(xs) / 10) * 10)} m. Pueden ser un solo incendio.</span>}
        </li>
      ))}
    </ul>
  </Extenso>
);

/** Hasta este número se listan uno por uno; con más, se resumen por municipio. */
const MAX_LISTA = 40;
const MAX_VEREDAS = 6;
/** Puntos de calor de cada municipio por año, con el total que coincide con la conclusión, y las veredas con más. */
function PorMunicipio({ puntos }: { puntos: PuntoIncendio[] }) {
  const anios = [...new Set(puntos.map((x) => x.fecha.slice(0, 4)))].sort();
  const municipios = contar(puntos, (x) => x.municipio);
  const veredas = contar(puntos.filter((x) => x.vereda), lugar).slice(0, MAX_VEREDAS);
  const n = (municipio: string | null, anio: string) => puntos.filter((x) => x.fecha.startsWith(anio) && (municipio === null || x.municipio === municipio)).length;
  return (
    <div className="space-y-5">
      <table className="w-full text-sm">
        <thead className="border-b border-stone-200 text-xs text-stone-600">
          <tr>
            <th scope="col" className="py-1.5 pr-2 text-left font-medium">
              Municipio
            </th>
            {anios.map((a) => (
              <th key={a} scope="col" className="px-1.5 py-1.5 text-right font-medium">
                {a}
                {a > ARCHIVO.hasta.slice(0, 4) && "*"}
              </th>
            ))}
            <th scope="col" className="py-1.5 pl-2 text-right font-medium">
              Total
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100 tabular-nums text-stone-800">
          {municipios.map(([m, total]) => (
            <tr key={m}>
              <th scope="row" className="py-1 pr-2 text-left font-normal">
                {m}
              </th>
              {anios.map((a) => (
                <td key={a} className="px-1.5 text-right">
                  {n(m, a) || ""}
                </td>
              ))}
              <td className="pl-2 text-right font-medium">{total}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-stone-300 font-semibold tabular-nums text-stone-900">
          <tr>
            <th scope="row" className="py-1.5 pr-2 text-left">
              Total
            </th>
            {anios.map((a) => (
              <td key={a} className="px-1.5 text-right">
                {n(null, a)}
              </td>
            ))}
            <td className="pl-2 text-right">{puntos.length}</td>
          </tr>
        </tfoot>
      </table>
      {veredas.length > 1 && (
        <div>
          <h3 className="text-sm font-semibold text-stone-900">Veredas con más puntos de calor</h3>
          <ul className="mt-1 grid gap-x-6 text-sm text-stone-800 sm:grid-cols-2">
            {veredas.map(([v, total]) => (
              <li key={v} className="flex justify-between gap-3 border-b border-stone-100 py-1">
                {v.replace(/^Vereda /, "")}
                <span className="font-medium tabular-nums">{total}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs leading-relaxed text-stone-600">
        {anios.some((a) => a > ARCHIVO.hasta.slice(0, 4)) && `* Año incompleto: solo los días con datos. `}El número de puntos no equivale al de incendios atendidos por los organismos de socorro.
      </p>
    </div>
  );
}

function TablaDias({ casos, elegido, consulta, unidad }: { casos: EpisodioHumo[]; elegido?: EpisodioHumo; consulta?: (dia: string) => string; unidad: string }) {
  return (
    <Extenso total={plural(casos.length, "caso", "casos")}>
      <table className="w-full min-w-[46rem] text-sm">
        <thead className="sticky top-0 border-b border-stone-200 bg-white text-left text-xs text-stone-600">
          <tr>
            <th scope="col" className="px-5 py-2 font-medium">
              Fechas
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Día más alto ({unidad})
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Veces lo usual
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Estaciones afectadas
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Puntos de calor en la región, {DIAS_INCENDIOS} días previos
            </th>
            <th scope="col" className="px-5 py-2 font-medium">
              Puntos de calor de esos días
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100 tabular-nums text-stone-800">
          {casos.map((e) => (
            <tr key={e.desde} className={e === elegido ? "bg-stone-50" : undefined}>
              <th scope="row" className="px-5 py-2 text-left font-normal">
                {!consulta ? (
                  e.dias === 1 ? fechaTexto(e.desde) : mayuscula(lapso(e))
                ) : (
                  <Link prefetch={false} href={consulta(e.desde)} className="text-cdmb-700 hover:underline">
                    {e.dias === 1 ? fechaTexto(e.desde) : mayuscula(lapso(e))}
                  </Link>
                )}
              </th>
              <td className="px-3 py-2 text-right">{numero(e.pico.valor)}</td>
              <td className="px-3 py-2 text-right">{decimales(e.pico.veces, 1)}</td>
              <td className="px-3 py-2 text-right">
                {e.pico.afectadas} de {e.pico.miden}
              </td>
              <td className="px-3 py-2 text-right">{e.pico.incendios === null ? "" : e.pico.incendios.toLocaleString("es-CO")}</td>
              <td className="px-5 py-2">
                <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium [print-color-adjust:exact] ${LECTURAS[e.lectura][1]}`}>{LECTURAS[e.lectura][0]}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Extenso>
  );
}
