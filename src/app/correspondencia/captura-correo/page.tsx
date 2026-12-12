import { redirect } from "next/navigation";
import { Mail } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeRadicar } from "@/lib/permisos";
import { listarDependenciasActivas } from "@/lib/dependencias";
import { listarSeriesVigentes } from "@/lib/trd";
import { subserieBuscable } from "@/lib/trd-presentacion";
import { TituloSeccion } from "@/components/sgdea/ui";
import { CapturaCorreoForm } from "@/components/sgdea/CapturaCorreoForm";
import { MAX_CORREOS_POR_CARGA, TAMANO_MAXIMO_CORREO_MB } from "@/lib/captura-correo";

export const dynamic = "force-dynamic";

export default async function CapturaCorreoPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!puedeRadicar(await obtenerPermisosUsuario(session.userId))) redirect("/correspondencia");
  const [dependencias, series] = await Promise.all([listarDependenciasActivas(), listarSeriesVigentes()]);
  return (
    <div className="space-y-4">
      <TituloSeccion
        icon={Mail}
        descripcion="Registra mensajes de correo electrónico como radicados. Cada mensaje, con sus adjuntos, queda como un solo documento; del encabezado se toman remitente, destinatarios, fecha y asunto."
      >
        Captura de correo electrónico
      </TituloSeccion>
      <CapturaCorreoForm
        dependencias={dependencias.map((d) => ({ id: d.id, nombre: d.nombre }))}
        series={series.map((s) => ({ id: s.id, codigo: s.codigo, nombre: s.nombre, dependenciaId: s.dependenciaId, dependenciaNombre: s.dependencia?.nombre ?? null, subseries: s.subseries.map(subserieBuscable) }))}
        maxMb={TAMANO_MAXIMO_CORREO_MB}
        maxCorreos={MAX_CORREOS_POR_CARGA}
      />
    </div>
  );
}
