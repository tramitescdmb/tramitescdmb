import { permanentRedirect } from "next/navigation";

/** La información de «¿Qué son los Negocios Verdes?» pasó al inicio; los enlaces viejos llevan a esa sección. */
export default function NosotrosNV() {
  permanentRedirect("/negocios-verdes#que-son");
}
