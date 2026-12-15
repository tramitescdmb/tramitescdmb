import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Network } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { registrarAccesoDenegadoSeccion } from "@/lib/auditoria-doc";
import { Panel, Sub, TituloSeccion } from "@/components/sgdea/ui";
import { resumenOai } from "@/lib/oai-pmh";
import { resumenCmis } from "@/lib/cmis";
import { formatearFechaHora } from "@/lib/fecha";

export const dynamic = "force-dynamic";

const ENLACE = "font-mono text-xs text-cdmb-700 hover:underline break-all";

export default async function InteroperabilidadPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoSeccion("Interoperabilidad", session, await headers());
    redirect("/correspondencia");
  }
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const base = `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
  const repositorio = process.env.OAI_REPOSITORIO?.trim() || host.replace(/:\d+$/, "");
  const [oai, cmis] = await Promise.all([resumenOai(), resumenCmis()]);
  const oaiUrl = `${base}/api/oai`;
  const cmisUrl = `${base}/api/cmis/browser`;
  const ejemplos = [
    { etiqueta: "Identificación del repositorio", ruta: "?verb=Identify" },
    { etiqueta: "Formatos de metadatos", ruta: "?verb=ListMetadataFormats" },
    { etiqueta: "Conjuntos (dependencias)", ruta: "?verb=ListSets" },
    { etiqueta: "Registros en Dublin Core", ruta: "?verb=ListRecords&metadataPrefix=oai_dc" },
  ];

  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={Network}
        descripcion="Publicación de los metadatos de los expedientes de acceso público con los estándares de interoperabilidad OAI-PMH (cosecha de metadatos) y CMIS de OASIS (acceso a carpetas y documentos). Es de solo lectura: no se publican expedientes clasificados ni reservados, y el contenido de los documentos exige iniciar sesión."
      >
        Interoperabilidad
      </TituloSeccion>

      <div className="grid gap-3 md:grid-cols-2">
        <Panel>
          <div className="flex items-start justify-between gap-2">
            <Sub>OAI-PMH 2.0</Sub>
            <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">En servicio</span>
          </div>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Dirección de cosecha</dt><dd><a href={oaiUrl} className={ENLACE}>{oaiUrl}</a></dd></div>
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Identificador del repositorio</dt><dd className="font-mono text-xs text-stone-900">{repositorio}</dd></div>
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Formato</dt><dd className="text-stone-900">Dublin Core sin calificar (oai_dc)</dd></div>
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Registros publicados</dt><dd className="tabular-nums text-stone-900">{oai.expedientes.toLocaleString("es-CO")} expedientes en {oai.conjuntos.length.toLocaleString("es-CO")} conjuntos</dd></div>
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Dato más antiguo</dt><dd className="text-stone-900">{oai.desde ? formatearFechaHora(oai.desde) : "—"}</dd></div>
          </dl>
          <ul className="mt-3 space-y-1 border-t border-stone-100 pt-3 text-sm">
            {ejemplos.map((e) => (
              <li key={e.ruta} className="flex flex-wrap items-baseline gap-x-2">
                <span className="w-56 shrink-0 text-stone-700">{e.etiqueta}</span>
                <a href={`${oaiUrl}${e.ruta}`} target="_blank" rel="noreferrer" className={ENLACE}>{e.ruta}</a>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel>
          <div className="flex items-start justify-between gap-2">
            <Sub>CMIS 1.1 (enlace Browser, lectura)</Sub>
            <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">En servicio</span>
          </div>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Dirección del servicio</dt><dd><a href={cmisUrl} className={ENLACE}>{cmisUrl}</a></dd></div>
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Repositorio</dt><dd className="font-mono text-xs text-stone-900">sgdea</dd></div>
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Carpetas y documentos</dt><dd className="tabular-nums text-stone-900">{cmis.expedientes.toLocaleString("es-CO")} expedientes con {cmis.documentos.toLocaleString("es-CO")} documentos</dd></div>
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Operaciones</dt><dd className="text-stone-900">Información del repositorio, objeto, hijos, padre y contenido</dd></div>
            <div className="flex gap-2"><dt className="w-40 shrink-0 text-stone-500">Contenido</dt><dd className="text-stone-900">Con sesión iniciada y permiso sobre el archivo</dd></div>
          </dl>
          <ul className="mt-3 space-y-1 border-t border-stone-100 pt-3 text-sm">
            <li className="flex flex-wrap items-baseline gap-x-2"><span className="w-56 shrink-0 text-stone-700">Información del repositorio</span><a href={`${cmisUrl}/sgdea?cmisselector=repositoryInfo`} target="_blank" rel="noreferrer" className={ENLACE}>/sgdea?cmisselector=repositoryInfo</a></li>
            <li className="flex flex-wrap items-baseline gap-x-2"><span className="w-56 shrink-0 text-stone-700">Expedientes de la raíz</span><a href={`${cmisUrl}/sgdea/root?cmisselector=children`} target="_blank" rel="noreferrer" className={ENLACE}>/sgdea/root?cmisselector=children</a></li>
          </ul>
        </Panel>
      </div>

      {oai.conjuntos.length > 0 && (
        <Panel>
          <Sub>Conjuntos publicados</Sub>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-stone-500">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Conjunto (setSpec)</th>
                  <th className="px-2 py-1.5 font-medium">Dependencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {oai.conjuntos.map((c) => (
                  <tr key={c.spec}>
                    <td className="px-2 py-1.5 font-mono text-xs">{c.spec}</td>
                    <td className="px-2 py-1.5">{c.nombre}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
