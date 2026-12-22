import { redirect } from "next/navigation";
import { MessageCircleQuestionMark } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { CabeceraTablero } from "@/components/tablero";
import { SectionHelp } from "@/components/Field";
import { leerAgrupadas } from "@/lib/asistente/registro";
import { GUIAS, NOMBRE_MODULO } from "@/lib/asistente/guias";

const FECHA = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });

export default async function AsistenteAdminPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.rol !== "ADMIN")
    return <AccesoRestringido titulo="Asistente de ayuda" quien="administrador del sistema" volverHref="/" volverLabel="Ir al inicio" />;

  const { grupos, total } = await leerAgrupadas(3);
  const tituloGuia = (id: string) => GUIAS.find((g) => g.id === id)?.titulo ?? id;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <CabeceraTablero
        icon={MessageCircleQuestionMark}
        titulo="Asistente de ayuda"
        descripcion="Preguntas que el asistente no supo responder o cuya respuesta no le sirvió a la persona (últimos 3 meses)."
      />

      <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-soft">
        <SectionHelp>
          El asistente funciona dentro del SIC, sin servicios externos. Este registro es anónimo: no guarda quién preguntó, y los números
          largos (cédulas, radicados) y los correos se reemplazan antes de guardar. Con estas preguntas se agregan o mejoran las guías en el
          archivo <code>src/lib/asistente/guias.ts</code>. Hoy hay {GUIAS.length} guías.
        </SectionHelp>

        {grupos.length === 0 ? (
          <p className="py-8 text-center text-sm text-stone-400">Todavía no hay preguntas sin respuesta registradas.</p>
        ) : (
          <>
            <p className="mb-2 text-sm text-stone-500">
              {total} registro(s), {grupos.length} pregunta(s) distinta(s).
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-wide text-stone-500">
                    <th className="px-2 py-2">Pregunta</th>
                    <th className="px-2 py-2 text-right">Veces</th>
                    <th className="px-2 py-2">Dónde</th>
                    <th className="px-2 py-2">Última vez</th>
                  </tr>
                </thead>
                <tbody>
                  {grupos.slice(0, 300).map((g) => (
                    <tr key={g.pregunta} className="border-b border-stone-100 align-top">
                      <td className="px-2 py-2 text-stone-800">
                        {g.pregunta}
                        {g.noSirvio > 0 && (
                          <span className="mt-0.5 block text-xs text-amber-700">
                            No le sirvió la respuesta ({g.noSirvio}): {g.guias.map(tituloGuia).join(", ")}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{g.veces}</td>
                      <td className="px-2 py-2 text-stone-600">{g.modulos.map((m) => NOMBRE_MODULO[m] ?? m).join(", ")}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-stone-600">{FECHA.format(new Date(g.ultima))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
