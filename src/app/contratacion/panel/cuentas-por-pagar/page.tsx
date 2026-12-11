import Link from "next/link";
import { redirect } from "next/navigation";
import { Banknote, Download, Landmark } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederContratacion, puedeMarcarCuentaPagada, veCuentasPorPagar } from "@/lib/permisos";
import { MarcarPagadaBoton } from "@/components/gecon/InformeDelMesAcciones";
import { formatearFecha, formatearFechaHora } from "@/lib/fecha";
import { cuentasPorPagar } from "@/lib/gecon-tesoreria";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { CabeceraTablero, Chip, TarjetaTablero, VacioTablero } from "@/components/tablero";

export const metadata = { title: "Cuentas por pagar · GECON" };

/**
 * Tesorería (pago mensual del CD-CPS): las cuentas que el Subdirector aprobó y que SECOP II aún no muestra pagadas, con
 * lo necesario para girar. La cuenta sale sola cuando SECOP II la marca «Pagado»; si el contrato no está enlazado con SECOP II,
 * Tesorería la marca pagada con la referencia del pago (decisión del 11-dic-2026).
 */
export default async function CuentasPorPagarPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederContratacion(permisos)) redirect("/");
  if (!veCuentasPorPagar(permisos)) {
    return <AccesoRestringido titulo="Cuentas por pagar" volverHref="/contratacion/panel" volverLabel="Volver al panel" />;
  }
  const filas = await cuentasPorPagar(permisos, true);
  const radicadas = filas.filter((f) => f.secop).length;
  const marcaPagadas = puedeMarcarCuentaPagada(permisos);

  return (
    <section className="space-y-4">
      <CabeceraTablero
        antetitulo="Tesorería · pago mensual de prestación de servicios"
        titulo="Cuentas por pagar"
        descripcion="Cuentas que el Subdirector aprobó en GECON. Cada una sale de aquí cuando SECOP II la marca «Pagado»; si el contrato no está enlazado con SECOP II, Tesorería la marca pagada con la referencia del pago."
      />
      <TarjetaTablero
        icon={Banknote}
        tono="verde"
        titulo="Aprobadas, sin pago en SECOP II"
        descripcion={`${filas.length} por pagar · ${radicadas} ya radicadas en SECOP II. GECON lee SECOP II cada noche (sus datos abiertos se publican una vez al día, hacia las 2:00 a. m.) y otra vez al abrir esta bandeja, si la última consulta tiene más de una hora.`}
        contador={filas.length}
        sinRelleno
      >
        {filas.length === 0 ? (
          <VacioTablero>No hay cuentas aprobadas pendientes de pago.</VacioTablero>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-sm">
              <thead className="bg-stone-50 text-left text-xs font-medium text-stone-500">
                <tr>
                  <th className="px-5 py-2">Contrato</th>
                  <th className="px-3 py-2">Contratista</th>
                  <th className="px-3 py-2">Cuenta</th>
                  <th className="px-3 py-2">Aprobada</th>
                  <th className="px-3 py-2">En SECOP II</th>
                  <th className="px-5 py-2">Documentos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filas.map((f) => {
                  const dias = f.diasDesdeAprobacion;
                  const pdf = (p: "CUENTA" | "APROBACION") => `/api/contratacion/expedientes/${f.expedienteId}/informes/${f.clave}/secop?paquete=${p}`;
                  return (
                    <tr key={`${f.expedienteId}-${f.clave}`} className="align-top hover:bg-stone-50">
                      <td className="max-w-[240px] px-5 py-2.5">
                        <Link href={`/contratacion/expedientes/${f.expedienteId}/informes/${f.clave}`} className="font-medium text-cdmb-700 hover:underline">
                          {f.contrato}
                        </Link>
                        <span className="block truncate text-xs text-stone-400" title={f.objeto}>
                          {f.dependencia}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-stone-700">
                        {f.contratista}
                        {f.identificacion && <span className="block text-xs text-stone-400">C.C./NIT {f.identificacion}</span>}
                      </td>
                      <td className="px-3 py-2.5 text-stone-800">
                        n.º {f.numeroCuenta}
                        <span className="block text-xs text-stone-400">
                          mes {f.mes} · {f.rango}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-stone-600">
                        {f.aprobadoEn ? formatearFecha(f.aprobadoEn) : "—"}
                        {dias !== null && (
                          <span className="block">
                            <Chip tono={dias > 5 ? "rojo" : dias > 2 ? "ambar" : "verde"}>{dias === 0 ? "hoy" : `hace ${dias} d`}</Chip>
                          </span>
                        )}
                      </td>
                      <td className="max-w-[260px] px-3 py-2.5 text-xs text-stone-600">
                        {f.secop ? (
                          <span className="text-sky-800">Radicada: {f.secop}</span>
                        ) : f.enlazadoSecop ? (
                          <span className="text-stone-500">Aún no aparece radicada</span>
                        ) : (
                          <span className="text-amber-700">Contrato sin enlace con SECOP II</span>
                        )}
                        {!f.enlazadoSecop && marcaPagadas && (
                          <span className="mt-1.5 block">
                            <MarcarPagadaBoton expedienteId={f.expedienteId} periodo={f.clave} numeroCuenta={f.numeroCuenta} />
                          </span>
                        )}
                        {f.consultadoSecopEn && <span className="block text-stone-400">consultado {formatearFechaHora(f.consultadoSecopEn)}</span>}
                      </td>
                      <td className="px-5 py-2.5 text-xs">
                        <span className="flex flex-col gap-1">
                          {f.certificacionBancariaId ? (
                            <a href={`/api/contratacion-documentos/${f.certificacionBancariaId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-cdmb-700 hover:underline">
                              <Landmark className="h-3.5 w-3.5" aria-hidden />
                              Certificación bancaria
                            </a>
                          ) : (
                            <span className="text-amber-700">Sin certificación bancaria en GECON</span>
                          )}
                          <a href={pdf("CUENTA")} className="inline-flex items-center gap-1 font-medium text-cdmb-700 hover:underline">
                            <Download className="h-3.5 w-3.5" aria-hidden />
                            Cuenta de cobro (PDF)
                          </a>
                          <a href={pdf("APROBACION")} className="inline-flex items-center gap-1 font-medium text-cdmb-700 hover:underline">
                            <Download className="h-3.5 w-3.5" aria-hidden />
                            Aprobación del pago (PDF)
                          </a>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </TarjetaTablero>
    </section>
  );
}
