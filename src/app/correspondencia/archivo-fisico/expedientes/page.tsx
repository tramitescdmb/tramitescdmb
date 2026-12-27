import Link from "next/link";
import { redirect } from "next/navigation";
import { FilePlus2, Files } from "lucide-react";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeGestionarArchivo } from "@/lib/permisos";
import { Panel, TituloSeccion } from "@/components/sgdea/ui";
import { StickerTrd } from "@/components/sgdea/CajaArchivo";
import { BASE, enlaceLugar } from "@/components/archivo-fisico/Visuales";
import { formatearFecha } from "@/lib/fecha";

export const dynamic = "force-dynamic";
const POR_PAGINA = 50;

const VISTAS = {
  todos: { etiqueta: "Todos", donde: { OR: [{ origenFisico: true }, { ubicacionId: { not: null } }, { bajaFisicaEn: { not: null } }, { fisicos: { some: { retiradoEn: null } } }] } },
  ubicados: { etiqueta: "Ubicados", donde: { ubicacionId: { not: null } } },
  "por-ubicar": { etiqueta: "Por ubicar", donde: { bajaFisicaEn: null, ubicacionId: null, OR: [{ origenFisico: true }, { fisicos: { some: { retiradoEn: null } } }] } },
  fisicos: { etiqueta: "Solo en papel", donde: { origenFisico: true, bajaFisicaEn: null, documentos: { none: { retiradoEn: null } } } },
  digitalizados: { etiqueta: "Digitalizados", donde: { bajaFisicaEn: { not: null } } },
} satisfies Record<string, { etiqueta: string; donde: Prisma.ExpedienteDocumentalWhereInput }>;

export default async function ExpedientesFisicosPage({ searchParams }: { searchParams: Promise<{ ver?: string; q?: string; pagina?: string; ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");
  const sp = await searchParams;
  const ver = (sp.ver && sp.ver in VISTAS ? sp.ver : "todos") as keyof typeof VISTAS;
  const q = (sp.q ?? "").trim();
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const where: Prisma.ExpedienteDocumentalWhereInput = {
    AND: [VISTAS[ver].donde, ...(q ? [{ OR: [{ numero: { contains: q, mode: "insensitive" as const } }, { asunto: { contains: q, mode: "insensitive" as const } }] }] : [])],
  };
  const [total, filas] = await Promise.all([
    db.expedienteDocumental.count({ where }),
    db.expedienteDocumental.findMany({
      where,
      orderBy: { numero: "asc" },
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: {
        id: true, numero: true, asunto: true, estado: true, origenFisico: true, fechaApertura: true, bajaFisicaEn: true, ubicacionId: true, ubicacionDetalle: true,
        ubicacion: { select: { ruta: true } },
        serie: { select: { codigo: true, nombre: true } },
        fisicos: { where: { retiradoEn: null }, select: { numeroFolios: true } },
        _count: { select: { documentos: { where: { retiradoEn: null } } } },
      },
    }),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const enlace = (p: Partial<{ ver: string; pagina: number }>) => {
    const u = new URLSearchParams();
    u.set("ver", p.ver ?? ver);
    if (q) u.set("q", q);
    if (p.pagina && p.pagina > 1) u.set("pagina", String(p.pagina));
    return `${BASE}/expedientes?${u.toString()}`;
  };

  return (
    <div className="space-y-4">
      <TituloSeccion icon={Files} contador={total} descripcion="Expedientes que tienen una parte en papel u otro soporte físico, los que viven solo en papel y los que ya se digitalizaron." accion={puedeGestionarArchivo(permisos) ? <Link href={`${BASE}/expedientes/nuevo`} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300"><FilePlus2 className="h-4 w-4" aria-hidden /> Crear expediente físico</Link> : undefined}>
        Expedientes físicos
      </TituloSeccion>
      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(VISTAS) as (keyof typeof VISTAS)[]).map((k) => (
          <Link key={k} href={enlace({ ver: k })} className={`rounded-full border px-3 py-1 text-xs font-medium ${k === ver ? "border-cdmb-400 bg-cdmb-200 text-cdmb-950" : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"}`}>{VISTAS[k].etiqueta}</Link>
        ))}
        <form className="ml-auto flex gap-2">
          <input type="hidden" name="ver" value={ver} />
          <input name="q" defaultValue={q} placeholder="Número o asunto…" aria-label="Buscar" className="rounded-md border border-stone-200 px-3 py-1.5 text-sm" />
          <button className="rounded-md border border-stone-200 bg-white px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50">Buscar</button>
        </form>
      </div>

      <Panel className="p-0">
        {filas.length === 0 ? (
          <p className="p-5 text-sm text-stone-500">No hay expedientes en esta vista.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
                <tr><th className="px-5 py-2">Expediente</th><th className="pr-3">Serie</th><th className="pr-3">Apertura</th><th className="pr-3 text-right">Folios</th><th className="pr-5">Dónde está</th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100 align-top">
                {filas.map((e) => {
                  const folios = e.fisicos.reduce((a, f) => a + f.numeroFolios, 0);
                  return (
                    <tr key={e.id}>
                      <td className="px-5 py-2.5">
                        <Link href={`/correspondencia/expedientes/${e.id}`} className="font-mono font-semibold text-cdmb-700 hover:underline">{e.numero}</Link>
                        {e.origenFisico && !e.bajaFisicaEn && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900">{e._count.documentos > 0 ? "Híbrido" : "Solo papel"}</span>}
                        <p className="max-w-md truncate text-xs text-stone-600">{e.asunto}</p>
                      </td>
                      <td className="pr-3">{e.serie && <StickerTrd codigo={e.serie.codigo} titulo={e.serie.nombre} />}</td>
                      <td className="pr-3 text-xs text-stone-600">{formatearFecha(e.fechaApertura)}</td>
                      <td className="pr-3 text-right tabular-nums">{folios || "—"}</td>
                      <td className="pr-5 text-xs">
                        {e.ubicacionId && e.ubicacion ? <Link href={enlaceLugar(e.ubicacionId)} className="text-amber-900 hover:underline">{e.ubicacion.ruta}{e.ubicacionDetalle ? ` (${e.ubicacionDetalle})` : ""}</Link>
                          : e.bajaFisicaEn ? <span className="text-emerald-800">Digitalizado · baja el {formatearFecha(e.bajaFisicaEn)}</span>
                          : <span className="font-medium text-red-700">Sin lugar asignado</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {paginas > 1 && (
        <div className="flex items-center justify-between text-sm text-stone-600">
          <span>Página {pagina} de {paginas}</span>
          <span className="flex gap-2">
            {pagina > 1 && <Link href={enlace({ pagina: pagina - 1 })} className="rounded-md border border-stone-200 bg-white px-3 py-1.5 hover:bg-stone-50">Anterior</Link>}
            {pagina < paginas && <Link href={enlace({ pagina: pagina + 1 })} className="rounded-md border border-stone-200 bg-white px-3 py-1.5 hover:bg-stone-50">Siguiente</Link>}
          </span>
        </div>
      )}
    </div>
  );
}
