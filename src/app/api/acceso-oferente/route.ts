import { NextRequest, NextResponse } from "next/server";
import { definirContrasenaOferente, RUTA_ACCESO_OFERENTE } from "@/lib/gecon-oferente-acceso";

/** Público: el oferente invitado define su contraseña con el enlace de un solo uso. */
export async function POST(req: NextRequest) {
  const form = await req.formData();
  const token = String(form.get("token") ?? "").slice(0, 200);
  const r = await definirContrasenaOferente(token, String(form.get("password") ?? ""), String(form.get("confirmacion") ?? ""));
  if (!r.ok) {
    const url = new URL(`${RUTA_ACCESO_OFERENTE}/${encodeURIComponent(token)}`, req.url);
    url.searchParams.set("error", r.mensaje);
    return NextResponse.redirect(url, { status: 303 });
  }
  const url = new URL("/login", req.url);
  url.searchParams.set("aviso", "Listo: ya puede entrar con su correo y la contraseña que definió.");
  url.searchParams.set("next", "/contratacion/mis-documentos");
  return NextResponse.redirect(url, { status: 303 });
}
