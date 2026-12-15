import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { Printer, Power, Trash2, CircleAlert, RefreshCw } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { formatearFechaHora } from "@/lib/fecha";
import { PROCESO_DIGITALIZACION, revisarCarpeta, revisarMotorEscaner } from "@/lib/digitalizacion";

export const dynamic = "force-dynamic";

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const BOTON = "inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50";
const RUTA_RED = "\\\\<servidor>\\<recurso>\\escaner\\<equipo>";

/** Administración › Escáneres: carpetas de los escáneres de red y guía de conexión por tipo de equipo. */
export default async function EscaneresPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoSeccion("Escáneres", session, await headers());
    redirect("/correspondencia");
  }
  const sp = await searchParams;
  const configura = permisos.esAdmin;
  const [carpetas, motor, ejecuciones, usuarios] = await Promise.all([
    db.carpetaDigitalizacion.findMany({ orderBy: { creadoEn: "asc" } }),
    revisarMotorEscaner(),
    db.ejecucionProceso.findMany({ where: { proceso: PROCESO_DIGITALIZACION }, orderBy: { inicio: "desc" }, take: 5 }),
    db.usuario.findMany({ where: { activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
  ]);
  const estados = await Promise.all(carpetas.map((c) => revisarCarpeta(c.ruta)));
  const nombreUsuario = new Map(usuarios.map((u) => [u.id, u.nombre]));

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={Printer}
        contador={carpetas.length}
        descripcion="Conexión de los escáneres con el SGDEA. Los equipos de cualquier marca guardan lo escaneado en una carpeta compartida y el sistema la revisa cada 10 minutos: asigna solo lo que trae el rótulo del radicado o la hoja de digitalización y deja lo demás en la Bandeja de digitalización. Se configura una vez por equipo; quienes escanean no necesitan entrar a esta pantalla."
        accion={
          <form action="/api/sgdea/digitalizacion" method="post">
            <input type="hidden" name="accion" value="revisar" />
            <input type="hidden" name="volver" value="escaneres" />
            <button className="inline-flex items-center gap-1.5 rounded-md bg-vivo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-vivo-700">
              <RefreshCw className="h-4 w-4" aria-hidden /> Revisar carpetas ahora
            </button>
          </form>
        }
      >
        Escáneres
      </TituloSeccion>

      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}
      {motor.motivo && (
        <div className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {motor.motivo}
        </div>
      )}

      <Panel>
          <Sub>Carpetas conectadas</Sub>
          <p className="mt-1 max-w-3xl text-xs text-stone-500">
            Una carpeta por equipo, con la ruta con que el servidor la ve. Formatos: PDF (de una o varias páginas), JPG, PNG y TIFF. Cada archivo se toma un minuto
            después de que el escáner termina de escribirlo y se borra de la carpeta una vez guardado; si no se puede procesar se mueve a la subcarpeta «con-error».
          </p>
          {carpetas.length > 0 && (
            <div className="mt-3 divide-y divide-stone-100">
              {carpetas.map((c, i) => {
                const e = estados[i]!;
                const problema = !e.existe ? "La carpeta no existe o no está montada." : !e.lectura ? "Sin permiso de lectura." : !e.escritura ? "Sin permiso para borrar lo procesado." : null;
                return (
                  <div key={c.id} className={`py-3 ${c.activo ? "" : "opacity-70"}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-stone-900">{c.nombre}</p>
                        <p className="font-mono text-xs text-stone-500">{c.ruta}</p>
                        <p className="mt-0.5 text-xs text-stone-500">
                          Responsable: {nombreUsuario.get(c.responsableId) ?? "—"} · {e.archivos} archivo(s) esperando
                          {c.ultimaRevisionEn ? ` · revisada ${formatearFechaHora(c.ultimaRevisionEn)}` : ""}
                        </p>
                        {(problema || c.ultimoError) && (
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-red-700">
                            <CircleAlert className="h-3.5 w-3.5" aria-hidden /> {problema ?? c.ultimoError}
                          </p>
                        )}
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${!c.activo ? "bg-stone-100 text-stone-600" : problema ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>
                        {!c.activo ? "Inactiva" : problema ? "Con problema" : "En servicio"}
                      </span>
                    </div>
                    {configura && (
                      <>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <form action="/api/sgdea/digitalizacion" method="post">
                            <input type="hidden" name="accion" value="alternar" />
                            <input type="hidden" name="id" value={c.id} />
                            <button className={BOTON}><Power className="h-3.5 w-3.5" aria-hidden /> {c.activo ? "Desactivar" : "Activar"}</button>
                          </form>
                          <form action="/api/sgdea/digitalizacion" method="post">
                            <input type="hidden" name="accion" value="eliminar" />
                            <input type="hidden" name="id" value={c.id} />
                            <button className={`${BOTON} text-red-700`}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Quitar</button>
                          </form>
                        </div>
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs font-medium text-cdmb-700">Cambiar nombre, ruta o responsable</summary>
                          <FormularioCarpeta accion="editar" id={c.id} valores={c} usuarios={usuarios} boton="Guardar" />
                        </details>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {configura && (
            <div className="mt-4 border-t border-stone-100 pt-3">
              <p className="text-xs font-medium text-stone-700">Agregar carpeta</p>
              <FormularioCarpeta accion="crear" usuarios={usuarios} boton="Agregar carpeta" />
            </div>
          )}
          {ejecuciones.length > 0 && (
            <div className="mt-4 border-t border-stone-100 pt-3">
              <p className="text-xs font-medium text-stone-700">Últimas revisiones con archivos</p>
              <ul className="mt-1 space-y-1 text-xs">
                {ejecuciones.map((x) => (
                  <li key={x.id} className="flex gap-2">
                    <span className="w-36 shrink-0 text-stone-500">{formatearFechaHora(x.inicio)}</span>
                    <span className={x.ok === false ? "text-red-700" : "text-stone-700"}>{x.resumen}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
      </Panel>

      <Panel>
        <Sub>Guía de conexión</Sub>
        <p className="mt-1 max-w-3xl text-xs text-stone-500">
          La configuración del equipo no se puede hacer desde el SGDEA: se hace en el propio escáner o en el programa del fabricante, normalmente por el área de
          tecnología o el proveedor del equipo.
        </p>
        <div className="mt-3 space-y-2">
          <Paso titulo="1. Carpeta compartida (área de tecnología)">
            <ul className="list-disc space-y-1 pl-5">
              <li>En el almacenamiento de documentos, crear una carpeta por equipo, por ejemplo <Codigo>escaner/ventanilla</Codigo> y <Codigo>escaner/archivo</Codigo>.</li>
              <li>Compartirla en la red (SMB) con un usuario exclusivo para los escáneres, con permiso de escritura.</li>
              <li>La plataforma debe poder leer y borrar en ella. Registrarla en «Agregar carpeta» con la ruta con que la ve el servidor; el estado indica si existe y si tiene permisos.</li>
            </ul>
          </Paso>
          <Paso titulo="2. Multifuncional o escáner de red">
            <p>
              Abrir en un navegador la página de administración del equipo (su dirección IP), ingresar como administrador del equipo y crear un destino de tipo
              carpeta (SMB) con la ruta de red <Codigo>{RUTA_RED}</Codigo>, el usuario y la contraseña del paso 1. Usar «Probar conexión» antes de guardar. Según
              la marca:
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li><strong>Ricoh:</strong> Web Image Monitor › Libreta de direcciones › Agregar usuario › Carpeta.</li>
              <li><strong>Kyocera:</strong> Command Center RX › Libreta de direcciones › Agregar contacto › SMB.</li>
              <li><strong>Canon:</strong> Remote UI › Libreta de direcciones › Registrar destino › Archivo (SMB).</li>
              <li><strong>HP:</strong> Servidor web incorporado (EWS) › Escanear › Escanear a carpeta de red.</li>
              <li><strong>Xerox:</strong> Embedded Web Server › Libreta de direcciones › Agregar › Red (SMB).</li>
              <li><strong>Konica Minolta:</strong> Web Connection › Registro de destino › SMB.</li>
              <li><strong>Lexmark, Sharp, Brother y otros:</strong> «Escanear a carpeta de red», «Escanear a SMB» o «Escanear a FTP».</li>
            </ul>
          </Paso>
          <Paso titulo="3. Escáner de documentos conectado a un computador (USB)">
            <p>
              Instalar en el computador el controlador y el programa de captura del fabricante, conectar la carpeta de red del paso 1 con el usuario de los escáneres
              y crear un perfil que guarde los archivos en ella:
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li><strong>Ricoh / Fujitsu serie fi:</strong> PaperStream Capture › nuevo perfil › destino carpeta.</li>
              <li><strong>Kodak Alaris series S e i:</strong> Capture Pro o Smart Touch › tarea › destino archivo en carpeta.</li>
              <li><strong>Canon imageFORMULA DR:</strong> CaptureOnTouch › trabajo › Guardar en carpeta.</li>
              <li><strong>Epson DS:</strong> Document Capture Pro › trabajo › Guardar en carpeta.</li>
              <li><strong>Brother ADS, Avision y otros:</strong> programa del equipo, «Escanear a archivo» con la carpeta de red como destino.</li>
            </ul>
          </Paso>
          <Paso titulo="4. Ajustes de escaneo recomendados">
            <ul className="list-disc space-y-1 pl-5">
              <li>PDF de varias páginas (un archivo por documento o por lote), sin contraseña.</li>
              <li>300 ppp, blanco y negro o escala de grises; color solo cuando el documento lo requiera.</li>
              <li>Doble cara con omisión de páginas en blanco, si el equipo lo permite.</li>
              <li>Nombre de archivo con fecha y hora, para que dos escaneos no se pisen.</li>
            </ul>
          </Paso>
          <Paso titulo="5. Prueba">
            <p>
              Escanear una página con el rótulo de un radicado de prueba, esperar un minuto y pulsar «Revisar carpetas ahora». El documento debe aparecer en el
              radicado; sin rótulo, en la Bandeja de digitalización.
            </p>
          </Paso>
          <Paso titulo="Cómo escanean los usuarios">
            <ul className="list-disc space-y-1 pl-5">
              <li>Documento con el rótulo del radicado adherido: se escanea y queda en el radicado.</li>
              <li>Varios documentos de una vez: antes de cada uno se pone la hoja de digitalización de su radicado o expediente (se imprime desde el radicado, el expediente o la bandeja).</li>
              <li>Sin rótulo ni hoja: queda en Ventanilla única › Bandeja de digitalización para asignarlo.</li>
            </ul>
          </Paso>
        </div>
      </Panel>
    </div>
  );
}

function Paso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details className="rounded-md border border-stone-200 px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium text-stone-800">{titulo}</summary>
      <div className="mt-2 space-y-1 text-sm text-stone-700">{children}</div>
    </details>
  );
}

function Codigo({ children }: { children: ReactNode }) {
  return <code className="rounded bg-stone-100 px-1 py-0.5 font-mono text-xs text-stone-800">{children}</code>;
}

function FormularioCarpeta({
  accion,
  id,
  valores,
  usuarios,
  boton,
}: {
  accion: "crear" | "editar";
  id?: string;
  valores?: { nombre: string; ruta: string; responsableId: string };
  usuarios: { id: string; nombre: string }[];
  boton: string;
}) {
  return (
    <form action="/api/sgdea/digitalizacion" method="post" className="mt-2 grid gap-3 sm:grid-cols-4">
      <input type="hidden" name="accion" value={accion} />
      {id && <input type="hidden" name="id" value={id} />}
      <Field label="Nombre" required>
        <input name="nombre" required defaultValue={valores?.nombre} placeholder="Escáner ventanilla" className={CAMPO} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Ruta en el servidor" required help="Carpeta compartida con el escáner, vista desde el servidor.">
          <input name="ruta" required defaultValue={valores?.ruta} placeholder="/mnt/nas/escaner/ventanilla" className={`${CAMPO} font-mono`} />
        </Field>
      </div>
      <Field label="Responsable" required help="Los documentos que se asignan solos quedan a su nombre.">
        <select name="responsableId" required defaultValue={valores?.responsableId ?? ""} className={CAMPO}>
          <option value="" disabled>
            Seleccione…
          </option>
          {usuarios.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nombre}
            </option>
          ))}
        </select>
      </Field>
      <div className="sm:col-span-4">
        <button className="rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">{boton}</button>
      </div>
    </form>
  );
}
