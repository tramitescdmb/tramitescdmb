type Serie = { nombre: string; color: string };
type Punto = { etiqueta: string; valores: number[]; href?: string; detalle?: string };

const IZQ = 34;
const DER = 8;
const ARR = 10;
const ABA = 22;

function pasoEje(max: number) {
  const bruto = max / 4;
  const potencia = 10 ** Math.floor(Math.log10(Math.max(bruto, 1)));
  const paso = [1, 2, 5, 10].map((m) => m * potencia).find((p) => p >= bruto) ?? potencia * 10;
  return Math.max(paso, 1);
}

/**
 * Columnas por período (año, mes o día), apiladas cuando hay varias series. Al pasar el mouse muestra
 * el detalle de la columna; si el punto trae `href`, la columna abre esa lista. El color de una sola
 * serie es el de marca del tema activo.
 */
export function ColumnasApiladas({
  datos,
  series = [{ nombre: "", color: "rgb(var(--marca-600))" }],
  ancho: ANCHO = 640,
  alto: ALTO = 200,
  formato = (v: number) => v.toLocaleString("es-CO"),
  sufijo = "",
  vacio,
}: {
  datos: Punto[];
  series?: Serie[];
  /** Ancho lógico del dibujo: menor en tarjetas angostas para que los rótulos no se achiquen. */
  ancho?: number;
  alto?: number;
  formato?: (v: number) => string;
  sufijo?: string;
  vacio: string;
}) {
  const total = datos.reduce((s, d) => s + d.valores.reduce((a, b) => a + b, 0), 0);
  if (datos.length === 0 || total === 0) return <p className="py-10 text-center text-sm text-stone-400">{vacio}</p>;

  const sumas = datos.map((d) => d.valores.reduce((a, b) => a + b, 0));
  const maxDato = Math.max(...sumas, 1);
  const paso = pasoEje(maxDato);
  const tope = Math.ceil(maxDato / paso) * paso;
  const anchoUtil = ANCHO - IZQ - DER;
  const altoUtil = ALTO - ARR - ABA;
  const columna = anchoUtil / datos.length;
  const barra = Math.min(columna * 0.64, 34);
  const y = (v: number) => ARR + altoUtil - (v / tope) * altoUtil;
  const marcas = Array.from({ length: Math.round(tope / paso) + 1 }, (_, i) => i * paso);
  const anchoRotulo = Math.max(...datos.map((d) => d.etiqueta.length)) * 6 + 8;
  const pasoEtiqueta = Math.max(1, Math.ceil(anchoRotulo / columna));
  const conLeyenda = series.length > 1;
  const filasCaja = conLeyenda ? series.length : 0;
  const altoCaja = 20 + filasCaja * 15;
  // Ancho del recuadro de detalle según el texto más largo (aprox. 6,3 px por carácter a 11 px).
  const largoMax = Math.max(
    ...datos.map((d) => `${d.detalle ?? d.etiqueta}: ${formato(Math.max(...sumas))}${sufijo}`.length),
    ...(conLeyenda ? series.map((s) => `${s.nombre}: ${formato(maxDato)}${sufijo}`.length + 2) : [0]),
  );
  const CAJA_ANCHO = Math.min(Math.round(largoMax * 6.3 + 18), ANCHO);

  return (
    <div>
      {conLeyenda && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
          {series.map((s) => (
            <li key={s.nombre} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: s.color }} aria-hidden />
              {s.nombre}
            </li>
          ))}
        </ul>
      )}
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} className="h-auto w-full overflow-visible" role="img" aria-label={series.map((s) => s.nombre).filter(Boolean).join(", ") || "Columnas"}>
        {marcas.map((m) => (
          <g key={m}>
            <line x1={IZQ} x2={ANCHO - DER} y1={y(m)} y2={y(m)} stroke={m === 0 ? "#c7cec5" : "#eef1ef"} strokeWidth={1} />
            <text x={IZQ - 6} y={y(m) + 3} textAnchor="end" fontSize="10" fill="#76847a">
              {m.toLocaleString("es-CO")}
            </text>
          </g>
        ))}
        {datos.map((d, i) => {
          const cx = IZQ + columna * i + columna / 2;
          let base = 0;
          const destacar = sumas[i] > 0 && (i === sumas.indexOf(maxDato) || i === datos.length - 1);
          return (
            <g key={d.etiqueta}>
              {series.map((s, si) => {
                const v = d.valores[si];
                if (!v) return null;
                const y1 = y(base + v);
                const h = y(base) - y1;
                base += v;
                return <rect key={s.nombre} x={cx - barra / 2} y={y1} width={barra} height={Math.max(h, 1)} fill={s.color} />;
              })}
              {destacar && (
                <text x={cx} y={y(sumas[i]) - 4} textAnchor="middle" fontSize="9" fontWeight="600" fill="#3f3f46">
                  {formato(sumas[i])}
                </text>
              )}
              {(datos.length - 1 - i) % pasoEtiqueta === 0 && (
                <text x={cx} y={ALTO - 7} textAnchor="middle" fontSize="10" fill="#76847a">
                  {d.etiqueta}
                </text>
              )}
            </g>
          );
        })}
        {/* Zona sensible y detalle de cada columna: van al final para quedar encima de las columnas vecinas. */}
        {datos.map((d, i) => {
          const cx = IZQ + columna * i + columna / 2;
          const cajaX = Math.min(Math.max(cx - CAJA_ANCHO / 2, 0), ANCHO - CAJA_ANCHO);
          const rotulo = `${d.detalle ?? d.etiqueta}: ${formato(sumas[i])}${sufijo}`;
          const zona = (
            <rect
              x={cx - columna / 2}
              y={ARR}
              width={columna}
              height={altoUtil}
              fill="rgb(var(--neutro-400))"
              className="pointer-events-auto opacity-0 transition-opacity group-hover:opacity-10 group-focus-within:opacity-10"
            />
          );
          return (
            <g key={`z${d.etiqueta}`} className="group pointer-events-none outline-none" tabIndex={d.href ? undefined : 0} aria-label={rotulo}>
              {d.href ? (
                <a href={d.href} aria-label={rotulo} className="outline-none">
                  {zona}
                </a>
              ) : (
                zona
              )}
              <g className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                <rect x={cajaX} y={ARR} width={CAJA_ANCHO} height={altoCaja} rx={4} fill="#1f2937" />
                <text x={cajaX + 8} y={ARR + 14} fontSize="11" fontWeight="600" fill="#ffffff">
                  {rotulo}
                </text>
                {conLeyenda &&
                  series.map((s, si) => (
                    <g key={s.nombre}>
                      <rect x={cajaX + 8} y={ARR + 21 + si * 15} width={8} height={8} rx={1} fill={s.color} />
                      <text x={cajaX + 20} y={ARR + 29 + si * 15} fontSize="11" fill="#ffffff">
                        {s.nombre}: {formato(d.valores[si])}
                        {sufijo}
                      </text>
                    </g>
                  ))}
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
