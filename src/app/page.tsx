import { redirect } from "next/navigation";
import { Archive, CalendarCheck, CalendarDays, CircleCheck, FileBadge, FolderOpen, Inbox, LayoutGrid, LibraryBig, Link2, Mail, MessageSquareWarning, PieChart, TrendingUp } from "lucide-react";
import { verificarSesion as getSession, enMenu, esSoloOferente, obtenerPermisosUsuario, puedePlanearVisitas } from "@/lib/permisos";
import { tableroTramites } from "@/lib/tablero-general";
import { estiloEstado } from "@/lib/estados-expediente-estilo";
import { LineasMensuales } from "@/components/charts/LineasMensuales";
import { Dona } from "@/components/charts/Dona";
import { BarChartHorizontal } from "@/components/charts/BarChartHorizontal";
import { obtenerSeccionesAlertas } from "@/lib/alertas-landing";
import { obtenerAgendaUsuario } from "@/lib/agenda-landing";
import { FilaTablero, Indicador, ListaTablero, TarjetaTablero } from "@/components/tablero";
import { MarcoDashboard, RejillaIndicadores, RejillaTarjetas } from "@/components/inicio/BarraDashboard";
import { tablerosDeModulo } from "@/lib/tableros";
import type { SeccionAlertasModulo } from "@/lib/alertas-landing";
import { sumarDias } from "@/lib/planeador";
import { MiniPlaneador } from "@/components/inicio/MiniPlaneador";
import { BandejaPendientes } from "@/components/inicio/BandejaPendientes";

const ICONO_MODULO: Record<string, typeof Inbox> = {
  "/tramites-ambientales": FileBadge,
  "/correspondencia/panel": Mail,
  "/vital/dashboard": Link2,
  "/historico": Archive,
};

const NOMBRE_CORTO: Record<SeccionAlertasModulo["modulo"], string> = { TRAMITES: "Trámites 2.0", SGDEA: "SGDEA", MEMORANDOS: "Memorandos" };

const SERIES_EVOLUCION = [
  { nombre: "Radicados", color: "#2a78d6" },
  { nombre: "Cerrados", color: "#d16f00" },
];

const TONO_SECCION: Record<SeccionAlertasModulo["modulo"], "cdmb" | "ambar" | "cielo"> = { TRAMITES: "cdmb", SGDEA: "cielo", MEMORANDOS: "cielo" };

