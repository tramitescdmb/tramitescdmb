import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { METODOS } from "@/lib/red-monitoreo-metodos";
import { HOJA } from "@/components/red-monitoreo/Marco";
import { PestanasAvanzado } from "@/components/red-monitoreo/PestanasAvanzado";

export default async function AvanzadoLayout({ children }: { children: ReactNode }) {
  const { puede, mineria } = await accesoRedMonitoreo();
  if (!puede) return null;
  if (!mineria) redirect("/red-monitoreo");
  return (
    <div className={HOJA}>
      <PestanasAvanzado vistas={[...METODOS.map(({ ruta, nombre }) => ({ ruta, nombre })), { ruta: "/red-monitoreo/avanzado/metodos", nombre: "Fuentes y métodos" }]} />
      {children}
    </div>
  );
}
