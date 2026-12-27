import Link from "next/link";
import { redirect } from "next/navigation";
import { FilePen, Inbox } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { db } from "@/lib/db";
import { contextoMemorandos } from "@/lib/memorandos";
import { ETIQUETA_ESTADO_BORRADOR, leerDatosBorrador, whereBorradoresPorRevisar } from "@/lib/memorandos-borradores";
import { formatearFechaHora } from "@/lib/fecha";

const COLOR_ESTADO: Record<string, string> = {
  EDICION: "bg-stone-100 text-stone-700",
  EN_REVISION: "bg-sky-50 text-sky-800",
  DEVUELTO: "bg-amber-50 text-amber-800",
  ENVIADO: "bg-emerald-50 text-emerald-800",
};

export default async function BorradoresMemorandoPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { ok, error } = await searchParams;
  const ctx = await contextoMemorandos(session.userId, await obtenerPermisosUsuario(session.userId));
  const wRevisar = whereBorradoresPorRevisar(ctx);

  const [porRevisar, mios] = await Promise.all([
    wRevisar
      ? db.borradorMemorando.findMany({
          where: { ...wRevisar, autorId: { not: session.userId } },
          include: { autor: { select: { nombre: true } }, dependenciaOrigen: { select: { nombre: true } } },
          orderBy: { enviadoARevisionEn: "asc" },
          take: 200,
        })
      : Promise.resolve([]),
    db.borradorMemorando.findMany({
      where: { autorId: session.userId, estado: { not: "DESCARTADO" } },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
  ]);
  const ids = mios.map((b) => b.comunicacionId).filter((v): v is string => Boolean(v));
  const radicados = new Map(
    (ids.length ? await db.comunicacion.findMany({ where: { id: { in: ids } }, select: { id: true, radicado: true } }) : []).map((c) => [c.id, c.radicado])
  );
  const idsFirmantes = [...porRevisar, ...mios].map((b) => leerDatosBorrador(b.datos).firmanteId).filter((v): v is string => Boolean(v));
  const nombresFirmantes = new Map(
    (idsFirmantes.length ? await db.usuario.findMany({ where: { id: { in: idsFirmantes } }, select: { id: true, nombre: true } }) : []).map((u) => [u.id, u.nombre])
  );
  const paraRevisarDe = (datos: unknown) => {
    const id = leerDatosBorrador(datos).firmanteId;
    return id ? nombresFirmantes.get(id) ?? null : null;
  };
  // Al ver la lista, los avisos de «ya firmado y enviado» quedan leídos (los devueltos se leen al abrirlos).
  if (mios.some((b) => b.estado === "ENVIADO" && b.avisoAutor)) {
    await db.borradorMemorando.updateMany({ where: { autorId: session.userId, estado: "ENVIADO", avisoAutor: true }, data: { avisoAutor: false } });
  }

  const asunto = (datos: unknown) => leerDatosBorrador(datos).asunto.trim() || "(Sin asunto)";
  const tarjeta = "rounded-2xl border border-stone-200 bg-white p-4 shadow-soft";

  return (
    <div className="space-y-4">
      {ok && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{ok}</div>}
      {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {wRevisar && (
        <section className={tarjeta}>
          <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
            <Inbox className="h-4 w-4 text-cdmb-600" aria-hidden />
            Borradores por revisar
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">Los proyectó una persona de su oficina. Ábralo para corregirlo, devolverlo con una nota o firmarlo y enviarlo; el número se asigna al firmar.</p>
          {porRevisar.length === 0 ? (
            <p className="mt-3 text-sm text-stone-500">No hay borradores esperando su revisión.</p>
          ) : (
            <ul className="mt-3 divide-y divide-stone-100">
              {porRevisar.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <Link href={`/memorandos/nuevo?borradorId=${b.id}`} className="font-medium text-cdmb-700 hover:underline">
                      {asunto(b.datos)}
                    </Link>
                    <p className="text-xs text-stone-500">
                      Proyectó {b.autor.nombre}
                      {paraRevisarDe(b.datos) ? ` · para ${paraRevisarDe(b.datos)}` : ""}
                      {ctx.origenLibre ? ` · ${b.dependenciaOrigen.nombre}` : ""}
                      {b.enviadoARevisionEn ? ` · enviado a revisión el ${formatearFechaHora(b.enviadoARevisionEn)}` : ""}
                    </p>
                  </div>
                  <Link href={`/memorandos/nuevo?borradorId=${b.id}`} className="rounded border border-stone-300 px-3 py-1 text-sm text-stone-700 hover:bg-stone-50">
                    Revisar
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className={tarjeta}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
            <FilePen className="h-4 w-4 text-cdmb-600" aria-hidden />
            Mis borradores
          </h2>
          {!ctx.firmante && (
            <Link href="/memorandos/nuevo" className="rounded-md bg-acento-200 px-3 py-1.5 text-sm font-medium text-acento-950 hover:bg-acento-300">
              Nuevo borrador
            </Link>
          )}
        </div>
        <p className="mt-0.5 text-xs text-stone-500">Memorandos que usted proyectó para que los firme quien está autorizado en su oficina.</p>
        {mios.length === 0 ? (
          <p className="mt-3 text-sm text-stone-500">Aún no ha proyectado borradores.</p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-100">
            {mios.map((b) => {
              const radicado = b.comunicacionId ? radicados.get(b.comunicacionId) : null;
              const href = b.estado === "ENVIADO" ? (b.comunicacionId ? `/memorandos/${b.comunicacionId}` : null) : `/memorandos/nuevo?borradorId=${b.id}`;
              return (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    {href ? (
                      <Link href={href} className="font-medium text-cdmb-700 hover:underline">
                        {asunto(b.datos)}
                      </Link>
                    ) : (
                      <span className="font-medium text-stone-800">{asunto(b.datos)}</span>
                    )}
                    <p className="text-xs text-stone-500">
                      Actualizado el {formatearFechaHora(b.updatedAt)}
                      {paraRevisarDe(b.datos) ? ` · revisa y firma ${paraRevisarDe(b.datos)}` : ""}
                      {radicado ? ` · ${radicado}` : ""}
                    </p>
                    {b.estado === "DEVUELTO" && b.nota && <p className="mt-1 whitespace-pre-line text-xs text-amber-800">Nota: {b.nota}</p>}
                  </div>
                  <span className={`rounded-sm px-1.5 py-0.5 text-xs font-medium ${COLOR_ESTADO[b.estado] ?? "bg-stone-100 text-stone-700"}`}>{ETIQUETA_ESTADO_BORRADOR[b.estado]}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
