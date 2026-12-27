import Link from "next/link";
import { redirect } from "next/navigation";
import { Search, Users, X, ShieldCheck, Pencil } from "lucide-react";
import type { EstadoCuenta, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { asegurarPerfilesIniciales } from "@/lib/perfiles";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { CabeceraTablero } from "@/components/tablero";
import { SectionHelp } from "@/components/Field";
import { Paginador } from "@/components/Paginador";

const POR_PAGINA = 25;

const ESTADOS: Record<EstadoCuenta, { etiqueta: string; punto: string }> = {
  HABILITADA: { etiqueta: "Habilitada", punto: "bg-emerald-500" },
  DESHABILITADA: { etiqueta: "Deshabilitada", punto: "bg-stone-300" },
  BLOQUEADA: { etiqueta: "Bloqueada", punto: "bg-red-500" },
  SUSPENDIDA: { etiqueta: "Suspendida", punto: "bg-amber-500" },
};

const conRolSgdea: Prisma.UsuarioWhereInput = {
  OR: [{ rol: "ADMIN" }, { perfiles: { some: { perfil: { modulo: "SGDEA" } } } }, { excepcionesPermiso: { some: { tipo: "CONCEDER", funcionalidad: { startsWith: "sgdea." } } } }],
};

const FILTROS: { id: string; etiqueta: string; where: Prisma.UsuarioWhereInput }[] = [
  { id: "con-rol", etiqueta: "Con rol en el SGDEA", where: conRolSgdea },
  { id: "sin-rol", etiqueta: "Sin rol en el SGDEA", where: { NOT: conRolSgdea } },
  { id: "todos", etiqueta: "Todos", where: {} },
];

export default async function UsuariosSgdeaPage({ searchParams }: { searchParams: Promise<{ q?: string; filtro?: string; page?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    return <AccesoRestringido titulo="Usuarios y roles del SGDEA" quien="administrador del SGDEA" volverHref="/correspondencia" volverLabel="Volver al SGDEA" />;
  }
  await asegurarPerfilesIniciales();

  const { q, filtro: filtroParam, page } = await searchParams;
  const busqueda = q?.trim();
  const filtro = FILTROS.find((f) => f.id === filtroParam) ?? FILTROS[0]!;
  const pagina = Math.max(1, Number(page) || 1);
  const whereBusqueda: Prisma.UsuarioWhereInput = busqueda
    ? {
        AND: busqueda
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 4)
          .map((p) => ({
            OR: [
              { nombre: { contains: p, mode: "insensitive" as const } },
              { email: { contains: p, mode: "insensitive" as const } },
              { cedulaONit: { contains: p, mode: "insensitive" as const } },
            ],
          })),
      }
    : {};
  const where: Prisma.UsuarioWhereInput = { AND: [whereBusqueda, filtro.where] };

  const [conteos, usuarios] = await Promise.all([
    Promise.all(FILTROS.map((f) => db.usuario.count({ where: { AND: [whereBusqueda, f.where] } }))),
    db.usuario.findMany({
      where,
      orderBy: [{ activo: "desc" }, { nombre: "asc" }],
      select: {
        id: true,
        nombre: true,
        email: true,
        rol: true,
        estadoCuenta: true,
        perfiles: { where: { perfil: { modulo: "SGDEA" } }, select: { perfil: { select: { nombre: true } } } },
        excepcionesPermiso: { where: { funcionalidad: { startsWith: "sgdea." } }, select: { tipo: true } },
      },
      take: POR_PAGINA,
      skip: (pagina - 1) * POR_PAGINA,
    }),
  ]);
  const total = conteos[FILTROS.indexOf(filtro)] ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const href = (cambios: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const base = { q: busqueda, filtro: filtro.id === FILTROS[0]!.id ? undefined : filtro.id, ...cambios };
    for (const [k, v] of Object.entries(base)) if (v) params.set(k, v);
    const qs = params.toString();
    return qs ? `/correspondencia/usuarios?${qs}` : "/correspondencia/usuarios";
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <CabeceraTablero icon={Users} titulo="Usuarios y roles del SGDEA" contador={total} descripcion="Quién entra al SGDEA y con qué rol: ventanilla, funcionario, jefe de dependencia o administrador de archivo." />
      <SectionHelp>
        Desde aquí solo se asignan o retiran los roles del SGDEA; los roles que la persona tenga en otros módulos no se tocan. Cada cambio queda en la
        bitácora del SGDEA y en la auditoría de cuentas.
      </SectionHelp>

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-4 py-3">
          <nav className="flex flex-wrap gap-1" aria-label="Filtrar usuarios">
            {FILTROS.map((f, i) => {
              const activo = f.id === filtro.id;
              return (
                <Link
                  key={f.id}
                  href={href({ filtro: f.id === FILTROS[0]!.id ? undefined : f.id, page: undefined })}
                  className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1 text-xs font-medium transition ${activo ? "bg-cdmb-200 text-cdmb-950" : "text-stone-500 hover:bg-stone-100 hover:text-stone-800"}`}
                >
                  {f.etiqueta}
                  <span className={`rounded-sm px-1.5 text-[10px] ${activo ? "bg-white/70" : "bg-stone-100 text-stone-500"}`}>{conteos[i]}</span>
                </Link>
              );
            })}
          </nav>
          <form action="/correspondencia/usuarios" method="get" className="relative w-full sm:w-72">
            {filtro.id !== FILTROS[0]!.id && <input type="hidden" name="filtro" value={filtro.id} />}
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden />
            <input
              name="q"
              defaultValue={busqueda ?? ""}
              placeholder="Buscar por nombre, documento o usuario"
              aria-label="Buscar usuario"
              className="w-full rounded-full border border-stone-200 bg-stone-50 py-1.5 pl-8 pr-8 text-sm focus:border-cdmb-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-cdmb-500"
            />
            {busqueda && (
              <Link href={href({ q: undefined, page: undefined })} title="Quitar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700">
                <X className="h-4 w-4" aria-hidden />
              </Link>
            )}
          </form>
        </div>

        {usuarios.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-stone-400">No hay usuarios con este filtro.</p>
        ) : (
          <table className="tabla-listado w-full text-sm">
            <thead className="hidden bg-stone-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-stone-400 md:table-header-group">
              <tr>
                <th className="px-4 py-2 font-semibold">Usuario</th>
                <th className="px-3 py-2 font-semibold">Roles del SGDEA</th>
                <th className="px-3 py-2 font-semibold">Estado de la cuenta</th>
                <th className="px-4 py-2" aria-label="Acciones" />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {usuarios.map((u) => {
                const roles = u.perfiles.map((p) => p.perfil.nombre.replace(/^SGDEA — /, ""));
                const estado = ESTADOS[u.estadoCuenta];
                return (
                  <tr key={u.id} className="align-top">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-stone-800">{u.nombre}</p>
                      <p className="text-xs text-stone-500">{u.email}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      {u.rol === "ADMIN" ? (
                        <span className="inline-flex items-center gap-1 rounded-sm bg-violet-50 px-2 py-0.5 text-xs text-violet-700">
                          <ShieldCheck className="h-3 w-3" aria-hidden />
                          Administrador del sistema
                        </span>
                      ) : roles.length === 0 ? (
                        <span className="text-xs text-stone-400">Sin rol</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {roles.map((r) => (
                            <span key={r} className="rounded-sm bg-cdmb-50 px-2 py-0.5 text-xs text-cdmb-700">
                              {r}
                            </span>
                          ))}
                        </div>
                      )}
                      {u.excepcionesPermiso.length > 0 && <p className="mt-1 text-[11px] text-amber-700">{u.excepcionesPermiso.length} excepción(es) de permiso</p>}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs text-stone-600">
                        <span className={`h-2 w-2 rounded-full ${estado.punto}`} aria-hidden />
                        {estado.etiqueta}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Link href={`/correspondencia/usuarios/${u.id}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-cdmb-700 hover:bg-cdmb-50">
                        <Pencil className="h-3.5 w-3.5" aria-hidden />
                        Roles
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <Paginador paginaActual={pagina} totalPaginas={totalPaginas} total={total} porPagina={POR_PAGINA} hrefPagina={(p) => href({ page: String(p) })} />
    </div>
  );
}
