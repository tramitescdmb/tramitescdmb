"use client";

import { MigaModulo, type RutaMiga } from "@/components/MigaModulo";

const INICIO_GRUPO: Record<string, string> = {
  Panel: "/contratacion/panel",
  Expedientes: "/contratacion/expedientes",
  Firmas: "/contratacion/buzon",
  Contratistas: "/contratacion/contratistas",
  Ayuda: "/contratacion/ayuda",
};

const RUTAS: RutaMiga[] = [
  { re: /^\/contratacion\/expedientes\/nuevo/, trail: ["Expedientes", "Nuevo expediente"] },
  { re: /^\/contratacion\/expedientes\/[^/]+\/ficha-firma/, trail: ["Expedientes", "Expediente", "Ficha de firma"] },
  { re: /^\/contratacion\/expedientes\/[^/]+\/rotulo/, trail: ["Expedientes", "Expediente", "Rótulo"] },
  { re: /^\/contratacion\/expedientes\/[^/]+/, trail: ["Expedientes", "Expediente"] },
  { re: /^\/contratacion\/expedientes$/, trail: ["Expedientes"] },
  { re: /^\/contratacion\/archivo/, trail: ["Expedientes", "Archivo (contratos cerrados)"] },
  { re: /^\/contratacion\/firmar\/[^/]+/, trail: ["Firmas", "Firmar documento"] },
  { re: /^\/contratacion\/buzon/, trail: ["Firmas", "Buzón de firmas"] },
  { re: /^\/contratacion\/mis-firmas/, trail: ["Firmas", "Mis firmas"] },
  { re: /^\/contratacion\/rechazos-firma/, trail: ["Firmas", "Rechazos al firmar"] },
  { re: /^\/contratacion\/disposicion/, trail: ["Administración", "Disposición final (TRD)"] },
  { re: /^\/contratacion\/clasificacion-trd/, trail: ["Administración", "Clasificación TRD"] },
  { re: /^\/contratacion\/panel\/expedientes/, trail: ["Panel", "Expedientes por etapa"] },
  { re: /^\/contratacion\/panel\/indicadores/, trail: ["Panel", "Indicadores"] },
  { re: /^\/contratacion\/panel\/seguimiento/, trail: ["Panel", "Seguimiento CD-CPS"] },
  { re: /^\/contratacion\/panel\/cuentas-por-pagar/, trail: ["Panel", "Cuentas por pagar"] },
  { re: /^\/contratacion\/panel\/sistema/, trail: ["Panel", "Sistema"] },
  { re: /^\/contratacion\/panel\/contratos/, trail: ["Panel", "Contratos y recursos"] },
  { re: /^\/contratacion\/panel/, trail: ["Panel", "Pendientes"] },
  { re: /^\/contratacion\/contratistas\/[^/]+/, trail: ["Contratistas", "Contratista"] },
  { re: /^\/contratacion\/contratistas$/, trail: ["Contratistas"] },
  { re: /^\/contratacion\/catalogo/, trail: ["Configuración", "Catálogo de requisitos"] },
  { re: /^\/contratacion\/cuantias/, trail: ["Administración", "Topes de cuantía por vigencia"] },
  { re: /^\/contratacion\/flujos\/[^/]+/, trail: ["Administración", "Flujos de trabajo", "Editar flujo"] },
  { re: /^\/contratacion\/flujos/, trail: ["Administración", "Flujos de trabajo"] },
  { re: /^\/contratacion\/bitacora/, trail: ["Administración", "Bitácora del GECON"] },
  { re: /^\/contratacion\/auditoria/, trail: ["Administración", "Auditoría de cuentas"] },
  { re: /^\/contratacion\/seguridad/, trail: ["Administración", "Seguridad"] },
  { re: /^\/contratacion\/manual-demostracion/, trail: ["Administración", "Manual de demostración"] },
  { re: /^\/contratacion\/ayuda/, trail: ["Ayuda"] },
];

export function MigaGecon() {
  return <MigaModulo inicio={{ label: "GECON", href: "/contratacion/panel" }} inicioGrupo={INICIO_GRUPO} rutas={RUTAS} />;
}
