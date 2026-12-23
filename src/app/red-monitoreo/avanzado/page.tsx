import { redirect } from "next/navigation";
import { METODOS } from "@/lib/red-monitoreo-metodos";

export default function AvanzadoPage() {
  redirect(METODOS[0].ruta);
}
