import { after, NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeRadicar } from "@/lib/permisos";
import { datosPeticion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { registrarEjecucion } from "@/lib/procesos-programados";
import { capturarCorreo, MAX_CORREOS_POR_CARGA, TAMANO_MAXIMO_CORREO_BYTES, TAMANO_MAXIMO_CORREO_MB } from "@/lib/captura-correo";
import { PROCESO_CAPTURA_CORREO, revisarCuentasCaptura } from "@/lib/captura-correo-cuentas";
import { despacharAvisosAplazados } from "@/lib/avisos-aplazados";
import { procesarPendientesOcr } from "@/lib/ocr-documentos";
import { procesarPendientesPreservacion } from "@/lib/preservacion-pdfa";
import { ejecutarDisposicionAutomatica, PROCESO_DISPOSICION_AUTOMATICA } from "@/lib/disposicion-automatica";
import { revisarCarpetasDigitalizacion } from "@/lib/digitalizacion";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Revisión programada de las cuentas gestionadas (temporizador del servidor con CRON_SECRET). */
export async function GET(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  // El mismo temporizador (cada 10 minutos) despacha, al comenzar la jornada hábil, los correos que esperaban fuera de ella.
  after(() => despacharAvisosAplazados().catch((err) => console.error("Avisos aplazados no despachados:", err)));
  // Y las carpetas de los escáneres, seguidas del reconocimiento de texto (OCR) de lo que quedó pendiente.
  after(async () => {
    await revisarCarpetasDigitalizacion().catch((err) => console.error("Carpetas de digitalización:", err));
    await procesarPendientesOcr({ plazoMs: 240_000 }).catch((err) => console.error("Reconocimiento de texto:", err));
    await procesarPendientesPreservacion({ plazoMs: 240_000 }).catch((err) => console.error("Conversión a PDF/A:", err));
    await db.serieDocumental.count({ where: { disposicionAutomatica: true } }).then((n) => (n > 0 ? registrarEjecucion(PROCESO_DISPOSICION_AUTOMATICA, "programado", null, () => ejecutarDisposicionAutomatica()) : null)).catch((err) => console.error("Disposición automática:", err));
  });
  const r = await registrarEjecucion(PROCESO_CAPTURA_CORREO, "programado", null, () => revisarCuentasCaptura());
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}

type Fila = { archivo: string; estado: "CAPTURADO" | "REPETIDO" | "ERROR"; radicado?: string; comunicacionId?: string; asunto?: string; mensaje?: string };

/** Carga de uno o varios correos (.eml) desde la pantalla «Radicación por correo». */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!puedeRadicar(await obtenerPermisosUsuario(session.userId))) {
    return NextResponse.json({ error: "No tiene permiso para radicar." }, { status: 403 });
  }
  const form = await req.formData();
  const archivos = form.getAll("archivos").filter((f): f is File => f instanceof File && f.size > 0);
  if (archivos.length === 0) return NextResponse.json({ error: "Seleccione al menos un correo (.eml)." }, { status: 400 });
  if (archivos.length > MAX_CORREOS_POR_CARGA) return NextResponse.json({ error: `Máximo ${MAX_CORREOS_POR_CARGA} correos por carga.` }, { status: 400 });
  const direccion = String(form.get("direccion") ?? "ENTRADA") === "SALIDA" ? "SALIDA" : "ENTRADA";
  const texto = (k: string) => String(form.get(k) ?? "").trim() || null;
  const dependenciaId = texto("dependenciaId");
  const serieId = texto("serieId");
  const subserieId = texto("subserieId");
  const numeroExpediente = texto("expedienteNumero");
  let expedienteDocumentalId: string | null = null;
  if (numeroExpediente) {
    const exp = await db.expedienteDocumental.findUnique({ where: { numero: numeroExpediente }, select: { id: true } });
    if (!exp) return NextResponse.json({ error: `No existe el expediente «${numeroExpediente}». Revise el número.` }, { status: 400 });
    expedienteDocumentalId = exp.id;
  }

  const filas: Fila[] = [];
  for (const archivo of archivos) {
    try {
      if (archivo.size > TAMANO_MAXIMO_CORREO_BYTES) throw new Error(`Pesa más de ${TAMANO_MAXIMO_CORREO_MB} MB.`);
      const r = await capturarCorreo({
        contenido: Buffer.from(await archivo.arrayBuffer()),
        nombreArchivo: archivo.name,
        direccion,
        usuarioId: session.userId,
        dependenciaId,
        serieId,
        subserieId,
        expedienteDocumentalId,
      });
      filas.push({ archivo: archivo.name, estado: r.estado, radicado: r.radicado, comunicacionId: r.comunicacionId, asunto: r.asunto });
      if (r.estado === "CAPTURADO") {
        const { ip, userAgent } = datosPeticion(req.headers);
        await registrarAuditoriaDoc({
          entidad: "Comunicacion",
          entidadId: r.comunicacionId,
          accion: "CREA",
          usuarioId: session.userId,
          ip,
          userAgent,
          detalle: `Capturó el correo «${r.asunto.slice(0, 150)}» como ${r.radicado} (${direccion === "ENTRADA" ? "recibida" : "enviada"})`,
        });
      }
    } catch (e) {
      filas.push({ archivo: archivo.name, estado: "ERROR", mensaje: e instanceof Error ? e.message : "No se pudo capturar el correo." });
    }
  }
  return NextResponse.json({ filas });
}
