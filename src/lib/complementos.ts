import { db } from "@/lib/db";

/** Interoperabilidad (OAI-PMH y CMIS) publicada. Se consulta sin caché: apagarla debe surtir efecto de inmediato. */
export async function interoperabilidadActiva(): Promise<boolean> {
  const c = await db.configuracionSitio.findUnique({ where: { id: "singleton" }, select: { interoperabilidadActiva: true } }).catch(() => null);
  return c?.interoperabilidadActiva ?? true;
}
