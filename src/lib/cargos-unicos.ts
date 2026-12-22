import { DENOMINACIONES_EMPLEO, esClaveDenominacion, type DenominacionEmpleoClave } from "@/lib/denominacion-empleo";

/**
 * Cargos únicos (decisión del usuario, 16-dic-2026): uno solo activo por entidad (Director General, Secretario General) o
 * por dependencia (Subdirector, Jefe de Oficina, Coordinador de Grupo), titular o encargado. Se asignan en Usuarios →
 * Cargos y encargos con su acto administrativo y el PDF, no desde la ficha.
 */
export const CARGOS_UNICOS = {
  DIRECTOR_GENERAL: "ENTIDAD",
  SECRETARIO_GENERAL: "ENTIDAD",
  SUBDIRECTOR: "DEPENDENCIA",
  JEFE_OFICINA: "DEPENDENCIA",
  COORDINADOR_GRUPO: "DEPENDENCIA",
} as const satisfies Partial<Record<DenominacionEmpleoClave, "ENTIDAD" | "DEPENDENCIA">>;

export type CargoUnico = keyof typeof CARGOS_UNICOS;
export const CLAVES_CARGO_UNICO = Object.keys(CARGOS_UNICOS) as CargoUnico[];

export function esCargoUnico(denominacion: string | null | undefined): denominacion is CargoUnico {
  return Boolean(denominacion && denominacion in CARGOS_UNICOS);
}

export const nombreCargo = (c: string) => (esClaveDenominacion(c) ? DENOMINACIONES_EMPLEO[c].m : c);

/** Quiénes ocupan el cargo: en toda la entidad o en esa dependencia (personas activas). */
export function filtroTitulares(denominacion: CargoUnico, dependenciaId: string | null) {
  return CARGOS_UNICOS[denominacion] === "ENTIDAD"
    ? { activo: true, denominacionEmpleo: denominacion }
    : { activo: true, denominacionEmpleo: denominacion, dependenciaId: dependenciaId ?? "__sin_dependencia__" };
}

export const TIPOS_ACTO_CARGO = ["Resolución", "Decreto", "Acuerdo", "Acta de posesión"] as const;

export type DatosAsignacionCargo = {
  tipo: "NOMBRAMIENTO" | "ENCARGO";
  denominacion: string;
  dependenciaId: string;
  usuarioId: string;
  actoTipo: string;
  actoNumero: string;
  /** Fechas AAAA-MM-DD (hora de Colombia). */
  actoFecha: string;
  desde: string;
  hasta: string | null;
};

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Revisa los datos del formulario; devuelve el error o null. Las fechas van en AAAA-MM-DD. */
export function errorDatosAsignacion(d: DatosAsignacionCargo): string | null {
  if (d.tipo !== "NOMBRAMIENTO" && d.tipo !== "ENCARGO") return "Elija si es un nombramiento o un encargo.";
  if (!esCargoUnico(d.denominacion)) return "Elija el cargo.";
  if (!d.dependenciaId) return "Elija la dependencia.";
  if (!d.usuarioId) return "Elija la persona.";
  if (!(TIPOS_ACTO_CARGO as readonly string[]).includes(d.actoTipo)) return "Elija el tipo de acto administrativo.";
  if (!d.actoNumero.trim()) return "Escriba el número del acto administrativo.";
  if (!FECHA.test(d.actoFecha)) return "Escriba la fecha del acto administrativo.";
  if (!FECHA.test(d.desde)) return "Escriba desde qué fecha rige.";
  if (d.tipo === "ENCARGO") {
    if (!d.hasta || !FECHA.test(d.hasta)) return "Un encargo necesita la fecha en que termina: ese día el cargo vuelve al titular.";
    if (d.hasta < d.desde) return "El encargo no puede terminar antes de empezar.";
  } else if (d.hasta) {
    return "Un nombramiento no lleva fecha de terminación.";
  }
  return null;
}

/** «Resolución 123 del 2026-12-16» → texto que se guarda en la ficha (Acto administrativo del cargo). */
export function textoActoCargo(actoTipo: string, actoNumero: string, actoFecha: Date): string {
  const anio = actoFecha.getUTCFullYear();
  return `${actoTipo} ${actoNumero.trim()} de ${anio}`;
}

/** Fecha sin hora (medianoche UTC) desde AAAA-MM-DD. */
export function fechaSola(aaaammdd: string): Date {
  return new Date(`${aaaammdd}T00:00:00.000Z`);
}

/** Hoy en Colombia como fecha sin hora (medianoche UTC). */
export function hoyColombia(ahora: Date = new Date()): Date {
  return fechaSola(ahora.toLocaleDateString("en-CA", { timeZone: "America/Bogota" }));
}

/** Una programada se aplica el día en que empieza a regir (o después, si el proceso no corrió). */
export function debeAplicarse(a: { estado: string; desde: Date }, hoy: Date): boolean {
  return a.estado === "PROGRAMADA" && a.desde.getTime() <= hoy.getTime();
}

/** Un encargo vigente termina el día siguiente a su fecha de fin: el cargo vuelve al titular. */
export function debeTerminar(a: { estado: string; tipo: string; hasta: Date | null }, hoy: Date): boolean {
  return a.estado === "VIGENTE" && a.tipo === "ENCARGO" && a.hasta !== null && a.hasta.getTime() < hoy.getTime();
}

/** Lo que se guarda de una persona antes del cambio, para devolverlo al terminar el encargo. */
export type CargoDePersona = {
  denominacionEmpleo: string | null;
  denominacionComplemento: string | null;
  denominacionEncargo: boolean;
  actoAdministrativoCargo: string | null;
  dependenciaId: string | null;
};

export type EstadoAnteriorCargo = { nuevo: CargoDePersona; anterior: CargoDePersona | null };

export function cargoDePersona(u: CargoDePersona): CargoDePersona {
  return {
    denominacionEmpleo: u.denominacionEmpleo,
    denominacionComplemento: u.denominacionComplemento,
    denominacionEncargo: u.denominacionEncargo,
    actoAdministrativoCargo: u.actoAdministrativoCargo,
    dependenciaId: u.dependenciaId,
  };
}

/**
 * Qué queda en la ficha de cada persona al aplicar. Nombramiento: el nuevo recibe el cargo (sin «(E)») en la dependencia y
 * el saliente queda sin denominación (el administrador le pone la nueva, si sigue en la entidad). Encargo: el encargado
 * recibe el cargo con «(E)» y el titular lo deja mientras dure; al terminar, cada uno vuelve a lo que tenía.
 */
export function cargosAlAplicar(p: { tipo: "NOMBRAMIENTO" | "ENCARGO"; denominacion: CargoUnico; dependenciaId: string; acto: string }) {
  const nuevo = {
    denominacionEmpleo: p.denominacion,
    denominacionComplemento: null,
    denominacionEncargo: p.tipo === "ENCARGO",
    actoAdministrativoCargo: p.acto,
    dependenciaId: p.dependenciaId,
  } satisfies CargoDePersona;
  const anterior = { denominacionEmpleo: null, denominacionComplemento: null, denominacionEncargo: false, actoAdministrativoCargo: null };
  return { nuevo, anterior };
}
