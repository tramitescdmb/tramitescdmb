import type { ReactNode } from "react";
import { Droplet } from "lucide-react";
import { MigaTasa, TasaTabs } from "@/components/tasa-retributiva/TasaTabs";
import { SinAccesoTasa } from "@/components/tasa-retributiva/partes";
import { NOMBRE_INSTRUMENTOS } from "@/lib/instrumentos";
import { accesoTasa } from "@/lib/tasa-retributiva-acceso";

export default async function TasaRetributivaLayout({ children }: { children: ReactNode }) {
  const { ver, cargar } = await accesoTasa();
  if (!ver) return <SinAccesoTasa />;
  return (
    <div className="space-y-4">
      <div className="encabezado-modulo">
        <div className="flex flex-wrap items-center gap-2">
          <Droplet className="h-6 w-6 flex-none text-cdmb-600" aria-hidden />
          <h1 className="text-xl font-semibold text-stone-900">{NOMBRE_INSTRUMENTOS}</h1>
        </div>
      </div>
      <div className="encabezado-modulo">
        <TasaTabs carga={cargar} />
      </div>
      <div className="encabezado-modulo">
        <MigaTasa />
      </div>
      {children}
    </div>
  );
}
