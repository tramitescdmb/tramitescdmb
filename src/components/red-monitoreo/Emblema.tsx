import { useId, type ReactNode } from "react";
import { EmblemaFicha } from "@/components/red-monitoreo/EmblemaFicha";
import { Icono } from "@/components/red-monitoreo/iconos";

const [CIELO, AGUA, SOL, ROJO, TIERRA, PAPEL, GRIS] = ["#d9effb", "#2f8fd0", "#f6b73c", "#dc4a3d", "#b98a55", "#eef7f1", "#5b6770"];
const claro = "fill-cdmb-400";
const oscuro = "fill-cdmb-600";
const trazo = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Un río entre sus orillas, con curvas: en la jurisdicción no hay mar. */
const Rio = () => (
  <>
    <path d="M-2 40q34-8 68 0v26H-2z" className={claro} />
    <path d="M42 37q-22 5-10 11t-14 18h30q8-12-1-19t-1-10z" fill={AGUA} />
    <path d="M37 42q-8 3 0 7t-3 13" stroke="#fff" strokeWidth="2" {...trazo} />
  </>
);
const Nube = ({ y = 0, color = "#fff" }) => <path transform={`translate(0 ${y})`} d="M18 37a9 9 0 0 1 1-18 13 13 0 0 1 25-1 9.5 9.5 0 0 1 2 19z" fill={color} />;
const Gota = ({ children }: { children?: ReactNode }) => <><path d="M32 9c9 12 16 19 16 28a16 16 0 0 1-32 0c0-9 7-16 16-28z" fill={AGUA} />{children}</>;
const Lluvia = () => <><Nube y={-1} color="#7d93a3" /><path d="m21 42-3 9m13-9-3 9m13-9-3 9" stroke={AGUA} strokeWidth="4" {...trazo} /></>;
const Termometro = () => <><circle cx="45" cy="19" r="8" fill={SOL} /><path d="M22 15a6 6 0 0 1 12 0v21a11 11 0 1 1-12 0z" fill="#fff" stroke={GRIS} strokeWidth="2.5" /><circle cx="28" cy="45" r="7" fill={ROJO} /><path d="M28 45V23" stroke={ROJO} strokeWidth="5" {...trazo} /></>;
const Llama = () => <><path d="M-2 64 16 40l14 13 12-13 24 24z" className={oscuro} /><path d="M33 8c3 9 14 14 14 27a15 15 0 0 1-30 0c0-7 4-10 6-16 3 2 4 4 5 7 4-5 5-11 5-18z" fill={ROJO} /><path d="M32 28c2 5 7 7 7 13a7.5 7.5 0 0 1-15 0c0-5 5-7 8-13z" fill={SOL} /></>;
const Fabrica = () => <><circle cx="24" cy="15" r="5" fill="#9aa7af" /><circle cx="32" cy="11" r="6" fill="#9aa7af" /><circle cx="41" cy="14" r="5" fill="#9aa7af" /><path d="M20 21h7l1 25h-9z" fill={ROJO} /><path d="M12 48V36l12-6v7l12-7v7l14-7v18z" fill={GRIS} /></>;
const Medidor = () => <><path d="M14 41a18 18 0 0 1 7-14" stroke="#3aa76d" strokeWidth="8" {...trazo} strokeLinecap="butt" /><path d="M21 27a18 18 0 0 1 21-1" stroke={SOL} strokeWidth="8" {...trazo} strokeLinecap="butt" /><path d="M42 26a18 18 0 0 1 8 15" stroke={ROJO} strokeWidth="8" {...trazo} strokeLinecap="butt" /><path d="m32 42 8-12" stroke={GRIS} strokeWidth="4" {...trazo} /><circle cx="32" cy="42" r="4.5" fill={GRIS} /></>;
const Marca = ({ x, y, color = ROJO }: { x: number; y: number; color?: string }) => <><path d={`M${x} ${y}c-5-7-9-11-9-16a9 9 0 0 1 18 0c0 5-4 9-9 16z`} fill={color} /><circle cx={x} cy={y - 16} r="3.5" fill="#fff" /></>;
const Barras = () => <><path d="M14 47V34h8v13z" className={claro} /><path d="M28 47V25h8v22z" fill={AGUA} /><path d="M42 47V17h8v30z" fill={SOL} /><path d="M10 49h44" stroke={GRIS} strokeWidth="3" {...trazo} /></>;

