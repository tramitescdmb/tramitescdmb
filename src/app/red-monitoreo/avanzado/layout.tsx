import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { HOJA } from "@/components/red-monitoreo/Marco";
import { PestanasMineria } from "@/components/red-monitoreo/PestanasMineria";

export default async function AvanzadoLayout({ children }: { children: ReactNode }) {
  const { puede, mineria } = await accesoRedMonitoreo();
  if (!puede) return null;
  if (!mineria) redirect("/red-monitoreo");
  return (
    <div className={HOJA}>
      <PestanasMineria />
      {children}
    </div>
  );
}
