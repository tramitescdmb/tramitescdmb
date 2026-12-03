// GECON: qué dependencias abarca cada rol (sin base de datos, para poder probarlo).
//
// - Unidad Gestora: su dependencia y sus grupos.
// - Jefe de dependencia: lo anterior más las dependencias a su cargo y los grupos de estas
//   (por el Manual, la SAF aprueba los contratos de la Dirección General, Control Interno, ADEI y Control Disciplinario).
//
// Los grupos son las dependencias de abajo en la jerarquía, sin entrar a otra oficina o subdirección (nivel 0 o 1):
// la Dirección General es la raíz de todo, pero sus oficinas y subdirecciones no son grupos suyos.

export type NodoDependencia = { id: string; parentId: string | null; nivel: number };
export type AprobacionContrato = { dependenciaId: string; apruebaId: string };

/** Nivel hasta el que una dependencia es oficina o subdirección (o la Dirección General): no es grupo de otra. */
const NIVEL_MAXIMO_NO_GRUPO = 1;

function hijosPorPadre(arbol: NodoDependencia[]): Map<string, NodoDependencia[]> {
  const mapa = new Map<string, NodoDependencia[]>();
  for (const d of arbol) {
    if (!d.parentId) continue;
    const lista = mapa.get(d.parentId) ?? [];
    lista.push(d);
    mapa.set(d.parentId, lista);
  }
  return mapa;
}

/** La dependencia y sus grupos (sin entrar a otra oficina o subdirección). */
export function dependenciaYGrupos(arbol: NodoDependencia[], dependenciaId: string): Set<string> {
  const hijos = hijosPorPadre(arbol);
  const resultado = new Set<string>([dependenciaId]);
  const pendientes = [dependenciaId];
  while (pendientes.length) {
    const actual = pendientes.pop()!;
    for (const h of hijos.get(actual) ?? []) {
      if (h.nivel <= NIVEL_MAXIMO_NO_GRUPO || resultado.has(h.id)) continue;
      resultado.add(h.id);
      pendientes.push(h.id);
    }
  }
  return resultado;
}

/** Lo que ve el jefe: su dependencia, sus grupos y las dependencias a su cargo con sus grupos. */
export function dependenciasDelJefe(arbol: NodoDependencia[], aprobaciones: AprobacionContrato[], dependenciaId: string): Set<string> {
  const resultado = dependenciaYGrupos(arbol, dependenciaId);
  for (const a of aprobaciones) {
    if (a.apruebaId !== dependenciaId || a.dependenciaId === dependenciaId) continue;
    for (const id of dependenciaYGrupos(arbol, a.dependenciaId)) resultado.add(id);
  }
  return resultado;
}

/** Códigos de las dependencias cuyos contratos aprueba la SAF según el Manual, y el código de la SAF. */
export const REGLA_MANUAL_APROBACION = {
  aprueba: "800",
  dependencias: ["100", "110", "120", "300"],
} as const;

/** Oficina, subdirección o Dirección General de una dependencia: ella misma si es de nivel 0 o 1; si es grupo, la de arriba. */
export function oficinaDe(arbol: NodoDependencia[], dependenciaId: string): string {
  const porId = new Map(arbol.map((d) => [d.id, d]));
  let actual = porId.get(dependenciaId);
  const vistos = new Set<string>();
  while (actual && actual.nivel > NIVEL_MAXIMO_NO_GRUPO && actual.parentId && !vistos.has(actual.id)) {
    vistos.add(actual.id);
    actual = porId.get(actual.parentId);
  }
  return actual?.id ?? dependenciaId;
}

/** Dependencia cuyo jefe aprueba y firma el RT de los contratos de otra (la propia oficina o subdirección, salvo lo que diga «Dependencias que aprueban»). */
export function dependenciaQueAprueba(arbol: NodoDependencia[], aprobaciones: AprobacionContrato[], dependenciaId: string): string {
  const oficina = oficinaDe(arbol, dependenciaId);
  return aprobaciones.find((a) => a.dependenciaId === oficina)?.apruebaId ?? oficina;
}
