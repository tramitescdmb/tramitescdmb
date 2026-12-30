import { diasEntre, esDerivada, parametroDe } from "@/lib/red-monitoreo";
import { intervalo, lista, plural } from "@/lib/red-monitoreo-formato";

export type RachaRepetida = { a: string; b: string; parametro: string; desde: string; hasta: string; dias: number };
/** `dias`: los del parámetro que más coincide. */
export type SerieRepetida = { a: string; b: string; desde: string; hasta: string; dias: number; parametros: string[] };

/** Días seguidos con el mismo valor en dos estaciones desde los que la serie se señala. */
export const DIAS_REPETIDOS = 5;
/** Tramos de una misma pareja con menos de este tiempo entre uno y otro se informan juntos. */
const MAXIMO_VACIO = 15;

/** Reúne en un renglón los tramos de la misma pareja de estaciones, de todos los parámetros, que se tocan o están cerca. */
export function reunirRepetidas(rachas: RachaRepetida[]): SerieRepetida[] {
  return [...Map.groupBy(rachas, (r) => `${r.a}|${r.b}`).values()]
    .flatMap((xs) => {
      const grupos: RachaRepetida[][] = [];
      let hasta = "";
      for (const r of [...xs].sort((x, y) => x.desde.localeCompare(y.desde))) {
        if (hasta && diasEntre(hasta, r.desde) - 2 <= MAXIMO_VACIO) grupos.at(-1)!.push(r);
        else {
          grupos.push([r]);
          hasta = "";
        }
        if (r.hasta > hasta) hasta = r.hasta;
      }
      return grupos.map((g) => {
        const porParametro = Map.groupBy(g, (r) => r.parametro);
        return {
          a: g[0].a,
          b: g[0].b,
          desde: g[0].desde,
          hasta: g.reduce((m, r) => (r.hasta > m ? r.hasta : m), ""),
          dias: Math.max(...[...porParametro.values()].map((rs) => rs.reduce((s, r) => s + r.dias, 0))),
          parametros: [...porParametro.keys()].sort(),
        };
      });
    })
    .sort((x, y) => y.hasta.localeCompare(x.hasta) || y.dias - x.dias);
}

const SIGLA = (p: string) => parametroDe("AIRE", p)?.nombre.replace("Material particulado ", "").toLowerCase().replace(/^pm/, "PM") ?? p;
/** Sin los máximos de 1 y 8 horas cuando ya está el parámetro del que salen. */
export function parametrosRepetidos(r: SerieRepetida) {
  const medidos = r.parametros.filter((p) => !esDerivada("AIRE", p));
  return lista((medidos.length ? medidos : r.parametros).map(SIGLA));
}

/** Una línea por pareja, para ponerla junto a los datos afectados. */
export const textoRepetida = (r: SerieRepetida, nombre: (id: string) => string) =>
  `${nombre(r.a)} y ${nombre(r.b)} tienen los mismos valores en ${plural(r.dias, "día", "días")}, ${intervalo(r.desde, r.hasta)}: se debe verificar a qué estación corresponden.`;
