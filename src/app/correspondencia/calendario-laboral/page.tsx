import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** El calendario laboral es de toda la plataforma: se configura en Administración. */
export default function CalendarioLaboralRedirect() {
  redirect("/admin/calendario-laboral");
}
