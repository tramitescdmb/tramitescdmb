"use client";

import { MigaModulo, type RutaMiga } from "@/components/MigaModulo";

const INICIO_GRUPO: Record<string, string> = {
  Panel: "/correspondencia/panel",
  Correspondencia: "/correspondencia",
  "Expedientes y archivo": "/correspondencia/expedientes",
  Firmas: "/correspondencia/buzon",
  Plantillas: "/correspondencia/plantillas",
  "Archivo físico": "/correspondencia/archivo-fisico",
  Terceros: "/correspondencia/terceros",
  Configuración: "/correspondencia/admin",
  Administración: "/correspondencia/bitacora",
  Ayuda: "/correspondencia/ayuda",
};

const RUTAS: RutaMiga[] = [
  { re: /^\/correspondencia\/panel\/correspondencia$/, trail: ["Panel", "Correspondencia"] },
  { re: /^\/correspondencia\/panel\/archivo$/, trail: ["Panel", "Expedientes y archivo"] },
  { re: /^\/correspondencia\/panel\/sistema$/, trail: ["Panel", "Sistema"] },
  { re: /^\/correspondencia\/panel$/, trail: ["Panel", "Pendientes"] },
  { re: /^\/correspondencia\/flujos-a-cargo/, trail: ["Correspondencia", "Pasos de flujo a mi cargo"] },
  { re: /^\/correspondencia\/nueva\/enviada/, trail: ["Correspondencia", "Radicar enviada"] },
  { re: /^\/correspondencia\/nueva/, trail: ["Correspondencia", "Radicar recibida"] },
  { re: /^\/correspondencia\/expedientes\/nuevo/, trail: ["Expedientes y archivo", "Abrir expediente"] },
  { re: /^\/correspondencia\/expedientes\/[^/]+\/ficha/, trail: ["Expedientes y archivo", "Expedientes", "Ficha del expediente"] },
  { re: /^\/correspondencia\/expedientes\/[^/]+/, trail: ["Expedientes y archivo", "Expedientes", "Expediente"] },
  { re: /^\/correspondencia\/expedientes/, trail: ["Expedientes y archivo", "Expedientes"] },
  { re: /^\/correspondencia\/disposicion/, trail: ["Expedientes y archivo", "Disposición final"] },
  { re: /^\/correspondencia\/fondo\/[^/]+/, trail: ["Expedientes y archivo", "Fondo histórico", "Documento"] },
  { re: /^\/correspondencia\/fondo/, trail: ["Expedientes y archivo", "Fondo histórico"] },
  { re: /^\/correspondencia\/terceros\/nuevo/, trail: ["Terceros", "Nuevo tercero"] },
  { re: /^\/correspondencia\/terceros\/[^/]+/, trail: ["Terceros", "Ficha del tercero"] },
  { re: /^\/correspondencia\/terceros/, trail: ["Terceros"] },
  { re: /^\/correspondencia\/plantillas/, trail: ["Plantillas"] },
  { re: /^\/correspondencia\/admin\/vocabulario/, trail: ["Configuración", "Vocabulario controlado"] },
  { re: /^\/correspondencia\/admin\/metadatos/, trail: ["Configuración", "Campos de metadato"] },
  { re: /^\/correspondencia\/admin\/flujos\/[^/]+/, trail: ["Configuración", "Flujos de trabajo", "Editar flujo"] },
  { re: /^\/correspondencia\/admin\/flujos/, trail: ["Configuración", "Flujos de trabajo"] },
  { re: /^\/correspondencia\/admin/, trail: ["Configuración", "Dependencias y TRD"] },
  { re: /^\/correspondencia\/bitacora/, trail: ["Administración", "Bitácora"] },
  { re: /^\/correspondencia\/copias-seguridad/, trail: ["Administración", "Copias de seguridad"] },
  { re: /^\/correspondencia\/indicadores-servicio/, trail: ["Administración", "Indicadores de servicio"] },
  { re: /^\/correspondencia\/cuentas-correo/, trail: ["Administración", "Cuentas de correo gestionadas"] },
  { re: /^\/correspondencia\/ubicaciones/, trail: ["Archivo físico", "Estructura del archivo"] },
  { re: /^\/correspondencia\/archivo-fisico\/expedientes\/nuevo/, trail: ["Archivo físico", "Expedientes físicos", "Abrir expediente físico"] },
  { re: /^\/correspondencia\/archivo-fisico\/expedientes/, trail: ["Archivo físico", "Expedientes físicos"] },
  { re: /^\/correspondencia\/archivo-fisico\/lugar\/[^/]+\/rotulos/, trail: ["Archivo físico", "Armario y cajas", "Rótulos"] },
  { re: /^\/correspondencia\/archivo-fisico\/lugar/, trail: ["Archivo físico", "Armario y cajas", "Lugar"] },
  { re: /^\/correspondencia\/archivo-fisico/, trail: ["Archivo físico", "Armario y cajas"] },
  { re: /^\/correspondencia\/captura-correo/, trail: ["Correspondencia", "Captura de correo"] },
  { re: /^\/correspondencia\/usuarios/, trail: ["Administración", "Usuarios y roles"] },
  { re: /^\/correspondencia\/auditoria/, trail: ["Administración", "Auditoría de cuentas"] },
  { re: /^\/correspondencia\/seguridad/, trail: ["Administración", "Seguridad"] },
  { re: /^\/correspondencia\/matriz-moreq/, trail: ["Administración", "Matriz de cumplimiento MoReq"] },
  { re: /^\/correspondencia\/manual-demostracion/, trail: ["Administración", "Manual de demostración"] },
  { re: /^\/correspondencia\/ayuda/, trail: ["Ayuda"] },
  { re: /^\/correspondencia\/[^/]+\/constancia/, trail: ["Correspondencia", "Constancia de radicación"] },
  { re: /^\/correspondencia\/buzon/, trail: ["Firmas", "Buzón de firmas"] },
  { re: /^\/correspondencia\/mis-firmas/, trail: ["Firmas", "Mis firmas"] },
  { re: /^\/correspondencia\/rechazos/, trail: ["Firmas", "Rechazos al firmar"] },
  { re: /^\/correspondencia\/[^/]+$/, trail: ["Correspondencia", "Detalle del radicado"] },
  { re: /^\/correspondencia$/, trail: ["Correspondencia", "Bandeja"] },
];

export function MigaSgdea() {
  return <MigaModulo inicio={{ label: "SGDEA", href: "/correspondencia/panel" }} inicioGrupo={INICIO_GRUPO} rutas={RUTAS} />;
}
