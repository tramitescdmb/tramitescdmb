import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BandaTablero, Chip } from "@/components/tablero";
import { db } from "@/lib/db";
import { formatearFecha as fecha, formatearFechaHora as fechaHora } from "@/lib/fecha";
import { RANGOS_ACTIVIDAD, antiguedad, categoriaEstudio, rangoActividad } from "@/lib/sinca-estudio";

export const dynamic = "force-dynamic";

function Campo({ k, v, ancho = false }: { k: string; v: string | null | undefined; ancho?: boolean }) {
  return (
    <div className={`min-w-0 ${ancho ? "col-span-2 sm:col-span-3" : ""}`}>
      <dt className="text-[11px] leading-tight text-stone-400">{k}</dt>
      <dd className="whitespace-normal break-words text-sm font-medium text-stone-800">{v || "—"}</dd>
    </div>
  );
}

export default async function SolicitudEnEstudioPage({ params }: { params: Promise<{ nro: string }> }) {
  const { nro } = await params;
  const nroSolicitud = Number(nro);
  if (!Number.isInteger(nroSolicitud) || nroSolicitud <= 0) notFound();
  const [s, visita] = await Promise.all([
    db.sincaSolicitudEstudio.findUnique({ where: { nroSolicitud } }),
    db.sincaVisita.findFirst({ where: { nroSolicitud, esUltima: true }, select: { fechaVisita: true, lat: true, lon: true } }),
  ]);
  if (!s) notFound();
  const hoy = new Date();
  const rango = rangoActividad(s.ultimoMovimiento, hoy);
  const enGestion = categoriaEstudio(s.ultimoMovimiento, hoy) === "gestion";

  return (
    <div className="space-y-4">
      <Link href="/tramites-ambientales/en-estudio" className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Volver al listado
      </Link>

      <BandaTablero>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold text-stone-900">Solicitud {s.nroSolicitud}</h2>
          <div className="flex flex-wrap gap-1.5">
            <Chip tono="ambar">En estudio (SINCA 1.0)</Chip>
            <Chip tono={enGestion ? "verde" : "neutro"}>{RANGOS_ACTIVIDAD[rango].etiqueta}</Chip>
          </div>
        </div>
        <p className="mt-1.5 text-sm text-stone-700">{s.proyecto || "Sin descripción del proyecto."}</p>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <Campo k="Tipo de trámite" v={s.tipoSolicitud} />
          <Campo k="Modalidad" v={s.indTipoSolicitud} />
          <Campo k="Expediente" v={s.expediente} />
          <Campo k="Fecha de recibido" v={fecha(s.fechaRecibido)} />
          <Campo k="Origen" v={s.origen} />
          <Campo k="N.º de origen (radicado)" v={s.nroOrigen} />
          <Campo k="Última etapa" v={s.ultimaEtapa ?? "Sin etapa"} ancho />
          <Campo k="En la etapa desde" v={fecha(s.fechaUltimaEtapa)} />
          <Campo k="Tiempo sin movimiento" v={antiguedad(s.ultimoMovimiento, hoy)} />
          <Campo k="Tipo de proyecto" v={s.tipoProyecto} />
          <Campo k="Departamento" v={s.departamento} />
          <Campo k="Municipio" v={s.municipio} />
          <Campo k="Corregimiento / vereda" v={s.vereda} />
          <Campo k="Barrio / sector" v={s.barrio} />
          <Campo k="Representante legal" v={s.representanteLegal} />
          <Campo k="Identificación del representante" v={s.idRepresentante} />
          <Campo k="Interesados" v={String(s.cantidadInteresados)} />
          <Campo k="Coordenadas de la solicitud" v={s.lat != null && s.lon != null ? `${s.lat.toFixed(6)}, ${s.lon.toFixed(6)}` : null} />
          <Campo
            k="Última visita"
            v={visita ? `${fecha(visita.fechaVisita)}${visita.lat != null && visita.lon != null ? ` · ${visita.lat.toFixed(6)}, ${visita.lon.toFixed(6)}` : ""}` : null}
          />
        </dl>
      </BandaTablero>

      <p className="text-xs text-graphite-500">
        Solo consulta: metadatos cargados de SINCA 1.0 el {fechaHora(s.cargadoEn)}. Esta solicitud se sigue tramitando en SINCA hasta que se importe al SIC.
      </p>
    </div>
  );
}
