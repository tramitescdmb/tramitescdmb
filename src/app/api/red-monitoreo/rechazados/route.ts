import { NextResponse } from "next/server";
import Papa from "papaparse";
import { esRed, parametroDe, REDES } from "@/lib/red-monitoreo";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { detalleRechazos } from "@/lib/red-monitoreo-rechazos";

export const runtime = "nodejs";

const CAMPOS = ["red", "codigo_estacion", "estacion", "parametro", "fecha", "valor", "motivo"];
const seguro = (t: string) => (/^[=+\-@\t\r]/.test(t) && !/^-?\d+([.,]\d+)?$/.test(t) ? `'${t}` : t);

export async function GET() {
  const { sincroniza } = await accesoRedMonitoreo();
  if (!sincroniza) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const data = (await detalleRechazos()).map((f) => {
    const [red, ...codigo] = f.estacionId.split(":");
    return [
      esRed(red) ? REDES[red].nombre : red,
      codigo.join(":"),
      f.estacion,
      parametroDe(red, f.parametro)?.nombre ?? f.parametro,
      f.fecha,
      f.valor.replace(".", ","),
      f.motivo,
    ].map(seguro);
  });
  return new NextResponse("\uFEFF" + Papa.unparse({ fields: CAMPOS, data }, { delimiter: ";" }), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="red-monitoreo-rechazados.csv"' },
  });
}
