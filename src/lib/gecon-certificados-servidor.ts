import { db } from "@/lib/db";
import { ENTIDADES_CERTIFICADO, leerCertificado, type CertificadoExpediente } from "@/lib/gecon-certificados";
import { hoyBogota } from "@/lib/gecon-registros-hv-servidor";
import { ranuraDeDocumento } from "@/lib/gecon-solicitud";
import { descargarDocumento } from "@/lib/storage";
import { extraerTextoPdf } from "@/lib/texto-pdf";

/** Lee el último certificado vigente (no rechazado) de cada entidad en el expediente o la solicitud. */
export async function leerCertificadosDelExpediente(expedienteId: string, documento: string): Promise<CertificadoExpediente[]> {
  const docs = await db.documentoContrato.findMany({
    where: { expedienteId, estadoValidacion: { not: "RECHAZADO" } },
    orderBy: { createdAt: "desc" },
    select: { id: true, storagePath: true, mimeType: true, categoria: true, requisito: { select: { codigoFormato: true, nombre: true } } },
  });
  const hoy = hoyBogota();
  return Promise.all(
    ENTIDADES_CERTIFICADO.map(async ({ clave }): Promise<CertificadoExpediente> => {
      const doc = docs.find((d) => ranuraDeDocumento(d)?.clave === clave);
      if (!doc) return { clave, documentoId: null, estado: "FALTA", fecha: null };
      const texto =
        doc.mimeType === "application/pdf"
          ? await descargarDocumento(doc.storagePath)
              .then(extraerTextoPdf)
              .catch((e) => {
                console.error("[gecon-certificados]", doc.id, e instanceof Error ? e.message : e);
                return null;
              })
          : null;
      return { clave, documentoId: doc.id, ...leerCertificado(clave, texto, documento, hoy) };
    })
  );
}
