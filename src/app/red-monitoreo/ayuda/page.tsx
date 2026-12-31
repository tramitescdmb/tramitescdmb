import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { guiaPermitida } from "@/lib/asistente/buscador";
import type { Capacidad, Guia } from "@/lib/asistente/guias";
import { guiaGrupo } from "@/lib/asistente/guias-secciones";
import { gruposDe } from "@/lib/asistente/secciones";
import { GUIAS_RED, TEMAS_RED } from "@/lib/asistente/guias-red-monitoreo";
import { CATEGORIAS_ICA, CONTAMINANTES_NIVEL, cortesIca, PARAMETROS, umbralesNivel, type Red } from "@/lib/red-monitoreo";
import { explicarParametro } from "@/lib/red-monitoreo-parametros";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { FICHA_AYUDA } from "@/lib/red-monitoreo-fichas";
import { ESTADOS_ICOTRO, EXPLICACION_ICO, GRADOS_ICO } from "@/lib/red-monitoreo-ico";
import { NIVELES } from "@/lib/red-monitoreo-niveles";
import { capacidadesAyudaRed } from "@/lib/red-monitoreo-permisos";
import { TECNICAS } from "@/lib/red-monitoreo-tecnicas";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { EscalaIca7 } from "@/components/red-monitoreo/EscalaIca7";
import { Formula } from "@/components/red-monitoreo/Formula";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { Icono } from "@/components/red-monitoreo/iconos";

export const metadata: Metadata = { title: "Ayuda — Red de monitoreo — CDMB" };

const n = (x: number) => x.toLocaleString("es-CO");

type Color = { fondo: string; texto: string };

