import { NextRequest, NextResponse } from "next/server";
import { registrarAuditoria } from "@/lib/auditoria";
import { obtenerPermisosUsuario, puedeCargarTasaRetributiva, verificarSesion } from "@/lib/permisos";
import { ArchivoGdError, consolidar, leerArchivoGd, type ArchivoGd } from "@/lib/tasa-retributiva-importar";
import { guardarAnio } from "@/lib/tasa-retributiva-datos";
import { pesos } from "@/lib/tasa-retributiva";

const MAX_ARCHIVOS = 40;
const MAX_MB = 10;

/** Revisa o guarda los informes de un año. «revisar» no escribe nada. */
export async function POST(req: NextRequest) {
  const fallo = (error: string, status = 400) => NextResponse.json({ error }, { status });
  const session = await verificarSesion();
  if (!session) return fallo("Inicie sesión de nuevo.", 401);
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!permisos.modulos.has("TRAMITES") || !puedeCargarTasaRetributiva(permisos)) return fallo("Su usuario no puede cargar estos informes.", 403);

  const form = await req.formData();
  const anio = Number(form.get("anio"));
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) return fallo("Escriba el año facturado.");
  const archivos = form.getAll("archivos").filter((a): a is File => a instanceof File && a.size > 0);
  if (!archivos.length) return fallo("Seleccione los archivos.");
  if (archivos.length > MAX_ARCHIVOS) return fallo(`Seleccione máximo ${MAX_ARCHIVOS} archivos.`);
  const grande = archivos.find((a) => a.size > MAX_MB * 1024 * 1024);
  if (grande) return fallo(`«${grande.name}» pasa de ${MAX_MB} MB.`);

  try {
    const leidos: ArchivoGd[] = [];
    for (const a of archivos) leidos.push(await leerArchivoGd(a.name, Buffer.from(await a.arrayBuffer())));
    const { puntos, ...resto } = consolidar(leidos);
    const resumen = { ...resto, puntos: puntos.length };
    if (form.get("accion") === "guardar") {
      await guardarAnio(anio, puntos);
      await registrarAuditoria({
        tipo: "CONFIGURACION_ACTUALIZADA",
        descripcion: `${session.nombre} cargó los informes de tasa retributiva de ${anio}: ${resumen.usuarios} usuarios, ${resumen.puntos} puntos, ${pesos(resumen.total)}.`,
        usuarioId: session.userId,
      });
    }
    return NextResponse.json(resumen);
  } catch (e) {
    if (e instanceof ArchivoGdError) return fallo(e.message, 422);
    console.error("[tasa-retributiva] carga", e);
    return fallo("No se pudieron procesar los archivos.", 500);
  }
}
