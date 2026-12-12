import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { enviarCorreo, plantillaCorreo } from "@/lib/correo-microsoft";
import { escaparHtml, parametros } from "@/lib/avisos-correo";
import { correosAlertasSistema } from "@/lib/avisos-sistema";

/**
 * Lo llama systemd (OnFailure=) cuando falla un temporizador o el servicio: envía un correo al correo de alertas
 * del sistema (Administración → Correo institucional) y a los administradores. Ninguna dirección queda en el código.
 * Se protege con CRON_SECRET, igual que los demás procesos programados.
 */
export async function POST(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const unidad = (req.nextUrl.searchParams.get("unidad") ?? "").replace(/[^a-zA-Z0-9@._:-]/g, "").slice(0, 100);
  if (!unidad) return NextResponse.json({ error: "Falta la unidad." }, { status: 400 });

  // tramites-cron-vital.service → clave "vital" del registro de procesos programados.
  const clave = unidad.replace(/^tramites-(cron-)?/, "").replace(/\.(service|timer)$/, "");
  const ultima = await db.ejecucionProceso.findFirst({ where: { proceso: clave }, orderBy: { inicio: "desc" } }).catch(() => null);
  const cuando = new Date().toLocaleString("es-CO", { timeZone: "America/Bogota" });
  const detalle = ultima
    ? `<p>Última ejecución registrada de «${escaparHtml(clave)}»: ${ultima.ok === false ? "con error" : ultima.ok ? "correcta" : "sin terminar"} (${ultima.inicio.toLocaleString("es-CO", { timeZone: "America/Bogota" })}).</p>${
        ultima.resumen ? `<p style="color:#555">${escaparHtml(ultima.resumen.slice(0, 600))}</p>` : ""
      }`
    : "";
  const html = plantillaCorreo(
    "Falló un proceso programado",
    `<p>La unidad <strong>${escaparHtml(unidad)}</strong> del servidor de la plataforma terminó con error el ${escaparHtml(cuando)}.</p>${detalle}<p>Para ver el detalle en el servidor: <code>journalctl -u ${escaparHtml(unidad)} -n 50</code></p>`
  );
  const admins = await db.usuario.findMany({ where: { activo: true, rol: "ADMIN" }, select: { email: true, correoNotificacion: true } }).catch(() => []);
  const destino = [...new Set([...(await correosAlertasSistema()), ...admins.map((a) => (a.correoNotificacion || a.email).trim().toLowerCase())])].filter((c) => c.includes("@"));
  if (destino.length === 0) return NextResponse.json({ ok: false, error: "No hay destinatarios: defina el correo de alertas del sistema en Administración → Correo institucional." }, { status: 502 });
  const nombre = (await parametros().catch(() => null))?.nombrePlataforma || "Plataforma";
  const r = await enviarCorreo({ para: destino, asunto: `${nombre} — falló ${unidad}`, html });
  if (!r.ok) return NextResponse.json({ ok: false, error: r.mensaje }, { status: 502 });
  return NextResponse.json({ ok: true });
}
