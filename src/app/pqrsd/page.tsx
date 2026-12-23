import Link from "next/link";
import type { Metadata } from "next";
import { ShieldCheck, MessageSquareText } from "lucide-react";
import { PqrsdPublicoForm } from "@/components/PqrsdPublicoForm";
import { CabeceraTablero } from "@/components/tablero";
import { accesoRadicarPqrsd, MENSAJE_PQRSD_CERRADO } from "@/lib/pqrsd-publico";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Radicar PQRSD — CDMB",
  description: "Radique peticiones, quejas, reclamos, sugerencias y denuncias ante la CDMB.",
};

export default async function PqrsdPublicoPage() {
  const { abierto, vistaPrevia } = await accesoRadicarPqrsd();
  if (!abierto && !vistaPrevia) {
    return (
      <CabeceraTablero
        icon={MessageSquareText}
        titulo="PQRSD"
        descripcion={
          <>
            {MENSAJE_PQRSD_CERRADO} Si ya tiene un radicado, puede{" "}
            <Link href="/pqrsd/consultar" className="text-cdmb-700 underline hover:no-underline">consultar su estado</Link>.
          </>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      {vistaPrevia && (
        <p className="rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-800" role="status">
          Vista previa: el formulario está apagado en Administración → Módulos. La ciudadanía no puede radicar aquí.
        </p>
      )}
      <CabeceraTablero
        icon={MessageSquareText}
        titulo="Peticiones, quejas, reclamos, sugerencias y denuncias"
        descripcion={
          <>
            Radique su solicitud ante la CDMB sin crear una cuenta. Al enviarla recibe un número de radicado con el que puede
            consultar el estado en{" "}
            <Link href="/pqrsd/consultar" className="text-cdmb-700 underline hover:no-underline">Consultar estado</Link>.
          </>
        }
      />

      <div className="rounded-2xl bg-white/80 p-4 text-xs leading-relaxed text-stone-500 ring-1 ring-stone-200/70">
        <p className="flex items-center gap-1.5 font-medium text-stone-600">
          <ShieldCheck className="h-3.5 w-3.5 flex-none text-cdmb-600" aria-hidden /> Su derecho
        </p>
        <p className="mt-1">
          El derecho de petición está garantizado por el <strong>artículo 23 de la Constitución Política</strong>{" "}
          y regulado por la <strong>Ley 1755 de 2015</strong>. Términos de respuesta: <strong>15 días hábiles</strong>{" "}
          como regla general, <strong>10</strong> para copia de documentos e información, <strong>30</strong>{" "}
          para consultas. Si la solicitud está incompleta, la CDMB puede pedirle que la complete (art. 17 del
          CPACA), lo que suspende el término hasta que responda.
        </p>
        <p className="mt-1.5">
          <strong>Puede radicar de forma anónima.</strong> Las quejas y denuncias anónimas se tramitan cuando
          aportan pruebas o datos concretos que permitan iniciar la actuación (art. 38 de la Ley 190 de 1995 y
          arts. 67 a 70 de la Ley 1474 de 2011 — Estatuto Anticorrupción). Sin datos de contacto la CDMB no
          puede notificarle el resultado de forma individual; guarde el código de seguimiento que recibirá al
          enviar.
        </p>
      </div>

      <PqrsdPublicoForm />
    </div>
  );
}
