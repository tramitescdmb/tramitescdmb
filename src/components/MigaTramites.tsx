"use client";

import { MigaModulo, type RutaMiga } from "@/components/MigaModulo";

const INICIO_GRUPO: Record<string, string> = {
  Panel: "/tramites-ambientales",
  "Catálogo de trámites": "/tramites",
  Expedientes: "/expedientes",
  "Expediente electrónico": "/expediente-electronico",
  "Visor de trámites": "/visor-tramites",
  "En estudio por migrar": "/tramites-ambientales/en-estudio",
  "Tasa retributiva": "/tramites-ambientales/tasa-retributiva",
  Planeador: "/planeador",
  Solicitantes: "/solicitantes",
  Firmas: "/firmas/buzon",
  Ayuda: "/tramites-ambientales/ayuda",
  "Manual de demostración": "/tramites-ambientales/manual-demostracion",
};

const RUTAS: RutaMiga[] = [
  { re: /^\/tramites-ambientales$/, trail: ["Panel"] },
  { re: /^\/expediente-electronico\/[^/]+/, trail: ["Expediente electrónico", "Expediente"] },
  { re: /^\/expediente-electronico/, trail: ["Expediente electrónico"] },
  { re: /^\/tramites-ambientales\/ayuda/, trail: ["Ayuda"] },
  { re: /^\/tramites-ambientales\/en-estudio\/[^/]+/, trail: ["En estudio por migrar", "Solicitud"] },
  { re: /^\/tramites-ambientales\/en-estudio/, trail: ["En estudio por migrar"] },
  { re: /^\/tramites-ambientales\/tasa-retributiva\/usuarios\/[^/]+/, trail: ["Tasa retributiva", "Usuarios y puntos", "Usuario"] },
  { re: /^\/tramites-ambientales\/tasa-retributiva\/usuarios/, trail: ["Tasa retributiva", "Usuarios y puntos"] },
  { re: /^\/tramites-ambientales\/tasa-retributiva\/puntos\/[^/]+/, trail: ["Tasa retributiva", "Usuarios y puntos", "Punto de vertimiento"] },
  { re: /^\/tramites-ambientales\/tasa-retributiva\/liquidador/, trail: ["Tasa retributiva", "Liquidador"] },
  { re: /^\/tramites-ambientales\/tasa-retributiva\/cargar/, trail: ["Tasa retributiva", "Cargar informes"] },
  { re: /^\/tramites-ambientales\/tasa-retributiva/, trail: ["Tasa retributiva", "Tablero"] },
  { re: /^\/tramites-ambientales\/flujos\/[^/]+/, trail: ["Expedientes", "Flujos de trabajo", "Editar flujo"] },
  { re: /^\/tramites-ambientales\/flujos/, trail: ["Expedientes", "Flujos de trabajo"] },
  { re: /^\/tramites-ambientales\/manual-demostracion/, trail: ["Manual de demostración"] },
  { re: /^\/tramites\/[^/]+\/nuevo/, trail: ["Catálogo de trámites", "Trámite", "Radicar solicitud"] },
  { re: /^\/tramites\/[^/]+/, trail: ["Catálogo de trámites", "Trámite"] },
  { re: /^\/tramites$/, trail: ["Catálogo de trámites"] },
  { re: /^\/expedientes\/disposicion/, trail: ["Expedientes", "Disposición final (TRD)"] },
  { re: /^\/expedientes\/clasificacion-trd/, trail: ["Expedientes", "Clasificación TRD"] },
  { re: /^\/expedientes\/[^/]+\/ficha-firma/, trail: ["Expedientes", "Expediente", "Ficha de firma"] },
  { re: /^\/expedientes\/[^/]+\/visitas\//, trail: ["Expedientes", "Expediente", "Hoja de visita"] },
  { re: /^\/expedientes\/[^/]+/, trail: ["Expedientes", "Expediente"] },
  { re: /^\/expedientes$/, trail: ["Expedientes"] },
  { re: /^\/visor-tramites/, trail: ["Visor de trámites"] },
  { re: /^\/planeador\/buzon/, trail: ["Planeador", "Buzón de visitas"] },
  { re: /^\/planeador\/conceptos/, trail: ["Planeador", "Conceptos en revisión"] },
  { re: /^\/planeador\/actividades/, trail: ["Planeador", "Actividades por paso"] },
  { re: /^\/planeador\/formatos\/[^/]+/, trail: ["Planeador", "Formatos de visita", "Formato"] },
  { re: /^\/planeador\/formatos/, trail: ["Planeador", "Formatos de visita"] },
  { re: /^\/planeador/, trail: ["Planeador", "Calendario"] },
  { re: /^\/solicitantes\/nuevo/, trail: ["Solicitantes", "Nuevo solicitante"] },
  { re: /^\/solicitantes\/[^/]+/, trail: ["Solicitantes", "Solicitante"] },
  { re: /^\/solicitantes$/, trail: ["Solicitantes"] },
  { re: /^\/firmas\/firmar\/[^/]+/, trail: ["Firmas", "Firmar documento"] },
  { re: /^\/firmas\/buzon/, trail: ["Firmas", "Buzón de firmas"] },
  { re: /^\/firmas\/mis-firmas/, trail: ["Firmas", "Mis firmas"] },
  { re: /^\/firmas\/rechazos/, trail: ["Firmas", "Rechazos al firmar"] },
];

export function MigaTramites() {
  return <MigaModulo inicio={{ label: "Trámites 2.0", href: "/tramites-ambientales" }} inicioGrupo={INICIO_GRUPO} rutas={RUTAS} />;
}
