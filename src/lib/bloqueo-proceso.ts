import { db } from "@/lib/db";

/** Tope de la transacción que sostiene el bloqueo: mayor que el tiempo máximo de cualquier proceso programado. */
const TOPE_MS = 600_000;

/**
 * Ejecuta `tarea` solo si nadie más está ejecutando un proceso con la misma `clave`; si está ocupado, devuelve null
 * sin esperar. El bloqueo es de PostgreSQL y dura lo que la transacción: se libera solo aunque el proceso se caiga.
 */
export async function sinSimultaneos<T>(clave: string, tarea: () => Promise<T>): Promise<T | null> {
  return db.$transaction(
    async (tx) => {
      const [fila] = await tx.$queryRaw<{ libre: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtext(${`proceso:${clave}`})) AS libre`;
      return fila?.libre ? await tarea() : null;
    },
    { timeout: TOPE_MS }
  );
}
