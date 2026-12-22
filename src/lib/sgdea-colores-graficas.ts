import type { TipoPQRSD } from "@/generated/prisma/client";

/**
 * Colores de las gráficas del Panel de control del SGDEA. Las series sin significado propio leen las
 * variables del tema activo (marca, acento, vivo, neutros), así que cambian con la paleta elegida.
 * Los semáforos (a tiempo, vencido) conservan su color en todas las paletas.
 */
export const COLOR_SERIE = [
  "rgb(var(--marca-600))",
  "rgb(var(--acento-500))",
  "rgb(var(--marca-300))",
  "rgb(var(--acento-300))",
  "rgb(var(--neutro-400))",
  "rgb(var(--marca-900))",
  "rgb(var(--acento-800))",
];

/** Un color fijo por tipo de PQRSD, para que el mismo tipo se vea igual en todas las gráficas. */
export const COLOR_TIPO_PQRSD: Record<TipoPQRSD, string> = {
  PETICION_GENERAL: COLOR_SERIE[0],
  PETICION_DOCUMENTOS: COLOR_SERIE[1],
  CONSULTA: COLOR_SERIE[2],
  QUEJA: COLOR_SERIE[3],
  RECLAMO: COLOR_SERIE[5],
  SUGERENCIA: COLOR_SERIE[4],
  DENUNCIA: COLOR_SERIE[6],
};

export const COLOR_TIPO_RADICADO = {
  RECIBIDA: "rgb(var(--marca-600))",
  ENVIADA: "rgb(var(--acento-500))",
} as const;

/** A tiempo, fuera de término, sin término (mismo orden que SERIES_OPORTUNIDAD). */
export const COLOR_OPORTUNIDAD = ["rgb(5 150 105)", "rgb(220 38 38)", "rgb(var(--neutro-400))"];

export const COLOR_INCIDENCIA = ["rgb(220 38 38)", "rgb(217 119 6)", "rgb(var(--neutro-500))"];
