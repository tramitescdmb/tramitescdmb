import { geografia } from "@/lib/red-monitoreo-municipios";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { puntoEnPoligono } from "@/lib/negocios-verdes-medir";

const LADO = 420;

/** Contorno de la jurisdicción (municipio null) o de un municipio, con sus ríos y sus puntos. Es un dibujo fijo para que la ficha salga igual impresa. */
export function MapaMunicipio({ municipio, puntos, focos }: { municipio: string | null; puntos: PuntoPanorama[]; focos: { lat: number; lon: number }[] }) {
  const { limites, rios } = geografia();
  const anillos = limites.filter((l) => !municipio || l.nombre === municipio).flatMap((l) => l.anillos);
  const todos = anillos.flat();
  const [sur, norte] = [Math.min(...todos.map((p) => p[0])), Math.max(...todos.map((p) => p[0]))];
  const [oeste, este] = [Math.min(...todos.map((p) => p[1])), Math.max(...todos.map((p) => p[1]))];
  const k = Math.cos((((sur + norte) / 2) * Math.PI) / 180);
  const escala = (LADO - 24) / Math.max(norte - sur, (este - oeste) * k);
  const [ancho, alto] = [(este - oeste) * k * escala + 24, (norte - sur) * escala + 24];
  const xy = (lat: number, lon: number) => [12 + (lon - oeste) * k * escala, 12 + (norte - lat) * escala].map((n) => n.toFixed(1));
  const trazo = (linea: [number, number][]) => linea.map(([lat, lon], i) => `${i ? "L" : "M"}${xy(lat, lon).join(",")}`).join("");
  const dentro = (p: [number, number]) => anillos.some((a) => puntoEnPoligono(p, a));
  return (
    <svg viewBox={`0 0 ${ancho.toFixed(0)} ${alto.toFixed(0)}`} className="mx-auto h-full max-h-[21rem] w-full [print-color-adjust:exact]" role="img" aria-label={`Mapa de ${municipio ?? "la jurisdicción"} con sus ríos, ${puntos.length} puntos de monitoreo y ${focos.length} puntos de incendio`}>
      {anillos.map((a, i) => <path key={i} d={`${trazo(a)}Z`} fill="#e4f1e8" stroke="#6bb394" strokeWidth={1.5} />)}
      {[...rios].flatMap(([nombre, lineas]) =>
        lineas.map((l, i) => {
          const visible = l.filter(dentro);
          return visible.length > 1 && <path key={`${nombre}${i}`} d={trazo(visible)} fill="none" stroke="#3b8fd0" strokeWidth={1.6} />;
        }),
      )}
      {focos.map((f, i) => {
        const [x, y] = xy(f.lat, f.lon);
        return <path key={i} d={`M${x},${+y - 4}l4,7h-8z`} fill="#c2410c" />;
      })}
      {puntos.map((p) => {
        const [x, y] = xy(p.lat, p.lon);
        return p.red === "AIRE" ? (
          <rect key={p.id} x={+x - 6} y={+y - 6} width={12} height={12} fill={p.categoria.fondo} stroke="#1c1917"><title>{`${p.nombre}: ${p.valor}`}</title></rect>
        ) : (
          <circle key={p.id} cx={x} cy={y} r={municipio ? 5.5 : 3.5} fill={p.categoria.fondo} stroke="#1c1917"><title>{`${p.codigo}: ${p.valor}`}</title></circle>
        );
      })}
    </svg>
  );
}
