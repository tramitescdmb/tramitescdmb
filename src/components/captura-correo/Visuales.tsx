import type { ReactNode } from "react";
import { ArrowRight, CheckCircle2, FolderCheck, FolderInput, Inbox, Mail, Send, Tag } from "lucide-react";

/** Los tres pasos de la radicación por correo, para que se entienda de un vistazo. */
export function FlujoCorreo() {
  const pasos: { n: number; icono: ReactNode; titulo: string; texto: string; tono: string }[] = [
    {
      n: 1,
      icono: <FolderInput className="h-6 w-6" aria-hidden />,
      titulo: "La persona deja el correo en la carpeta",
      texto: "En su correo mueve o arrastra el mensaje a la carpeta «Radicar recibidos» (o «Radicar enviados»). No instala nada ni entra al SGDEA.",
      tono: "bg-sky-50 text-sky-700 ring-sky-200",
    },
    {
      n: 2,
      icono: <Tag className="h-6 w-6" aria-hidden />,
      titulo: "El SGDEA lo radica solo",
      texto: "Cada 10 minutos lee únicamente esa carpeta, asigna el número de radicado y guarda el mensaje completo con sus adjuntos.",
      tono: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    },
    {
      n: 3,
      icono: <CheckCircle2 className="h-6 w-6" aria-hidden />,
      titulo: "El correo pasa a «Radicados»",
      texto: "El mensaje se mueve a la subcarpeta «Radicados» y la carpeta queda vacía. El resto del buzón nunca se lee ni se copia.",
      tono: "bg-amber-50 text-amber-700 ring-amber-200",
    },
  ];
  return (
    <ol className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-stretch">
      {pasos.flatMap((p, i) => [
        <li key={p.n} className="flex gap-3 rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ring-1 ${p.tono}`}>{p.icono}</span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">Paso {p.n}</p>
            <p className="text-sm font-semibold text-stone-900">{p.titulo}</p>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">{p.texto}</p>
          </div>
        </li>,
        i < pasos.length - 1 ? (
          <li key={`f${p.n}`} aria-hidden className="hidden items-center justify-center text-stone-300 md:flex">
            <ArrowRight className="h-6 w-6" />
          </li>
        ) : null,
      ])}
    </ol>
  );
}

function Carpeta({ icono, nombre, nota, resaltada, hija }: { icono: ReactNode; nombre: string; nota?: string; resaltada?: boolean; hija?: boolean }) {
  return (
    <li className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm ${hija ? "ml-7" : ""} ${resaltada ? "bg-vivo-50 font-semibold text-vivo-800 ring-1 ring-vivo-300" : "text-stone-600"}`}>
      <span className={resaltada ? "text-vivo-600" : "text-stone-400"}>{icono}</span>
      <span className="whitespace-nowrap">{nombre}</span>
      {nota && <span className="ml-auto hidden text-xs font-normal text-vivo-700 sm:inline">← {nota}</span>}
    </li>
  );
}

/** El buzón dibujado como se ve en el programa de correo, con las carpetas que el SGDEA vigila resaltadas. */
export function BuzonDibujado({ correo, recibidos, enviados, carpetaEntrada, carpetaSalida }: { correo: string; recibidos: boolean; enviados: boolean; carpetaEntrada: string; carpetaSalida: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-stone-200 bg-stone-50 shadow-sm" role="img" aria-label={`Buzón ${correo} con las carpetas de radicación`}>
      <div className="flex items-center gap-2 border-b border-stone-200 bg-white px-3 py-2">
        <span className="flex gap-1" aria-hidden>
          <span className="h-2.5 w-2.5 rounded-full bg-red-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
        </span>
        <Mail className="h-4 w-4 text-stone-400" aria-hidden />
        <span className="truncate text-xs font-medium text-stone-700">{correo}</span>
      </div>
      <ul className="space-y-0.5 p-2">
        <Carpeta icono={<Inbox className="h-4 w-4" />} nombre="Bandeja de entrada" />
        {recibidos && (
          <>
            <Carpeta icono={<FolderInput className="h-4 w-4" />} nombre={carpetaEntrada} nota="deje aquí lo que debe radicarse" resaltada />
            <Carpeta icono={<FolderCheck className="h-4 w-4" />} nombre="Radicados" nota="ya registrados" hija />
          </>
        )}
        <Carpeta icono={<Send className="h-4 w-4" />} nombre="Elementos enviados" />
        {enviados && (
          <>
            <Carpeta icono={<FolderInput className="h-4 w-4" />} nombre={carpetaSalida} nota="deje aquí los enviados a radicar" resaltada />
            <Carpeta icono={<FolderCheck className="h-4 w-4" />} nombre="Radicados" nota="ya registrados" hija />
          </>
        )}
      </ul>
    </div>
  );
}
