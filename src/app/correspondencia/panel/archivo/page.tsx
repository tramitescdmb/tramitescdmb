import { enlacePanel } from "@/lib/sgdea-panel-enlaces";
import { redirect } from "next/navigation";
import { FolderOpen, FolderCheck, Files, Handshake, ArrowRightLeft, Table2, FolderPlus, FileStack, Building2, FolderTree } from "lucide-react";
import { ColumnasApiladas } from "@/components/charts/ColumnasApiladas";
import { BarrasConEnlace } from "@/components/sgdea/IndicadoresRadicados";
import { graficasArchivoSgdea } from "@/lib/sgdea-graficas";
import { COLOR_TIPO_RADICADO } from "@/lib/sgdea-colores-graficas";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia } from "@/lib/permisos";
import { obtenerPanelArchivoVista } from "@/lib/correspondencia-panel";
import { CabeceraTablero, EnlaceTablero, Indicador, TarjetaTablero } from "@/components/tablero";

export default async function PanelArchivoVistaPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");

  const [ex, g] = await Promise.all([obtenerPanelArchivoVista(permisos), graficasArchivoSgdea()]);

  return (
    <section className="space-y-4">
      <CabeceraTablero titulo="Resumen de archivo" descripcion="Expedientes, préstamos y retención documental.">
        <Indicador icon={FolderOpen} valor={ex.abiertos} etiqueta="Abiertos" tono="cdmb" href={enlacePanel("/correspondencia/expedientes", { estado: "ABIERTO" })} />
        <Indicador icon={FolderCheck} valor={ex.cerrados} etiqueta="Cerrados" tono="verde" href={enlacePanel("/correspondencia/expedientes", { estado: "CERRADO" })} />
        <Indicador icon={Files} valor={ex.documentos} etiqueta="Documentos" tono="neutro" />
        <Indicador icon={Handshake} valor={ex.conPrestamoActivo} etiqueta="Préstamos activos" tono={ex.conPrestamoActivo > 0 ? "ambar" : "neutro"} href={enlacePanel("/correspondencia/expedientes", { prestamo: "activo" })} />
      </CabeceraTablero>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TarjetaTablero icon={FolderPlus} tono="acento" titulo="Expedientes abiertos por mes" descripcion="Últimos 12 meses">
          <ColumnasApiladas datos={g.expedientesPorMes} ancho={520} alto={220} vacio="Sin expedientes abiertos en los últimos 12 meses." />
        </TarjetaTablero>
        <TarjetaTablero icon={FileStack} tono="cielo" titulo="Documentos incorporados por mes" descripcion="Últimos 12 meses">
          <ColumnasApiladas
            datos={g.documentosPorMes}
            series={[{ nombre: "Documentos", color: COLOR_TIPO_RADICADO.ENVIADA }]}
            ancho={520} alto={220}
            vacio="Sin documentos incorporados en los últimos 12 meses."
          />
        </TarjetaTablero>
        <TarjetaTablero icon={Building2} tono="cielo" titulo="Expedientes por dependencia" contador={ex.total}>
          <BarrasConEnlace
            total={ex.total}
            vacio="Sin expedientes."
            datos={g.porDependencia.map((d) => ({ etiqueta: d.etiqueta, valor: d.valor, href: enlacePanel("/correspondencia/expedientes", { dependenciaId: d.id }) }))}
          />
        </TarjetaTablero>
        <TarjetaTablero icon={FolderTree} tono="violeta" titulo="Expedientes por serie" contador={ex.total}>
          <BarrasConEnlace
            total={ex.total}
            vacio="Sin expedientes clasificados."
            datos={g.porSerie.map((d) => ({ etiqueta: d.etiqueta, valor: d.valor, href: enlacePanel("/correspondencia/expedientes", { serieId: d.id }), color: COLOR_TIPO_RADICADO.ENVIADA }))}
          />
        </TarjetaTablero>
      </div>

      {ex.esAdmin && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <TarjetaTablero
            icon={ArrowRightLeft}
            tono="cielo"
            titulo="Transferencias a archivo central"
            descripcion="El detalle, con fechas, está en Disposición final."
            accion={<EnlaceTablero href="/correspondencia/disposicion">Disposición final</EnlaceTablero>}
          >
            <dl className="grid grid-cols-3 gap-4">
              <div>
                <dt className="text-[11px] text-stone-400">Registradas</dt>
                <dd className="text-lg font-semibold tabular-nums text-stone-800">{ex.transferencias.total}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-stone-400">Confirmadas</dt>
                <dd className="text-lg font-semibold tabular-nums text-emerald-700">{ex.transferencias.confirmadas}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-stone-400">Sin confirmar</dt>
                <dd className="text-lg font-semibold tabular-nums text-amber-700">{ex.transferencias.sinConfirmar}</dd>
              </div>
            </dl>
          </TarjetaTablero>
          <TarjetaTablero
            icon={Table2}
            tono="violeta"
            titulo="Tabla de Retención Documental"
            descripcion="Tamaño actual de la TRD vigente."
            accion={<EnlaceTablero href="/correspondencia/admin">Administrar TRD</EnlaceTablero>}
          >
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-[11px] text-stone-400">Series vigentes</dt>
                <dd className="text-lg font-semibold tabular-nums text-stone-800">{ex.trd.seriesVigentes}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-stone-400">Subseries activas</dt>
                <dd className="text-lg font-semibold tabular-nums text-stone-800">{ex.trd.subseriesActivas}</dd>
              </div>
            </dl>
          </TarjetaTablero>
        </div>
      )}
    </section>
  );
}
