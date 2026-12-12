import Link from "next/link";
import { redirect } from "next/navigation";
import { Archive, Box, FileCheck2, MapPinOff, Search, Warehouse } from "lucide-react";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeGestionarArchivo } from "@/lib/permisos";
import { Panel, TarjetaKpi, TituloSeccion } from "@/components/sgdea/ui";
import { AgregarLugares, BASE, enlaceLugar } from "@/components/archivo-fisico/Visuales";
import { ETIQUETA_UBICACION, SEPARADOR_RUTA } from "@/lib/ubicaciones-archivo";
import { formatearFecha } from "@/lib/fecha";

export const dynamic = "force-dynamic";

export default async function ArchivoFisicoPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");
  const puedeGestionar = puedeGestionarArchivo(permisos);
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();

  const [raices, cajas, ubicados, porUbicar, digitalizados, encontrados] = await Promise.all([
    db.ubicacionArchivo.findMany({ where: { parentId: null, bajaEn: null }, orderBy: { nombre: "asc" } }),
    db.ubicacionArchivo.count({ where: { tipo: "CAJA", activa: true, bajaEn: null } }),
    db.expedienteDocumental.count({ where: { ubicacionId: { not: null } } }),
    db.expedienteDocumental.count({ where: { bajaFisicaEn: null, ubicacionId: null, OR: [{ origenFisico: true }, { fisicos: { some: { retiradoEn: null } } }] } }),
    db.expedienteDocumental.count({ where: { bajaFisicaEn: { not: null } } }),
    q.length >= 2
      ? db.expedienteDocumental.findMany({
          where: { OR: [{ numero: { contains: q, mode: "insensitive" } }, { asunto: { contains: q, mode: "insensitive" } }] },
          orderBy: { numero: "asc" },
          take: 12,
          select: { id: true, numero: true, asunto: true, ubicacionId: true, ubicacionDetalle: true, bajaFisicaEn: true, ubicacion: { select: { ruta: true } }, origenFisico: true, fisicos: { where: { retiradoEn: null }, select: { id: true }, take: 1 } },
        })
      : Promise.resolve([]),
  ]);

  const tarjetas = await Promise.all(
    raices.map(async (r) => {
      const dentro = `${r.ruta}${SEPARADOR_RUTA}`;
      const [nCajas, nExp] = await Promise.all([
        db.ubicacionArchivo.count({ where: { ruta: { startsWith: dentro }, tipo: "CAJA", activa: true, bajaEn: null } }),
        db.expedienteDocumental.count({ where: { OR: [{ ubicacionId: r.id }, { ubicacion: { ruta: { startsWith: dentro } } }] } }),
      ]);
      return { r, nCajas, nExp };
    })
  );

  return (
    <div className="space-y-5">
      <TituloSeccion icon={Archive} descripcion="Los expedientes que todavía están en papel: dónde está cada uno, qué lleva cada caja y cuáles ya se digitalizaron. Cada entidad arma su archivo con sedes, depósitos, armarios, estantes, cajas y carpetas.">
        Archivo físico
      </TituloSeccion>

      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <TarjetaKpi icon={Box} label="Cajas en el archivo" value={cajas} tono="ambar" />
        <TarjetaKpi icon={Warehouse} label="Expedientes ubicados" value={ubicados} tono="cdmb" href={`${BASE}/expedientes?ver=ubicados`} />
        <TarjetaKpi icon={MapPinOff} label="Físicos por ubicar" value={porUbicar} tono={porUbicar > 0 ? "rojo" : "neutro"} href={`${BASE}/expedientes?ver=por-ubicar`} />
        <TarjetaKpi icon={FileCheck2} label="Digitalizados (físico dado de baja)" value={digitalizados} tono="verde" href={`${BASE}/expedientes?ver=digitalizados`} />
      </div>

      <Panel>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900"><Search className="h-4 w-4 text-cdmb-600" aria-hidden /> ¿Dónde está un expediente?</h2>
        <form className="mt-3 flex gap-2">
          <input name="q" defaultValue={q} placeholder="Número o parte del asunto…" aria-label="Número o asunto del expediente" className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500" />
          <button className="rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Buscar</button>
        </form>
        {q.length >= 2 && (
          <ul className="mt-3 divide-y divide-stone-100 text-sm">
            {encontrados.length === 0 && <li className="py-2 text-stone-500">Ningún expediente coincide.</li>}
            {encontrados.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0"><Link href={`/correspondencia/expedientes/${e.id}`} className="font-mono font-semibold text-cdmb-700 hover:underline">{e.numero}</Link> <span className="text-stone-600">{e.asunto.slice(0, 80)}</span></span>
                <span className="text-xs">
                  {e.ubicacion && e.ubicacionId ? <Link href={enlaceLugar(e.ubicacionId)} className="rounded-md bg-amber-50 px-2 py-1 text-amber-900 hover:bg-amber-100">{e.ubicacion.ruta}{e.ubicacionDetalle ? ` (${e.ubicacionDetalle})` : ""}</Link>
                    : e.bajaFisicaEn ? <span className="rounded-md bg-emerald-50 px-2 py-1 text-emerald-800">Digitalizado; físico dado de baja el {formatearFecha(e.bajaFisicaEn)}</span>
                    : e.origenFisico || e.fisicos.length > 0 ? <span className="rounded-md bg-red-50 px-2 py-1 text-red-800">Físico sin lugar asignado</span>
                    : <span className="rounded-md bg-stone-100 px-2 py-1 text-stone-600">Solo electrónico</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <section aria-labelledby="sedes-titulo">
        <h2 id="sedes-titulo" className="mb-3 text-sm font-semibold text-stone-900">Mi archivo</h2>
        {tarjetas.length === 0 ? (
          <Panel><p className="text-sm text-stone-600">Todavía no hay nada registrado. {puedeGestionar ? "Empiece creando la primera sede o depósito y luego sus armarios, estantes y cajas." : "Quien gestiona el archivo debe crear primero la sede o el depósito."}</p></Panel>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tarjetas.map(({ r, nCajas, nExp }) => (
              <Link key={r.id} href={enlaceLugar(r.id)} className="block rounded-xl border border-stone-200 bg-white p-4 shadow-soft transition-colors hover:border-cdmb-300 hover:bg-cdmb-50/40">
                <p className="flex items-center gap-3 text-sm font-semibold text-stone-900">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-900"><Warehouse className="h-5 w-5" aria-hidden /></span>
                  <span><span className="block text-[10px] font-semibold uppercase tracking-wide text-stone-500">{ETIQUETA_UBICACION[r.tipo]}</span>{r.nombre}</span>
                </p>
                <p className="mt-2 text-xs text-stone-600"><strong className="text-stone-900">{nCajas}</strong> caja(s) · <strong className="text-stone-900">{nExp}</strong> expediente(s)</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {puedeGestionar && <AgregarLugares parentId={null} tipoPadre={null} volver={BASE} />}
    </div>
  );
}
