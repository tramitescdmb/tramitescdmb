import { useId } from "react";

/** Emblema de la Ficha ambiental: montañas, sol y agua de la jurisdicción. Es propio y sigue el color del SIC. */
export function EmblemaFicha({ className = "h-7 w-7" }: { className?: string }) {
  const recorte = useId();
  return (
    <svg viewBox="0 0 64 64" className={`flex-none [print-color-adjust:exact] ${className}`} aria-hidden>
      <clipPath id={recorte}><circle cx="32" cy="32" r="28" /></clipPath>
      <circle cx="32" cy="32" r="32" className="fill-cdmb-600" />
      <circle cx="32" cy="32" r="29.5" fill="#fff" />
      <g clipPath={`url(#${recorte})`}>
        <path d="M0 0h64v64H0z" fill="#d9effb" />
        <circle cx="46" cy="18" r="6" fill="#f6b73c" />
        <path d="M-2 48 22 14l24 34z" className="fill-cdmb-400" />
        <path d="m22 14 7 10-4-1.5-3 4-3-4-4 1.5z" fill="#fff" />
        <path d="m20 50 22-24 24 24z" className="fill-cdmb-600" />
        <path d="M0 45q8-6 16 0t16 0 16 0 16 0v19H0z" fill="#2f8fd0" />
        <path d="M4 53q7-5 14 0t14 0 14 0 14 0" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    </svg>
  );
}