/** Un dibujo por opción. La clave es el nombre que se lee en el menú o en el título. */
const DIBUJOS: Record<string, { fondo: string; dibujo: ReactNode }> = {
  "Jurisdicción y municipios": { fondo: CIELO, dibujo: <><path d="M12 24 28 10l6 12-12 14z" className={claro} /><path d="m28 10 18 4 2 12-14-4z" fill="#a9d8bd" /><path d="m22 36 12-14 14 4-6 16-12 2z" className={oscuro} /><path d="m12 24 10 12 8 8-6 10-12-8z" fill={SOL} /><path d="m30 44 12-2 10 4-8 10-20-2z" fill={AGUA} /><path d="M12 24 28 10l18 4 2 12-6 16 10 4-8 10-20-2-12-8zm10 12 12-14 14 4M28 10l6 12M22 36l8 8 12-2M30 44l-6 10" stroke="#fff" strokeWidth="2" {...trazo} /></> },
  "Tablero por red": { fondo: PAPEL, dibujo: <Barras /> },
  Sismos: { fondo: CIELO, dibujo: <><path d="M-2 66 18 40l12 10 14-16 22 26v6z" className={claro} /><path d="M7 30h11l4-9 6 21 7-32 7 27 4-12 3 5h8" stroke={ROJO} strokeWidth="3.5" {...trazo} /></> },
  "Análisis de sismos": { fondo: CIELO, dibujo: <><path d="M-2 66 18 40l12 10 14-16 22 26v6z" className={claro} /><path d="M7 30h11l4-9 6 21 7-32 7 27 4-12 3 5h8" stroke={ROJO} strokeWidth="3.5" {...trazo} /></> },
  Visor: { fondo: PAPEL, dibujo: <><path d="m8 20 16-6 16 6 16-6v34l-16 6-16-6-16 6z" className={claro} /><path d="M24 14v34l16 6V20z" fill="#a9d8bd" /><path d="M6 44q12-12 22-6t30-6" stroke={AGUA} strokeWidth="5" {...trazo} /><Marca x={37} y={35} /></> },
  "Niveles máximos permisibles del aire": { fondo: PAPEL, dibujo: <Medidor /> },
  "Episodios de contaminación del aire": { fondo: CIELO, dibujo: <Fabrica /> },
  "Objetivos de calidad del recurso hídrico": { fondo: PAPEL, dibujo: <Gota><path d="m24 37 6 6 11-12" stroke="#fff" strokeWidth="5" {...trazo} /></Gota> },
  "Marco normativo": { fondo: CIELO, dibujo: <><path d="M12 25 32 12l20 13z" className={oscuro} /><path d="M16 28h6v16h-6zm13 0h6v16h-6zm13 0h6v16h-6z" className={claro} /><path d="M12 46h40v5H12z" className={oscuro} /></> },
  "Minería de datos": { fondo: PAPEL, dibujo: <><path d="M14 19v27c0 4 6 7 14 7s14-3 14-7V19z" className={claro} /><path d="M14 28c0 4 6 7 14 7s14-3 14-7M14 38c0 4 6 7 14 7s14-3 14-7" stroke="#fff" strokeWidth="2.5" {...trazo} /><ellipse cx="28" cy="19" rx="14" ry="6" className={oscuro} /><circle cx="42" cy="36" r="9" fill="#fff" stroke={GRIS} strokeWidth="3.5" /><path d="m48 43 7 7" stroke={GRIS} strokeWidth="5" {...trazo} /></> },
  "Datos satelitales": { fondo: "#1d4f7a", dibujo: <><circle cx="32" cy="70" r="26" className={claro} /><path d="M18 50q8-6 14 0t16 2v14H14z" fill={AGUA} /><g transform="rotate(-35 32 26)"><path d="M10 20h13v12H10zm31 0h13v12H41z" fill={SOL} /><path d="M23 26h18" stroke="#fff" strokeWidth="3" /><path d="M26 18h12v16H26z" fill="#fff" /></g></> },
  Análisis: { fondo: PAPEL, dibujo: <><path d="M14 12v38h38" stroke={GRIS} strokeWidth="3" {...trazo} /><path d="m19 42 10-10 7 5 13-17" className="stroke-cdmb-600" strokeWidth="4.5" {...trazo} /><circle cx="19" cy="42" r="4" fill={AGUA} /><circle cx="29" cy="32" r="4" fill={SOL} /><circle cx="36" cy="37" r="4" fill={AGUA} /><circle cx="49" cy="20" r="4" fill={ROJO} /></> },
  "Análisis estadístico": { fondo: PAPEL, dibujo: <><path d="M10 47c12 0 12-31 22-31s10 31 22 31z" className={claro} /><path d="M32 16v31" stroke={ROJO} strokeWidth="3.5" {...trazo} /><path d="M10 47c12 0 12-31 22-31s10 31 22 31M9 49h46" stroke={GRIS} strokeWidth="3" {...trazo} /></> },
  "Inferencia técnica": { fondo: CIELO, dibujo: <><path d="M32 9a15 15 0 0 1 9 27c-2 2-3 4-3 6H26c0-2-1-4-3-6a15 15 0 0 1 9-27z" fill={SOL} /><path d="M27 27l5 5 5-5m-5 5v10" stroke="#fff" strokeWidth="3" {...trazo} /><path d="M27 46h10m-8 6h6" stroke={GRIS} strokeWidth="4" {...trazo} /></> },
  "Hallazgos del mes": { fondo: PAPEL, dibujo: <><path d="M13 48V36h7v12zm11 0V28h7v20zm11 0V40h7v8z" className={claro} /><circle cx="34" cy="26" r="13" fill="#fff" stroke={GRIS} strokeWidth="4" /><path d="m44 36 9 9" stroke={GRIS} strokeWidth="6" {...trazo} /><path d="M34 19v8" stroke={ROJO} strokeWidth="4.5" {...trazo} /><circle cx="34" cy="33" r="2.5" fill={ROJO} /></> },
  "Incendios y calidad del aire": { fondo: CIELO, dibujo: <Llama /> },
  "Pronóstico del aire": { fondo: CIELO, dibujo: <><circle cx="42" cy="20" r="9" fill={SOL} /><Nube y={4} /><path d="M12 50h36m-8-6 8 6-8 6" className="stroke-cdmb-600" strokeWidth="4.5" {...trazo} /></> },
  "Simulador del ICA7": { fondo: CIELO, dibujo: <><Rio /><path d="M20 10v28m12-28v28m12-28v28" stroke={GRIS} strokeWidth="3.5" {...trazo} /><circle cx="20" cy="28" r="5.5" fill={SOL} /><circle cx="32" cy="17" r="5.5" fill={ROJO} /><circle cx="44" cy="32" r="5.5" className={oscuro} /></> },
  Procesamiento: { fondo: PAPEL, dibujo: <><circle cx="32" cy="32" r="18" strokeWidth="8" strokeDasharray="7.07 7.07" className="fill-none stroke-cdmb-600" /><circle cx="32" cy="32" r="15" className={oscuro} /><circle cx="32" cy="32" r="7" fill={SOL} /></> },
  Lluvia: { fondo: CIELO, dibujo: <Lluvia /> },
  Temperatura: { fondo: CIELO, dibujo: <Termometro /> },
  Viento: { fondo: CIELO, dibujo: <><path d="M-2 64q34-24 68 0z" className={oscuro} /><path d="m30 28-1 28h6l-1-28z" fill={GRIS} /><path d="M32 25 29 7l6 1zm0 0 17 8-4 4zm0 0L15 33l4 4z" fill="#fff" stroke={GRIS} strokeWidth="1.5" /><circle cx="32" cy="25" r="3.5" fill={SOL} /></> },
  "Polvo y aerosoles": { fondo: "#fdf0d8", dibujo: <><circle cx="44" cy="19" r="7" fill={SOL} /><path d="M-2 50q16-16 32-4t36-6v26H-2z" fill={TIERRA} /><path d="M10 34h.1m9-7h.1m7 9h.1m5-15h.1m2 14h.1m7-3h.1m-20-14h.1" stroke={TIERRA} strokeWidth="5" {...trazo} /></> },
  "Calidad del aire": { fondo: CIELO, dibujo: <><path d="M8 25h27a7 7 0 1 0-7-8M8 34h38a7 7 0 1 1-7 8M8 43h19a5 5 0 1 1-5 6" className="stroke-cdmb-600" strokeWidth="4.5" {...trazo} /></> },
  "Corrientes hídricas": { fondo: CIELO, dibujo: <><path d="M-2 40 16 18l16 20 14-16 20 22v22H-2z" className={claro} /><path d="M31 34q-10 6 0 12t-6 20h20q6-12-4-19t-6-13z" fill={AGUA} /></> },
  Hidrometeorología: { fondo: CIELO, dibujo: <><Rio /><Nube y={-6} color="#7d93a3" /><path d="m22 34-1 5m12-5-1 5m12-5-1 5" stroke={AGUA} strokeWidth="3.5" {...trazo} /></> },
  "Reporte semanal del aire": { fondo: PAPEL, dibujo: <><path d="M13 17h38v34H13z" fill="#fff" stroke={GRIS} strokeWidth="2.5" strokeLinejoin="round" /><path d="M13 17h38v9H13z" fill={ROJO} /><path d="M23 12v8m18-8v8" stroke={GRIS} strokeWidth="4" {...trazo} /><path d="M19 46v-8h6v8z" className={claro} /><path d="M29 46V34h6v12z" fill={SOL} /><path d="M39 46V31h6v15z" className={oscuro} /></> },
  Resumen: { fondo: CIELO, dibujo: <><circle cx="46" cy="18" r="6" fill={SOL} /><path d="M-2 56 22 16l24 40z" className={claro} /><path d="m16 60 26-32 26 32z" className={oscuro} /></> },
  "Zonas por visitar": { fondo: CIELO, dibujo: <><path d="M-2 46q32-14 68 0v20H-2z" className={claro} /><Marca x={32} y={46} /></> },
  "Calidad del agua": { fondo: CIELO, dibujo: <Gota><path d="M24 38a8 8 0 0 0 7 8" stroke="#fff" strokeWidth="4" {...trazo} /></Gota> },
  "Avance entre años": { fondo: PAPEL, dibujo: <><path d="M14 48V38h8v10zm13 0V31h8v17zm13 0V24h8v24z" className={claro} /><path d="m14 29 12-9 8 4 14-12m-9 0h9v9" stroke={AGUA} strokeWidth="4" {...trazo} /></> },
  "Carga contaminante": { fondo: CIELO, dibujo: <><path d="M-2 36 16 12l16 16 14-14 22 22v30H-2z" className={claro} /><path d="M37 24q-7 7 1 14T22 66h34q8-15-1-25T43 24z" fill={AGUA} /><path d="M23 35c9 0 13 4 12 12-1 7-7 9-6 19h-9c0-10 6-14 4-22z" fill={TIERRA} /><path d="M-2 31h19v13H-2z" fill={GRIS} /><path d="M16 28h7v19h-7z" fill="#3f4b53" /><path d="M46 45q4 6 0 13" stroke="#fff" strokeWidth="2.5" {...trazo} /></> },
  Caudal: { fondo: CIELO, dibujo: <><path d="M-2 34 14 14l14 16 14-16 24 22v30H-2z" className={claro} /><path d="M25 28q-6 8 1 15T10 66h34q9-14 0-24T32 28z" fill={AGUA} /><path d="M29 36q-2 4 3 9t-2 14" stroke="#fff" strokeWidth="2.5" {...trazo} /><path d="M42 18h9v38h-9z" fill="#fff" stroke={GRIS} strokeWidth="2" /><path d="M43 25h4m-4 7h6m-6 7h4m-4 7h6" stroke={ROJO} strokeWidth="2.5" /></> },
  "Puntos de calor": { fondo: CIELO, dibujo: <Llama /> },
  "Páramo y áreas protegidas": { fondo: CIELO, dibujo: <><path d="M-2 48 18 26l14 14 14-14 20 22v18H-2z" className={claro} /><path d="M32 54V32" stroke={TIERRA} strokeWidth="7" {...trazo} /><path d="M32 32 20 27m12 5 12-5m-12 5-7-13m7 13 7-13m-7 13V15" className="stroke-cdmb-600" strokeWidth="5" {...trazo} /><circle cx="32" cy="30" r="4.5" fill={SOL} /></> },
};

