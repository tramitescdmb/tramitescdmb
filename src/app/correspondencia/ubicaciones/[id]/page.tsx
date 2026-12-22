import { redirect } from "next/navigation";

/** La pantalla de cada lugar vive ahora en el menú «Archivo físico»; esta dirección se conserva para los rótulos ya impresos. */
export default async function UbicacionRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/correspondencia/archivo-fisico/lugar/${id}`);
}
