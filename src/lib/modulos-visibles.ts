import { NOMBRE_AMBIENTE } from "@/lib/ambiente";
import { NOMBRE_INSTRUMENTOS } from "@/lib/instrumentos";

export type CampoVisibilidadModulo =
  | "tramitesVisibleFuncionarios"
  | "sgdeaVisibleFuncionarios"
  | "geconVisibleFuncionarios"
  | "vitalVisibleFuncionarios"
  | "sincaVisibleFuncionarios"
  | "memorandosVisibleFuncionarios"
  | "negociosVerdesVisibleFuncionarios"
  | "negociosVerdesSitioPublico"
  | "redMonitoreoVisibleFuncionarios"
  | "redMonitoreoSitioPublico"
  | "ambienteSitioPublico"
  | "pqrsdSitioPublico"
  | "instrumentosVisibleFuncionarios";

export const MODULOS_CONFIGURABLES: { campo: CampoVisibilidadModulo; nombre: string; efecto: string }[] = [
  {
    campo: "tramitesVisibleFuncionarios",
    nombre: "Trámites ambientales 2.0",
    efecto:
      "Desmarcado: el módulo desaparece del menú y se bloquean sus expedientes, solicitantes y firmas para todos menos administradores, incluidos quienes ya tienen trámites asignados.",
  },
  {
    campo: "sgdeaVisibleFuncionarios",
    nombre: "SGDEA — Correspondencia y Archivo",
    efecto:
      "Desmarcado: el módulo desaparece del menú y se bloquea el acceso para todos menos administradores, incluidos quienes ya tienen un rol de correspondencia asignado.",
  },
  {
    campo: "geconVisibleFuncionarios",
    nombre: "GECON — Contratación",
    efecto:
      "Desmarcado: el módulo desaparece del menú y se bloquea el acceso para todos menos administradores, incluidos quienes tienen rol de contratación, contratistas y supervisores.",
  },
  {
    campo: "memorandosVisibleFuncionarios",
    nombre: "Memorandos",
    efecto:
      "Desmarcado: el módulo desaparece del menú y se bloquea el envío y la consulta de memorandos para todos menos administradores. Los memorandos ya firmados se conservan.",
  },
  {
    campo: "vitalVisibleFuncionarios",
    nombre: "VITAL",
    efecto:
      "Desmarcado: el módulo desaparece del menú y se bloquea el acceso para todos menos administradores, aunque tengan asignadas las secciones de VITAL.",
  },
  {
    campo: "sincaVisibleFuncionarios",
    nombre: "SINCA 1.0 — Consulta histórica",
    efecto:
      "Desmarcado: el módulo desaparece del menú y se bloquea el acceso para todos menos administradores, aunque tengan asignadas las secciones de SINCA 1.0.",
  },
  {
    campo: "negociosVerdesVisibleFuncionarios",
    nombre: "Negocios Verdes — Panel administrativo",
    efecto:
      "Desmarcado: el panel interno (/negocios-verdes/admin) desaparece del menú y se bloquea para todos menos administradores, aunque tengan un perfil de Negocios Verdes. No afecta el sitio público.",
  },
  {
    campo: "negociosVerdesSitioPublico",
    nombre: "Negocios Verdes — Sitio público",
    efecto:
      "Marcado: la ciudadanía puede consultar el directorio en /negocios-verdes sin iniciar sesión (solo negocios publicados y solo sus datos públicos). Desmarcado: el sitio muestra «Sitio en preparación»; quienes tienen acceso al panel lo ven en vista previa.",
  },
  {
    campo: "instrumentosVisibleFuncionarios",
    nombre: NOMBRE_INSTRUMENTOS,
    efecto:
      "Reúne la consulta de la tasa retributiva y su liquidador. Desmarcado: el módulo desaparece del menú y se bloquea para todos menos administradores, aunque tengan un rol de tasa retributiva. Los datos cargados se conservan.",
  },
  {
    campo: "redMonitoreoVisibleFuncionarios",
    nombre: "Red de monitoreo",
    efecto: "Desmarcado: el módulo desaparece del menú y se bloquea para todos menos administradores, aunque tengan un rol de Red de monitoreo. No afecta la consulta pública.",
  },
  {
    campo: "redMonitoreoSitioPublico",
    nombre: "Red de monitoreo — Consulta pública",
    efecto:
      "Marcado: cualquier persona puede consultar y descargar en /red-monitoreo, sin iniciar sesión, los datos de calidad del aire, corrientes e hidrometeorología. Desmarcado: la ciudadanía ve «Consulta en preparación».",
  },
  {
    campo: "ambienteSitioPublico",
    nombre: `${NOMBRE_AMBIENTE} — Micrositio público`,
    efecto:
      "Marcado: cualquier persona puede ver en /ambiente un resumen del aire, el agua, el clima, los sismos y la naturaleza, sin descargas ni series de datos. Desmarcado: la ciudadanía ve «Sitio en preparación» y solo el administrador lo abre, en vista previa. No depende de la consulta pública de la Red de monitoreo.",
  },
  {
    campo: "pqrsdSitioPublico",
    nombre: "PQRSD — Formulario público",
    efecto:
      "Desmarcado: «PQRSD» desaparece de la franja superior, del menú de las páginas públicas y de la pantalla de ingreso, y la ciudadanía no puede radicar en /pqrsd. No afecta las PQRSD que llegan al SGDEA desde el portal web ni la consulta del estado de las ya radicadas.",
  },
];
