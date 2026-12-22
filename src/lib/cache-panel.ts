/**
 * Caché de corta vida para los tableros: los conteos globales (por estado, por dependencia, tiempos de respuesta)
 * se calculan una vez por intervalo y se comparten entre todos los usuarios. Así el costo del panel no depende de cuántas
 * personas lo abren a la vez ni de cuántos registros haya: cada intervalo se hace como máximo un cálculo por servidor.
 *
 * - Mientras el dato es reciente se devuelve al instante.
 * - Vencido el intervalo se devuelve el dato anterior y se recalcula en segundo plano (nadie espera).
 * - Solo la primera vez, o tras reiniciar, se espera el cálculo; varias solicitudes simultáneas comparten el mismo.
 * - Un cálculo que falla no se guarda.
 * PANEL_CACHE_SEGUNDOS ajusta el intervalo (60 por omisión; 0 lo apaga).
 */
type Entrada = { valor: unknown; calculadoEn: number; recalculando?: Promise<unknown> };

const almacen: Map<string, Entrada> = ((globalThis as { __cachePanel?: Map<string, Entrada> }).__cachePanel ??= new Map());
const enVuelo: Map<string, Promise<unknown>> = ((globalThis as { __cachePanelVuelo?: Map<string, Promise<unknown>> }).__cachePanelVuelo ??= new Map());

export function intervaloCachePanelMs(): number {
  const s = Number(process.env.PANEL_CACHE_SEGUNDOS ?? 60);
  return Number.isFinite(s) && s >= 0 ? s * 1000 : 60_000;
}

export async function conCachePanel<T>(clave: string, calcular: () => Promise<T>, intervaloMs = intervaloCachePanelMs()): Promise<T> {
  if (intervaloMs <= 0) return calcular();
  const ahora = Date.now();
  const previa = almacen.get(clave);
  if (previa) {
    if (ahora - previa.calculadoEn >= intervaloMs && !previa.recalculando) {
      previa.recalculando = calcular()
        .then((v) => {
          almacen.set(clave, { valor: v, calculadoEn: Date.now() });
          return v;
        })
        .catch(() => {
          previa.recalculando = undefined; // se conserva el dato anterior y se reintenta en la siguiente solicitud
        });
    }
    return previa.valor as T;
  }
  let pendiente = enVuelo.get(clave) as Promise<T> | undefined;
  if (!pendiente) {
    pendiente = calcular()
      .then((v) => {
        almacen.set(clave, { valor: v, calculadoEn: Date.now() });
        return v;
      })
      .finally(() => enVuelo.delete(clave));
    enVuelo.set(clave, pendiente);
  }
  return pendiente;
}

/** Para pruebas. */
export function vaciarCachePanel() {
  almacen.clear();
  enVuelo.clear();
}
