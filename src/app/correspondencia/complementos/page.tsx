import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Puzzle } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { Panel, TituloSeccion } from "@/components/sgdea/ui";
import { interoperabilidadActiva } from "@/lib/complementos";
import { configuracionOcr, idiomasFaltantes, revisarMotorOcr } from "@/lib/ocr-documentos";
import { configuracionPreservacion, revisarHerramientasPreservacion } from "@/lib/preservacion-pdfa";

export const dynamic = "force-dynamic";

type Estado = "ACTIVO" | "INACTIVO" | "SIN_HERRAMIENTA" | "EN_SERVICIO";
const ETIQUETA: Record<Estado, string> = { ACTIVO: "Activo", INACTIVO: "Inactivo", SIN_HERRAMIENTA: "Herramienta no instalada", EN_SERVICIO: "En servicio" };
const TONO: Record<Estado, string> = { ACTIVO: "bg-emerald-50 text-emerald-800", INACTIVO: "bg-stone-100 text-stone-700", SIN_HERRAMIENTA: "bg-red-50 text-red-700", EN_SERVICIO: "bg-emerald-50 text-emerald-800" };

export default async function ComplementosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoSeccion("Complementos", session, await headers());
    redirect("/correspondencia");
  }
  const sp = await searchParams;
  const [ocr, motor, pres, herramientas, carpetas, cuentas, interop, seriesDisp] = await Promise.all([
    configuracionOcr(),
    revisarMotorOcr(),
    configuracionPreservacion(),
    revisarHerramientasPreservacion(),
    db.carpetaDigitalizacion.groupBy({ by: ["activo"], _count: { _all: true } }),
    db.cuentaCorreoCaptura.groupBy({ by: ["activa"], _count: { _all: true } }),
    interoperabilidadActiva(),
    db.serieDocumental.findMany({
      where: { activo: true, subseries: { some: { disposicionesFinal: { isEmpty: false } } } },
      orderBy: { codigo: "asc" },
      select: { id: true, codigo: true, nombre: true, disposicionAutomatica: true, responsableDisposicionAutomatica: true },
    }),
  ]);
  const ocrListo = motor.disponible && idiomasFaltantes(ocr.idiomas, motor.idiomas).length === 0;
  const n = <T extends { _count: { _all: number } }>(filas: (T & Record<string, unknown>)[], campo: string, valor: boolean) => filas.find((f) => f[campo] === valor)?._count._all ?? 0;

  const filas: { clave: string | null; nombre: string; descripcion: string; estado: Estado; detalle: string; gestionar: string | null; activo?: boolean }[] = [
    {
      clave: "ocr",
      nombre: "Reconocimiento de texto (OCR)",
      descripcion: "Reconoce el texto de los PDF escaneados y las imágenes para la búsqueda por contenido.",
      estado: !ocrListo ? "SIN_HERRAMIENTA" : ocr.activo ? "ACTIVO" : "INACTIVO",
      detalle: motor.disponible ? (motor.version ?? "") : "Tesseract",
      gestionar: "/correspondencia/reconocimiento-texto",
      activo: ocr.activo,
    },
    {
      clave: "preservacion",
      nombre: "Conversión a PDF/A",
      descripcion: "Genera la copia de preservación a largo plazo de cada documento, sin modificar el original.",
      estado: !herramientas.listo ? "SIN_HERRAMIENTA" : pres.activo ? "ACTIVO" : "INACTIVO",
      detalle: herramientas.ghostscript.version ? `Ghostscript ${herramientas.ghostscript.version}${herramientas.libreoffice.disponible ? " · LibreOffice" : ""}` : "Ghostscript",
      gestionar: "/correspondencia/formatos-preservacion",
      activo: pres.activo,
    },
    {
      clave: "escaneres",
      nombre: "Digitalización desde escáneres",
      descripcion: "Recibe lo escaneado en los multifuncionales de red y lo asigna por código de barras.",
      estado: n(carpetas, "activo", true) > 0 ? "ACTIVO" : "INACTIVO",
      detalle: `${n(carpetas, "activo", true)} equipo(s) activo(s) de ${n(carpetas, "activo", true) + n(carpetas, "activo", false)}`,
      gestionar: "/correspondencia/escaneres",
      activo: n(carpetas, "activo", true) > 0,
    },
    {
      clave: "correo",
      nombre: "Radicación por correo electrónico",
      descripcion: "Radica los correos que llegan a las carpetas de captura de cada cuenta.",
      estado: n(cuentas, "activa", true) > 0 ? "ACTIVO" : "INACTIVO",
      detalle: `${n(cuentas, "activa", true)} cuenta(s) activa(s) de ${n(cuentas, "activa", true) + n(cuentas, "activa", false)}`,
      gestionar: "/correspondencia/cuentas-correo",
      activo: n(cuentas, "activa", true) > 0,
    },
    {
      clave: "interoperabilidad",
      nombre: "Interoperabilidad (OAI-PMH y CMIS)",
      descripcion: "Publica los metadatos de los expedientes de acceso público, en solo lectura.",
      estado: interop ? "EN_SERVICIO" : "INACTIVO",
      detalle: "OAI-PMH 2.0 · CMIS 1.1",
      activo: interop,
      gestionar: "/correspondencia/interoperabilidad",
    },
  ];

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={Puzzle}
        descripcion="Complementos del SGDEA: aplicativos y herramientas que se instalan en el servidor y se activan o desactivan sin intervenir el sistema. Activar o desactivar los equipos de digitalización y las cuentas de correo actúa sobre todos a la vez. Un complemento desactivado conserva su configuración y sus resultados anteriores; solo deja de procesar documentos nuevos."
      >
        Complementos
      </TituloSeccion>

      {sp.ok && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-stone-500">
              <tr>
                <th className="px-2 py-1.5 font-medium">Complemento</th>
                <th className="px-2 py-1.5 font-medium">Estado</th>
                <th className="px-2 py-1.5 font-medium">Herramienta o cobertura</th>
                <th className="px-2 py-1.5 font-medium"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filas.map((f) => (
                <tr key={f.nombre} className="align-top">
                  <td className="px-2 py-2">
                    <p className="font-medium text-stone-900">{f.nombre}</p>
                    <p className="text-xs text-stone-500">{f.descripcion}</p>
                  </td>
                  <td className="px-2 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONO[f.estado]}`}>{ETIQUETA[f.estado]}</span></td>
                  <td className="px-2 py-2 text-xs text-stone-700">{f.detalle}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right">
                    <span className="inline-flex items-center gap-2">
                      {f.clave && permisos.esAdmin && (
                        <form action="/api/sgdea/complementos" method="post">
                          <input type="hidden" name="clave" value={f.clave} />
                          <input type="hidden" name="activo" value={f.activo ? "0" : "1"} />
                          <button className="rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50">{f.activo ? "Desactivar" : "Activar"}</button>
                        </form>
                      )}
                      {f.gestionar && <Link prefetch={false} href={f.gestionar} className="text-xs font-medium text-cdmb-700 hover:underline">Configurar</Link>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 border-t border-stone-100 pt-3 text-xs text-stone-500">
          Los desarrollos propios y las actualizaciones se despliegan desde la rama principal del repositorio: el servidor los instala solo, con copia previa de la base de datos y vuelta atrás automática si algo falla. Las herramientas del servidor se instalan una vez, según el manual de instalación.
        </p>
      </Panel>

      <Panel>
        <h2 className="text-sm font-semibold text-stone-900">Disposición final automática por serie</h2>
        <p className="mb-3 mt-1 text-xs text-stone-500">
          Cuando está activa, el sistema ejecuta la disposición final vencida de la serie sin intervención. Las eliminaciones y selecciones quedan en un acta a nombre del responsable indicado. Respeta los aplazamientos, las transferencias sin confirmar y los documentos archivados en un expediente. Por defecto está desactivada y la disposición se confirma a mano.
        </p>
        {seriesDisp.length === 0 ? (
          <p className="text-sm text-stone-500">No hay series con disposición final definida en la TRD.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-stone-500">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Serie</th>
                  <th className="px-2 py-1.5 font-medium">Estado</th>
                  <th className="px-2 py-1.5 font-medium">Responsable del acta</th>
                  <th className="px-2 py-1.5 font-medium"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {seriesDisp.map((sr) => (
                  <tr key={sr.id} className="align-top">
                    <td className="px-2 py-2"><span className="font-medium text-stone-900">{sr.codigo}</span> <span className="text-stone-700">{sr.nombre}</span></td>
                    <td className="px-2 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${sr.disposicionAutomatica ? TONO.ACTIVO : TONO.INACTIVO}`}>{sr.disposicionAutomatica ? "Automática" : "Manual"}</span></td>
                    <td className="px-2 py-2" colSpan={2}>
                      {permisos.esAdmin ? (
                        <form action="/api/sgdea/complementos/disposicion-automatica" method="post" className="flex flex-wrap items-center gap-2">
                          <input type="hidden" name="serieId" value={sr.id} />
                          <input type="hidden" name="activa" value={sr.disposicionAutomatica ? "0" : "1"} />
                          <input name="responsable" defaultValue={sr.responsableDisposicionAutomatica ?? ""} placeholder="Nombre y cargo" aria-label="Responsable del acta" className="w-64 rounded-md border border-stone-200 px-2 py-1 text-xs" />
                          <button className="rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50">{sr.disposicionAutomatica ? "Pasar a manual" : "Activar"}</button>
                        </form>
                      ) : (
                        <span className="text-xs text-stone-700">{sr.responsableDisposicionAutomatica ?? "—"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
