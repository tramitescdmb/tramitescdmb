import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { ArrowLeft, Archive, Box, CheckCircle2, Printer, Settings2, ScanLine, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeAdministrarArchivo, puedeGestionarArchivo } from "@/lib/permisos";
import { BotonImprimir } from "@/components/BotonImprimir";
import { Panel, TituloSeccion } from "@/components/sgdea/ui";
import { StickerTrd } from "@/components/sgdea/CajaArchivo";
import { AgregarLugares, ArmarArmario, API, ArmarioVisual, BASE, CajaAbierta, EstanteVisual, TarjetaLugar, enlaceLugar } from "@/components/archivo-fisico/Visuales";
import { AsignarExpedientes } from "@/components/archivo-fisico/AsignarExpedientes";
import { Distribuidor } from "@/components/archivo-fisico/Distribuidor";
import { RotuloCaja, codigoDeCaja } from "@/components/archivo-fisico/RotuloCaja";
import { cargarArmario, cargarDisponibles, foliosDe, zonasDe } from "@/lib/archivo-fisico-datos";
import { ETIQUETA_UBICACION, tiposPermitidos } from "@/lib/ubicaciones-archivo";
import { formatearFecha } from "@/lib/fecha";
import { codigoBarrasRadicado, qrDireccion } from "@/lib/rotulo";

export const dynamic = "force-dynamic";

