/**
 * Opciones que el recuadro «Inicio del proceso» del nuevo expediente GECON ofrece
 * después de consultar una cédula o NIT. Orden fijo:
 *   1. Usar datos del contratista de SECOP II (o el ya registrado en la plataforma).
 *   2. Crear nuevo contratista (solo si aún no existe en la plataforma).
 *   3. Contratos históricos con la CDMB en SECOP II (solo alimentan datos).
 */

export type FichaParaOpciones = {
  enPlataforma: {
    usuario: { nombre: string } | null;
    perfil: { nombre: string } | null;
  };
  basicos: { nombre: string } | null;
  contratosCdmb: unknown[];
  errorSecop: string | null;
};

export type OpcionesInicioProceso = {
  usarDatos: { disponible: boolean; nombre: string | null; registrado: boolean; motivo: string | null };
  crearNuevo: { disponible: boolean; motivo: string | null };
  historicos: { mostrar: boolean; cantidad: number };
};

export function opcionesInicioProceso(f: FichaParaOpciones): OpcionesInicioProceso {
  const registrado = f.enPlataforma.usuario ?? f.enPlataforma.perfil;
  const nombre = registrado?.nombre ?? f.basicos?.nombre ?? null;
  return {
    usarDatos: {
      disponible: Boolean(nombre),
      nombre,
      registrado: Boolean(registrado),
      motivo: nombre
        ? null
        : f.errorSecop
          ? "SECOP II no respondió; use «Crear nuevo contratista»."
          : "SECOP II no tiene datos de este documento; use «Crear nuevo contratista».",
    },
    crearNuevo: {
      disponible: !registrado,
      motivo: registrado ? `Ya está registrado en la plataforma (${registrado.nombre}); use la primera opción.` : null,
    },
    historicos: { mostrar: !f.errorSecop, cantidad: f.contratosCdmb.length },
  };
}
