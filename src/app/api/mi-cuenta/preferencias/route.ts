import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { compactarPreferencias, normalizarPreferencias } from "@/lib/preferencias-ui";

/** Guarda en el perfil las preferencias de visualización, menú y atajos de la persona (MoReq 8.16 y 8.19). */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false }, { status: 401 });
  const cuerpo = await req.json().catch(() => null);
  if (!cuerpo || typeof cuerpo !== "object") return NextResponse.json({ ok: false, error: "Datos no válidos." }, { status: 400 });
  const preferencias = compactarPreferencias(normalizarPreferencias(cuerpo)) as Prisma.InputJsonObject;
  await db.usuario.update({ where: { id: session.userId }, data: { preferencias } });
  return NextResponse.json({ ok: true });
}