export default async function LugarPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");
  const puedeGestionar = puedeGestionarArchivo(permisos);
  const puedeConfigurar = puedeAdministrarArchivo(permisos);

  const datos = await cargarArmario(id);
  if (!datos) notFound();
  const { raiz: nodo, nodos } = datos;
  const lugar = nodo.lugar;
  if (lugar.bajaEn) {
    return (
      <div className="space-y-4">
        <Link href={BASE} className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800"><ArrowLeft className="h-4 w-4" aria-hidden /> Archivo físico</Link>
        <Panel><p className="text-sm text-stone-700"><strong>{lugar.ruta}</strong> se dio de baja el {formatearFecha(lugar.bajaEn)}: su contenido ya está digitalizado y la unidad física dejó de existir en el archivo.</p></Panel>
      </div>
    );
  }

  // Camino hasta la raíz, para volver a cada nivel.
  const camino: { id: string; etiqueta: string }[] = [];
  let actual = lugar.parentId;
  for (let i = 0; actual && i < 8; i++) {
    const p = await db.ubicacionArchivo.findUnique({ where: { id: actual }, select: { id: true, tipo: true, nombre: true, parentId: true } });
    if (!p) break;
    camino.unshift({ id: p.id, etiqueta: `${ETIQUETA_UBICACION[p.tipo]} ${p.nombre}` });
    actual = p.parentId;
  }
  const padre = camino[camino.length - 1] ?? null;
  const volver = enlaceLugar(id);

  const esUnidad = lugar.tipo === "CAJA" || lugar.tipo === "CARPETA";
  const distribuye = puedeGestionar && (lugar.tipo === "ARMARIO" || lugar.tipo === "ESTANTE");
  const disponibles = distribuye ? await cargarDisponibles(lugar.ruta) : null;
  const zonas = distribuye ? zonasDe(nodo, nodos) : [];
  const hayArmarios = (await db.ubicacionArchivo.count({ where: { tipo: "ARMARIO", activa: true, bajaEn: null } })) > 0;
  const tiposForm = tiposPermitidos(lugar.tipo).filter((t) => {
    if (t === "CARPETA" && lugar.tipo !== "CAJA") return false;
    if ((lugar.tipo === "SEDE" || lugar.tipo === "DEPOSITO") && hayArmarios) return t === "DEPOSITO" || t === "ARMARIO";
    return true;
  });
  const h = await headers();
  const base = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? ""}`;
  const hayCajas = [...nodos.values()].some((n) => n.lugar.tipo === "CAJA" && n.lugar.id !== id);
  const conCopia = nodo.expedientes.filter((e) => e._count.documentos > 0).length;
  const vacia = nodo.expedientes.length === 0 && nodo.fisicos.length === 0 && nodo.hijos.length === 0;

  return (
    <div className="space-y-4">
      <style>{`@media print { @page { size: A5 landscape; margin: 8mm } body { background: #fff } }`}</style>
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href={padre ? enlaceLugar(padre.id) : BASE} className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {padre ? padre.etiqueta : "Archivo físico"}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {hayCajas && !esUnidad && (
            <Link href={`${enlaceLugar(id)}/rotulos`} className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"><Printer className="h-3.5 w-3.5" aria-hidden /> Rótulos de todas las cajas</Link>
          )}
          {esUnidad && <BotonImprimir>Imprimir rótulo</BotonImprimir>}
          {puedeConfigurar && <Link href="/correspondencia/ubicaciones" className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-3 py-2 text-sm text-stone-600 hover:bg-stone-50"><Settings2 className="h-3.5 w-3.5" aria-hidden /> Estructura</Link>}
        </div>
      </div>

      <div className="print:hidden">
        <TituloSeccion icon={esUnidad ? Box : Archive} descripcion={lugar.ruta}>{ETIQUETA_UBICACION[lugar.tipo]} {lugar.nombre}</TituloSeccion>
        {sp.ok && <div className="mt-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
        {sp.error && <div className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}
      </div>

      {/* Dibujo del lugar */}
      <div className="print:hidden">
        {esUnidad && (
          <CajaAbierta
            nombre={`${ETIQUETA_UBICACION[lugar.tipo]} ${lugar.nombre}`}
            tipo="Archivo · Unidad de conservación"
            codigo={codigoDeCaja(lugar)}
            ruta={lugar.ruta}
            resumen={nodo.total}
            carpetas={nodo.expedientes.map((e) => ({ id: e.id, numero: e.numero, asunto: e.asunto, folios: foliosDe(e), serie: e.serie, digital: e._count.documentos > 0, origenFisico: e.origenFisico }))}
          />
        )}
        {distribuye && disponibles && (
          <Distribuidor
            tituloArmario={`${ETIQUETA_UBICACION[lugar.tipo]} ${lugar.nombre}`}
            armarioId={id}
            zonas={zonas}
            cajasLibres={disponibles.cajas}
            expedientesLibres={disponibles.expedientes}
            nuevaCajaDe={zonas.map((z) => ({ id: z.id, titulo: z.titulo }))}
          />
        )}
        {!distribuye && lugar.tipo === "ARMARIO" && <ArmarioVisual nodo={nodo} nodos={nodos} puedeGestionar={puedeGestionar} volver={volver} />}
        {!distribuye && lugar.tipo === "ESTANTE" && (
          <div className="rounded-xl border-[10px] border-amber-900 bg-amber-100 shadow-soft"><EstanteVisual nodo={nodo} nodos={nodos} puedeGestionar={puedeGestionar} volver={volver} /></div>
        )}
        {(lugar.tipo === "SEDE" || lugar.tipo === "DEPOSITO") && (
          nodo.hijos.length === 0 ? (
            <Panel><p className="text-sm text-stone-500">Este lugar todavía está vacío. Agregue sus armarios, estantes o cajas con el formulario de abajo.</p></Panel>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{nodo.hijos.map((hijo) => (<TarjetaLugar key={hijo.id} nodo={nodos.get(hijo.id)!} />))}</div>
          )
        )}
      </div>

      {esUnidad && nodo.hijos.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:hidden">{nodo.hijos.map((hijo) => (<TarjetaLugar key={hijo.id} nodo={nodos.get(hijo.id)!} />))}</div>
      )}

      {/* Digitalización: de la caja física al expediente digital */}
      {esUnidad && nodo.expedientes.length > 0 && (
        <Panel className="print:hidden">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900"><ScanLine className="h-4 w-4 text-cdmb-600" aria-hidden /> De la caja física al expediente digital</h2>
          <ol className="mt-2 grid gap-2 text-xs text-stone-700 sm:grid-cols-3">
            <li className="rounded-md bg-stone-50 p-2.5"><strong className="block text-stone-900">1. Digitalice</strong>Abra el expediente y suba las copias escaneadas de sus documentos. {conCopia} de {nodo.expedientes.length} ya tienen copia digital.</li>
            <li className="rounded-md bg-stone-50 p-2.5"><strong className="block text-stone-900">2. Dé de baja el físico</strong>Cuando el expediente quedó completo en digital, márquelo en la tabla. Su índice se conserva y deja de ocupar lugar.</li>
            <li className="rounded-md bg-stone-50 p-2.5"><strong className="block text-stone-900">3. Dé de baja la caja</strong>Al quedar vacía, la caja desaparece del armario y queda registrada la fecha.</li>
          </ol>
        </Panel>
      )}

      {puedeGestionar && <AsignarExpedientes ubicacionId={id} volver={volver} nuevoHref={`${BASE}/expedientes/nuevo?lugar=${id}`} />}

      {/* Contenido */}
      {nodo.expedientes.length > 0 && (
        <Panel className="p-0 print:hidden">
          <div className="border-b border-stone-100 px-5 py-3"><h2 className="text-sm font-semibold text-stone-900">Expedientes en este lugar ({nodo.expedientes.length})</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
                <tr><th className="px-5 py-2">Expediente</th><th className="pr-3">Serie / subserie</th><th className="pr-3">Fechas</th><th className="pr-3 text-right">Folios</th><th className="pr-3">Copia digital</th>{puedeGestionar && <th className="pr-5">Acciones</th>}</tr>
              </thead>
              <tbody className="divide-y divide-stone-100 align-top">
                {nodo.expedientes.map((e) => (
                  <tr key={e.id}>
                    <td className="px-5 py-2.5">
                      <Link href={`/correspondencia/expedientes/${e.id}`} className="font-mono font-semibold text-cdmb-700 hover:underline">{e.numero}</Link>
                      {e.origenFisico && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900">Físico</span>}
                      <p className="max-w-md truncate text-xs text-stone-600">{e.asunto}</p>
                      {e.ubicacionDetalle && <p className="text-xs text-stone-400">{e.ubicacionDetalle}</p>}
                    </td>
                    <td className="pr-3">{e.serie && <StickerTrd codigo={e.serie.codigo} titulo={e.serie.nombre} />} {e.subserie && <StickerTrd codigo={e.subserie.codigo} titulo={e.subserie.nombre} />}</td>
                    <td className="pr-3 text-xs text-stone-600">{formatearFecha(e.fechaApertura)}{e.fechaCierre ? ` – ${formatearFecha(e.fechaCierre)}` : " – en trámite"}</td>
                    <td className="pr-3 text-right tabular-nums">{foliosDe(e) || "—"}</td>
                    <td className="pr-3 text-xs">
                      {e._count.documentos > 0
                        ? <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> {e._count.documentos} documento(s)</span>
                        : <Link href={`/correspondencia/expedientes/${e.id}`} className="text-cdmb-700 hover:underline">Subir copias digitales</Link>}
                    </td>
                    {puedeGestionar && (
                      <td className="pr-5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <form action={API} method="post">
                            <input type="hidden" name="accion" value="quitar" /><input type="hidden" name="expedienteId" value={e.id} /><input type="hidden" name="volver" value={volver} />
                            <button className="rounded-md border border-stone-200 bg-white px-2 py-1 text-xs text-stone-700 hover:bg-stone-50">Sacar de aquí</button>
                          </form>
                          {e._count.documentos > 0 && (
                            <details className="relative">
                              <summary className="cursor-pointer list-none rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 [&::-webkit-details-marker]:hidden">Digitalizado: dar de baja el físico</summary>
                              <form action={API} method="post" className="absolute right-0 z-30 mt-1 w-72 rounded-md border border-stone-200 bg-white p-3 text-xs text-stone-700 shadow-soft-lg">
                                <input type="hidden" name="accion" value="baja-fisico" /><input type="hidden" name="expedienteId" value={e.id} /><input type="hidden" name="volver" value={volver} />
                                <p>El expediente sigue completo en digital. Su parte física deja de tener lugar en el archivo y queda registrado quién la dio de baja y de dónde salió.</p>
                                <label className="mt-2 flex items-start gap-2"><input type="checkbox" name="confirmo" value="1" className="mt-0.5" required /> Confirmo que todo el contenido físico quedó digitalizado.</label>
                                <button className="mt-2 rounded-md bg-emerald-700 px-3 py-1.5 font-medium text-white hover:bg-emerald-800">Dar de baja el físico</button>
                              </form>
                            </details>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {nodo.fisicos.length > 0 && (
        <Panel className="print:hidden">
          <h2 className="mb-2 text-sm font-semibold text-stone-900">Documentos físicos sueltos guardados aquí</h2>
          <ul className="space-y-1 text-sm">{nodo.fisicos.map((f) => (<li key={f.id}><span className="font-mono text-stone-500">F{f.orden}</span> {f.titulo} <span className="text-xs text-stone-500">· {f.numeroFolios} folio(s) · exp. <Link href={`/correspondencia/expedientes/${f.expediente.id}`} className="text-cdmb-700 hover:underline">{f.expediente.numero}</Link></span></li>))}</ul>
        </Panel>
      )}

      {puedeGestionar && lugar.tipo !== "CARPETA" && <div className="space-y-3 print:hidden">{lugar.tipo === "ARMARIO" && <ArmarArmario armarioId={id} volver={volver} />}<AgregarLugares parentId={id} tipoPadre={lugar.tipo} volver={volver} tiposOfrecidos={tiposForm} /></div>}

      {/* Rótulo para imprimir */}
      {esUnidad && (
        <section aria-labelledby="rotulo-titulo">
          <h2 id="rotulo-titulo" className="mb-2 text-sm font-semibold text-stone-900 print:hidden">Rótulo para pegar en la caja</h2>
          <RotuloCaja nodo={nodo} qr={qrDireccion(`${base}${enlaceLugar(id)}`)} barras={codigoBarrasRadicado(codigoDeCaja(lugar))} />
          <p className="mt-2 text-xs text-stone-500 print:hidden">El rótulo se arma solo con lo que hay en la caja: cada expediente aporta su serie y subserie de la TRD, sus fechas extremas y sus folios. El código QR lleva directo a esta pantalla.</p>
        </section>
      )}

      {puedeGestionar && esUnidad && vacia && (
        <Panel className="border-emerald-200 bg-emerald-50/50 print:hidden">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-emerald-900"><Trash2 className="h-4 w-4" aria-hidden /> Esta {ETIQUETA_UBICACION[lugar.tipo].toLowerCase()} está vacía</h2>
          <p className="mt-1 text-xs text-stone-700">Si el contenido ya quedó digitalizado y la unidad física se retiró, désela de baja: desaparece del armario y queda registrada la fecha.</p>
          <form action={API} method="post" className="mt-2">
            <input type="hidden" name="accion" value="baja-unidad" /><input type="hidden" name="id" value={id} /><input type="hidden" name="padreId" value={lugar.parentId ?? ""} /><input type="hidden" name="volver" value={volver} />
            <button className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-800">Dar de baja {lugar.tipo === "CAJA" ? "la caja" : "la carpeta"}</button>
          </form>
        </Panel>
      )}
    </div>
  );
}
