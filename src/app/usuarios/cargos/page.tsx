import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { verificarSesion as getSession } from "@/lib/permisos";
import { db } from "@/lib/db";
import { listarDependenciasActivas } from "@/lib/dependencias";
import { TituloSeccion } from "@/components/sgdea/ui";
import { SectionHelp } from "@/components/Field";
import { asignacionesRecientes, titularesActuales } from "@/lib/cargos-asignacion";
import { CARGOS_UNICOS, CLAVES_CARGO_UNICO, TIPOS_ACTO_CARGO, hoyColombia, nombreCargo } from "@/lib/cargos-unicos";
import { formatearFechaHora } from "@/lib/fecha";

const CAMPO = "mt-1 block w-full rounded-lg border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const ETIQUETA = "text-xs font-medium text-stone-600";
const ESTADO: Record<string, { texto: string; clase: string }> = {
  PROGRAMADA: { texto: "Programada", clase: "bg-sky-50 text-sky-800" },
  VIGENTE: { texto: "Vigente", clase: "bg-emerald-50 text-emerald-800" },
  TERMINADA: { texto: "Terminada", clase: "bg-stone-100 text-stone-600" },
  ANULADA: { texto: "Anulada", clase: "bg-stone-100 text-stone-500" },
};
const dia = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "—");

