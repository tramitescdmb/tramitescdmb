import { db } from "@/lib/db";
import { inicioBusquedaPorDocumento, listarContratosSecopDeContratista, NIT_CDMB } from "@/lib/secop-datos";
import { basicosDesdeContrato, basicosDesdeProveedor, contratosEnOtrasEntidades, proveedorRegistrado, type DatosBasicosSecop } from "@/lib/secop-contratista";
import { variantesDocumento } from "@/lib/datos-persona";

/**
 * Solicitud de prestación de servicios: nombre y correo del oferente a partir de su documento, como el bloque
 * «Contratista» de «Nuevo expediente». Solo lectura y solo esos datos: la Unidad Gestora no ve contratos ni cuentas.
 */
export type FuenteOferente = "CONTRATISTA" | "CDMB" | "OTRA_ENTIDAD" | "PROVEEDORES";

export type OferenteEncontrado = {
  documento: string;
  nombre: string | null;
  correo: string | null;
  fuente: FuenteOferente | null;
  /** Para mostrar de dónde salió: «contrato con la CDMB firmado el …», «registro de proveedores de SECOP II»… */
  detalle: string | null;
  errorSecop: string | null;
};

export function describirFuente(f: FuenteOferente, b?: Pick<DatosBasicosSecop, "entidad" | "fechaFirma"> | null): string {
  if (f === "CONTRATISTA") return "contratista ya registrado en GECON";
  if (f === "PROVEEDORES") return "registro de proveedores de SECOP II";
  const fecha = b?.fechaFirma ? ` firmado el ${b.fechaFirma.slice(0, 10)}` : "";
  return f === "CDMB" ? `su último contrato con la CDMB en SECOP II${fecha}` : `un contrato en SECOP II con ${b?.entidad ?? "otra entidad"}${fecha}`;
}

/** Une lo encontrado: el nombre de la fuente más confiable y el correo del primero que lo tenga. */
export function combinarOferente(
  documento: string,
  registrado: { nombre: string; correo: string | null } | null,
  secop: DatosBasicosSecop | null,
  proveedor: DatosBasicosSecop | null,
  errorSecop: string | null
): OferenteEncontrado {
  if (registrado) {
    return {
      documento,
      nombre: registrado.nombre,
      correo: registrado.correo ?? proveedor?.correo ?? null,
      fuente: "CONTRATISTA",
      detalle: describirFuente("CONTRATISTA"),
      errorSecop,
    };
  }
  const base = secop ?? proveedor;
  if (!base) return { documento, nombre: null, correo: null, fuente: null, detalle: null, errorSecop };
  const fuente: FuenteOferente = base.fuente;
  return { documento, nombre: base.nombre, correo: base.correo ?? proveedor?.correo ?? null, fuente, detalle: describirFuente(fuente, base), errorSecop };
}

export async function buscarOferentePorDocumento(documento: string): Promise<OferenteEncontrado> {
  const c = await db.contratista.findFirst({
    where: { identificacion: { in: variantesDocumento(documento) } },
    select: { nombreORazonSocial: true, contactoEmail: true },
  });
  const registrado = c ? { nombre: c.nombreORazonSocial, correo: c.contactoEmail } : null;
  let secop: DatosBasicosSecop | null = null;
  let proveedor: DatosBasicosSecop | null = null;
  let errorSecop: string | null = null;
  try {
    const [cdmb, otras, prov] = await Promise.all([
      registrado ? Promise.resolve([]) : listarContratosSecopDeContratista(documento, inicioBusquedaPorDocumento()),
      registrado ? Promise.resolve([]) : contratosEnOtrasEntidades(documento, 1),
      proveedorRegistrado(documento).catch(() => null),
    ]);
    const ultimo = cdmb[0];
    if (ultimo?.contratista.nombre) {
      secop = basicosDesdeContrato(
        { proveedor_adjudicado: ultimo.contratista.nombre, tipodocproveedor: ultimo.contratista.tipoDocumento, nit_entidad: NIT_CDMB, nombre_entidad: "CDMB", fecha_de_firma: ultimo.fechaSuscripcion },
        documento
      );
    }
    if (!secop && otras[0]) secop = basicosDesdeContrato(otras[0], documento);
    proveedor = prov ? basicosDesdeProveedor(prov, documento) : null;
  } catch (err) {
    errorSecop = err instanceof Error ? err.message : "No se pudo consultar SECOP II.";
  }
  return combinarOferente(documento, registrado, secop, proveedor, errorSecop);
}
