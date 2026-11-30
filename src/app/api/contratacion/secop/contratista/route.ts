import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeCrearExpedienteContractual } from "@/lib/permisos";
import { inicioBusquedaPorDocumento, listarContratosSecopDeContratista, NIT_CDMB } from "@/lib/secop-datos";
import { anotarContratosSecop, buscarPerfilesSinUsuario, buscarUsuariosParaContrato } from "@/lib/contratacion";
import {
  basicosDesdeContrato,
  basicosDesdeProveedor,
  contratosEnOtrasEntidades,
  documentoValido,
  proveedorRegistrado,
  resumenOtrasEntidades,
  type DatosBasicosSecop,
} from "@/lib/secop-contratista";

/**
 * Lo que se sabe de un contratista por su cédula o NIT, para el bloque «Contratista» al crear un
 * expediente en GECON: si ya está en la plataforma, sus contratos con la CDMB desde el año pasado
 * en SECOP II y sus datos básicos (de esos contratos, de contratos con otras entidades públicas o del
 * registro de proveedores de SECOP II). Solo lectura.
 */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeCrearExpedienteContractual(await obtenerPermisosUsuario(session.userId))) {
    return NextResponse.json({ error: "No tiene permiso para consultar SECOP II desde GECON." }, { status: 403 });
  }
  const documento = documentoValido(req.nextUrl.searchParams.get("doc") ?? "");
  if (!documento) return NextResponse.json({ error: "Escriba la cédula o el NIT del contratista, solo números." }, { status: 400 });

  const [usuarios, perfiles] = await Promise.all([buscarUsuariosParaContrato(documento), buscarPerfilesSinUsuario(documento)]);
  const usuario = usuarios.find((u) => u.identificacion.replace(/\D/g, "") === documento) ?? null;
  const perfil = usuario ? null : (perfiles.find((p) => p.identificacion.replace(/\D/g, "") === documento) ?? null);
  const enPlataforma = {
    usuario: usuario ? { usuarioId: usuario.usuarioId, nombre: usuario.nombre, identificacion: usuario.identificacion, faltantes: usuario.faltantes } : null,
    perfil: perfil ? { contratistaId: perfil.contratistaId, nombre: perfil.nombre, identificacion: perfil.identificacion } : null,
  };

  try {
    const [cdmb, otras] = await Promise.all([
      listarContratosSecopDeContratista(documento, inicioBusquedaPorDocumento()).then((c) => anotarContratosSecop(c)),
      contratosEnOtrasEntidades(documento),
    ]);
    let basicos: DatosBasicosSecop | null = null;
    const ultimoCdmb = cdmb[0];
    if (ultimoCdmb?.contratista.nombre) {
      basicos = basicosDesdeContrato(
        { proveedor_adjudicado: ultimoCdmb.contratista.nombre, tipodocproveedor: ultimoCdmb.contratista.tipoDocumento, nit_entidad: NIT_CDMB, nombre_entidad: "CDMB", fecha_de_firma: ultimoCdmb.fechaSuscripcion },
        documento,
      );
    }
    if (!basicos && otras[0]) basicos = basicosDesdeContrato(otras[0], documento);
    const proveedor = await proveedorRegistrado(documento).catch(() => null);
    const datosProveedor = proveedor ? basicosDesdeProveedor(proveedor, documento) : null;
    if (!basicos) basicos = datosProveedor;
    else if (datosProveedor) {
      // Los contratos no traen correo ni teléfono: se completan con el registro de proveedores.
      basicos = {
        ...basicos,
        correo: datosProveedor.correo,
        telefono: datosProveedor.telefono,
        direccion: datosProveedor.direccion,
        ciudad: datosProveedor.ciudad,
        departamento: datosProveedor.departamento,
      };
    }
    return NextResponse.json({ documento, enPlataforma, contratosCdmb: cdmb, basicos, otrasEntidades: resumenOtrasEntidades(otras), errorSecop: null });
  } catch (err) {
    return NextResponse.json({
      documento,
      enPlataforma,
      contratosCdmb: [],
      basicos: null,
      otrasEntidades: [],
      errorSecop: err instanceof Error ? err.message : "No se pudo consultar SECOP II.",
    });
  }
}
