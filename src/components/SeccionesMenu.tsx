import Link from "next/link";
import { gruposDe, type ConMenu, type Seccion } from "@/lib/asistente/secciones";

/** «Qué hay en cada sección» de la guía de referencia: el menú del módulo, grupo por grupo, con lo que se encuentra en cada opción. */
export function SeccionesMenu({ modulo, ver = () => true }: { modulo: ConMenu; ver?: (s: Seccion) => boolean }) {
  const grupos = gruposDe(modulo)
    .map((g) => ({ ...g, secciones: g.secciones.filter(ver) }))
    .filter((g) => g.secciones.length > 0);
  // Las opciones sueltas seguidas van juntas en un mismo cuadro.
  const cuadros: { titulo: string; secciones: Seccion[]; suelta: boolean }[] = [];
  for (const g of grupos) {
    const ultimo = cuadros.at(-1);
    if (g.suelta && ultimo?.suelta) ultimo.secciones.push(...g.secciones);
    else cuadros.push({ titulo: g.suelta ? "Opciones directas del menú" : g.nombre, secciones: g.secciones, suelta: g.suelta });
  }
  return (
    <section id="secciones" className="scroll-mt-4 space-y-3">
      <p className="text-sm text-stone-600">Las opciones van en el mismo orden del menú. El nombre de cada una la abre.</p>
      <div className="gap-4 sm:columns-2">
        {cuadros.map((c, i) => (
          <div key={`${c.titulo}-${i}`} className="mb-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-soft print:border-stone-200">
            <h3 className="border-b border-stone-100 pb-2 text-sm font-semibold text-stone-900">{c.titulo}</h3>
            <dl className="mt-2 space-y-2.5 text-sm">
              {c.secciones.map((s) => (
                <div key={s.href} className="break-inside-avoid">
                  <dt>
                    <Link prefetch={false} href={s.href} className="font-medium text-cdmb-700 hover:underline">
                      {s.nombre}
                    </Link>
                  </dt>
                  <dd className="text-stone-600">
                    {s.encuentra}
                    {s.rol && <span className="block text-xs text-stone-500">Disponible para: {s.rol}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
