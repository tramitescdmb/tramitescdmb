import { Suspense, type ReactNode } from "react";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { HOJA } from "@/components/red-monitoreo/Marco";
import { PestanasSatelite } from "@/components/red-monitoreo/PestanasSatelite";

export default async function SateliteLayout({ children }: { children: ReactNode }) {
  if (!(await accesoRedMonitoreo()).puede) return null;
  return (
    <div className={HOJA}>
      <Suspense>
        <PestanasSatelite />
      </Suspense>
      {children}
    </div>
  );
}