function Tabla({ columnas, filas }: { columnas: ReactNode[]; filas: { clave: string; color?: Color; celdas: ReactNode[] }[] }) {
  return (
    <div className="mt-3 overflow-x-auto rounded-md border border-stone-200">
      <table className="w-full text-sm">
        <thead className="border-b border-stone-200 bg-stone-50 text-left text-xs text-stone-600">
          <tr>
            {columnas.map((c, i) => (
              <th key={i} scope="col" className="px-3 py-2 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {filas.map((f) => (
            <tr key={f.clave}>
              <th scope="row" className="px-3 py-1.5 text-left font-medium text-stone-800 [print-color-adjust:exact]" style={f.color && { backgroundColor: f.color.fondo, color: f.color.texto }}>
                {f.clave}
              </th>
              {f.celdas.map((c, i) => (
                <td key={i} className="px-3 py-1.5 tabular-nums text-stone-800">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CategoriasAire() {
  const cortes = CONTAMINANTES_NIVEL.map((c) => ({ ...c, tramos: cortesIca(c.ica) }));
  return (
    <>
      <Tabla
        columnas={["Categoría", "ICA del aire", ...cortes.map((c) => `${c.nombre}, ${c.tiempo}`)]}
        filas={CATEGORIAS_ICA.map((k, i) => ({
          clave: k.nombre,
          color: k,
          celdas: [k.rango, ...cortes.map(({ tramos }) => (tramos[i][0] === tramos[i][1] ? `${n(tramos[i][0])} o más` : `${n(tramos[i][0])} a ${n(tramos[i][1])}`))],
        }))}
      />
      <p className="mt-1 text-xs text-stone-500">Resolución 2254 de 2017, artículo 20 y tabla 6. Concentraciones en µg/m³.</p>
      <div className="mt-3 rounded-md bg-stone-50 px-3 py-1 [print-color-adjust:exact]">
        {TECNICAS.indiceAire.formulas.map((f) => (
          <Formula key={f.latex} latex={f.latex} />
        ))}
      </div>
      <p className="mt-1 text-sm text-stone-800">{TECNICAS.indiceAire.formulas[0].explica}</p>
      <p className="mt-1 text-xs text-stone-600">{TECNICAS.indiceAire.donde}</p>
    </>
  );
}

function LimitesAire() {
  const filas = PARAMETROS.filter((p) => p.red === "AIRE" && (p.limite || p.limiteAnual));
  return (
    <>
    <Tabla
      columnas={["Contaminante", "Tiempo de exposición", "Límite", "Límite anual", "Desde el 1 de enero de 2030"]}
      filas={filas.map((p) => ({
        clave: p.nombre,
        celdas: [p.limite ? (p.exposicion ?? "24 horas") : "Anual", p.limite && `${n(p.limite.valor)} µg/m³`, p.limiteAnual && `${n(p.limiteAnual)} µg/m³`, p.limiteAnual2030 ? `${n(p.limiteAnual2030)} µg/m³ anual` : p.limite2030 && `${n(p.limite2030)} µg/m³ en 24 horas`],
      }))}
    />
    <p className="mt-1 text-xs text-stone-500">Resolución 2254 de 2017: artículo 2, tabla 1 y parágrafo 1; artículo 3, tabla 2.</p>
    </>
  );
}

function RangosNiveles() {
  return (
    <>
    <Tabla
      columnas={["Contaminante", "Tiempo de exposición", ...NIVELES.map((k) => k.nombre)]}
      filas={CONTAMINANTES_NIVEL.map((c) => {
        const [p, a, e] = umbralesNivel(c.ica);
        return { clave: c.nombre, celdas: [c.tiempo, `${n(p)} a ${n(a - 1)}`, `${n(a)} a ${n(e - 1)}`, `${n(e)} o más`] };
      })}
    />
    <p className="mt-1 text-xs text-stone-500">Resolución 2254 de 2017, artículo 10 y tabla 4. Concentraciones en µg/m³.</p>
    </>
  );
}

function Ica7() {
  return (
    <div className="mt-3">
      <EscalaIca7 />
      <div className="mt-3 rounded-md bg-stone-50 px-3 py-1 [print-color-adjust:exact]">
        <Formula latex={TECNICAS.categoriasAgua.formulas[0].latex} />
      </div>
      <p className="mt-1 text-sm text-stone-800">{TECNICAS.categoriasAgua.formulas[0].explica}</p>
      <p className="mt-1 text-xs text-stone-600">{TECNICAS.categoriasAgua.donde.replace(/; K:.*$/, ".")}</p>
    </div>
  );
}

function Icos() {
  return (
    <>
      <div className="mt-3 grid gap-3 lg:grid-cols-2 print:grid-cols-2">
        {EXPLICACION_ICO.map((x) => (
          <section key={x.sigla} className="min-w-0 break-inside-avoid rounded-md border border-stone-200 px-4 py-3">
            <h4 className="font-semibold text-stone-900">
              {x.sigla} <span className="font-normal text-stone-600">· {x.nombre}</span>
            </h4>
            <p className="mt-1 text-sm text-stone-800">{x.mide}</p>
            {x.formulas.length > 0 && (
              <div className="mt-2 rounded-md bg-stone-50 px-3 py-1 [print-color-adjust:exact]">
                {x.formulas.map((f) => (
                  <Formula key={f} latex={f} />
                ))}
              </div>
            )}
            <p className="mt-2 text-xs text-stone-600">{x.donde}</p>
          </section>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2 print:grid-cols-2">
        <Tabla columnas={["Grado de contaminación", "ICOMI, ICOMO e ICOSUS"]} filas={GRADOS_ICO.map((k) => ({ clave: k.nombre, color: k, celdas: [k.rango.replace(/^m/, "M")] }))} />
        <Tabla columnas={["Estado trófico (ICOTRO)", "Fósforo total, mg/L"]} filas={ESTADOS_ICOTRO.map((k) => ({ clave: k.nombre, color: k, celdas: [k.rango] }))} />
      </div>
      <p className="mt-1 text-xs text-stone-500">Ramírez, Restrepo y Viña (1997). Rangos del Informe Anual de Calidad de Agua 2025 de la CDMB, tablas 8 y 9.</p>
    </>
  );
}

function Definiciones({ red }: { red: Red }) {
  return (
      <dl className="mt-3 gap-x-8 text-sm md:columns-2 print:columns-2">
        {PARAMETROS.filter((p) => p.red === red).map((p) => (
          <div key={p.codigo} className="break-inside-avoid border-b border-stone-100 py-2">
            <dt className="font-medium text-stone-900">{p.nombre}</dt>
            <dd className="text-stone-700">{explicarParametro(red, p.codigo)}</dd>
          </div>
        ))}
      </dl>
  );
}

const PARAMETROS_DE: Record<Red, string> = { AIRE: "Parámetros del aire", MDC: "Parámetros del agua", RHC: "Parámetros de lluvia, temperatura y nivel" };

const REFERENCIA: Record<string, () => ReactNode> = {
  "red-ica-aire": CategoriasAire,
  "red-limites-aire": LimitesAire,
  "red-niveles": RangosNiveles,
  "red-ica7": Ica7,
  "red-indices-contaminacion": Icos,
};

function Articulo({ guia, tema, red }: { guia: Guia; tema: string; /** La definición de los parámetros sale por red. */ red?: Red }) {
  const Referencia = REFERENCIA[guia.id] as (() => ReactNode) | undefined;
  // En los índices, la referencia ya trae lo que la guía del asistente resume en pasos.
  const pasos = guia.id === "red-indices-contaminacion" ? [] : (guia.pasos ?? []);
  const enlaces = guia.enlaces?.filter((e) => !e.href.startsWith("/red-monitoreo/ayuda")) ?? [];
  const Lista = guia.sinOrden || guia.id === "red-vistas" ? "ul" : "ol";
  return (
    <article id={red && red !== "AIRE" ? `${guia.id}-${red}` : guia.id} className={`scroll-mt-20 rounded-md border border-stone-200 bg-white px-5 py-4 ${Referencia || red ? "" : "break-inside-avoid"}`}>
      <p className="text-xs text-stone-600">{tema}</p>
      <h3 className="mt-0.5 flex items-center gap-2 text-lg font-semibold text-stone-900"><Icono de={guia.id} className="h-5 w-5 text-cdmb-600" />{red ? PARAMETROS_DE[red] : guia.titulo}</h3>
      <p className="mt-1 text-sm text-stone-800">{guia.respuesta}</p>
      {pasos.length > 0 && (
        <Lista className={`mt-2 space-y-1 pl-5 text-sm text-stone-800 ${Lista === "ul" ? "list-disc" : "list-decimal"}`}>
          {pasos.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </Lista>
      )}
      {red && <Definiciones red={red} />}
      {Referencia && <Referencia />}
      {guia.nota && <p className="mt-2 text-xs text-stone-600">{guia.nota}</p>}
      {enlaces.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm print:hidden">
          {enlaces.map((e) => (
            <Link key={e.href} prefetch={false} href={e.href} className="font-medium text-cdmb-700 hover:underline">
              {e.texto}
            </Link>
          ))}
        </p>
      )}
    </article>
  );
}

export default async function AyudaRedPage() {
  const acceso = await accesoRedMonitoreo();
  if (!acceso.puede) return null;
  const capacidades = capacidadesAyudaRed(acceso);
  const permitidas = new Map(GUIAS_RED.filter((g) => guiaPermitida(g, { puede: () => true, tiene: (c) => capacidades.includes(c) })).map((g) => [g.id, g]));
  const porTema = TEMAS_RED.map((t) => ({ titulo: t.titulo, guias: t.guias.flatMap((id) => permitidas.get(id) ?? []) }));
  const secciones = { titulo: "Contenido de cada sección", guias: gruposDe("RED_MONITOREO", (c: Capacidad) => capacidades.includes(c)).map((g) => ({ ...guiaGrupo("RED_MONITOREO", g), titulo: `Sección ${g.nombre}` })) };
  const temas = [porTema[0]!, secciones, ...porTema.slice(1)];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <TituloVista titulo="Ayuda" muestra={FICHA_AYUDA} />
        <div className="print:hidden">
          <BotonImprimir texto="Guardar en PDF" />
        </div>
      </div>
      <UnoALaVez rotulo="Temas de ayuda" resultados={temas.flatMap((t) => t.guias.flatMap((g) => g.id === "red-parametros" ? (Object.keys(PARAMETROS_DE) as Red[]).map((red) => ({ nombre: PARAMETROS_DE[red], icono: g.id, grupo: t.titulo, contenido: <Articulo guia={g} tema={t.titulo} red={red} /> })) : [{ nombre: g.titulo.replace(/: algoritmo y qué demuestra$/, ""), icono: g.menu ? g.titulo.replace("Sección ", "") : g.id, grupo: t.titulo, contenido: <Articulo guia={g} tema={t.titulo} /> }]))} />
    </div>
  );
}
