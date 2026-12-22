import { timingSafeEqual } from "node:crypto";

export function extractorAutorizado(req: Request): boolean {
  const token = process.env.FONDO_INGEST_TOKEN?.trim();
  if (!token) return false;
  const recibido = Buffer.from(req.headers.get("authorization") ?? "");
  const esperado = Buffer.from(`Bearer ${token}`);
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}
