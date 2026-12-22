import { db } from "@/lib/db";

/** GECON: ¿el expediente contractual está cerrado? */
export async function contratoCerrado(expedienteId: string): Promise<boolean> {
  const e = await db.expedienteContractual.findUnique({ where: { id: expedienteId }, select: { cerrado: true } });
  return Boolean(e?.cerrado);
}

/** GECON: firmas y vistos buenos pendientes en los documentos del expediente contractual. */
export async function firmasPendientesContrato(expedienteId: string): Promise<number> {
  return db.solicitudFirma.count({
    where: { estado: "PENDIENTE", rol: { not: "LECTURA" }, documentoContrato: { expedienteId } },
  });
}
