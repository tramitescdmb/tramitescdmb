import { NextRequest, NextResponse } from "next/server";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { decimal, respuestaCsv, seguro } from "@/lib/red-monitoreo-csv";
import * as s from "@/lib/red-monitoreo-satelite";
import { elegirMes, elegirMunicipio, SECTORES } from "@/lib/red-monitoreo-satelite-calculos";

export const runtime = "nodejs";

const redondo = (v: number | undefined, d = 1) => decimal(v === undefined || !Number.isFinite(v) ? null : Number(v.toFixed(d)));
const CAMPOS = ["mes", "fuente", "lugar", "municipio", "dato", "unidad", "valor", "normal", "dias_con_registro"];

/** El mes consultado de cada pestaña de «Datos satelitales», en CSV. Con municipio salen sus filas; las regionales dicen «Jurisdicción». */
export async function GET(req: NextRequest) {
  const { descarga } = await accesoRedMonitoreo();
  if (!descarga) return NextResponse.json({ error: "La consulta todavía no está disponible." }, { status: 404 });
  const dato = req.nextUrl.searchParams.get("dato");
  if (dato !== "lluvia" && dato !== "temperatura" && dato !== "viento" && dato !== "polvo") return NextResponse.json({ error: "Dato desconocido." }, { status: 400 });
  const ultimos = await s.ultimosMeses();
  const mes = elegirMes(req.nextUrl.searchParams.get("mes") ?? undefined, dato === "polvo" ? s.PRIMER_MES_POLVO : s.PRIMER_MES, ultimos[dato]);
  const m = Number(mes.slice(5)) - 1;
  // Polvo y aerosoles no se separan por municipio.
  const municipio = dato === "polvo" ? undefined : elegirMunicipio(req.nextUrl.searchParams.get("municipio") ?? undefined, s.MUNICIPIOS);
  const delMunicipio = <T extends { municipio?: string }>(filas: T[] | null) => (filas ?? []).filter((x) => !municipio || x.municipio === municipio);
  const fila = (fuente: string, lugar: string, municipio: string, que: string, unidad: string, valor: string, normal = "", dias: number | string = "") => [mes, fuente, seguro(lugar), municipio, que, unidad, valor, normal, dias];
  const filas: (string | number)[][] = [];

  if (dato === "lluvia") {
    const [satelite, medida] = await Promise.all([s.lluviaSatelite(mes), s.lluviaMedida(mes)]);
    const FUENTE = "NASA IMERG ajustado con normales del IDEAM";
    if (satelite) {
      if (!municipio) filas.push(fila(FUENTE, "Jurisdicción", "", "lluvia", "mm", redondo(satelite.total.mm), redondo(satelite.total.normal)));
      for (const x of delMunicipio(satelite.municipios)) filas.push(fila(FUENTE, x.municipio, x.municipio, "lluvia", "mm", redondo(x.mm), redondo(x.normal)));
    }
    for (const e of delMunicipio(medida)) filas.push(fila(`Estación (${e.entidad}), datos del IDEAM`, e.nombre, e.municipio ?? "", "lluvia", "mm", redondo(e.mm), redondo(e.lluviaNormal?.[m]), e.dias));
  } else if (dato === "temperatura") {
    const [satelite, medida, estimada] = await Promise.all([s.temperaturaSatelite(mes), s.temperaturaMedida(mes), s.temperaturaPorMunicipio(mes)]);
    if (satelite) {
      if (!municipio) filas.push(fila("NASA MERRA-2", "Jurisdicción", "", "diferencia frente a lo normal 1991-2020", "°C", redondo(satelite.anomalia, 2)));
      for (const x of s.MUNICIPIOS.filter((m) => !municipio || m === municipio)) filas.push(fila("NASA MERRA-2", "Zona de la cabecera", x, "diferencia frente a lo normal 1991-2020", "°C", redondo(satelite.municipios[x], 2)));
    }
    for (const x of delMunicipio(estimada?.municipios ?? null)) {
      const fuente = "Estimado por altura con estaciones del IDEAM";
      filas.push(fila(fuente, `Cabecera (${x.altura} m)`, x.municipio, "temperatura media estimada", "°C", redondo(x.cabecera)));
      filas.push(fila(fuente, "Partes altas del municipio", x.municipio, "temperatura media estimada", "°C", redondo(x.fria)));
      filas.push(fila(fuente, "Partes bajas del municipio", x.municipio, "temperatura media estimada", "°C", redondo(x.calida)));
    }
    for (const e of delMunicipio(medida)) {
      const fuente = `Estación (${e.entidad}), datos del IDEAM`;
      filas.push(fila(fuente, e.nombre, e.municipio ?? "", "temperatura media", "°C", redondo(e.media), redondo(e.temperaturaNormal?.[m]), e.dias));
      filas.push(fila(fuente, e.nombre, e.municipio ?? "", "temperatura mínima", "°C", redondo(e.minima), "", e.dias));
      filas.push(fila(fuente, e.nombre, e.municipio ?? "", "temperatura máxima", "°C", redondo(e.maxima), "", e.dias));
    }
  } else if (dato === "viento") {
    const [medido, regional] = await Promise.all([s.vientoMedido(mes), s.vientoSatelite(mes)]);
    const viento = (fuente: string, lugar: string, municipio: string, x: { sectores: number[]; media: number; maxima: number }, dias: number | string) => {
      const total = x.sectores.reduce((t, v) => t + v, 0);
      filas.push(fila(fuente, lugar, municipio, "velocidad media", "m/s", redondo(x.media), "", dias));
      filas.push(fila(fuente, lugar, municipio, "velocidad máxima", "m/s", redondo(x.maxima), "", dias));
      SECTORES.forEach((sector, i) => filas.push(fila(fuente, lugar, municipio, `viento del ${sector}`, "%", redondo((100 * x.sectores[i]) / total), "", dias)));
    };
    for (const e of delMunicipio(medido)) viento(`Estación (${e.entidad}), datos del IDEAM`, e.nombre, e.municipio ?? "", e, e.dias);
    if (regional) viento("NASA MERRA-2 (viento regional)", "Jurisdicción", "", regional, "");
  } else {
    const [polvo, aerosoles] = await Promise.all([s.polvoModelo(mes), s.aerosolesSatelite(mes > ultimos.aerosoles ? ultimos.aerosoles : mes)]);
    for (const d of polvo?.dias ?? []) filas.push(fila("Copernicus CAMS (modelo)", "Jurisdicción", "", `polvo mineral el ${d.fecha}`, "µg/m³", redondo(d.valor)));
    if (aerosoles) filas.push(fila("NASA CERES", "Jurisdicción", "", `espesor óptico de aerosoles de ${aerosoles.mes}`, "", redondo(aerosoles.valor, 3), redondo(aerosoles.normal, 3)));
  }

  if (!filas.length) return NextResponse.json({ error: "Las fuentes no respondieron. Vuelva a intentarlo." }, { status: 503 });
  const lugar = municipio ? `-${municipio.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll(" ", "-")}` : "";
  return respuestaCsv(`${dato}-${mes}${lugar}`, CAMPOS, filas);
}
