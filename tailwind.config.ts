import type { Config } from "tailwindcss";
import defaultTheme from "tailwindcss/defaultTheme";

/** Escala de colores leída de variables CSS (globals.css), para que cada producto (SIC, SGDEA) tenga su paleta. */
const escala = (variable: string, pasos: number[]) =>
  Object.fromEntries(pasos.map((p) => [p, `rgb(var(--${variable}-${p}) / <alpha-value>)`]));
const PASOS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const neutros = escala("neutro", PASOS);

export default {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", ...defaultTheme.fontFamily.sans],
        // Negocios Verdes conserva la tipografía de su plataforma anterior (Work Sans).
        nv: ["var(--font-nv)", "var(--font-sans)", ...defaultTheme.fontFamily.sans],
        // Títulos: igual al texto, salvo en temas que definen otra (tema «Soft» del SGDEA: Metropolis).
        titulo: ["var(--font-titulo, var(--font-sans))", ...defaultTheme.fontFamily.sans],
      },
      borderRadius: {
        sm: "0.125rem",
        // Radios en variables: el SGDEA los suaviza un poco (globals.css).
        DEFAULT: "var(--radio-base, 0.25rem)",
        md: "var(--radio-base, 0.25rem)",
        lg: "var(--radio-base, 0.25rem)",
        xl: "var(--radio-amplio, 0.375rem)",
        "2xl": "var(--radio-amplio, 0.375rem)",
        "3xl": "var(--radio-mayor, 0.5rem)",
      },
      colors: {
        stone: neutros,
        graphite: neutros,
        cdmb: escala("marca", PASOS),
        acento: escala("acento", PASOS),
        vivo: escala("vivo", [100, 500, 600]),
        menu: escala("brillo", [100, 500, 600]),
        // Menú lateral: cambia con el color que escoja cada persona (globals.css, src/lib/tema-menu.ts).
        lateral: {
          DEFAULT: "rgb(var(--menu-fondo) / <alpha-value>)",
          oscuro: "rgb(var(--menu-oscuro) / <alpha-value>)",
          claro: "rgb(var(--menu-claro) / <alpha-value>)",
          acento: "rgb(var(--menu-acento) / <alpha-value>)",
        },
        govco: "#3366cc",
        // Paleta de Negocios Verdes (la misma de la plataforma anterior, lib/theme/nv_colors.dart).
        nv: {
          primario: "#038f67",
          oscuro: "#026b4d",
          claro: "#dceee6",
          acento: "#ff8623",
          "acento-oscuro": "#cc6b1c",
          vivo: "#01bd32",
          menu: "#b6dfcd",
          franja: "#85c800",
          lima: "#85c800",
          fondo: "#faf8f3",
          texto: "#1b2a20",
          texto2: "#5b6b60",
          borde: "#e1e5df",
          neutro: "#20272a",
          whatsapp: "#25d366",
          gris: "#8c8c7a",
          azul: "#2a6f97",
        },
        techblue: {
          50: "#eef5f9",
          100: "#d6e7f0",
          200: "#aecfe1",
          300: "#7cb1cc",
          400: "#4c8fb3",
          500: "#2a6f97",
          600: "#235d80",
          700: "#1d4c69",
          800: "#173c53",
          900: "#122e3f",
        },
      },
      boxShadow: {
        soft: "0 1px 1px rgba(24,36,51,0.04), 0 0 0 1px rgba(24,36,51,0.02)",
        "soft-lg": "0 2px 4px rgba(24,36,51,0.06), 0 8px 20px -6px rgba(24,36,51,0.14)",
      },
    },
  },
  plugins: [],
} satisfies Config;