export default async function LandingPage({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const { vista } = await searchParams;
  const general = vista === "general";
  const session = await getSession();
  if (!session) redirect("/login");

  // El oferente invitado no tiene inicio: va directo a sus documentos (23-dic-2026).
  if (esSoloOferente(await obtenerPermisosUsuario(session.userId))) redirect("/contratacion/mis-documentos");
  const [secciones, permisos] = await Promise.all([obtenerSeccionesAlertas(session), obtenerPermisosUsuario(session.userId)]);
  const conTramites = secciones.some((s) => s.modulo === "TRAMITES");
  const planificador = puedePlanearVisitas(permisos);
  // GECON es una plataforma aparte: el inicio y el Dashboard no muestran ni consultan sus datos.
  const [agenda, tramites] = await Promise.all([
    conTramites ? obtenerAgendaUsuario(session.userId, planificador) : Promise.resolve(null),
    general && permisos.modulos.has("TRAMITES") && enMenu(permisos, "TRAMITES") ? tableroTramites(permisos) : Promise.resolve(null),
  ]);

  const totalGeneral = secciones.reduce((acc, s) => acc + s.total, 0);
  const hoy = agenda?.hoy;
  const visitasHoy = agenda ? agenda.visitas.filter((v) => v.dia === hoy && v.estado === "PROGRAMADA").length : 0;
  const visitasSemana = agenda && hoy ? agenda.visitas.filter((v) => v.dia >= hoy && v.dia < sumarDias(hoy, 7) && v.estado === "PROGRAMADA").length : 0;
  const modulos = tablerosDeModulo(permisos);

  return (
    <MarcoDashboard
      actual={general ? "/dashboard" : "/"}
      derecha={
        general ? undefined : (
        <p className="text-sm text-stone-500">
          {secciones.length === 0 && permisos.modulos.size === 0
            ? "Sin acceso a módulos. Si debería tenerlo, contacte a un administrador."
            : totalGeneral === 0
              ? "Sin pendientes en sus módulos."
              : `${totalGeneral.toLocaleString("es-CO")} pendiente${totalGeneral === 1 ? "" : "s"} entre sus módulos.`}
        </p>
        )
      }
    >

      {general ? (
        <>
          <RejillaIndicadores>
            <Indicador icon={Inbox} valor={totalGeneral} etiqueta="Pendientes" tono="acento" />
            {secciones.map((s) => (
              <Indicador key={s.modulo} icon={Inbox} valor={s.total} etiqueta={`Pendientes ${NOMBRE_CORTO[s.modulo]}`} tono={TONO_SECCION[s.modulo]} href={s.masLink} />
            ))}
            {tramites && (
              <>
                <Indicador icon={FolderOpen} valor={tramites.enCurso} etiqueta="Expedientes en curso" tono="verde" href="/expedientes" />
                <Indicador icon={MessageSquareWarning} valor={tramites.informacion} etiqueta="Esperando información" tono="rojo" href="/expedientes?estado=INFORMACION_ADICIONAL_REQUERIDA" />
                <Indicador icon={CircleCheck} valor={tramites.resueltos} etiqueta="Expedientes resueltos" tono="neutro" href="/expedientes" />
              </>
            )}
            {agenda && <Indicador icon={CalendarCheck} valor={visitasHoy} etiqueta="Visitas hoy" tono="cdmb" href="/planeador" />}
            {agenda && <Indicador icon={CalendarDays} valor={visitasSemana} etiqueta="Visitas próximos 7 días" tono="cielo" href="/planeador" />}
          </RejillaIndicadores>

          <RejillaTarjetas>
            {tramites && (
              <>
                <TarjetaTablero className="lg:col-span-8" icon={TrendingUp} tono="acento" titulo="Evolución de expedientes en los últimos 12 meses" descripcion="Radicados y cerrados por mes, Trámites ambientales 2.0.">
                  <LineasMensuales series={SERIES_EVOLUCION} datos={tramites.evolucion} vacio="Sin expedientes radicados en los últimos 12 meses." />
                </TarjetaTablero>
                <TarjetaTablero className="lg:col-span-4" icon={PieChart} tono="cielo" titulo="Expedientes por estado" contador={tramites.total}>
                  <Dona
                    unidad="expedientes"
                    vacio="Sin expedientes."
                    segmentos={tramites.porEstado.map((e) => ({
                      etiqueta: estiloEstado(e.clave).etiqueta,
                      valor: e.valor,
                      color: estiloEstado(e.clave).color,
                      href: `/expedientes?estado=${e.clave}`,
                    }))}
                  />
                </TarjetaTablero>
                <TarjetaTablero className="lg:col-span-4" icon={LibraryBig} titulo="Trámites más solicitados" descripcion="Expedientes por tipo de trámite.">
                  <BarChartHorizontal data={tramites.porTramite} emptyMessage="Sin expedientes." />
                </TarjetaTablero>
              </>
            )}
            {modulos.length > 0 && (
              <TarjetaTablero className="lg:col-span-4" icon={LayoutGrid} tono="neutro" titulo="Tableros de módulo" sinRelleno>
                <ListaTablero>
                  {modulos.map((m) => (
                    <FilaTablero key={m.href} href={m.href} icon={ICONO_MODULO[m.href]} titulo={m.label} />
                  ))}
                </ListaTablero>
              </TarjetaTablero>
            )}
          </RejillaTarjetas>
        </>
      ) : (
        <>
          {secciones.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
              <Indicador icon={Inbox} valor={totalGeneral} etiqueta="Pendientes" tono="acento" />
              {agenda && <Indicador icon={CalendarCheck} valor={visitasHoy} etiqueta="Visitas hoy" tono="cdmb" />}
              {agenda && <Indicador icon={CalendarDays} valor={visitasSemana} etiqueta="Próximos 7 días" tono="cielo" />}
            </div>
          )}

          {secciones.length > 0 && <BandejaPendientes secciones={secciones} />}

          {agenda && <MiniPlaneador agenda={agenda} planificador={planificador} />}
        </>
      )}
    </MarcoDashboard>
  );
}
