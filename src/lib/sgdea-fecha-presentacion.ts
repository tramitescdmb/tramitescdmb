import { db } from "@/lib/db";

let pendiente: Promise<void> | null = null;

/**
 * Deja la fecha de presentación de cada comunicación como corresponde: la del portal web para las PQRSD
 * traídas de allí (guardada en metadatos al importarlas) y, para las demás, la de radicación.
 * Corre una vez por proceso; después del primer arreglo no cambia ninguna fila.
 */
export function asegurarFechaPresentacion(): Promise<void> {
  pendiente ??= db
    .$executeRaw`
      UPDATE "Comunicacion" c
      SET "fechaPresentacion" = x.fecha
      FROM (
        SELECT id,
               LEAST(
                 "fechaRadicacion",
                 COALESCE(((metadatos -> 'portalPqrsd' ->> 'fechaPresentacion')::timestamptz AT TIME ZONE 'UTC'), "fechaRadicacion")
               ) AS fecha
        FROM "Comunicacion"
      ) x
      WHERE c.id = x.id
        AND ABS(EXTRACT(EPOCH FROM (c."fechaPresentacion" - x.fecha))) > 60
    `
    .then(() => undefined)
    .catch((e) => {
      pendiente = null;
      console.error("No se pudo ajustar la fecha de presentación de las comunicaciones", e);
    });
  return pendiente;
}
