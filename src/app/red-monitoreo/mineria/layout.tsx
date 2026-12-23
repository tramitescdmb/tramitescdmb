import type { ReactNode } from "react";
import { PestanasMineria } from "@/components/red-monitoreo/PestanasMineria";

export default function MineriaLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-5">
      <PestanasMineria />
      {children}
    </div>
  );
}
