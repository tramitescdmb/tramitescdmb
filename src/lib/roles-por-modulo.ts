import type { Excepcion } from "@/lib/perfiles-efectivos";
import { FUNCIONALIDAD_POR_CLAVE } from "@/lib/perfiles-catalogo";

/**
 * Une los roles que un módulo cambia con los que el usuario ya tiene en los demás módulos.
 * La administración propia de un módulo (p. ej. SGDEA › Usuarios y roles) solo puede tocar
 * sus perfiles y sus excepciones; todo lo de otros módulos se conserva tal cual.
 */
export function fusionarRolesDeModulo(args: {
  modulo: string;
  moduloDePerfil: Map<string, string>;
  actualesIds: string[];
  actualesExcepciones: Excepcion[];
  pedidosIds: string[];
  pedidasExcepciones: Excepcion[];
}): { perfilIds: string[]; excepciones: Excepcion[] } {
  const { modulo, moduloDePerfil } = args;
  const esDelModulo = (perfilId: string) => moduloDePerfil.get(perfilId) === modulo;
  const excDelModulo = (e: Excepcion) => FUNCIONALIDAD_POR_CLAVE.get(e.funcionalidad)?.modulo === modulo;
  const perfilIds = [
    ...args.actualesIds.filter((id) => !esDelModulo(id)),
    ...args.pedidosIds.filter((id) => esDelModulo(id)),
  ];
  const excepciones = [...args.actualesExcepciones.filter((e) => !excDelModulo(e)), ...args.pedidasExcepciones.filter(excDelModulo)];
  return { perfilIds: [...new Set(perfilIds)], excepciones };
}
