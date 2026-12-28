"use client";

import { MigaModulo, type RutaMiga } from "@/components/MigaModulo";

const INICIO_GRUPO: Record<string, string> = {
  Panel: "/contratacion/panel",
  Expedientes: "/contratacion/expedientes",
  Firmas: "/contratacion/buzon",
  Contratistas: "/contratacion/contratistas",
  "Prestación de servicios": "/contratacion/prestacion-servicios",
  Ayuda: "/contratacion/ayuda",
};

const RUTAS: RutaMiga[] = [
  { re: /^\/contratacion\/prestacion-servicios\/nueva/, trail: ["Prestación de servicios", "Nueva solicitud"] },
  { re: /^\/contratacion\/prestacion-servicios\/[^/]+/, trail: ["Prestación de servicios", "Solicitud"] },
  { re: /^\/contratacion\/prestacion-servicios$/, trail: ["Prestación de servicios", "Solicitudes"] },
  { re: /^\/contratacion\/dependencias-aprobacion/, trail: ["Reglas del proceso", "Dependencias que aprueban"] },
  { re: /^\/contratacion\/expedientes\/nuevo/, trail: ["Expedientes", "Nuevo expediente"] },
  { re: /^\/contratacion\/expedientes\/[^/]+\/ficha-firma/, trail: ["Expedientes", "Expediente", "Ficha de firma"] },
  { re: /^\/contratacion\/expedientes\/[^/]+\/rotulo/, trail: ["Expedientes", "Expediente", "Rótulo"] },
  { re: /^\/contratacion\/expedientes\/[^/]+/, trail: ["Expedientes", "Expediente"] },
  { re: /^\/contratacion\/expedientes$/, trail: ["Expedientes"] },
  { re: /^\/contratacion\/archivo/, trail: ["Archivo", "Contratos cerrados"] },
  { re: /^\/contratacion\/firmar\/[^/]+/, trail: ["Firmas", "Firmar documento"] },
  { re: /^\/contratacion\/buzon/, trail: ["Firmas", "Buzón de firmas"] },
  { re: /^\/contratacion\/mis-firmas/, trail: ["Firmas", "Mis firmas"] },
  { re: /^\/contratacion\/rechazos-firma/, trail: ["Firmas", "Rechazos al firmar"] },
  { re: /^\/contratacion\/disposicion/, trail: ["Archivo", "Retención (TRD)", "Disposición final"] },
  { re: /^\/contratacion\/clasificacion-trd/, trail: ["Archivo", "Retención (TRD)", "Clasificación TRD"] },
  { re: /^\/contratacion\/panel\/expedientes/, trail: ["Panel", "Expedientes por etapa"] },
  { re: /^\/contratacion\/panel\/indicadores/, trail: ["Panel", "Indicadores"] },
  { re: /^\/contratacion\/panel\/seguimiento/, trail: ["Prestación de servicios", "Seguimiento CD-CPS"] },
  { re: /^\/contratacion\/panel\/cuentas-por-pagar/, trail: ["Prestación de servicios", "Cuentas por pagar"] },
  { re: /^\/contratacion\/panel\/sistema/, trail: ["Panel", "Sistema"] },
  { re: /^\/contratacion\/panel\/contratos/, trail: ["Panel", "Contratos y recursos"] },
  { re: /^\/contratacion\/panel/, trail: ["Panel", "Pendientes"] },
  { re: /^\/contratacion\/contratistas\/[^/]+/, trail: ["Contratistas", "Contratista"] },
  { re: /^\/contratacion\/contratistas$/, trail: ["Contratistas"] },
  { re: /^\/contratacion\/catalogo/, trail: ["Reglas del proceso", "Catálogo de requisitos"] },
  { re: /^\/contratacion\/cuantias/, trail: ["Reglas del proceso", "Topes de cuantía"] },
  { re: /^\/contratacion\/flujos\/[^/]+/, trail: ["Reglas del proceso", "Flujos de trabajo", "Editar flujo"] },
  { re: /^\/contratacion\/flujos/, trail: ["Reglas del proceso", "Flujos de trabajo"] },
  { re: /^\/contratacion\/bitacora/, trail: ["Administración", "Bitácora del GECON"] },
  { re: /^\/contratacion\/auditoria/, trail: ["Administración", "Auditoría de cuentas"] },
  { re: /^\/contratacion\/seguridad/, trail: ["Administración", "Seguridad"] },
  { re: /^\/contratacion\/manual-demostracion/, trail: ["Administración", "Manual de demostración"] },
  { re: /^\/contratacion\/ayuda/, trail: ["Ayuda"] },
];

export function MigaGecon() {
  return <MigaModulo inicio={{ label: "GECON", href: "/contratacion/panel" }} inicioGrupo={INICIO_GRUPO} rutas={RUTAS} />;
}
