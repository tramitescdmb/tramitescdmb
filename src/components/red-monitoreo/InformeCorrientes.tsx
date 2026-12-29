import type { ReactNode } from "react";
import { ClipboardCheck, Droplets, FlaskConical } from "lucide-react";
import { FICHAS_INFORMES } from "@/lib/red-monitoreo-fichas";
import { TarjetaTablero } from "@/components/tablero";
import { categoriaAgua, CATEGORIAS_AGUA, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { estadoIcotro, gradoIco, GRADOS_ICO, textoFosforo } from "@/lib/red-monitoreo-ico";
import { nombrePeriodo } from "@/lib/red-monitoreo-informe";
import { ICOS, lecturaIca7, lecturaIcos, lecturaObjetivos, type InformeAgua, type PuntoInforme } from "@/lib/red-monitoreo-informe-agua";
import { fechaTexto, plural } from "@/lib/red-monitoreo-formato";
import { claseCumplimiento, CUMPLE, NO_CUMPLE, PARCIAL } from "@/lib/red-monitoreo-rios";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { Lecturas } from "@/components/red-monitoreo/Destacado";
import { Extenso } from "@/components/red-monitoreo/Extenso";

type Clase = { fondo: string; texto: string };

function Celda({ clase, titulo, children }: { clase?: Clase; titulo?: string; children?: ReactNode }) {
  return (
    <td title={titulo} className={`px-2 py-1.5 text-center whitespace-nowrap tabular-nums ${clase ? "font-medium [print-color-adjust:exact]" : "text-stone-500"}`} style={clase && { backgroundColor: clase.fondo, color: clase.texto }}>
      {children ?? "ND"}
    </td>
  );
}

function CeldaIca7({ valor }: { valor: number | null }) {
  return valor === null ? <Celda /> : <Celda clase={CATEGORIAS_AGUA[categoriaAgua(valor)]}>{textoIca7(valor)}</Celda>;
}

function Tabla({ columnas, puntos, fila }: { columnas: string[]; puntos: PuntoInforme[]; fila: (p: PuntoInforme) => ReactNode }) {
  return (
    <Extenso total={plural(puntos.length, "punto", "puntos")}>
      <table className="w-full border-separate border-spacing-0.5 text-sm">
        <thead className="sticky top-0 bg-white text-xs text-stone-600">
          <tr>
            <th scope="col" className="py-2 pr-3 text-left font-medium">
              Corriente
            </th>
            <th scope="col" className="py-2 pr-3 text-left font-medium">
              Punto
            </th>
            {columnas.map((c) => (
              <th key={c} scope="col" className="px-1.5 py-2 text-center font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {puntos.map((p) => (
            <tr key={p.id}>
              <td className="py-1.5 pr-3 text-stone-600">{p.corriente.nombre}</td>
              <th scope="row" title={p.nombre} className="py-1.5 pr-3 text-left font-normal whitespace-nowrap text-stone-900">
                {p.codigo}
              </th>
              {fila(p)}
            </tr>
          ))}
        </tbody>
      </table>
    </Extenso>
  );
}

const Leyenda = ({ clases }: { clases: { nombre: string; rango?: string; fondo: string }[] }) => (
  <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
    {clases.map((c) => (
      <li key={c.nombre} className="flex items-center gap-1.5">
        <span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: c.fondo }} aria-hidden />
        {c.rango ? `${c.nombre} (${c.rango})` : c.nombre}
      </li>
    ))}
  </ul>
);

