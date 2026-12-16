import type { Metadata } from "next";
import { Cascaron } from "@/components/Cascaron";
import localFont from "next/font/local";
import { NavBar, BarraSuperiorSesion, MenuSuperiorSgdeaSesion } from "@/components/NavBar";
import { FranjaGovCo } from "@/components/FranjaGovCo";
import { Footer } from "@/components/Footer";
import { PublicShellHeader } from "@/components/PublicShellHeader";
import { cookies, headers } from "next/headers";
import { productoDeRuta, paletaSgdea } from "@/lib/tema-sgdea";
import { COOKIE_TEMA_MENU, temaMenuValido } from "@/lib/tema-menu";
import { atributosPagina, COOKIE_PREFERENCIAS, filtroPagina, leerCookiePreferencias, normalizarPreferencias } from "@/lib/preferencias-ui";
import { Accesibilidad, FiltrosDaltonismo } from "@/components/accesibilidad/Accesibilidad";
import { verificarSesion } from "@/lib/permisos";
import { db } from "@/lib/db";
import "./globals.css";

const inter = localFont({
  src: [
    { path: "./fonts/inter-latin.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/inter-italic-latin.woff2", weight: "100 900", style: "italic" },
  ],
  variable: "--font-sans",
  display: "swap",
});

// Tipografía propia del SGDEA (IBM Plex Sans, licencia OFL: fonts/IBMPlexSans-OFL.txt): lo distingue del SIC.
const plexSans = localFont({
  src: [
    { path: "./fonts/plexsans-latin.woff2", weight: "100 700", style: "normal" },
    { path: "./fonts/plexsans-italic-latin.woff2", weight: "100 700", style: "italic" },
  ],
  variable: "--font-sgdea",
  display: "swap",
  preload: false,
});

// Tipografía del tema «Soft» del SGDEA (Metropolis, dominio público: fonts/Metropolis-UNLICENSE.txt).
const metropolis = localFont({
  src: [
    { path: "./fonts/metropolis-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/metropolis-latin-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/metropolis-latin-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/metropolis-latin-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-eme",
  display: "swap",
  preload: false,
});

// Texto del tema «Soft» del SGDEA (Open Sans, como la página de EME Soft; licencia OFL: fonts/OpenSans-OFL.txt).
const openSans = localFont({
  src: [
    { path: "./fonts/opensans-latin.woff2", weight: "300 800", style: "normal" },
    { path: "./fonts/opensans-italic-latin.woff2", weight: "300 800", style: "italic" },
  ],
  variable: "--font-soft",
  display: "swap",
  preload: false,
});

// Tipografía de Negocios Verdes (Work Sans, licencia OFL: fonts/WorkSans-OFL.txt). Solo la usan sus páginas.
const workSans = localFont({
  src: [
    { path: "./fonts/worksans-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/worksans-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/worksans-SemiBold.woff2", weight: "600", style: "normal" },
    { path: "./fonts/worksans-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-nv",
  display: "swap",
  preload: false,
});

// Todas las páginas dependen de la sesión y de la base (ya eran dinámicas en Next 15). Next 16 intenta
// prerenderizarlas en el build y, si la base no responde (como en el CI), el build falla; así se declara
// de una vez que nada se genera en el build y que nada consulta la base al compilar.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SIC CDMB",
  description: "Gestión de trámites ambientales de la CDMB",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const galletas = await cookies();
  // Preferencias de la persona: las de su perfil si inició sesión; si no, las de este navegador (cookie).
  const sesion = await verificarSesion().catch(() => null);
  const delPerfil = sesion
    ? await db.usuario.findUnique({ where: { id: sesion.userId }, select: { preferencias: true } }).catch(() => null)
    : null;
  const prefs = delPerfil?.preferencias ? normalizarPreferencias(delPerfil.preferencias) : leerCookiePreferencias(galletas.get(COOKIE_PREFERENCIAS)?.value);
  // Color del menú lateral (perfil o cookie); el predeterminado es el verde institucional.
  const temaMenu = prefs.temaMenu ?? temaMenuValido(galletas.get(COOKIE_TEMA_MENU)?.value);
  const filtro = filtroPagina(prefs);
  // El SGDEA se presenta como producto aparte (paleta y tipografía propias; la persona puede escoger otra
  // paleta en el menú lateral). Cascaron actualiza el producto al navegar.
  const producto = productoDeRuta((await headers()).get("x-pathname") ?? "");
  return (
    <html
      lang="es"
      className={`${inter.variable} ${workSans.variable} ${plexSans.variable} ${metropolis.variable} ${openSans.variable}`}
      data-producto={producto}
      data-paleta-sgdea={prefs.paletaSgdea ?? paletaSgdea()}
      data-tema-menu={temaMenu}
      suppressHydrationWarning
      data-menu-contraido={prefs.menuContraido === null ? undefined : prefs.menuContraido ? "1" : "0"}
      style={filtro ? { filter: filtro } : undefined}
      {...atributosPagina(prefs)}
    >
      <body className="flex min-h-screen flex-col text-stone-900 antialiased" suppressHydrationWarning>
        <FiltrosDaltonismo />
        <div className="print:hidden">
          <FranjaGovCo />
        </div>

        <Cascaron navBar={<NavBar />} menuSuperior={<MenuSuperiorSgdeaSesion />} barraSuperior={<BarraSuperiorSesion />} encabezadoPublico={<PublicShellHeader />} pie={<Footer />}>
          {children}
        </Cascaron>
        <Accesibilidad inicial={prefs} conSesion={Boolean(sesion)} />
      </body>
    </html>
  );
}
