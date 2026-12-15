import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { interoperabilidadActiva } from "@/lib/complementos";
import { descargarDocumento } from "@/lib/storage";
import {
  documentoPublico,
  expedientePublico,
  hijosDeExpediente,
  hijosDeRaiz,
  informacionRepositorio,
  leerIdCmis,
  MAXIMO_CMIS,
  propiedadesDocumento,
  propiedadesExpediente,
  propiedadesRaiz,
  REPOSITORIO_CMIS,
} from "@/lib/cmis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(estado: number, excepcion: string, mensaje: string) {
  return NextResponse.json({ exception: excepcion, message: mensaje }, { status: estado });
}

/** CMIS 1.1, enlace Browser, solo lectura: repositorios, información, carpetas, documentos y contenido. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ ruta?: string[] }> }) {
  if (!(await interoperabilidadActiva())) return error(503, "serviceUnavailable", "Servicio desactivado.");
  const { ruta = [] } = await params;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "sgdea";
  const urlBase = `${req.headers.get("x-forwarded-proto") ?? "https"}://${host}/api/cmis/browser`;
  const nombre = process.env.OAI_NOMBRE?.trim() || "Archivo electrónico (SGDEA)";
  const q = req.nextUrl.searchParams;
  const selector = q.get("cmisselector");

  if (ruta.length === 0) return NextResponse.json({ [REPOSITORIO_CMIS]: informacionRepositorio(urlBase, nombre) });
  if (ruta[0] !== REPOSITORIO_CMIS) return error(404, "objectNotFound", "El repositorio no existe.");
  if (ruta.length === 1 && (selector === null || selector === "repositoryInfo")) return NextResponse.json(informacionRepositorio(urlBase, nombre));
  if (ruta.length > 2 || (ruta.length === 2 && ruta[1] !== "root")) return error(404, "objectNotFound", "La ruta no existe.");

  const objectId = q.get("objectId") ?? "root";
  const id = leerIdCmis(objectId);
  if (!id) return error(400, "invalidArgument", "El identificador de objeto no es válido.");
  const salto = Math.max(0, parseInt(q.get("skipCount") ?? "0", 10) || 0);
  const maximo = Math.min(MAXIMO_CMIS, Math.max(1, parseInt(q.get("maxItems") ?? "50", 10) || 50));

  switch (selector ?? "object") {
    case "object": {
      if (id.tipo === "raiz") return NextResponse.json({ succinctProperties: propiedadesRaiz() });
      if (id.tipo === "exp") {
        const e = await expedientePublico(id.id);
        return e ? NextResponse.json({ succinctProperties: propiedadesExpediente(e) }) : error(404, "objectNotFound", "El objeto no existe.");
      }
      const d = await documentoPublico(id.id);
      return d ? NextResponse.json({ succinctProperties: propiedadesDocumento(d) }) : error(404, "objectNotFound", "El objeto no existe.");
    }
    case "children": {
      if (id.tipo === "doc") return error(400, "invalidArgument", "Un documento no tiene hijos.");
      if (id.tipo === "exp" && !(await expedientePublico(id.id))) return error(404, "objectNotFound", "El objeto no existe.");
      const r = id.tipo === "raiz" ? await hijosDeRaiz(salto, maximo) : await hijosDeExpediente(id.id, salto, maximo);
      return NextResponse.json({ objects: r.objetos, hasMoreItems: salto + r.objetos.length < r.total, numItems: r.total });
    }
    case "parent": {
      if (id.tipo === "raiz") return error(400, "invalidArgument", "La raíz no tiene padre.");
      if (id.tipo === "exp") return NextResponse.json({ succinctProperties: propiedadesRaiz() });
      const d = await documentoPublico(id.id);
      const e = d ? await expedientePublico(d.expedienteDocumentalId) : null;
      return e ? NextResponse.json({ succinctProperties: propiedadesExpediente(e) }) : error(404, "objectNotFound", "El objeto no existe.");
    }
    case "content": {
      if (id.tipo !== "doc") return error(400, "invalidArgument", "Solo los documentos tienen contenido.");
      const session = await getSession();
      if (!session) return error(401, "permissionDenied", "El contenido de los documentos requiere iniciar sesión.");
      if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) return error(403, "permissionDenied", "No tiene permiso sobre el archivo.");
      const d = await documentoPublico(id.id);
      if (!d) return error(404, "objectNotFound", "El objeto no existe.");
      const bytes = await descargarDocumento(d.storagePath);
      return new NextResponse(new Uint8Array(bytes), {
        headers: {
          "Content-Type": d.mimeType,
          "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(d.nombre)}`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    default:
      return error(501, "notSupported", `El selector ${selector} no está disponible: este repositorio es de solo lectura.`);
  }
}

export function POST() {
  return error(403, "notSupported", "Este repositorio es de solo lectura.");
}
