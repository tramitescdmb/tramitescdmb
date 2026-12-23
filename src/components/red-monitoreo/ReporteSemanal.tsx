import { CATEGORIAS_ICA, HORAS_MINIMAS } from "@/lib/red-monitoreo";
import { mapaSemana, type MapaSemana } from "@/lib/red-monitoreo-mapa-semanal";
import type { EstacionSemana, ReporteSemana } from "@/lib/red-monitoreo-semanal";

export const ID_REPORTE = "reporte-semanal";

/** Los colores van fijos: el dibujo se descarga como imagen y allí no llegan las variables de estilo de la página. */
const VERDE = "#038f67";
const VERDE_OSCURO = "#026b4d";
const TINTA = "#1c1917";
const GRIS = "#57534e";
const LINEA = "#e7e5e4";
const LIMITE = "#dc2626";
const SERIE = "#0369a1";
const SIN_ACREDITAR = "#78716c";

const ANCHO = 1600;
const ALTO = 900;
const DIAS = ["L", "M", "M", "J", "V", "S", "D"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const diaCorto = (f: string) => `${Number(f.slice(8))} ${MESES_CORTOS[Number(f.slice(5, 7)) - 1]}`;

/** Con dos decimales, como los publica el SVCA. */
const cifra = (n: number) => n.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Método e incertidumbre que declara el SVCA en sus reportes. */
const METODO = "Medición automática en campo, según la norma EN 16450:2017.";
const INCERTIDUMBRE: Record<string, string> = { PM25: "Incertidumbre del PM2.5: 0,57 en cada estación." };

/** El SVG no parte los renglones: se cortan por número de letras. */
function renglones(texto: string, letras: number): string[] {
  const salida: string[] = [];
  for (const palabra of texto.split(" ")) {
    const ultimo = salida[salida.length - 1];
    if (ultimo !== undefined && ultimo.length + palabra.length < letras) salida[salida.length - 1] = `${ultimo} ${palabra}`;
    else salida.push(palabra);
  }
  return salida;
}

function eje(maximo: number): number[] {
  const paso = [5, 10, 20, 25, 50, 100, 200, 250, 500].find((p) => maximo / p <= 4) ?? 1000;
  return Array.from({ length: Math.ceil(maximo / paso) + 1 }, (_, i) => i * paso);
}

function Tarjeta({ x, y, w, h, titulo }: { x: number; y: number; w: number; h: number; titulo?: string }) {
  return (
    <>
      <rect x={x} y={y} width={w} height={h} rx={10} fill="#ffffff" stroke={LINEA} />
      {titulo && (
        <text x={x + 16} y={y + 27} fontSize={16} fontWeight={700} fill={TINTA}>
          {titulo}
        </text>
      )}
    </>
  );
}

function Numero({ x, y, n, r = 13 }: { x: number; y: number; n: number; r?: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={r} fill={VERDE} stroke="#ffffff" strokeWidth={2} />
      <text x={x} y={y + r * 0.38} textAnchor="middle" fontSize={r * 1.1} fontWeight={700} fill="#ffffff">
        {n}
      </text>
    </>
  );
}

function GraficaEstacion({ estacion: e, reporte, x, y, w, h }: { estacion: EstacionSemana; reporte: ReporteSemana; x: number; y: number; w: number; h: number }) {
  const { limite, contaminante } = reporte;
  const medidos = e.dias.flatMap((d) => (d.valor === null ? [] : [d.valor]));
  const marcas = eje(Math.max(limite, ...medidos) * 1.05);
  const [izq, der, arriba, abajo] = [x + 46, x + w - 22, y + (e.nota ? 84 : 70), y + h - 28];
  const px = (i: number) => izq + 22 + (i * (der - izq - 44)) / 6;
  const py = (v: number) => abajo - (v / marcas[marcas.length - 1]) * (abajo - arriba);
  const color = e.nota ? SIN_ACREDITAR : SERIE;
  const trazo = e.dias.map((d, i) => (d.valor === null ? "" : `${i > 0 && e.dias[i - 1].valor !== null ? "L" : "M"}${px(i)} ${py(d.valor)}`)).join("");
  return (
    <g>
      <Tarjeta x={x} y={y} w={w} h={h} />
      <Numero x={x + 28} y={y + 25} n={e.numero} />
      <text x={x + 50} y={y + 31} fontSize={17} fontWeight={700} fill={TINTA}>
        {e.nombre}
      </text>
      <g fontSize={12} fill={GRIS}>
        <line x1={x + 18} x2={x + 38} y1={y + 49} y2={y + 49} stroke={color} strokeWidth={2.5} />
        <text x={x + 44} y={y + 53}>{`${contaminante.sigla} (µg/m³)`}</text>
        <line x1={x + 142} x2={x + 162} y1={y + 49} y2={y + 49} stroke={LIMITE} strokeWidth={2.5} />
        <text x={x + 168} y={y + 53}>{w < 400 ? `Límite (${limite} µg/m³)` : `Nivel máximo permisible, 24 horas (${limite} µg/m³)`}</text>
        {e.nota && (
          <text x={x + 18} y={y + 69} fontStyle="italic">
            {e.nota}
          </text>
        )}
        {marcas.map((v) => (
          <g key={v}>
            <line x1={izq} x2={der} y1={py(v)} y2={py(v)} stroke={LINEA} />
            <text x={izq - 8} y={py(v) + 4} textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        {e.dias.map((d, i) => (
          <text key={d.fecha} x={px(i)} y={abajo + 18} textAnchor="middle">
            {diaCorto(d.fecha)}
          </text>
        ))}
      </g>
      <line x1={izq} x2={der} y1={py(limite)} y2={py(limite)} stroke={LIMITE} strokeWidth={2.5} />
      <path d={trazo} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
      {e.dias.map((d, i) => {
        if (d.valor === null) {
          return (
            <text key={d.fecha} x={px(i)} y={abajo - 8} textAnchor="middle" fontSize={12} fill={GRIS}>
              ND
            </text>
          );
        }
        // La cifra va encima del punto; si allí pasa la línea del límite, va debajo.
        const cruza = py(d.valor) - 26 < py(limite) + 2 && py(d.valor) + 2 > py(limite);
        return (
          <g key={d.fecha}>
            <circle cx={px(i)} cy={py(d.valor)} r={5} fill={d.categoria?.fondo ?? color} stroke={TINTA} strokeWidth={1}>
              <title>{`${diaCorto(d.fecha)}: ${cifra(d.valor)} µg/m³. ICA ${d.ica}, ${d.categoria?.nombre}`}</title>
            </circle>
            <text x={px(i)} y={py(d.valor) + (cruza ? 21 : -10)} textAnchor="middle" fontSize={13} fontWeight={700} fill={TINTA} stroke="#ffffff" strokeWidth={3} paintOrder="stroke">
              {cifra(d.valor)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** En la tabla y en la leyenda del mapa el nombre va sin «Estación», que ya se entiende, para que no se monte sobre las casillas. */
const sinPrefijo = (nombre: string) => nombre.replace(/^estaci[oó]n\s+/i, "");
/** Si aun así no cabe en `ancho`, el nombre se comprime; el ancho de una letra es una estimación. */
const ajustado = (texto: string, ancho: number, cuerpo: number) => (texto.length * cuerpo * 0.64 > ancho ? { textLength: ancho, lengthAdjust: "spacingAndGlyphs" as const } : {});

/** Pone el nombre de cada cabecera donde no tape una estación ni otro nombre: a la derecha, a la izquierda, debajo o encima. */
function rotulos(m: MapaSemana) {
  const ocupado = [...m.puntos.values()].map(([x, y]) => ({ x: x - 16, y: y - 16, w: 32, h: 32 }));
  return m.cabeceras.flatMap((c) => {
    const w = c.nombre.length * 8.2;
    const caja = [
      [c.x + 7, c.y - 8],
      [c.x - 7 - w, c.y - 8],
      [c.x - w / 2, c.y + 6],
      [c.x - w / 2, c.y - 22],
    ]
      .map(([x, y]) => ({ x, y, w, h: 16 }))
      .find((a) => ocupado.every((b) => a.x > b.x + b.w || b.x > a.x + a.w || a.y > b.y + b.h || b.y > a.y + a.h));
    if (!caja) return [];
    ocupado.push(caja);
    return [{ ...c, izquierda: caja.x, base: caja.y + 13 }];
  });
}

function Mapa({ estaciones, x, y, w, h }: { estaciones: EstacionSemana[]; x: number; y: number; w: number; h: number }) {
  const [mx, my, mw] = [x + 16, y + 40, w - 32];
  const mh = h - 40 - 14 - Math.ceil(estaciones.length / 2) * 24 - 8;
  const m = mapaSemana(estaciones, mw, mh);
  return (
    <g>
      <Tarjeta x={x} y={y} w={w} h={h} titulo="Ubicación de las estaciones" />
      <text x={x + w - 16} y={y + 26} textAnchor="end" fontSize={11} fill={GRIS}>
        Coordenadas planas MAGNA-SIRGAS, origen nacional
      </text>
      <clipPath id="recorte-mapa">
        <rect x={mx} y={my} width={mw} height={mh} rx={6} />
      </clipPath>
      <g clipPath="url(#recorte-mapa)">
        <rect x={mx} y={my} width={mw} height={mh} fill="#f1f5ee" />
        {m && (
          <g transform={`translate(${mx} ${my})`}>
            {m.este.map((g) => (
              <g key={g.valor}>
                <line x1={g.x} x2={g.x} y1={0} y2={mh} stroke="#d6d3d1" strokeWidth={0.7} />
                {g.x < mw - 46 && (
                  <text x={g.x + 3} y={mh - 5} fontSize={10} fill={GRIS}>
                    {g.valor}
                  </text>
                )}
              </g>
            ))}
            {m.norte.map((g) => (
              <g key={g.valor}>
                <line x1={0} x2={mw} y1={g.y} y2={g.y} stroke="#d6d3d1" strokeWidth={0.7} />
                {g.y > 14 && (
                  <text x={4} y={g.y - 3} fontSize={10} fill={GRIS}>
                    {g.valor}
                  </text>
                )}
              </g>
            ))}
            <path d={m.rios} fill="none" stroke="#7cb8dd" strokeWidth={1.8} />
            <path d={m.limites} fill="none" stroke={VERDE_OSCURO} strokeWidth={1.6} strokeDasharray="7 3" />
            {rotulos(m).map((c) => (
              <g key={c.nombre}>
                <circle cx={c.x} cy={c.y} r={3} fill={TINTA} />
                <text x={c.izquierda} y={c.base} fontSize={14} fontWeight={600} fill={TINTA} stroke="#ffffff" strokeWidth={3} paintOrder="stroke">
                  {c.nombre}
                </text>
              </g>
            ))}
            {estaciones.map((e) => {
              const p = m.puntos.get(e.id);
              return p && <Numero key={e.id} x={p[0]} y={p[1]} n={e.numero} />;
            })}
            <g transform={`translate(${mw - 26} 30)`} aria-label="Norte">
              <path d="M0 -18L8 10L0 4L-8 10Z" fill={TINTA} />
              <text y={25} textAnchor="middle" fontSize={13} fontWeight={700} fill={TINTA}>
                N
              </text>
            </g>
          </g>
        )}
      </g>
      {estaciones.map((e, i) => {
        const [cx, cy] = [x + 28 + (i % 2) * ((w - 32) / 2), my + mh + 22 + Math.floor(i / 2) * 24];
        return (
          <g key={e.id}>
            <Numero x={cx} y={cy - 4} n={e.numero} r={10} />
            <text x={cx + 17} y={cy + 1} fontSize={13} fill={TINTA} {...ajustado(sinPrefijo(e.nombre), (w - 32) / 2 - 34, 13)}>
              {sinPrefijo(e.nombre)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function TablaIca({ reporte, x, y, w, h }: { reporte: ReporteSemana; x: number; y: number; w: number; h: number }) {
  const { estaciones } = reporte;
  const columna = 48;
  const inicio = x + w - 16 - columna * 7;
  const fila = Math.min(38, (h - 74) / Math.max(1, estaciones.length));
  return (
    <g>
      <Tarjeta x={x} y={y} w={w} h={h} titulo={`Índice de calidad del aire (ICA) de ${reporte.contaminante.sigla}, 24 horas`} />
      {estaciones[0]?.dias.map((d, i) => (
        <text key={d.fecha} x={inicio + columna * (i + 0.5)} y={y + 56} textAnchor="middle" fontSize={13} fontWeight={700} fill={GRIS}>
          {`${DIAS[i]} ${Number(d.fecha.slice(8))}`}
        </text>
      ))}
      {estaciones.map((e, j) => {
        const cy = y + 66 + fila * j;
        return (
          <g key={e.id}>
            <text x={x + 16} y={cy + fila / 2 + 4} fontSize={14} fill={TINTA} {...ajustado(`${e.numero}. ${sinPrefijo(e.nombre)}`, inicio - x - 22, 14)}>
              {`${e.numero}. ${sinPrefijo(e.nombre)}`}
            </text>
            {e.dias.map((d, i) => (
              <g key={d.fecha}>
                <rect x={inicio + columna * i + 2} y={cy + 2} width={columna - 4} height={fila - 4} rx={5} fill={d.categoria?.fondo ?? "#f5f5f4"} />
                <text x={inicio + columna * (i + 0.5)} y={cy + fila / 2 + 5} textAnchor="middle" fontSize={15} fontWeight={700} fill={d.categoria?.texto ?? GRIS}>
                  {d.ica ?? "ND"}
                </text>
              </g>
            ))}
          </g>
        );
      })}
    </g>
  );
}

function Escala({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const filas = [...CATEGORIAS_ICA.map((c) => ({ rango: c.rango, nombre: c.nombre, fondo: c.fondo as string })), { rango: "ND", nombre: "No disponible", fondo: "#f5f5f4" }];
  const alto = (h - 50) / filas.length;
  return (
    <g>
      <Tarjeta x={x} y={y} w={w} h={h} titulo="Estado de la calidad del aire" />
      {filas.map((c, i) => (
        <g key={c.nombre} fontSize={13} fill={TINTA}>
          <rect x={x + 16} y={y + 42 + alto * i + 3} width={30} height={alto - 6} rx={4} fill={c.fondo} stroke={c.rango === "ND" ? "#d6d3d1" : "none"} />
          <text x={x + 56} y={y + 42 + alto * (i + 0.5) + 5} fontWeight={700}>
            {c.rango}
          </text>
          <text x={x + 126} y={y + 42 + alto * (i + 0.5) + 5}>
            {c.nombre}
          </text>
        </g>
      ))}
    </g>
  );
}

function Declaracion({ reporte, x, y, w, h }: { reporte: ReporteSemana; x: number; y: number; w: number; h: number }) {
  const { codigo, sigla } = reporte.contaminante;
  const textos = [
    `El SVCA de la CDMB declara que los resultados de concentración de ${sigla} son válidos para la muestra analizada.`,
    `${METODO}${INCERTIDUMBRE[codigo] ? ` ${INCERTIDUMBRE[codigo]}` : ""}`,
    `Concentración: promedio de 24 horas de los días con ${HORAS_MINIMAS} horas válidas o más. ICA y nivel máximo permisible: Resolución 2254 de 2017.`,
  ].map((t) => renglones(t, 78));
  const firma = y + h - 72;
  return (
    <g>
      <Tarjeta x={x} y={y} w={w} h={h} titulo="Observaciones" />
      {textos.map((t, i) => {
        const previos = textos.slice(0, i).reduce((s, r) => s + r.length, 0);
        return (
          <text key={t[0]} fontSize={13} fill={TINTA}>
            {t.map((r, j) => (
              <tspan key={r} x={x + 16} y={y + 50 + (previos + j) * 17 + i * 6}>
                {r}
              </tspan>
            ))}
          </text>
        );
      })}
      <rect x={x + 16} y={firma} width={w - 32} height={58} rx={6} fill="none" stroke="#a8a29e" />
      <line x1={x + 176} x2={x + 176} y1={firma} y2={firma + 58} stroke="#a8a29e" />
      <g fontSize={13} fill={TINTA}>
        <text x={x + 28} y={firma + 24} fontWeight={700}>
          Aprobó
        </text>
        <text x={x + 28} y={firma + 43}>
          Líder SVCA
        </text>
        <text x={x + 188} y={firma + 24} fontWeight={700}>
          Firma
        </text>
      </g>
    </g>
  );
}

/** Reporte semanal del ICA del aire en una sola lámina de 16:9. */
export function ReporteSemanal({ reporte, logoUrl }: { reporte: ReporteSemana; logoUrl: string | null }) {
  const { estaciones, contaminante, numero, periodo } = reporte;
  const columnas = estaciones.length <= 4 ? 2 : 3;
  const filas = Math.ceil(estaciones.length / columnas);
  const [arriba, alto, hueco] = [116, 492, 16];
  const w = (976 - hueco * (columnas - 1)) / columnas;
  const h = (alto - hueco * (filas - 1)) / filas;
  const titulo = `Reporte semanal: ICA del aire y concentración de ${contaminante.sigla}`;
  return (
    <svg id={ID_REPORTE} viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" aria-label={`${titulo}, ${periodo}`} fontFamily="Arial, Helvetica, sans-serif" className="block h-auto w-full rounded-md border border-stone-200 [print-color-adjust:exact] print:border-0">
      <rect width={ANCHO} height={ALTO} fill="#f5f5f4" />
      <rect width={ANCHO} height={96} fill="#ffffff" />
      <rect y={96} width={ANCHO} height={4} fill={VERDE} />
      {logoUrl && <image href={logoUrl} x={32} y={14} width={150} height={68} preserveAspectRatio="xMinYMid meet" />}
      <text x={logoUrl ? 200 : 32} y={46} fontSize={27} fontWeight={700} fill={TINTA}>
        {titulo}
      </text>
      <text x={logoUrl ? 200 : 32} y={74} fontSize={17} fill={GRIS}>
        Sistema de Vigilancia de Calidad del Aire (SVCA) de la CDMB
      </text>
      <text x={1568} y={numero === null ? 58 : 42} textAnchor="end" fontSize={numero === null ? 20 : 26} fontWeight={700} fill={VERDE_OSCURO}>
        {numero === null ? periodo : `No. R${numero}`}
      </text>
      {numero !== null && (
        <text x={1568} y={72} textAnchor="end" fontSize={18} fontWeight={700} fill={TINTA}>
          {periodo}
        </text>
      )}
      {estaciones.map((e, i) => (
        <GraficaEstacion key={e.id} estacion={e} reporte={reporte} x={32 + (i % columnas) * (w + hueco)} y={arriba + Math.floor(i / columnas) * (h + hueco)} w={w} h={h} />
      ))}
      <Mapa estaciones={estaciones} x={1024} y={arriba} w={544} h={alto} />
      <TablaIca reporte={reporte} x={32} y={624} w={568} h={246} />
      <Escala x={616} y={624} w={392} h={246} />
      <Declaracion reporte={reporte} x={1024} y={624} w={544} h={246} />
    </svg>
  );
}
