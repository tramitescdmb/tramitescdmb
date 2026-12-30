import type { ReactNode } from "react";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { reunir, type FuenteExterna, type Parte, type TablaBase } from "@/lib/red-monitoreo-origen";
import { Formula } from "@/components/red-monitoreo/Formula";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { Icono } from "@/components/red-monitoreo/iconos";

const Titulo = ({ children }: { children: string }) => (
  <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
    <Icono de={children} className="h-4 w-4 text-cdmb-600" />
    {children}
  </h3>
);

function Cuadro({ columnas, filas }: { columnas: string[]; filas: { clave: string; celdas: ReactNode[] }[] }) {
  return (
    <div className="mt-2 overflow-x-auto rounded-md border border-stone-200">
      <table className="w-full text-xs leading-relaxed">
        <thead className="border-b border-stone-200 bg-stone-50 text-left text-stone-600">
          <tr>{columnas.map((c) => <th key={c} scope="col" className="px-3 py-2 font-medium">{c}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-stone-100 align-top text-stone-700">
          {filas.map((f) => (
            <tr key={f.clave} className="print:break-inside-avoid">
              {f.celdas.map((c, i) => (i ? <td key={i} className="px-3 py-2">{c}</td> : <th key={i} scope="row" className="px-3 py-2 text-left font-medium text-stone-900">{c}</th>))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Codigo = ({ children }: { children: string }) => <code className="break-words font-mono text-[11px] text-stone-900">{children}</code>;

/** Las tablas y los campos de la base institucional. Solo las ve el administrador. */
export const TablasBase = ({ tablas, usan, titulo = "Tablas y campos de la base institucional" }: { tablas: TablaBase[]; usan?: string[][]; titulo?: string }) => (
  <section>
    <Titulo>{titulo}</Titulo>
    <Cuadro
      columnas={["Tabla", "Campo", "Dato que aporta", ...(usan ? ["Se usa en"] : [])]}
      filas={tablas.map((t, i) => ({ clave: `${t.tabla}|${t.campo}`, celdas: [<Codigo key="t">{t.tabla}</Codigo>, <Codigo key="c">{t.campo}</Codigo>, t.que, ...(usan ? [usan[i].join(", ")] : [])] }))}
    />
  </section>
);

/** Los datos que no son de la CDMB, con la entidad que los publica y el enlace. */
export const FuentesExternas = ({ fuentes }: { fuentes: FuenteExterna[] }) => (
  <section>
    <Titulo>Datos de otras entidades</Titulo>
    <Cuadro
      columnas={["Entidad", "Dato que aporta", "Actualización"]}
      filas={fuentes.map((f) => ({
        clave: f.entidad,
        celdas: [<a key="e" href={f.enlace} target="_blank" rel="noreferrer" className="text-cdmb-700 hover:underline">{f.entidad}</a>, f.que, f.actualiza],
      }))}
    />
  </section>
);

/** Registros, tablas, fórmulas y entidades de varios resultados, cada cosa una sola vez. `sin`: fórmulas que la pantalla ya explica. */
export async function CuerpoOrigen({ partes, externas = [], sin = [], nota }: { partes: Parte[]; externas?: FuenteExterna[]; sin?: string[]; nota?: string }) {
  const { verTablas } = await accesoRedMonitoreo();
  const r = reunir(partes);
  const formulas = r.formulas.filter(({ x }) => !sin.includes(x.latex));
  const fuentes = [...externas, ...r.externas.filter((e) => !externas.some((x) => x.entidad === e.entidad))];
  const varias = partes.length > 1;
  return (
    <div className="space-y-6">
      {partes.length > 0 && (
        <section>
          <Titulo>Registros usados</Titulo>
          <Cuadro columnas={["Resultado", "Registros"]} filas={r.registros.map(({ usa, usan }) => ({ clave: usa, celdas: [usan.join(", "), usa] }))} />
        </section>
      )}
      {r.tablas.length > 0 &&
        (verTablas ? <TablasBase tablas={r.tablas.map(({ x }) => x)} usan={varias ? r.tablas.map((t) => (t.usan.length === partes.length ? ["Todos los resultados"] : t.usan)) : undefined} /> : <p className="text-xs text-stone-600">Fuente de las mediciones: base institucional de la CDMB.</p>)}
      {formulas.length > 0 && (
        <section>
          <Titulo>Fórmulas</Titulo>
          <div className="mt-2 grid gap-3 lg:grid-cols-2">
            {formulas.map(({ x, usan }) => (
              <div key={`${x.latex}${x.explica}`} className="min-w-0 space-y-1 rounded-md border border-stone-200 px-4 py-3 print:break-inside-avoid">
                <Formula latex={x.latex} />
                <p className="text-xs leading-relaxed text-stone-700">{x.explica}</p>
                {varias && usan.length < partes.length && <p className="text-xs text-stone-600">Se usa en: {usan.join(", ")}.</p>}
              </div>
            ))}
          </div>
        </section>
      )}
      {nota && <p className="text-xs text-stone-600">{nota}</p>}
      {fuentes.length > 0 && <FuentesExternas fuentes={fuentes} />}
    </div>
  );
}

/** El único desplegable de la pantalla, siempre al final. */
export async function OrigenDatos({ partes, nota, className }: { partes: (Parte | false | null | undefined)[]; nota?: string; className?: string }) {
  const { verTablas } = await accesoRedMonitoreo();
  const suyas = partes.filter((p): p is Parte => Boolean(p));
  if (!suyas.length) return null;
  return (
    <Plegado opcional id="sustento" className={className} titulo={`Sustento técnico: ${verTablas ? "tablas" : "datos"}${suyas.some(([, o]) => o.formulas.length) ? `${verTablas ? ", campos" : ""} y fórmulas` : verTablas ? " y campos" : " usados"}`}>
      <CuerpoOrigen partes={suyas} nota={nota} />
    </Plegado>
  );
}
