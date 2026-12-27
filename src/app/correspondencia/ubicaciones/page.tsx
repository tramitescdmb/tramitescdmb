import { redirect } from "next/navigation";
import Link from "next/link";
import { headers } from "next/headers";
import { Archive, Power, Trash2 } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { ETIQUETA_UBICACION, TIPOS_UBICACION, tiposPermitidos } from "@/lib/ubicaciones-archivo";

export const dynamic = "force-dynamic";

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const BOTON = "inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50";
const MAX_FILAS = 500;

export default async function UbicacionesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    await registrarAccesoDenegadoSeccion("Estructura del archivo", session, await headers());
    redirect("/correspondencia");
  }
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const [total, lugares, superiores] = await Promise.all([
    db.ubicacionArchivo.count(),
    db.ubicacionArchivo.findMany({
      where: q ? { ruta: { contains: q, mode: "insensitive" } } : {},
      orderBy: { ruta: "asc" },
      take: MAX_FILAS,
      include: {
        _count: { select: { hijos: true, expedientes: true, fisicos: true } },
        expedientes: { take: 5, select: { id: true, numero: true } },
      },
    }),
    db.ubicacionArchivo.findMany({ where: { activa: true, tipo: { not: "CARPETA" } }, orderBy: { ruta: "asc" }, take: 1000, select: { id: true, ruta: true, tipo: true } }),
  ]);

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={Archive}
        contador={total}
        descripcion="Estructura del archivo físico: sedes, depósitos, armarios, estantes, cajas y carpetas. Aquí se renombra, se desactiva o se quita lo que no tiene contenido; el trabajo diario con las cajas se hace en el menú «Archivo físico»."
        accion={<Link href="/correspondencia/archivo-fisico" className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Ir al archivo físico</Link>}
      >
        Estructura del archivo físico
      </TituloSeccion>

      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <Panel>
        <Sub>Agregar un lugar</Sub>
        <form action="/api/sgdea/ubicaciones" method="post" className="mt-3 grid gap-3 sm:grid-cols-4">
          <input type="hidden" name="accion" value="crear" />
          <Field label="Dentro de" help="Déjelo vacío para crear una sede o un depósito de primer nivel.">
            <select name="parentId" className={CAMPO} defaultValue="">
              <option value="">— Primer nivel —</option>
              {superiores.map((s) => (<option key={s.id} value={s.id}>{s.ruta}</option>))}
            </select>
          </Field>
          <Field label="Tipo" required>
            <select name="tipo" required className={CAMPO} defaultValue="SEDE">
              {TIPOS_UBICACION.map((t) => (<option key={t} value={t}>{ETIQUETA_UBICACION[t]}</option>))}
            </select>
          </Field>
          <Field label="Nombre o número" required help="Por ejemplo «Principal», «3», «12».">
            <input name="nombre" required className={CAMPO} />
          </Field>
          <Field label="Código" help="Opcional: el que lleva rotulado.">
            <input name="codigo" className={CAMPO} />
          </Field>
          <div className="sm:col-span-4">
            <Field label="Observaciones">
              <input name="observaciones" className={CAMPO} />
            </Field>
          </div>
          <div className="sm:col-span-4">
            <button className="rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Agregar lugar</button>
            <p className="mt-2 text-xs text-stone-500">
              Dentro de un lugar solo caben niveles más internos: {tiposPermitidos("SEDE").map((t) => ETIQUETA_UBICACION[t].toLowerCase()).join(" → ")}. Para varias cajas seguidas use «Agregar» dentro del armario o del estante, en el menú «Archivo físico».
            </p>
          </div>
        </form>
      </Panel>

      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Buscar un lugar: estante 3, caja 12…" className={CAMPO} />
        <button className="rounded-md border border-stone-200 bg-white px-3 py-2 text-sm text-stone-700 hover:bg-stone-50">Buscar</button>
      </form>

      <Panel className="p-0">
        {lugares.length === 0 ? (
          <p className="p-5 text-sm text-stone-500">{total === 0 ? "Aún no hay lugares. Empiece por una sede." : "Ningún lugar coincide con la búsqueda."}</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {lugares.map((l) => {
              const enUso = l._count.expedientes + l._count.fisicos;
              return (
                <li key={l.id} className="px-5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-stone-900">
                        <Link href={`/correspondencia/archivo-fisico/lugar/${l.id}`} className="hover:underline">{l.ruta}</Link>
                        {l.codigo && <span className="ml-2 rounded-sm bg-stone-100 px-1.5 py-0.5 text-xs font-normal text-stone-600">{l.codigo}</span>}
                        {!l.activa && <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-normal text-stone-600">Desactivado</span>}
                      </p>
                      <p className="text-xs text-stone-500">
                        {l._count.hijos} lugar(es) dentro · {l._count.expedientes} expediente(s) · {l._count.fisicos} documento(s) físico(s)
                        {l.observaciones ? ` · ${l.observaciones}` : ""}
                      </p>
                      {l.expedientes.length > 0 && (
                        <p className="mt-1 text-xs text-stone-600">
                          {l.expedientes.map((e, i) => (
                            <span key={e.id}>{i > 0 && ", "}<Link href={`/correspondencia/expedientes/${e.id}`} className="text-cdmb-700 hover:underline">{e.numero}</Link></span>
                          ))}
                          {l._count.expedientes > l.expedientes.length ? ` y ${l._count.expedientes - l.expedientes.length} más` : ""}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <form action="/api/sgdea/ubicaciones" method="post">
                        <input type="hidden" name="accion" value="alternar" />
                        <input type="hidden" name="id" value={l.id} />
                        <button className={BOTON}><Power className="h-3.5 w-3.5" aria-hidden /> {l.activa ? "Desactivar" : "Activar"}</button>
                      </form>
                      {enUso === 0 && l._count.hijos === 0 && (
                        <form action="/api/sgdea/ubicaciones" method="post">
                          <input type="hidden" name="accion" value="eliminar" />
                          <input type="hidden" name="id" value={l.id} />
                          <button className={`${BOTON} text-red-700`}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Quitar</button>
                        </form>
                      )}
                    </div>
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-medium text-cdmb-700">Cambiar nombre, código u observaciones</summary>
                    <form action="/api/sgdea/ubicaciones" method="post" className="mt-2 grid gap-2 sm:grid-cols-4">
                      <input type="hidden" name="accion" value="editar" />
                      <input type="hidden" name="id" value={l.id} />
                      <input name="nombre" defaultValue={l.nombre} required aria-label="Nombre" className={CAMPO} />
                      <input name="codigo" defaultValue={l.codigo ?? ""} placeholder="Código" aria-label="Código" className={CAMPO} />
                      <input name="observaciones" defaultValue={l.observaciones ?? ""} placeholder="Observaciones" aria-label="Observaciones" className={`${CAMPO} sm:col-span-1`} />
                      <button className="rounded-md bg-cdmb-200 px-3 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Guardar</button>
                    </form>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
        {total > lugares.length && !q && <p className="border-t border-stone-100 px-5 py-2 text-xs text-stone-500">Se muestran los primeros {MAX_FILAS}; use la búsqueda para encontrar el resto.</p>}
      </Panel>
    </div>
  );
}
