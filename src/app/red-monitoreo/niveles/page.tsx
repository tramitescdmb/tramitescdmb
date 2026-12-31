import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, ListChecks, MapPin, TriangleAlert } from "lucide-react";
import { CONTAMINANTES_NIVEL, REDES, sumarDias, umbralesNivel } from "@/lib/red-monitoreo";
import { accesoRedMonitoreo, direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";
import { comentarioNiveles } from "@/lib/red-monitoreo-comentarios";
import { fechaTexto, intervalo, plural } from "@/lib/red-monitoreo-formato";
import { consultarNiveles } from "@/lib/red-monitoreo-vistas";
import { diasPorAnio, NIVELES } from "@/lib/red-monitoreo-niveles";
import { ColumnasApiladas } from "@/components/charts/ColumnasApiladas";
import { TarjetaTablero } from "@/components/tablero";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { resultadoComentario } from "@/components/red-monitoreo/Comentario";
import { BotonConsultar, CoberturaPeriodo, SelectorConDatos } from "@/components/red-monitoreo/Cobertura";
import { coberturaRed } from "@/lib/red-monitoreo-cobertura";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { BotonesDescarga } from "@/components/red-monitoreo/Descargas";
import { EncabezadoImpreso } from "@/components/red-monitoreo/EncabezadoInforme";
import { SelectorEstaciones } from "@/components/red-monitoreo/SelectorEstaciones";
import { FICHAS_NIVELES } from "@/lib/red-monitoreo-fichas";
import { EncabezadoCumplimiento } from "@/components/red-monitoreo/Cumplimiento";
import { HOJA } from "@/components/red-monitoreo/Marco";
import { Icono } from "@/components/red-monitoreo/iconos";
import { OrigenDatos } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN } from "@/lib/red-monitoreo-origen";

export const metadata: Metadata = { title: "Episodios de contaminación del aire — CDMB" };

const ORDEN = ["Primer nivel", "Segundo nivel", "Tercer nivel, el más grave"];
const cifra = (n: number, decimales = 0) => n.toLocaleString("es-CO", { maximumFractionDigits: decimales });

function Nivel({ n }: { n: number }) {
  const { nombre, fondo, texto } = NIVELES[n - 1];
  return (
    <span className="whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium [print-color-adjust:exact]" style={{ backgroundColor: fondo, color: texto }}>
      {nombre}
    </span>
  );
}

