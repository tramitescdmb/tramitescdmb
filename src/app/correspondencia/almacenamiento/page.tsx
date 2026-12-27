import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { HardDrive, Power, Trash2, RefreshCw, CircleAlert } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { formatearFechaHora } from "@/lib/fecha";
import { asegurarVolumenesIniciales, capacidad, esCompartido, formatoBytes, leerEspacio, LIBRE_MINIMO_COMPARTIDO, nivelDe, NOMBRE_NIVEL, type Nivel } from "@/lib/almacenamiento-espacio";

export const dynamic = "force-dynamic";

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const BOTON = "inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50";

const TONO: Record<Nivel, { barra: string; etiqueta: string }> = {
  OK: { barra: "bg-cdmb-300", etiqueta: "bg-emerald-50 text-emerald-800" },
  AVISO: { barra: "bg-amber-500", etiqueta: "bg-amber-50 text-amber-800" },
  CRITICO: { barra: "bg-red-600", etiqueta: "bg-red-50 text-red-700" },
  SIN_LECTURA: { barra: "bg-stone-400", etiqueta: "bg-stone-100 text-stone-700" },
};

export default async function AlmacenamientoPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoSeccion("Almacenamiento", session, await headers());
    redirect("/correspondencia");
  }
  const sp = await searchParams;
  const editable = permisos.esAdmin;
  await asegurarVolumenesIniciales();
  const volumenes = await db.volumenAlmacenamiento.findMany({ orderBy: [{ orden: "asc" }, { creadoEn: "asc" }] });
  const lecturas = await Promise.all(volumenes.map((v) => leerEspacio(v.ruta)));
  const ahora = new Date();

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={HardDrive}
        contador={volumenes.length}
        descripcion="Espacio usado y libre de cada unidad de almacenamiento que vigila la plataforma, leído en el momento. Cuando el disco es compartido con otros sistemas (por ejemplo, un NAS con varias máquinas virtuales), se mide lo que ocupa la carpeta de la plataforma: con capacidad asignada, el uso se calcula sobre ella; sin capacidad asignada, solo se avisa cuando queda poco espacio libre para escribir. Al superar el umbral de advertencia o el crítico, o si una unidad deja de responder, se avisa por correo al correo de alertas del sistema y a los administradores; la revisión automática corre cada 15 minutos."
        accion={
          <form action="/api/sgdea/almacenamiento" method="post">
            <input type="hidden" name="accion" value="revisar" />
            <button className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-1.5 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
              <RefreshCw className="h-4 w-4" aria-hidden /> Revisar y avisar ahora
            </button>
          </form>
        }
      >
        Almacenamiento
      </TituloSeccion>

      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <div className="grid gap-3 md:grid-cols-2">
        {volumenes.map((v, i) => {
          const l = lecturas[i]!;
          const nivel = v.activo ? nivelDe(l, v) : l.ok ? "OK" : "SIN_LECTURA";
          const tono = TONO[nivel];
          const c = capacidad(l, v);
          const pct = Math.min(100, Math.max(0, c.usoPct));
          return (
            <Panel key={v.id} className={v.activo ? "" : "opacity-70"}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Sub>{v.nombre}</Sub>
                  <p className="truncate font-mono text-xs text-stone-500" title={v.ruta}>{v.ruta}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${tono.etiqueta}`}>{v.activo ? NOMBRE_NIVEL[nivel] : "Sin vigilancia"}</span>
              </div>
              {l.ok ? (
                <>
                  {esCompartido(v) ? (
                    <>
                      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <dt className="text-xs text-stone-500">Ocupado por la plataforma</dt>
                          <dd className="text-lg font-semibold tabular-nums text-stone-900">{v.usoCarpetaBytes != null ? formatoBytes(Number(v.usoCarpetaBytes)) : "Por medir"}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-stone-500">Libre para escribir</dt>
                          <dd className="text-lg font-semibold tabular-nums text-stone-900">{formatoBytes(l.libresBytes)}</dd>
                        </div>
                      </dl>
                      <p className="mt-2 text-xs text-stone-500">
                        Solo la carpeta de la plataforma{v.usoCarpetaEn ? `, medida ${formatearFechaHora(v.usoCarpetaEn)}` : "; la primera medición la hace el servidor en la siguiente revisión"}. El
                        disco es compartido con otros sistemas: no se muestra su tamaño total. Si se asigna una capacidad, el uso se calcula sobre ella.
                      </p>
                    </>
                  ) : (
                    <>
                  <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-stone-100" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={`Uso de ${v.nombre}`}>
                    <div className={`h-full ${tono.barra}`} style={{ width: `${pct}%` }} />
                  </div>
                  <dl className="mt-3 grid grid-cols-4 gap-2 text-sm">
                    <div><dt className="text-xs text-stone-500">Uso</dt><dd className="font-semibold tabular-nums text-stone-900">{c.sinMedir ? "—" : `${c.usoPct.toFixed(1)} %`}</dd></div>
                    <div><dt className="text-xs text-stone-500">Usado</dt><dd className="tabular-nums text-stone-900">{c.sinMedir ? "Por medir" : formatoBytes(c.usadosBytes)}</dd></div>
                    <div><dt className="text-xs text-stone-500">Libre</dt><dd className="font-semibold tabular-nums text-stone-900">{formatoBytes(c.libresBytes)}</dd></div>
                    <div><dt className="text-xs text-stone-500">{c.base === "cuota" ? "Asignado" : "Total"}</dt><dd className="tabular-nums text-stone-900">{formatoBytes(c.totalBytes)}</dd></div>
                  </dl>
                  {c.base === "cuota" && (
                    <p className="mt-2 text-xs text-stone-500">
                      Uso de la carpeta frente a la capacidad asignada
                      {v.usoCarpetaEn ? ` (medido ${formatearFechaHora(v.usoCarpetaEn)})` : " (la primera medición la hace el servidor en la siguiente revisión)"}. El disco
                      compartido completo tiene {formatoBytes(l.libresBytes)} libres de {formatoBytes(l.totalBytes)}, que incluyen a otros sistemas.
                    </p>
                  )}
                    </>
                  )}
                  {v.discoAparte && l.mismoDiscoQueServidor === true && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-red-700">
                      <CircleAlert className="h-3.5 w-3.5" aria-hidden /> La ruta está sobre el mismo disco del servidor: el disco aparte no está montado.
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-3 flex items-center gap-1.5 text-sm text-red-700"><CircleAlert className="h-4 w-4" aria-hidden /> {l.error}</p>
              )}
              <p className="mt-2 text-xs text-stone-500">
                {esCompartido(v)
                  ? `Advertencia con menos de ${formatoBytes(LIBRE_MINIMO_COMPARTIDO.AVISO)} libres · crítico con menos de ${formatoBytes(LIBRE_MINIMO_COMPARTIDO.CRITICO)}`
                  : `Advertencia desde ${v.umbralAvisoPct} % · crítico desde ${v.umbralCriticoPct} %`}
                {v.discoAparte ? " · disco aparte" : ""}
                {v.ultimaRevisionEn ? ` · última revisión automática ${formatearFechaHora(v.ultimaRevisionEn)}` : ""}
                {v.ultimoAvisoEn ? ` · último aviso (${NOMBRE_NIVEL[(v.ultimoAvisoNivel ?? "OK") as Nivel].toLowerCase()}) ${formatearFechaHora(v.ultimoAvisoEn)}` : ""}
              </p>

              {editable && (
                <>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <form action="/api/sgdea/almacenamiento" method="post">
                      <input type="hidden" name="accion" value="alternar" />
                      <input type="hidden" name="id" value={v.id} />
                      <button className={BOTON}><Power className="h-3.5 w-3.5" aria-hidden /> {v.activo ? "Dejar de vigilar" : "Vigilar"}</button>
                    </form>
                    <form action="/api/sgdea/almacenamiento" method="post">
                      <input type="hidden" name="accion" value="eliminar" />
                      <input type="hidden" name="id" value={v.id} />
                      <button className={`${BOTON} text-red-700`}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Quitar</button>
                    </form>
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-medium text-cdmb-700">Cambiar nombre, ruta o umbrales</summary>
                    <FormularioVolumen accion="editar" id={v.id} valores={v} boton="Guardar" />
                  </details>
                </>
              )}
            </Panel>
          );
        })}
      </div>

      {editable && (
        <Panel>
          <Sub>Vigilar otra unidad</Sub>
          <p className="mt-1 text-xs text-stone-500">
            Cualquier ruta del servidor: un disco, una carpeta montada desde un almacenamiento en red o el volumen de otro sistema. Solo se consulta el espacio; no se leen ni se escriben archivos.
          </p>
          <FormularioVolumen accion="crear" boton="Agregar unidad" />
        </Panel>
      )}
      <p className="text-xs text-stone-400">Lectura en el momento: {formatearFechaHora(ahora)}.</p>
    </div>
  );
}

function FormularioVolumen({
  accion,
  id,
  valores,
  boton,
}: {
  accion: "crear" | "editar";
  id?: string;
  valores?: { nombre: string; ruta: string; discoAparte: boolean; umbralAvisoPct: number; umbralCriticoPct: number; cuotaBytes: bigint | null; medirCarpeta: boolean };
  boton: string;
}) {
  return (
    <form action="/api/sgdea/almacenamiento" method="post" className="mt-3 grid gap-3 sm:grid-cols-4">
      <input type="hidden" name="accion" value={accion} />
      {id && <input type="hidden" name="id" value={id} />}
      <Field label="Nombre" required>
        <input name="nombre" required defaultValue={valores?.nombre} className={CAMPO} />
      </Field>
      <div className="sm:col-span-3">
        <Field label="Ruta (path)" required help="Ruta absoluta en el servidor, por ejemplo /, /mnt/nas o /var/backups.">
          <input name="ruta" required defaultValue={valores?.ruta} placeholder="/mnt/..." className={`${CAMPO} font-mono`} />
        </Field>
      </div>
      <Field label="Advertencia desde (%)">
        <input name="umbralAvisoPct" type="number" min={1} max={98} defaultValue={valores?.umbralAvisoPct ?? 80} className={CAMPO} />
      </Field>
      <Field label="Crítico desde (%)">
        <input name="umbralCriticoPct" type="number" min={2} max={99} defaultValue={valores?.umbralCriticoPct ?? 90} className={CAMPO} />
      </Field>
      <Field label="Capacidad asignada (GB)" help="Si el disco es compartido con otros sistemas: el uso se calcula sobre lo que ocupa la carpeta. Vacío = el disco completo.">
        <input
          name="cuotaGb"
          inputMode="decimal"
          defaultValue={valores?.cuotaBytes != null ? String(Math.round((Number(valores.cuotaBytes) / 1024 ** 3) * 10) / 10) : ""}
          placeholder="Ej.: 3072"
          className={CAMPO}
        />
      </Field>
      <div className="space-y-2 text-sm text-stone-700 sm:pt-6">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="discoAparte" defaultChecked={valores?.discoAparte ?? false} className="h-4 w-4" />
          Es un disco aparte (avisar si no está montado)
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="medirCarpeta" defaultChecked={valores?.medirCarpeta ?? false} className="h-4 w-4" />
          Medir lo que ocupa la carpeta (cada hora)
        </label>
      </div>
      <div className="sm:col-span-4">
        <button className="rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">{boton}</button>
      </div>
    </form>
  );
}