/** Títulos de pantalla que no se llaman igual que su opción del menú. */
const TITULOS: Record<string, string> = {
  "Panorama ambiental de la jurisdicción": "Jurisdicción y municipios",
  "Visor de la Red de Monitoreo": "Visor",
  Tablero: "Tablero por red",
  "Procesamiento de datos": "Procesamiento",
  "Lluvia por satélite": "Lluvia",
  "Temperatura del aire": "Temperatura",
};

export const tieneEmblema = (de: string) => de === "Ficha ambiental" || Object.hasOwn(DIBUJOS, de);

/** El emblema de una opción, del mismo estilo que el de la Ficha ambiental. Si no lo tiene, sale su ícono. */
export function Emblema({ de: nombre, className = "h-6 w-6" }: { de: string; className?: string }) {
  const recorte = useId();
  const de = TITULOS[nombre] ?? nombre;
  if (de === "Ficha ambiental") return <EmblemaFicha className={className} />;
  if (!tieneEmblema(de)) return <Icono de={de} className="h-6 w-6 text-cdmb-600" />;
  const { fondo, dibujo } = DIBUJOS[de];
  return (
    <svg viewBox="0 0 64 64" className={`flex-none [print-color-adjust:exact] ${className}`} aria-hidden>
      <clipPath id={recorte}><circle cx="32" cy="32" r="28" /></clipPath>
      <circle cx="32" cy="32" r="32" className="fill-cdmb-600" />
      <circle cx="32" cy="32" r="29.5" fill="#fff" />
      <g clipPath={`url(#${recorte})`}>
        <path d="M0 0h64v64H0z" fill={fondo} />
        {dibujo}
      </g>
    </svg>
  );
}