export default async function CargosYEncargosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.rol !== "ADMIN") return <AccesoRestringido titulo="Cargos y encargos" volverHref="/usuarios" volverLabel="Volver a Usuarios" />;
  const sp = await searchParams;
  const [titulares, asignaciones, dependencias, personas] = await Promise.all([
    titularesActuales(),
    asignacionesRecientes(),
    listarDependenciasActivas(),
    db.usuario.findMany({
      where: { activo: true, NOT: { denominacionEmpleo: { in: ["CONTRATISTA", "JUDICANTE", "PRACTICANTE"] } } },
      orderBy: { nombre: "asc" },
      select: { id: true, nombre: true },
    }),
  ]);
  const hoy = dia(hoyColombia());
  const duplicados = titulares.filter((t) => t.personas.length > 1);

  return (
    <section className="space-y-5">
      <TituloSeccion icon={BadgeCheck}>Cargos y encargos</TituloSeccion>
      <SectionHelp>
        Director General y Secretario General (uno en la entidad), Subdirector, Jefe de Oficina y Coordinador de Grupo (uno por dependencia).
        Si el cargo está vacío, también se asigna en la ficha del usuario con el acto escrito; aquí se registran los reemplazos y los encargos,
        con el acto y el PDF. El SIC hace el cambio en un solo paso: quien sale deja el cargo y lo recibe la persona nueva. En un encargo, el titular lo deja mientras dure y, el día siguiente a la fecha de fin, el SIC le devuelve el cargo y al encargado su
        cargo anterior (proceso diario de la madrugada). Todo queda en el historial de cada persona y en la auditoría. Las firmas pendientes no se
        reasignan: se quedan con quien estaban y se cambian a mano si hace falta.
      </SectionHelp>
      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{sp.error}</div>}
      {duplicados.length > 0 && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {duplicados.length === 1 ? "Un cargo tiene" : `${duplicados.length} cargos tienen`} más de una persona (fichas anteriores a este control):{" "}
          {duplicados.map((d) => `${nombreCargo(d.cargo)} de ${d.dependencia}`).join("; ")}. Registre el nombramiento de quien corresponde: el SIC
          le quita el cargo a los demás.
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-stone-50 text-left text-xs uppercase text-stone-500">
            <tr>
              <th className="px-3 py-2">Dependencia</th>
              <th className="px-3 py-2">Cargo</th>
              <th className="px-3 py-2">Quién lo tiene hoy</th>
              <th className="px-3 py-2">Acto</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {titulares.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-3 text-stone-500">
                  Nadie tiene todavía un cargo único en su ficha.
                </td>
              </tr>
            )}
            {titulares.map((t) =>
              t.personas.map((p, i) => (
                <tr key={p.id} className={t.personas.length > 1 ? "bg-amber-50/50" : undefined}>
                  <td className="px-3 py-2">{i === 0 ? t.dependencia : ""}</td>
                  <td className="px-3 py-2">{i === 0 ? nombreCargo(t.cargo) : ""}</td>
                  <td className="px-3 py-2">
                    <Link href={`/usuarios/${p.id}`} className="text-vivo-700 hover:underline">
                      {p.nombre}
                    </Link>
                    {p.denominacionEncargo && <span className="ml-1 text-xs text-stone-500">(E)</span>}
                  </td>
                  <td className="px-3 py-2 text-stone-600">{p.actoAdministrativoCargo ?? <span className="text-amber-700">Sin acto</span>}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <form action="/api/usuarios/cargos" method="post" encType="multipart/form-data" className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-stone-800">Registrar nombramiento o encargo</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={ETIQUETA}>
            Tipo
            <select name="tipo" required className={CAMPO} defaultValue="NOMBRAMIENTO">
              <option value="NOMBRAMIENTO">Nombramiento</option>
              <option value="ENCARGO">Encargo (con fecha de fin)</option>
            </select>
          </label>
          <label className={ETIQUETA}>
            Cargo
            <select name="denominacion" required className={CAMPO} defaultValue="">
              <option value="" disabled>
                — Elija el cargo —
              </option>
              {CLAVES_CARGO_UNICO.map((c) => (
                <option key={c} value={c}>
                  {nombreCargo(c)}
                  {CARGOS_UNICOS[c] === "ENTIDAD" ? " (uno en la entidad)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className={ETIQUETA}>
            Dependencia
            <select name="dependenciaId" required className={CAMPO} defaultValue="">
              <option value="" disabled>
                — Elija la dependencia —
              </option>
              {dependencias.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className={`${ETIQUETA} sm:col-span-3`}>
            Persona que recibe el cargo
            <select name="usuarioId" required className={CAMPO} defaultValue="">
              <option value="" disabled>
                — Elija la persona (funcionarios de planta) —
              </option>
              {personas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className={ETIQUETA}>
            Acto administrativo
            <select name="actoTipo" required className={CAMPO} defaultValue="Resolución">
              {TIPOS_ACTO_CARGO.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className={ETIQUETA}>
            Número
            <input name="actoNumero" required maxLength={40} className={CAMPO} />
          </label>
          <label className={ETIQUETA}>
            Fecha del acto
            <input name="actoFecha" type="date" required className={CAMPO} />
          </label>
          <label className={ETIQUETA}>
            Rige desde
            <input name="desde" type="date" required defaultValue={hoy} className={CAMPO} />
          </label>
          <label className={ETIQUETA}>
            Hasta <span className="font-normal text-stone-400">(solo encargo: último día)</span>
            <input name="hasta" type="date" className={CAMPO} />
          </label>
          <label className={ETIQUETA}>
            PDF del acto
            <input name="pdf" type="file" accept="application/pdf" required className="mt-1 block w-full text-sm" />
          </label>
        </div>
        <p className="text-xs text-stone-500">
          Si rige desde hoy o antes, el cambio se hace al guardar; si es una fecha futura, lo hace el proceso diario ese día. Quien sale y quien
          recibe quedan con el historial de su cargo anterior.
        </p>
        <button type="submit" className="rounded-lg bg-cdmb-200 px-4 py-2 text-sm font-semibold text-cdmb-950 hover:bg-cdmb-300">
          Registrar
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <h2 className="px-4 pt-3 text-sm font-semibold text-stone-800">Historial de nombramientos y encargos</h2>
        <table className="mt-2 min-w-full text-sm">
          <thead className="bg-stone-50 text-left text-xs uppercase text-stone-500">
            <tr>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2">Cargo</th>
              <th className="px-3 py-2">Persona</th>
              <th className="px-3 py-2">Vigencia</th>
              <th className="px-3 py-2">Acto</th>
              <th className="px-3 py-2">Registró</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {asignaciones.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-3 text-stone-500">
                  Todavía no hay registros.
                </td>
              </tr>
            )}
            {asignaciones.map((a) => (
              <tr key={a.id} className="align-top">
                <td className="px-3 py-2">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${ESTADO[a.estado]?.clase ?? ""}`}>{ESTADO[a.estado]?.texto ?? a.estado}</span>
                </td>
                <td className="px-3 py-2">
                  {a.tipo === "ENCARGO" ? "Encargo" : "Nombramiento"}: {nombreCargo(a.denominacion)} — {a.dependencia.nombre}
                </td>
                <td className="px-3 py-2">
                  {a.usuario.nombre}
                  {a.anterior && <span className="block text-xs text-stone-500">{a.tipo === "ENCARGO" ? "Titular" : "Sale"}: {a.anterior.nombre}</span>}
                  {a.observacion && <span className="block text-xs text-amber-700">{a.observacion}</span>}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {dia(a.desde)}
                  {a.hasta ? ` a ${dia(a.hasta)}` : ""}
                </td>
                <td className="px-3 py-2">
                  <a href={`/api/usuarios/cargos/${a.id}/pdf`} target="_blank" rel="noreferrer" className="text-vivo-700 hover:underline">
                    {a.actoTipo} {a.actoNumero} del {dia(a.actoFecha)}
                  </a>
                </td>
                <td className="px-3 py-2 text-xs text-stone-500">
                  {a.registradaPor.nombre}
                  <span className="block">{formatearFechaHora(a.createdAt)}</span>
                </td>
                <td className="px-3 py-2">
                  {(a.estado === "PROGRAMADA" || (a.estado === "VIGENTE" && a.tipo === "ENCARGO")) && (
                    <form action={`/api/usuarios/cargos/${a.id}`} method="post" className="flex min-w-48 flex-col gap-1">
                      <input type="hidden" name="accion" value={a.estado === "PROGRAMADA" ? "anular" : "terminar"} />
                      <input name="motivo" required minLength={5} placeholder="Motivo" className="rounded border border-stone-200 px-2 py-1 text-xs" />
                      <button type="submit" className="rounded border border-stone-300 px-2 py-1 text-xs hover:bg-stone-50">
                        {a.estado === "PROGRAMADA" ? "Anular" : "Terminar el encargo hoy"}
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
