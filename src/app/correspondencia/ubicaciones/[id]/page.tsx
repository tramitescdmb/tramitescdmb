import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { ArrowLeft, Archive, Box, Folder, MapPin } from "lucide-react";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederCorrespondencia } from "@/lib/permisos";
import { BotonImprimir } from "@/components/BotonImprimir";
import { CajaArchivo, StickerTrd } from "@/components/sgdea/CajaArchivo";
import { Panel, TituloSeccion } from "@/components/sgdea/ui";
import { ETIQUETA_UBICACION } from "@/lib/ubicaciones-archivo";
import { ETIQUETA_SOPORTE } from "@/lib/documentos-fisicos";
import { formatearFecha } from "@/lib/fecha";
import { codigoBarrasRadicado, qrVerificacion } from "@/lib/rotulo";

export const dynamic = "force-dynamic";

const LIMITE = 2000;

type Resumen = { expedientes: number; folios: number; series: Map<string, string> };

export default async function UbicacionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login");
  if (!puedeAccederCorrespondencia(await obtenerPermisosUsuario(session.userId))) redirect("/");

  const lugar = await db.ubicacionArchivo.findUnique({
    where: { id },
    include: { hijos: { orderBy: { nombre: "asc" }, select: { id: true, tipo: true, nombre: true, codigo: true, activa: true } } },
  });
  if (!lugar) notFound();
  const h = await headers();

  const ids = [id, ...lugar.hijos.map((x) => x.id)];
  const [expedientes, fisicos] = await Promise.all([
    db.expedienteDocumental.findMany({
      where: { ubicacionId: { in: ids } },
      orderBy: { numero: "asc" },
      take: LIMITE,
      select: {
        id: true, numero: true, asunto: true, estado: true, fechaApertura: true, fechaCierre: true, ubicacionId: true, ubicacionDetalle: true,
        serie: { select: { codigo: true, nombre: true } },
        subserie: { select: { codigo: true, nombre: true } },
        fisicos: { where: { retiradoEn: null }, select: { numeroFolios: true } },
      },
    }),
    db.documentoFisico.findMany({
      where: { ubicacionId: { in: ids }, retiradoEn: null },
      orderBy: [{ expedienteDocumentalId: "asc" }, { orden: "asc" }],
      take: LIMITE,
      select: {
        id: true, orden: true, titulo: true, soporte: true, numeroFolios: true, ubicacionId: true, ubicacionDetalle: true,
        expediente: { select: { id: true, numero: true, serie: { select: { codigo: true, nombre: true } } } },
      },
    }),
  ]);

  const propios = expedientes.filter((e) => e.ubicacionId === id);
  const fisicosPropios = fisicos.filter((f) => f.ubicacionId === id);
  const folios = (e: (typeof expedientes)[number]) => e.fisicos.reduce((a, f) => a + f.numeroFolios, 0);

  const resumir = (lugarId: string): Resumen => {
    const series = new Map<string, string>();
    let nExp = 0;
    let nFol = 0;
    for (const e of expedientes.filter((x) => x.ubicacionId === lugarId)) {
      nExp++;
      nFol += folios(e);
      if (e.serie) series.set(e.serie.codigo, e.serie.nombre);
    }
    for (const f of fisicos.filter((x) => x.ubicacionId === lugarId)) {
      nFol += f.numeroFolios;
      if (f.expediente.serie) series.set(f.expediente.serie.codigo, f.expediente.serie.nombre);
    }
    return { expedientes: nExp, folios: nFol, series };
  };

  const esCaja = lugar.tipo === "CAJA" || lugar.tipo === "CARPETA";
  const total = resumir(id);
  const fechas = propios.flatMap((e) => [e.fechaApertura, ...(e.fechaCierre ? [e.fechaCierre] : [])]).sort((a, b) => a.getTime() - b.getTime());
  const base = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? ""}`;
  const codigoCaja = lugar.codigo || `UA-${lugar.id.slice(-8).toUpperCase()}`;
  const barras = codigoBarrasRadicado(codigoCaja);
  const qr = qrVerificacion(base, codigoCaja);
  const padre = lugar.parentId ? await db.ubicacionArchivo.findUnique({ where: { id: lugar.parentId }, select: { id: true, ruta: true } }) : null;

  return (
    <div className="space-y-4">
      <style>{`@media print { @page { size: A5 landscape; margin: 8mm } body { background: #fff } }`}</style>
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href={padre ? `/correspondencia/ubicaciones/${padre.id}` : "/correspondencia/ubicaciones"} className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {padre ? padre.ruta : "Armario de archivo"}
        </Link>
        {esCaja && <BotonImprimir>Imprimir rótulo</BotonImprimir>}
      </div>

      <div className="print:hidden">
        <TituloSeccion icon={esCaja ? Box : Archive} descripcion={lugar.ruta}>
          {ETIQUETA_UBICACION[lugar.tipo]} {lugar.nombre}
        </TituloSeccion>
      </div>

      {esCaja ? (
        <>
          <CajaArchivo
            rotulo={
              <div>
                <div className="flex items-start justify-between gap-3 border-b border-stone-200 pb-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-stone-500">Archivo · Unidad de conservación</p>
                    <p className="text-2xl font-bold leading-tight text-stone-900">{ETIQUETA_UBICACION[lugar.tipo]} {lugar.nombre}</p>
                    <p className="font-mono text-xs text-stone-600">{codigoCaja}</p>
                    <p className="mt-1 flex items-start gap-1 text-xs text-stone-600"><MapPin className="mt-0.5 h-3 w-3 shrink-0" aria-hidden /> {lugar.ruta}</p>
                  </div>
                  <div className="h-[18mm] w-[18mm] flex-none [&_svg]:block [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {[...total.series.entries()].map(([codigo, nombre]) => (
                    <span key={codigo} className="inline-flex items-center gap-1 text-[11px] text-stone-700"><StickerTrd codigo={codigo} titulo={nombre} /> {nombre}</span>
                  ))}
                  {total.series.size === 0 && <span className="text-xs text-stone-500">Caja sin expedientes asignados.</span>}
                </div>
                {propios.length > 0 && (
                  <table className="mt-2 w-full text-[11px]">
                    <thead className="text-left text-[9px] uppercase tracking-wide text-stone-500">
                      <tr><th className="pr-2">Expediente</th><th className="pr-2">Serie / subserie</th><th className="pr-2">Fechas extremas</th><th className="text-right">Folios</th></tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 align-top">
                      {propios.map((e) => (
                        <tr key={e.id}>
                          <td className="pr-2 py-1"><Link href={`/correspondencia/expedientes/${e.id}`} className="font-mono font-semibold text-cdmb-700 hover:underline print:text-stone-900">{e.numero}</Link><br /><span className="text-stone-500">{e.asunto.slice(0, 70)}</span>{e.ubicacionDetalle ? <span className="text-stone-400"> · {e.ubicacionDetalle}</span> : null}</td>
                          <td className="pr-2 py-1">{e.serie && <StickerTrd codigo={e.serie.codigo} titulo={e.serie.nombre} />} {e.subserie && <StickerTrd codigo={e.subserie.codigo} titulo={e.subserie.nombre} />}</td>
                          <td className="pr-2 py-1 text-stone-600">{formatearFecha(e.fechaApertura)}{e.fechaCierre ? ` – ${formatearFecha(e.fechaCierre)}` : " – en trámite"}</td>
                          <td className="py-1 text-right tabular-nums">{folios(e) || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {fisicosPropios.length > 0 && (
                  <ul className="mt-2 space-y-0.5 border-t border-stone-100 pt-1 text-[11px] text-stone-700">
                    {fisicosPropios.map((f) => (
                      <li key={f.id}>F{f.orden} · {f.titulo} <span className="text-stone-500">({ETIQUETA_SOPORTE[f.soporte]}, {f.numeroFolios} folio(s) · exp. {f.expediente.numero})</span></li>
                    ))}
                  </ul>
                )}
                <div className="mt-2 flex items-end justify-between gap-3 border-t border-stone-200 pt-2 text-[11px] text-stone-600">
                  <p>
                    <strong className="text-stone-900">{total.expedientes}</strong> expediente(s) · <strong className="text-stone-900">{total.folios}</strong> folio(s)
                    {fechas.length > 0 && <> · {formatearFecha(fechas[0]!)} a {formatearFecha(fechas[fechas.length - 1]!)}</>}
                  </p>
                  <div className="h-[9mm] w-40 flex-none [&_svg]:block [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: barras }} />
                </div>
              </div>
            }
          />
          <p className="text-xs text-stone-500 print:hidden">
            El rótulo se arma solo con lo que hay en la caja: cada expediente ubicado aquí aporta su serie y subserie de la TRD, sus fechas extremas y los folios de sus documentos físicos. Imprímalo y adhiéralo a la caja.
          </p>
        </>
      ) : (
        <>
          {lugar.hijos.length === 0 ? (
            <Panel><p className="text-sm text-stone-500">Este lugar está vacío. Agregue lo que contiene desde Administración → Armario de archivo.</p></Panel>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {lugar.hijos.map((hijo) => {
                const r = resumir(hijo.id);
                const esUnidad = hijo.tipo === "CAJA" || hijo.tipo === "CARPETA";
                return (
                  <Link key={hijo.id} href={`/correspondencia/ubicaciones/${hijo.id}`} className={`block ${hijo.activa ? "" : "opacity-60"}`}>
                    {esUnidad ? (
                      <CajaArchivo
                        pequena
                        rotulo={
                          <div>
                            <p className="flex items-center gap-1 text-sm font-bold text-stone-900"><Box className="h-3.5 w-3.5" aria-hidden /> {ETIQUETA_UBICACION[hijo.tipo]} {hijo.nombre}</p>
                            {hijo.codigo && <p className="font-mono text-[10px] text-stone-500">{hijo.codigo}</p>}
                            <div className="mt-1.5 flex flex-wrap gap-1">{[...r.series.keys()].map((c) => <StickerTrd key={c} codigo={c} titulo={r.series.get(c)} />)}</div>
                            <p className="mt-1.5 text-[11px] text-stone-600">{r.expedientes} exp. · {r.folios} folios</p>
                          </div>
                        }
                      />
                    ) : (
                      <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-soft hover:bg-stone-50">
                        <p className="flex items-center gap-2 text-sm font-semibold text-stone-900"><Folder className="h-4 w-4 text-cdmb-600" aria-hidden /> {ETIQUETA_UBICACION[hijo.tipo]} {hijo.nombre}</p>
                        {hijo.codigo && <p className="font-mono text-[11px] text-stone-500">{hijo.codigo}</p>}
                        <p className="mt-1 text-xs text-stone-500">Abrir para ver su contenido</p>
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
          {(propios.length > 0) && (
            <Panel>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Expedientes ubicados directamente aquí</p>
              <ul className="space-y-1 text-sm">{propios.map((e) => (<li key={e.id}><Link href={`/correspondencia/expedientes/${e.id}`} className="font-mono text-cdmb-700 hover:underline">{e.numero}</Link> <span className="text-stone-500">{e.asunto.slice(0, 80)}</span></li>))}</ul>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