export default async function NivelesPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { descarga } = await accesoRedMonitoreo();
  if (!descarga) redirect("/red-monitoreo");
  const sp = await searchParams;
  const r = await consultarNiveles(sp);

  if (!r) {
    return (
      <div className={HOJA}>
        <EncabezadoCumplimiento vista="niveles" episodios />
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos por hora registrados.</p>
        <Rangos />
      </div>
    );
  }

  const { contaminantes, elegido, estaciones, estacionesRed, limites, meses, marcadas, disponible, periodo, lista, miden, nombre, corto } = r;
  const consultado = periodo.clave === "todo" ? limites : { desde: periodo.desde, hasta: periodo.hasta };
  const cubiertas = await coberturaRed("AIRE", consultado);
  const picos = (xs: { codigo: string }[]) => xs.map((x) => `PICO${x.codigo}`);
  const filas = marcadas.length ? marcadas : estaciones;
  const columnas = elegido ? [elegido] : contaminantes;
  const nombreContaminante = elegido?.nombre ?? "Todos los contaminantes";
  const seleccion = marcadas.length ? marcadas.map((e) => e.id) : [];

  return (
    <div className={HOJA}>
      <EncabezadoCumplimiento vista="niveles" episodios />
      <CoberturaPeriodo key={direccionRed({ contaminante: elegido?.codigo, estacion: seleccion, desde: periodo.desde, hasta: periodo.hasta })} red="AIRE" inicial={cubiertas} periodo={consultado} parametros={picos(columnas)}>
        <form action="/red-monitoreo/niveles" className="grid gap-3 rounded-md border border-stone-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-5 print:hidden">
          <CampoPeriodo desde={periodo.desde} hasta={periodo.hasta} clave={periodo.clave} disponible={disponible} limites={limites} meses={meses} />
          <SelectorConDatos name="contaminante" rotulo="Contaminante" defecto={elegido?.codigo ?? ""} opciones={[{ valor: "", nombre: "Todos", parametros: picos(contaminantes) }, ...contaminantes.map((c) => ({ valor: c.codigo, nombre: c.nombre, parametros: picos([c]) }))]} />
          <SelectorEstaciones opciones={estacionesRed.map(({ id, nombre, municipio }) => ({ id, nombre, municipio }))} elegidas={seleccion} />
          <BotonConsultar />
        </form>
      </CoberturaPeriodo>

      <EncabezadoImpreso
        filas={[
          ["Red", REDES.AIRE.nombre],
          ["Contaminante", nombreContaminante],
          ["Estaciones", marcadas.length ? marcadas.map((e) => e.nombre).join(", ") : `Todas (${estaciones.length})`],
          ["Periodo consultado", intervalo(periodo.desde, periodo.hasta)],
          ["Fuente", REDES.AIRE.fuente],
        ]}
      />
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-stone-900"><Icono de="Episodios del periodo" className="h-5 w-5 text-cdmb-600" />{lista.length ? plural(lista.length, "episodio", "episodios") : "Sin episodios"}</h2>
          <p className="text-sm text-stone-600">
            {nombreContaminante}, {intervalo(periodo.desde, periodo.hasta)}
          </p>
        </div>
        <BotonesDescarga csv={`/api/red-monitoreo/niveles?${direccionRed({ contaminante: elegido?.codigo, estacion: seleccion, desde: periodo.desde, hasta: periodo.hasta })}`} />
      </section>

      <ul className="grid gap-3 sm:grid-cols-3 print:grid-cols-3">
        {NIVELES.map((n, i) => {
          const total = lista.filter((e) => e.nivel === i + 1).length;
          return (
            <li key={n.nombre} className="overflow-hidden rounded-md border border-stone-200 bg-white">
              <p className="px-4 py-2 text-sm font-semibold [print-color-adjust:exact]" style={{ backgroundColor: n.fondo, color: n.texto }}>
                {n.nombre}
              </p>
              <div className="px-4 py-3">
                <p className="text-2xl font-semibold tabular-nums text-stone-900">
                  {cifra(total)} <span className="text-sm font-normal text-stone-600">{total === 1 ? "episodio" : "episodios"}</span>
                </p>
                <p className="mt-1 text-sm text-stone-600">
                  {ORDEN[i]}
                </p>
              </div>
            </li>
          );
        })}
      </ul>

      <UnoALaVez
        rotulo="Resultados de los episodios"
        resultados={[
          { nombre: "Nivel máximo por estación", icono: "Por estación", contenido: (
      <TarjetaTablero icon={MapPin} titulo="Nivel máximo alcanzado por estación" descripcion={intervalo(periodo.desde, periodo.hasta)} detalle={FICHAS_NIVELES.estaciones} sinRelleno>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-stone-200 text-left text-xs text-stone-500">
              <tr>
                <th scope="col" className="px-5 py-2 font-medium">
                  Estación
                </th>
                {columnas.map((c) => (
                  <th key={c.codigo} scope="col" className="px-3 py-2 font-medium">
                    {c.nombre}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filas.map((f) => (
                <tr key={f.id}>
                  <th scope="row" className="px-5 py-2 text-left font-normal text-stone-800">
                    {f.nombre}
                  </th>
                  {columnas.map((c) => {
                    const propios = lista.filter((e) => e.estacionId === f.id && e.contaminante === c.codigo);
                    return (
                      <td key={c.codigo} className="px-3 py-2 text-xs text-stone-500">
                        {propios.length ? (
                          <>
                            <Nivel n={Math.max(...propios.map((e) => e.nivel))} />
                            <span className="mt-1 block text-stone-600">{plural(propios.length, "episodio", "episodios")}</span>
                          </>
                        ) : miden.has(`${f.id}|${c.codigo}`) ? (
                          "Sin episodios"
                        ) : (
                          "No se mide"
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TarjetaTablero>
          ) },
          ...resultadoComentario(comentarioNiveles({ lista, rango: periodo, nombre: corto })),
          { nombre: "Registro de episodios", icono: "Episodios del periodo", contenido: (
      <TarjetaTablero
        icon={TriangleAlert}
        tono="ambar"
        titulo="Registro de episodios"
        descripcion={`Datos hasta el ${fechaTexto(disponible.hasta)}`}
        detalle={FICHAS_NIVELES.episodios}
        sinRelleno
      >
        {lista.length === 0 ? (
          <p className="px-5 py-6 text-sm text-stone-600">Ninguno en el periodo.</p>
        ) : (
          <Extenso total={plural(lista.length, "episodio", "episodios")}>
            <table className="w-full text-sm">
              <thead className="border-b border-stone-200 text-left text-xs text-stone-500">
                <tr>
                  {["Fechas", "Estación", "Contaminante", "Nivel más alto"].map((t) => (
                    <th key={t} scope="col" className="px-3 py-2 font-medium first:pl-5">
                      {t}
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Mayor concentración (µg/m³)
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Horas en prevención o más
                  </th>
                  <th scope="col" className="px-5 py-2 font-medium">
                    Duró lo exigido para declararlo
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {lista.map((e) => {
                  const c = CONTAMINANTES_NIVEL.find((x) => x.codigo === e.contaminante)!;
                  const consulta = direccionRed({ red: "AIRE", parametro: c.ica, estacion: e.estacionId, desde: sumarDias(e.desde, -7), hasta: sumarDias(e.hasta, 7) });
                  return (
                    <tr key={`${e.estacionId}|${e.contaminante}|${e.desde}`}>
                      <td className="py-2 pl-5 pr-3 text-stone-800">
                        <Link prefetch={false} href={`/red-monitoreo?${consulta}`} className="hover:underline">
                          {e.desde === e.hasta ? fechaTexto(e.desde) : intervalo(e.desde, e.hasta)}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-stone-800">{nombre(e.estacionId)}</td>
                      <td className="px-3 py-2 text-stone-700">
                        {c.nombre}, {c.tiempo}
                      </td>
                      <td className="px-3 py-2">
                        <Nivel n={e.nivel} />
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-stone-800">{cifra(e.pico, 1)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-stone-800">{cifra(e.horas)}</td>
                      <td className="px-5 py-2 text-stone-700">{e.declaratoria ? (
                          <>
                            Sí, en <Nivel n={e.declaratoria} />
                          </>
                        ) : (
                          "No"
                        )}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Extenso>
        )}
      </TarjetaTablero>
          ) },
          { nombre: "Días por nivel", icono: "Evolución anual", contenido: (
      <TarjetaTablero icon={CalendarDays} titulo="Distribución de días por nivel" descripcion={`${nombreContaminante}, ${intervalo(periodo.desde, periodo.hasta)}`} detalle={FICHAS_NIVELES.dias}>
        <ColumnasApiladas
          ancho={1100}
          alto={220}
          datos={diasPorAnio(lista, periodo).map((a) => ({ etiqueta: a.anio, valores: a.dias }))}
          series={NIVELES.map((n) => ({ nombre: n.nombre, color: n.fondo }))}
          vacio="Ningún día alcanzó el nivel de prevención en el periodo."
        />
      </TarjetaTablero>
          ) },
          { nombre: "Rangos de cada nivel", icono: "Nivel más alto", contenido: (
            <Rangos />
          ) },
        ]}
      />
      <OrigenDatos partes={[["Nivel máximo por estación", ORIGEN.episodios()], ["Datos técnicos", ORIGEN.episodios()], ["Registro de episodios", ORIGEN.episodios()], ["Días por nivel", ORIGEN.episodiosDias()]]} nota="«Rangos de cada nivel» muestra los valores de la norma y no usa mediciones." />
    </div>
  );
}

function Rangos() {
  return (
    <TarjetaTablero icon={ListChecks} titulo="Rangos de concentración por nivel" descripcion="Resolución 2254 de 2017, artículo 10 y tabla 4, en µg/m³" detalle={FICHAS_NIVELES.rangos} sinRelleno>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 text-left text-xs text-stone-500">
            <tr>
              <th scope="col" className="px-5 py-2 font-medium">
                Contaminante
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Tiempo que se promedia
              </th>
              {NIVELES.map((n, i) => (
                <th key={n.nombre} scope="col" className="px-3 py-2">
                  <Nivel n={i + 1} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {CONTAMINANTES_NIVEL.map((c) => {
              const [p, a, e] = umbralesNivel(c.ica);
              return (
                <tr key={c.codigo}>
                  <td className="px-5 py-2 text-stone-800">{c.nombre}</td>
                  <td className="px-3 py-2 text-stone-700">{c.tiempo}</td>
                  <td className="px-3 py-2 tabular-nums text-stone-800">
                    {cifra(p)} a {cifra(a - 1)}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-stone-800">
                    {cifra(a)} a {cifra(e - 1)}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-stone-800">{cifra(e)} o más</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </TarjetaTablero>
  );
}
