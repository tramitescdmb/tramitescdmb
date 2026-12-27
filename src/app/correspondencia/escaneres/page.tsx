import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { Printer, Power, Trash2, CircleAlert, RefreshCw, KeyRound } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { Field } from "@/components/Field";
import { formatearFechaHora } from "@/lib/fecha";
import { PROCESO_DIGITALIZACION, revisarCarpeta, revisarMotorEscaner } from "@/lib/digitalizacion";
import { cambiosSinAplicar, claveDe, ipServidor, rutaRed } from "@/lib/escaneres-red";

export const dynamic = "force-dynamic";

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";
const BOTON = "inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50";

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
  const ip = ipServidor();
  // Pendiente hace más de unos minutos: el servicio del servidor no está instalado o no responde.
  const servicioSinRespuesta = cambiosSinAplicar(carpetas);

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={Printer}
        contador={carpetas.length}
        descripcion="Conexión de los escáneres con el SGDEA. Los equipos de cualquier marca guardan lo escaneado en la carpeta que el SIC les crea y el sistema la revisa cada 10 minutos: asigna solo lo que trae el rótulo del radicado o la hoja de digitalización y deja lo demás en la Bandeja de digitalización. Se configura una vez por equipo; quienes escanean no necesitan entrar a esta pantalla."
        accion={
          <form action="/api/sgdea/digitalizacion" method="post">
            <input type="hidden" name="accion" value="revisar" />
            <input type="hidden" name="volver" value="escaneres" />
            <button className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-1.5 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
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
        <Sub>Escáneres conectados</Sub>
        <p className="mt-1 max-w-3xl text-xs text-stone-500">
          Por cada equipo, el SIC crea su carpeta en el almacenamiento de documentos y un acceso de red propio (ruta, usuario y contraseña) que solo atiende a la IP
          del equipo. Esos tres datos se escriben una vez en el escáner. Lo escaneado se toma un minuto después de que el equipo termina de escribirlo y se borra
          de la carpeta una vez guardado en el SGDEA.
        </p>
        {servicioSinRespuesta && (
          <p className="mt-2 flex items-start gap-1.5 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> El servicio de red de los escáneres del servidor no ha respondido. Se instala una sola
            vez en el servidor; mientras tanto los accesos quedan pendientes.
          </p>
        )}
        {carpetas.length > 0 && (
          <div className="mt-3 divide-y divide-stone-100">
            {carpetas.map((c, i) => {
              const e = estados[i]!;
              const clave = configura ? claveDe(c) : null;
              const red = c.recurso ? rutaRed(ip, c.recurso) : null;
              const problemaCarpeta = c.estadoRed === "APLICADO" && !e.existe ? "La carpeta no existe o el almacenamiento no está montado." : null;
              const etiqueta = !c.activo
                ? { texto: "Inactivo", clase: "bg-stone-100 text-stone-600" }
                : c.estadoRed === "ERROR" || problemaCarpeta
                  ? { texto: "Con problema", clase: "bg-red-50 text-red-700" }
                  : !c.recurso
                    ? { texto: "Sin acceso de red (guardar sus datos para crearlo)", clase: "bg-amber-50 text-amber-800" }
                    : c.estadoRed === "APLICADO"
                      ? { texto: "En servicio", clase: "bg-emerald-50 text-emerald-800" }
                      : { texto: "Preparando acceso", clase: "bg-amber-50 text-amber-800" };
              return (
                <div key={c.id} className={`py-3 ${c.activo ? "" : "opacity-70"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-stone-900">{c.nombre}</p>
                      <p className="mt-0.5 text-xs text-stone-500">
                        Responsable: {nombreUsuario.get(c.responsableId) ?? "—"} · equipos: {c.ipEscaner ?? "red local"} · {e.archivos} archivo(s) esperando
                        {c.ultimaRevisionEn ? ` · revisado ${formatearFechaHora(c.ultimaRevisionEn)}` : ""}
                      </p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${etiqueta.clase}`}>{etiqueta.texto}</span>
                  </div>
                  {red && c.activo && (
                    <dl className="mt-2 grid gap-x-4 gap-y-1 rounded-md bg-stone-50 px-3 py-2 text-sm sm:grid-cols-[auto_1fr]">
                      <dt className="text-xs text-stone-500">Ruta de red (SMB)</dt>
                      <dd className="font-mono text-xs text-stone-900">{red}</dd>
                      <dt className="text-xs text-stone-500">Usuario</dt>
                      <dd className="font-mono text-xs text-stone-900">{c.usuarioRed}</dd>
                      <dt className="text-xs text-stone-500">Contraseña</dt>
                      <dd className="text-xs text-stone-900">
                        {clave ? (
                          <details>
                            <summary className="cursor-pointer text-cdmb-700">Mostrar</summary>
                            <span className="font-mono">{clave}</span>
                          </details>
                        ) : (
                          "Solo la ve el administrador del sistema"
                        )}
                      </dd>
                      <dt className="text-xs text-stone-500">Dominio</dt>
                      <dd className="text-xs text-stone-900">Dejar vacío (o WORKGROUP si el equipo lo exige)</dd>
                    </dl>
                  )}
                  {(c.estadoRed === "ERROR" && c.redError) || problemaCarpeta || c.ultimoError ? (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-red-700">
                      <CircleAlert className="h-3.5 w-3.5" aria-hidden /> {problemaCarpeta ?? (c.estadoRed === "ERROR" ? c.redError : c.ultimoError)}
                    </p>
                  ) : null}
                  {configura && (
                    <>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {c.recurso && (
                          <form action="/api/sgdea/digitalizacion" method="post">
                            <input type="hidden" name="accion" value="clave" />
                            <input type="hidden" name="id" value={c.id} />
                            <button className={BOTON}><KeyRound className="h-3.5 w-3.5" aria-hidden /> Nueva contraseña</button>
                          </form>
                        )}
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
                        <summary className="cursor-pointer text-xs font-medium text-cdmb-700">Cambiar nombre, responsable o IP del equipo</summary>
                        <FormularioEquipo accion="editar" id={c.id} valores={c} usuarios={usuarios} boton="Guardar" />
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
            <p className="text-xs font-medium text-stone-700">Agregar escáner</p>
            <FormularioEquipo accion="crear" usuarios={usuarios} boton="Agregar escáner" />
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
        <Sub>Cómo configurar el escáner</Sub>
        <p className="mt-1 max-w-3xl text-xs text-stone-500">
          La carpeta y el acceso los crea el SIC. En el equipo solo se registra un destino de escaneo con la ruta de red, el usuario y la contraseña que aparecen
          arriba; esto se hace una vez, en el panel o la página web del escáner, o en el programa del fabricante.
        </p>
        <div className="mt-3 space-y-2">
          <Paso titulo="Multifuncional o escáner de red">
            <p>
              Abrir en un navegador la página de administración del equipo (su dirección IP), ingresar como administrador del equipo y crear un destino de tipo
              carpeta (SMB) con la ruta de red, el usuario y la contraseña del escáner. Usar «Probar conexión» antes de guardar. Según la marca:
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li><strong>Ricoh:</strong> Web Image Monitor › Libreta de direcciones › Agregar usuario › Carpeta.</li>
              <li><strong>Kyocera:</strong> Command Center RX › Libreta de direcciones › Agregar contacto › SMB.</li>
              <li><strong>Canon:</strong> Remote UI › Libreta de direcciones › Registrar destino › Archivo (SMB).</li>
              <li><strong>HP:</strong> Servidor web incorporado (EWS) › Escanear › Escanear a carpeta de red.</li>
              <li><strong>Xerox:</strong> Embedded Web Server › Libreta de direcciones › Agregar › Red (SMB).</li>
              <li><strong>Konica Minolta:</strong> Web Connection › Registro de destino › SMB.</li>
              <li><strong>Lexmark, Sharp, Brother y otros:</strong> «Escanear a carpeta de red» o «Escanear a SMB».</li>
            </ul>
            <p className="mt-1">
              El servidor acepta SMB 2 o superior. Si «Probar conexión» falla en un equipo antiguo, activar SMB 2/3 en su configuración de red o
              actualizar el firmware; si no lo admite, usar «escanear a correo» hacia una cuenta de correo gestionada.
            </p>
          </Paso>
          <Paso titulo="Escáner de documentos conectado a un computador (USB)">
            <p>
              En el computador, conectar la ruta de red como unidad de red con el usuario y la contraseña del escáner, y crear en el programa del fabricante un
              perfil que guarde los archivos en esa unidad:
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li><strong>Ricoh / Fujitsu serie fi:</strong> PaperStream Capture › nuevo perfil › destino carpeta.</li>
              <li><strong>Kodak Alaris series S e i:</strong> Capture Pro o Smart Touch › tarea › destino archivo en carpeta.</li>
              <li><strong>Canon imageFORMULA DR:</strong> CaptureOnTouch › trabajo › Guardar en carpeta.</li>
              <li><strong>Epson DS:</strong> Document Capture Pro › trabajo › Guardar en carpeta.</li>
              <li><strong>Brother ADS, Avision y otros:</strong> programa del equipo, «Escanear a archivo» con la unidad de red como destino.</li>
            </ul>
            <p className="mt-1">En este caso la IP del escáner es la del computador.</p>
          </Paso>
          <Paso titulo="Ajustes de escaneo recomendados">
            <ul className="list-disc space-y-1 pl-5">
              <li>PDF de varias páginas (un archivo por documento o por lote), sin contraseña.</li>
              <li>300 ppp, blanco y negro o escala de grises; color solo cuando el documento lo requiera.</li>
              <li>Doble cara con omisión de páginas en blanco, si el equipo lo permite.</li>
              <li>Nombre de archivo con fecha y hora, para que dos escaneos no se pisen.</li>
            </ul>
          </Paso>
          <Paso titulo="Prueba">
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


function FormularioEquipo({
  accion,
  id,
  valores,
  usuarios,
  boton,
}: {
  accion: "crear" | "editar";
  id?: string;
  valores?: { nombre: string; responsableId: string; ipEscaner: string | null };
  usuarios: { id: string; nombre: string }[];
  boton: string;
}) {
  return (
    <form action="/api/sgdea/digitalizacion" method="post" className="mt-2 grid gap-3 sm:grid-cols-4">
      <input type="hidden" name="accion" value={accion} />
      {id && <input type="hidden" name="id" value={id} />}
      <Field label="Nombre del escáner" required>
        <input name="nombre" required defaultValue={valores?.nombre} placeholder="Ventanilla" className={CAMPO} />
      </Field>
      <Field label="IP del escáner" help="La IP del equipo, o del computador al que está conectado. Vacío: cualquier equipo de la red local.">
        <input name="ipEscaner" defaultValue={valores?.ipEscaner ?? ""} placeholder="192.168.0.50" className={`${CAMPO} font-mono`} />
      </Field>
      <div className="sm:col-span-2">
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
      </div>
      <div className="sm:col-span-4">
        <button className="rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">{boton}</button>
      </div>
    </form>
  );
}
