type Serie = { nombre: string; color: string };
type Punto = { etiqueta: string; valores: number[] };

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
 * Columnas por período, apiladas cuando hay varias series. Sin series, usa el color de marca
 * del tema activo. El detalle de cada columna sale en el título emergente.
 */
export function ColumnasAnuales({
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
  const ancho = ANCHO - IZQ - DER;
  const altoUtil = ALTO - ARR - ABA;
  const columna = ancho / datos.length;
  const barra = Math.min(columna * 0.64, 34);
  const y = (v: number) => ARR + altoUtil - (v / tope) * altoUtil;
  const marcas = Array.from({ length: Math.round(tope / paso) + 1 }, (_, i) => i * paso);
  const pasoEtiqueta = Math.max(1, Math.ceil(30 / columna));
  const conLeyenda = series.length > 1;

  return (
    <div>
      {conLeyenda && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
          {series.map((s) => (
            <li key={s.nombre} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden />
              {s.nombre}
            </li>
          ))}
        </ul>
      )}
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} className="h-auto w-full" role="img" aria-label={series.map((s) => s.nombre).filter(Boolean).join(", ") || "Columnas"}>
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
          const detalle = conLeyenda
            ? `${d.etiqueta}: ${formato(sumas[i])}${sufijo}\n${series.map((s, si) => `${s.nombre}: ${formato(d.valores[si])}${sufijo}`).join("\n")}`
            : `${d.etiqueta}: ${formato(sumas[i])}${sufijo}`;
          return (
            <g key={d.etiqueta} tabIndex={0} className="group outline-none">
              <title>{detalle}</title>
              <rect x={cx - columna / 2} y={ARR} width={columna} height={altoUtil} fill="transparent" />
              {series.map((s, si) => {
                const v = d.valores[si];
                if (!v) return null;
                const y1 = y(base + v);
                const h = y(base) - y1;
                base += v;
                return <rect key={s.nombre} x={cx - barra / 2} y={y1} width={barra} height={Math.max(h, 1)} fill={s.color} className="transition-[filter] group-hover:brightness-110" />;
              })}
              <text
                x={cx}
                y={y(sumas[i]) - 4}
                textAnchor="middle"
                fontSize="9"
                fontWeight="600"
                fill="#3f3f46"
                className={sumas[i] === maxDato || i === datos.length - 1 ? "" : "opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"}
              >
                {formato(sumas[i])}
              </text>
              {(i % pasoEtiqueta === 0 || i === datos.length - 1) && (
                <text x={cx} y={ALTO - 7} textAnchor="middle" fontSize="10" fill="#76847a">
                  {d.etiqueta}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
