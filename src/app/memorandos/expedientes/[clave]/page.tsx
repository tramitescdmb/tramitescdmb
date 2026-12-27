import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Archive, Download, Paperclip } from "lucide-react";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { contextoMemorandos, numerosDeMemorandos } from "@/lib/memorandos";
import {
  cabeceraExpedienteMemorandos,
  leerClaveExpedienteMemorandos,
  whereArchivoMemorandos,
  whereDeExpediente,
  MAX_MEMORANDOS_ZIP,
} from "@/lib/memorandos-expedientes";
import { GRUPOS_MASIVOS_MEMORANDO, leerDatosMemorando } from "@/lib/memorandos-formato";
import { ETIQUETA_DISPOSICION } from "@/lib/trd-presentacion";
import { formatearFecha } from "@/lib/fecha";
import { CabeceraTablero } from "@/components/tablero";
import { EstadoComunicacionBadge } from "@/components/EstadoBadge";

const ETIQUETA_ESTADO: Record<string, string> = {
  RADICADA: "Entregado",
  EN_REPARTO: "En reparto",
  ASIGNADA: "Asignado",
  EN_TRAMITE: "En trámite",
  INFORMACION_ADICIONAL_REQUERIDA: "Info. requerida",
  RESPONDIDA: "Respondido",
  ARCHIVADA: "Archivado",
  ANULADA: "Anulado",
};

export default async function ExpedienteMemorandosPage({ params }: { params: Promise<{ clave: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const ctx = await contextoMemorandos(session.userId, await obtenerPermisosUsuario(session.userId));
  if (!ctx.acceso) redirect("/");
  const { clave: claveTexto } = await params;
  const clave = leerClaveExpedienteMemorandos(claveTexto);
  if (!clave) notFound();

  const [cabecera, memorandos] = await Promise.all([
    cabeceraExpedienteMemorandos(clave),
    db.comunicacion.findMany({
      where: { AND: [whereArchivoMemorandos(ctx), whereDeExpediente(clave)] },
      orderBy: [{ fechaRadicacion: "asc" }, { id: "asc" }],
      select: {
        id: true,
        radicado: true,
        asunto: true,
        estado: true,
        anio: true,
        fechaRadicacion: true,
        dependenciaOrigenId: true,
        datosMemorando: true,
        dependenciaDestino: { select: { nombre: true } },
        radicadoPor: { select: { nombre: true } },
        _count: { select: { documentos: true, firmas: true } },
      },
    }),
  ]);
  if (memorandos.length === 0) notFound();
  const numeros = await numerosDeMemorandos(memorandos);
  const anexos = memorandos.reduce((s, m) => s + m._count.documentos, 0);
  const sub = cabecera.subserie;

  return (
    <section className="space-y-4">
      <Link href="/memorandos/expedientes" className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Volver a los expedientes
      </Link>

      <CabeceraTablero
        icon={Archive}
        titulo={`Expediente ${cabecera.codigo}`}
        contador={memorandos.length}
        descripcion={[cabecera.dependencia?.nombre ?? "Sin oficina", sub ? `${sub.serie.codigo}.${sub.codigo} ${sub.nombre}` : "Sin clasificación TRD", `Año ${cabecera.anio}`].join(" · ")}
        acciones={
          <a
            href={`/api/memorandos/expedientes/${encodeURIComponent(claveTexto)}/zip`}
            className="inline-flex items-center gap-1.5 rounded bg-acento-200 px-3 py-2 text-sm font-semibold text-acento-950 hover:bg-acento-300"
            title="Cada memorando en PDF con sus anexos, y un índice (CSV) con firmas y huellas"
          >
            <Download className="h-4 w-4" aria-hidden />
            Descargar expediente
          </a>
        }
      />

      <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm shadow-soft sm:grid-cols-4">
        <div>
          <dt className="text-xs text-stone-500">Fechas extremas</dt>
          <dd className="text-stone-800">
            {formatearFecha(memorandos[0]!.fechaRadicacion)} — {formatearFecha(memorandos.at(-1)!.fechaRadicacion)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Memorandos / anexos</dt>
          <dd className="text-stone-800">
            {memorandos.length} / {anexos}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Retención (gestión + central)</dt>
          <dd className="text-stone-800">{sub ? `${sub.retencionGestionAnios} + ${sub.retencionCentralAnios} años` : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Disposición final</dt>
          <dd className="text-stone-800">{sub?.disposicionesFinal.length ? sub.disposicionesFinal.map((d) => ETIQUETA_DISPOSICION[d] ?? d).join(", ") : "—"}</dd>
        </div>
      </dl>
      {memorandos.length > MAX_MEMORANDOS_ZIP && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Es un expediente grande: se descarga por partes de {MAX_MEMORANDOS_ZIP} memorandos.
          {Array.from({ length: Math.ceil(memorandos.length / MAX_MEMORANDOS_ZIP) }, (_, i) => (
            <a key={i} href={`/api/memorandos/expedientes/${encodeURIComponent(claveTexto)}/zip?parte=${i + 1}`} className="rounded border border-amber-300 bg-white px-2 py-0.5 font-medium hover:bg-amber-100">
              Parte {i + 1} ({i * MAX_MEMORANDOS_ZIP + 1}–{Math.min(memorandos.length, (i + 1) * MAX_MEMORANDOS_ZIP)})
            </a>
          ))}
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-soft">
        <table className="tabla-listado w-full text-sm">
          <thead className="bg-stone-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-stone-400">
            <tr>
              <th className="px-4 py-2">N.º</th>
              <th className="px-4 py-2">Memorando</th>
              <th className="px-4 py-2">Asunto</th>
              <th className="px-4 py-2">Para</th>
              <th className="px-4 py-2">Fecha</th>
              <th className="px-4 py-2">Estado</th>
              <th className="px-4 py-2 text-right">Anexos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {memorandos.map((m, i) => {
              const masivo = leerDatosMemorando(m.datosMemorando)?.masivo ?? null;
              return (
                <tr key={m.id} className="align-top">
                  <td className="px-4 py-2 tabular-nums text-stone-400">{i + 1}</td>
                  <td className="whitespace-nowrap px-4 py-2">
                    <Link href={`/memorandos/${m.id}`} className="font-medium text-cdmb-700 hover:underline">
                      {numeros.get(m.id) ?? m.radicado}
                    </Link>
                    <div className="text-xs text-stone-400">{m.radicado}</div>
                  </td>
                  <td className="max-w-md px-4 py-2 text-stone-700">
                    <span className="line-clamp-2" title={m.asunto}>{m.asunto}</span>
                    {m.radicadoPor && <div className="text-xs text-stone-400">Firmó {m.radicadoPor.nombre}</div>}
                  </td>
                  <td className="px-4 py-2 text-xs text-stone-600">
                    {masivo ? GRUPOS_MASIVOS_MEMORANDO[masivo.grupo].etiqueta : (m.dependenciaDestino?.nombre ?? "—")}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-stone-600">{formatearFecha(m.fechaRadicacion)}</td>
                  <td className="px-4 py-2">
                    <EstadoComunicacionBadge estado={m.estado} etiqueta={ETIQUETA_ESTADO[m.estado] ?? m.estado} />
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums text-stone-600">
                    {m._count.documentos > 0 ? (
                      <span className="inline-flex items-center gap-1">
                        <Paperclip className="h-3 w-3" aria-hidden />
                        {m._count.documentos}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