export function InformeCorrientes({ informe }: { informe: InformeAgua }) {
  const { puntos, anteriores, evaluables } = informe;
  const conIca7 = puntos.filter((p) => p.ica7);
  const conIco = puntos.filter((p) => p.fosforo || ICOS.some((i) => p.icos[i.codigo]));
  const evaluados = puntos.filter((p) => p.cumplimiento.some(Boolean));
  const usados = evaluables.map((e, i) => ({ ...e, i })).filter((e) => evaluados.some((p) => p.cumplimiento[e.i]));
  const previos = anteriores.map((r) => nombrePeriodo(r).replace(/^Año /, ""));
  return (
    <UnoALaVez
      rotulo="Contenido del informe del agua"
      resultados={[
        { nombre: "ICA7, calidad del agua", icono: "ICA7", contenido: (
      <TarjetaTablero icon={Droplets} titulo="ICA7, índice de calidad del agua del IDEAM" descripcion="De 0, muy mala, a 1, buena" detalle={FICHAS_INFORMES.ica7}>
        <Lecturas textos={lecturaIca7(informe)} />
        {conIca7.length > 0 && (
          <>
            <Tabla
              columnas={[...previos.map((n) => `ICA7 ${n}`), "ICA7 del periodo", "Categoría", "ICA7 mínimo", "Muestras"]}
              puntos={conIca7}
              fila={(p) => (
                <>
                  {previos.map((n, i) => (
                    <CeldaIca7 key={n} valor={p.anteriores[i]} />
                  ))}
                  <CeldaIca7 valor={p.ica7!.media} />
                  <td className="px-3 py-1.5 text-center text-stone-800">{CATEGORIAS_AGUA[categoriaAgua(p.ica7!.media)].nombre}</td>
                  <Celda clase={CATEGORIAS_AGUA[categoriaAgua(p.ica7!.minimo.valor)]} titulo={fechaTexto(p.ica7!.minimo.fecha)}>
                    {textoIca7(p.ica7!.minimo.valor)}
                  </Celda>
                  <td className="px-3 py-1.5 text-center tabular-nums text-stone-800">{p.ica7!.muestras}</td>
                </>
              )}
            />
            <Leyenda clases={[...CATEGORIAS_AGUA].reverse()} />
          </>
        )}
      </TarjetaTablero>
        ) },
        { nombre: "Índices de contaminación", icono: "red-indices-contaminacion", contenido: (
      <TarjetaTablero icon={FlaskConical} titulo="Índices de contaminación ICOMI, ICOMO, ICOSUS e ICOTRO" descripcion="Metodología de Ramírez, Restrepo y Viña (1997). De 0, ninguna contaminación, a 1, muy alta" detalle={FICHAS_INFORMES.icos}>
        <Lecturas textos={lecturaIcos(informe)} />
        {conIco.length > 0 && (
          <>
            <Tabla
              columnas={["ICOMI, mineralización", "ICOMO, materia orgánica", "ICOSUS, sólidos suspendidos", "ICOTRO, fósforo total (mg/L)"]}
              puntos={conIco}
              fila={(p) => (
                <>
                  {ICOS.map(({ codigo }) => {
                    const v = p.icos[codigo]?.media;
                    if (v === undefined) return <Celda key={codigo} />;
                    return (
                      <Celda key={codigo} clase={gradoIco(v)}>
                        {textoIca7(v)} {gradoIco(v).nombre}
                      </Celda>
                    );
                  })}
                  {p.fosforo ? (
                    <Celda clase={estadoIcotro(p.fosforo.media)}>
                      {estadoIcotro(p.fosforo.media).nombre} ({textoFosforo(p.fosforo.media)})
                    </Celda>
                  ) : (
                    <Celda />
                  )}
                </>
              )}
            />
            <Leyenda clases={[...GRADOS_ICO]} />
          </>
        )}
        <p className="mt-2 text-xs text-stone-600">ND: sin muestras con todas las variables del índice.</p>
      </TarjetaTablero>
        ) },
        { nombre: "Objetivos de calidad", icono: "Objetivos de calidad", contenido: (
      <TarjetaTablero icon={ClipboardCheck} titulo="Objetivos de calidad" detalle={FICHAS_INFORMES.objetivos}>
        <Lecturas textos={lecturaObjetivos(informe)} />
        {evaluados.length > 0 && (
          <>
            <Tabla
              columnas={["Tramo", ...usados.map((e) => e.nombre)]}
              puntos={evaluados}
              fila={(p) => (
                <>
                  <td className="px-3 py-1.5 text-center text-stone-800">{p.tramo!.clave}</td>
                  {usados.map((e) => {
                    const c = p.cumplimiento[e.i];
                    if (!c) return <td key={e.codigo} />;
                    return (
                      <Celda key={e.codigo} clase={claseCumplimiento(c.cumplen, c.total)}>
                        {c.cumplen} de {c.total}
                      </Celda>
                    );
                  })}
                </>
              )}
            />
            <Leyenda clases={[CUMPLE, PARCIAL, NO_CUMPLE]} />
          </>
        )}
      </TarjetaTablero>
        ) },
      ]}
    />
  );
}
