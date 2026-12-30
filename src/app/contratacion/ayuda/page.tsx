import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  Briefcase,
  Users,
  FileCheck2,
  PenLine,
  ShieldCheck,
  UserSquare2,
  Link2,
  Search,
  Scale,
  LayoutDashboard,
  Settings2,
  Send,
  FileStack,
} from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederContratacion } from "@/lib/permisos";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { ETIQUETA_ROL_CONTRATACION, ETIQUETA_ETAPA } from "@/lib/contratacion";
import { BotonImprimir } from "@/components/BotonImprimir";
import { AyudaTabs } from "@/components/sgdea/AyudaTabs";
import { SeccionesMenu } from "@/components/SeccionesMenu";

const TONO: Record<string, string> = {
  cdmb: "border-cdmb-200 bg-cdmb-50 text-cdmb-700",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-700",
  amber: "border-amber-200 bg-amber-50 text-amber-700",
  stone: "border-stone-200 bg-stone-100 text-stone-500",
  red: "border-red-200 bg-red-50 text-red-700",
};

function Chip({ tono, children }: { tono: keyof typeof TONO; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-sm border px-2 py-0.5 font-mono text-[10.5px] font-medium ${TONO[tono]}`}>
      {children}
    </span>
  );
}

function Seccion({
  n,
  id,
  icono: Icono,
  titulo,
  admin,
  children,
}: {
  n: number;
  id: string;
  icono: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  titulo: string;
  admin?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-4 rounded-2xl border border-stone-200 bg-white shadow-soft p-5 print:break-inside-avoid print:border-stone-200">
      <div className="mb-3 flex flex-wrap items-center gap-2.5 border-b border-stone-100 pb-3">
        <span className="flex h-6 w-6 flex-none items-center justify-center rounded-md bg-cdmb-200 text-[11px] font-bold text-cdmb-950">{n}</span>
        <Icono className="h-4 w-4 flex-none text-cdmb-600" aria-hidden />
        <h3 className="text-sm font-semibold text-stone-900">{titulo}</h3>
        {admin && <Chip tono="stone">Administrador / Jefe de Contratación</Chip>}
      </div>
      <div className="space-y-3 text-sm text-stone-600">{children}</div>
    </section>
  );
}

function Tabla({ encabezados, children }: { encabezados: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-stone-100">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-stone-200 bg-stone-50 text-left text-stone-500">
            {encabezados.map((h) => (
              <th key={h} className="py-1.5 px-2.5">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">{children}</tbody>
      </table>
    </div>
  );
}

export default async function ContratacionAyudaPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const [permisos, config] = await Promise.all([obtenerPermisosUsuario(session.userId), getConfiguracionSitio()]);
  if (!puedeAccederContratacion(permisos)) redirect("/contratacion");

  const grupoGeneral = (
    <>
      <Seccion n={1} id="alcance" icono={Briefcase} titulo="Alcance del módulo">
        <p>
          GECON (Gestión de Expedientes de Contratación) administra el expediente digital de cada contrato: documentos, etapas,
          firmas y contratista, conforme al Manual de Contratación y de Supervisión o Interventoría A-BS-MA01.
        </p>
        <p>
          El proceso se publica y adjudica en SECOP II. Los CDP, las modificaciones al PAA y la validación jurídica de cuantías y
          modalidades se gestionan en sus plataformas; en GECON se cargan como soporte.
        </p>
      </Seccion>

      <Seccion n={2} id="roles" icono={Users} titulo="Roles">
        <Tabla encabezados={["Rol", "Puede", "No puede"]}>
          <tr>
            <td className="px-2.5 py-1.5"><strong>{ETIQUETA_ROL_CONTRATACION.ADMINISTRADOR_CONTRATACION}</strong></td>
            <td className="px-2.5 py-1.5">Todas las funciones del módulo.</td>
            <td className="px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>{ETIQUETA_ROL_CONTRATACION.JEFE_CONTRATACION}</strong></td>
            <td className="px-2.5 py-1.5">Crear expedientes; vincular contratista y supervisores; aprobar y retroceder etapas; editar o eliminar documentos sin registro en la bitácora; eliminar expedientes y solicitudes de prestación de servicios sin aceptar; administrar contratistas e importarlos por CSV; administrar el catálogo de requisitos.</td>
            <td className="px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>{ETIQUETA_ROL_CONTRATACION.FUNCIONARIO_CONTRATACION}</strong></td>
            <td className="px-2.5 py-1.5">Crear expedientes (queda asignado a ellos). En los que le asignan, en cualquier etapa: cargar, editar o eliminar documentos (con registro en la bitácora), validar los de Precontractual, editar datos generales, vincular el contratista y asignar firmantes. Registrar contratistas y consultar los de sus expedientes. Ver el tablero de sus contratos.</td>
            <td className="px-2.5 py-1.5">Ver expedientes no asignados, asignar supervisores o personal, aprobar etapas, editar sin registro en la bitácora, eliminar expedientes o importar contratistas.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>{ETIQUETA_ROL_CONTRATACION.JEFE_DEPENDENCIA}</strong></td>
            <td className="px-2.5 py-1.5">Ver los expedientes de su dependencia, de sus grupos y de las dependencias a su cargo (Reglas del proceso → Dependencias que aprueban) y su tablero de contratos y recursos, validar los documentos de Precontractual, asignar firmantes y firmar lo que le asignen.</td>
            <td className="px-2.5 py-1.5">Ver expedientes de otras dependencias, cargar documentos o gestionar etapas.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>{ETIQUETA_ROL_CONTRATACION.SUPERVISOR_INTERVENTOR}</strong></td>
            <td className="px-2.5 py-1.5">En los expedientes que supervisa: ver todas las etapas, cargar, editar o eliminar documentos (con registro, salvo en Precontractual) y asignar firmantes a lo que cargue el contratista (asignarlos marca el documento como que requiere firma). Ver el tablero de sus contratos.</td>
            <td className="px-2.5 py-1.5">Ver otros expedientes, validar documentos, editar los datos generales, cambiar el contratista, aprobar etapas o eliminar el expediente.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>{ETIQUETA_ROL_CONTRATACION.CONTRATISTA}</strong></td>
            <td className="px-2.5 py-1.5">
              Ver sus expedientes desde la etapa Contractual, también los terminados y cerrados (filtro «Terminados»), cargar sus documentos (con la marca «Requiere firma» como aviso para el supervisor) y firmar lo asignado en Contractual y Postcontractual.
            </td>
            <td className="px-2.5 py-1.5">
              Ver, descargar, cargar o firmar documentos de Precontractual; ver contratos de otros o asignar firmantes
              (lo hacen el supervisor o el personal de contratación).
            </td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>{ETIQUETA_ROL_CONTRATACION.UNIDAD_GESTORA}</strong></td>
            <td className="px-2.5 py-1.5">En los expedientes de su dependencia y sus grupos: ver todas las etapas, cargar documentos en Precontractual y Contractual y poner al jefe como firmante.</td>
            <td className="px-2.5 py-1.5">Ver otras dependencias, validar, editar datos, firmar por el jefe o aprobar etapas.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>{ETIQUETA_ROL_CONTRATACION.SERVIDOR_DESIGNADO}</strong></td>
            <td className="px-2.5 py-1.5">Ver todos los expedientes, crear expedientes, editar datos (numerar el contrato), validar documentos de Precontractual, asignar el profesional líder y los firmantes, cargar documentos en cualquier etapa y registrar contratistas.</td>
            <td className="px-2.5 py-1.5">Aprobar o retroceder etapas, editar sin registro en la bitácora, eliminar expedientes o administrar el catálogo.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">
              <strong>
                {ETIQUETA_ROL_CONTRATACION.TALENTO_HUMANO}, {ETIQUETA_ROL_CONTRATACION.BANCO_PROYECTOS} y {ETIQUETA_ROL_CONTRATACION.PRESUPUESTO}
              </strong>
            </td>
            <td className="px-2.5 py-1.5">Ver y cargar documentos solo en los expedientes donde tienen o tuvieron una tarea: certificación de personal idóneo, registro de proyecto, CDP y RP.</td>
            <td className="px-2.5 py-1.5">Ver otros expedientes, validar, editar datos o asignar firmantes.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>{ETIQUETA_ROL_CONTRATACION.TESORERIA}</strong></td>
            <td className="px-2.5 py-1.5">
              Recibir el aviso de cada cuenta del pago mensual que aprueba el Subdirector y verla en «Prestación de servicios → Cuentas por pagar», con la cuenta de cobro, el
              acta y la certificación bancaria del contratista; consultar esos contratos; marcar pagada una cuenta de un contrato sin enlace con SECOP II.
            </td>
            <td className="px-2.5 py-1.5">Cargar, firmar o modificar documentos, o ver contratos sin cuentas aprobadas.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>{ETIQUETA_ROL_CONTRATACION.CONSULTA}</strong></td>
            <td className="px-2.5 py-1.5">Ver todos los expedientes, con sus etapas, y el tablero.</td>
            <td className="px-2.5 py-1.5">Modificar cualquier cosa.</td>
          </tr>
        </Tabla>
        <p className="text-xs text-stone-400">
          Una persona puede tener varios roles; el de Contratista también se combina con otros. En su propio contrato solo actúa como
          contratista.
        </p>
        <p className="text-xs text-stone-400">
          Para ingresar a GECON la persona necesita el módulo activo en su ficha de <em>Usuarios</em> y un rol de contratación.
          Quien queda registrado como contratista recibe ambos de forma automática.
        </p>
      </Seccion>
    </>
  );

  const grupoExpediente = (
    <>
      <Seccion n={3} id="etapas" icono={FileCheck2} titulo="Etapas del expediente">
        <p>
          Un contrato es un solo expediente en las tres etapas ({ETIQUETA_ETAPA.PRECONTRACTUAL} → {ETIQUETA_ETAPA.CONTRACTUAL} →{" "}
          {ETIQUETA_ETAPA.POSTCONTRACTUAL}). Los documentos se cargan en la etapa actual; las siguientes se ven bloqueadas y las
          completadas quedan en solo lectura.
        </p>
        <p>
          Administrador, Jefe y Personal de Contratación pueden adelantar documentos en cualquier etapa de los expedientes a su
          cargo; la etapa aparece marcada «(aún no alcanzada)». El supervisor ve todas las etapas de los expedientes que supervisa.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Para pasar a Contractual el contratista debe estar vinculado a su usuario.</li>
          <li>Si faltan documentos obligatorios, el sistema los lista y permite continuar.</li>
          <li>Retroceder una etapa reabre la anterior y, si el expediente estaba cerrado, lo reabre.</li>
        </ul>
        <p>
          <strong>Soportes presupuestales.</strong> El CDP se exige en Precontractual, antes de comprometer recursos (Ley 80, art. 25,
          num. 6). El RP se exige en Contractual como requisito de ejecución, junto con la aprobación de garantías y la designación de
          supervisor (Ley 80, art. 41; Manual, pág. 104). Aplican a todas las modalidades.
        </p>
        <p>
          <strong>Liquidación.</strong> El acta de liquidación es obligatoria salvo en prestación de servicios profesionales y de
          apoyo a la gestión y en compraventa, donde queda como opcional; si esos contratos terminan anticipadamente, se liquidan. Plazos
          del Manual (cap. 10): mutuo acuerdo dentro de los 6 meses siguientes a la terminación, unilateral dentro de los 2 meses
          siguientes y, vencidos ambos, hasta 2 años más. Terminado el plazo, el expediente muestra la fase vigente con su fecha límite y
          los días que faltan, y el inicio la lista en los pendientes hasta que se cargue el acta (A-BS-FO135). El acta de recibo
          definitivo y pago final es la A-BS-FO126, salvo en obra, que usa la A-BS-FO129.
        </p>
        <p>
          <strong>Paso a Postcontractual en prestación de servicios (CD-CPS).</strong> El Jefe de Contratación cierra Contractual cuando
          todos los meses del contrato tienen el pago aprobado por el Subdirector y SECOP II los muestra pagados (antes de revisar,
          GECON consulta SECOP II al momento). Los documentos de cada mes ya los exige su informe, así que no se revisan uno por uno. Si
          el contrato no está enlazado con SECOP II, GECON no puede ver los pagos y pide un motivo, que queda en el historial. Al día
          siguiente de vencer el plazo, GECON avisa una vez al supervisor, a la Unidad Gestora y al Jefe de Contratación con lo que
          falta (aviso «Contrato con el plazo vencido» de la matriz de correos).
        </p>
      </Seccion>

      <Seccion n={4} id="checklist" icono={FileCheck2} titulo="Checklist de documentos">
        <p>
          Cada etapa muestra el catálogo de documentos del Manual A-BS-MA01 cruzado con lo cargado: primero los obligatorios, luego
          los opcionales. El catálogo depende de la modalidad y del <strong>tipo de contrato</strong>: los de obra piden el informe de
          supervisión para obra pública (A-BS-FO117) y el acta de mayores y menores cantidades; los demás, el informe de supervisión
          (A-BS-FO116). Los marcados <Chip tono="cdmb">Se gestiona en SECOP II</Chip> admiten cargar el soporte. También se
          pueden cargar documentos fuera del catálogo.
        </p>
        <p>
          El registro presupuestal (RP) y la designación del supervisor (A-BS-FO74) son requisitos de ejecución del contrato (Manual
          A-BS-MA01, num. 6.2.7.7): se cargan en Precontractual, antes del acta de inicio. En contratación directa CD-CPS el acta de inicio
          es la de esos contratos, A-BS-FO112; en los demás, la A-BS-FO124.
        </p>
        <p>
          La Hoja de vida SIGEP, exigida en Precontractual, aparece resaltada. Solo los documentos de Precontractual se
          <strong>validan</strong>: lo hacen el Personal de Contratación asignado, el Jefe de Contratación o el jefe de la dependencia
          solicitante. Desde Contractual los documentos no se validan: se firman (supervisor, contratista y demás firmantes que se
          asignen). En Precontractual firma cualquier funcionario asignado (jefe de contratación, jefe de dependencia, director…), nunca
          el contratista; en Contractual y Postcontractual el contratista también firma cuando se le asigna.
        </p>
        <p>
          Cada carga, edición, eliminación o validación queda en una cadena de hash, visible al final del expediente en
          «Trazabilidad de los documentos». Las acciones de Administrador y Jefe de Contratación no se registran en ella (sección 5).
        </p>
        <p>
          <strong>Requisitos por periodo.</strong> El informe de supervisión (A-BS-FO116), el informe de cumplimiento (A-BS-FO132),
          el acta de recibo de pago parcial (A-BS-FO127) y, en obra, el informe de supervisión para obra pública (A-BS-FO117) se cargan por cada mes del
          contrato, según sus fechas de inicio y fin, junto con el soporte de pago de aportes al Sistema de Seguridad Social Integral
          (planilla PILA, Ley 789 de 2002, art. 50; Ley 1150 de 2007, art. 23). Cada periodo se radica desde el día siguiente a su
          cierre. Ejemplo: el contrato 210-17017-8, del 28 de julio al 12 de diciembre de 2026, tiene seis periodos (28–31 jul, agosto,
          septiembre, octubre, noviembre y 1–12 dic). Si cambian las
          fechas, los periodos se recalculan y los informes de meses que desaparecen se conservan aparte.
        </p>
        <p>
          <strong>Informe del mes (prestación de servicios, CD-CPS).</strong> GECON prepara y firma; SECOP II radica y paga. En la ficha,
          «Pago mensual: informe de cada mes» abre una pantalla por mes. El contratista carga su informe de cumplimiento (A-BS-FO132, que
          firma) y la planilla con su verificación, registra el número y la fecha de pago, carga las evidencias de cada obligación del
          contrato (hasta 10 MB por archivo; o la marca «sin actividad» con una nota) y envía el informe al supervisor. Las obligaciones las
          registra el supervisor en la ficha («Obligaciones del contratista») con el acta de inicio; con informes ya enviados, solo las
          cambia el Jefe de Contratación. El supervisor
          verifica la planilla, firma el FO132, carga y firma su informe (A-BS-FO116), carga el control de procesos (E-GE-FO02) y lo marca
          revisado, o lo devuelve con el motivo. La Unidad Gestora carga el documento equivalente (lo firma el contratista) y, con el
          informe revisado, el acta de recibo y pago parcial (A-BS-FO127), que firman el supervisor, el contratista y, al final, el
          Subdirector: con su firma queda aprobado el pago, o lo rechaza con el motivo y el informe vuelve al contratista. GECON pide
          solo esas firmas y avisa por correo en cada paso. Con el pago aprobado, la sección «Para SECOP II» descarga dos PDF con los
          documentos firmados: la cuenta de cobro (documento equivalente, informe de cumplimiento y planilla; n.º de factura = el
          consecutivo del mes, p. ej. 002), que el contratista radica en SECOP II con el ZIP de evidencias que arma GECON (una carpeta por obligación; queda guardado en
          la Corporación), y la
          aprobación del pago (acta e informe de supervisión), que la entidad adjunta allá al aprobarla. Lo enviado ya no se cambia
          salvo que el supervisor lo devuelva o el Subdirector rechace el pago. Cada noche GECON consulta SECOP II y anota en el informe la
          cuenta radicada y su pago (con el contrato enlazado, nadie lo marca a mano); cuando queda «Pagado», avisa al contratista y al supervisor. Tesorería recibe el aviso
          de cada cuenta aprobada en el momento y la ve en «Prestación de servicios → Cuentas por pagar» hasta que SECOP II la marca pagada (si el contrato no está
          enlazado con SECOP II, Tesorería la marca pagada con el comprobante o la referencia del pago). En «Prestación de servicios →
          Seguimiento CD-CPS», «Pago mensual» muestra en qué mes va cada contrato y quién lo tiene. El último mes se paga con el acta de
          recibo definitivo y pago final (A-BS-FO126) en lugar del FO127, con las mismas firmas; esa acta es también la de Postcontractual
          y no se carga dos veces.
        </p>
        <p>
          Para situaciones fuera del calendario mensual (por ejemplo, una suspensión) se crea un <strong>espacio eventual</strong>{" "}
          con nombre propio. Lo crea quien gestiona el expediente; el contratista carga en él su documento.
        </p>
        <p>
          <strong>Modificaciones.</strong> Las actas de adición, prórroga, modificación o aclaración, suspensión y reinicio, cesión y
          terminación anticipada se cargan en la etapa Contractual como cualquier documento del catálogo, junto con el CDP y el RP de la
          adición cuando la hay, para su custodia y firma. El plazo, el valor y el contratista vigentes no se calculan en GECON: llegan de
          SECOP II, que también muestra cada modificación en el panel del expediente. Cargar el acta de terminación (A-BS-FO131) marca el
          contrato como terminado anticipadamente y vuelve obligatoria la liquidación.
        </p>
        <p>
          <strong>Cierre en prestación de servicios (CD-CPS).</strong> En Postcontractual la ficha dice qué falta y quién lo hace. Sin
          terminación anticipada no se requiere liquidación. La evaluación del proveedor (A-BS-FO133) va con la última cuenta: el
          supervisor la carga en el informe del último mes (sin ella no lo marca revisado), GECON pide su firma y la del contratista
          (sin esta no se aprueba el último pago) y va en el PDF «Aprobación del pago»; si no se cargó allí, se carga en
          Postcontractual. Al cargar el acta de cierre del expediente (A-BS-FO134), que prepara Contratación,
          pide la firma del Jefe de Contratación. En prestación de servicios las garantías se piden solo si el estudio previo lo dice
          (A-BS-PR29, act. 26), y para cerrar el expediente solo deben estar vencidas las de calidad, estabilidad y mantenimiento
          (Manual A-BS-MA01, cap. 10). Si SECOP II muestra una póliza vigente, la ficha lo avisa para revisarla; no impide el cierre.
        </p>
        <p>
          <strong>Modalidad y tipo de contrato.</strong> El tipo de contrato se elige entre los que admite la modalidad: el concurso de
          méritos es solo para consultoría e interventoría, que no se seleccionan por licitación ni por selección abreviada (Ley 1150,
          art. 2, num. 3); la subasta inversa es solo para bienes y servicios de características técnicas uniformes; la enajenación, para
          la venta de bienes de la Corporación; la mínima cuantía admite cualquier objeto. En contratación directa se indica la causal
          (Decreto 1082, art. 2.2.1.2.1.4.1), que define los tipos admitidos: servicios profesionales y de apoyo a la gestión (CD-CPS)
          solo prestación de servicios; arrendamiento de inmuebles (CD-A) solo arrendamiento; adquisición de inmuebles (CD-AI) solo
          compraventa; interadministrativo y urgencia manifiesta, cualquiera. También están las causales de selección abreviada por
          licitación declarada desierta (SA-LPD), acuerdo marco de precios (SA-AMP) y bolsa de productos (SA-BP). Cada tipo de contrato lleva su código: PS prestación de servicios, OB obra, SU suministro, CV compraventa, CO consultoría, IN interventoría, AR arrendamiento y OT otro.
        </p>
        <p>
          <strong>Topes de cuantía.</strong> En «Reglas del proceso → Topes de cuantía» se registra cada año la menor cuantía
          de la circular de enero; la mínima cuantía es el 10 %. Con esos topes se valida el valor según el año de suscripción: la mínima
          cuantía y la menor cuantía no superan su tope; por debajo de la mínima prevalece la mínima cuantía (Ley 2069 de 2020, art. 30);
          una licitación por debajo de la menor cuantía corresponde a selección abreviada. Sin tope registrado para el año, no se valida.
          La validación aplica al valor escrito en GECON antes del enlace; una vez enlazado, rige el de SECOP II.
        </p>
        <p>
          <strong>SECOP II.</strong> SECOP II es la fuente oficial de los datos del contrato. El expediente se crea en GECON desde la etapa
          precontractual; cada día GECON consulta los datos abiertos de SECOP II (datos.gov.co, NIT de la CDMB) y enlaza el expediente con su
          contrato por el número de proceso (CO1.BDOS…) o, si no, por el número de contrato. Por el documento del contratista solo enlaza sin preguntar cuando hay un único
          contrato firmado después de abrir el expediente; si hay varios, o son anteriores a la apertura, el expediente queda «Sin enlazar» y
          «Enlazar con SECOP II» lista los contratos del contratista con la CDMB (desde el año anterior) para elegir el que corresponde.
          «Desvincular» retira un enlace equivocado (número de proceso, valor, fechas y panel; el número de contrato de GECON, los documentos,
          el contratista y los supervisores se conservan) y abre de nuevo la búsqueda; tras desvincular, la sincronización diaria ya no enlaza por documento. Una vez enlazado, el número
          de proceso, el objeto, la modalidad, la causal, el tipo, el valor, las fechas de firma, inicio y terminación y el contratista se toman
          de SECOP II, se sobrescriben en cada sincronización y no se editan en GECON. El número de contrato de GECON (act. 19) es otro campo:
          SECOP II no lo reemplaza, y si la referencia del contrato en SECOP II no coincide, queda anotado en el historial. SECOP II no cambia
          la etapa: Precontractual la cierra el Jefe de Contratación, y solo con el expediente enlazado (si el contrato aún no aparece en los
          datos abiertos, que llegan con unos días de retraso, puede cerrarla escribiendo el motivo, que queda en el historial). En el flujo
          CD-CPS, «Contrato aceptado y aprobado» pide el número de proceso de SECOP II; desde ese momento y mientras falte el enlace, el
          expediente, el Panel (tarjeta e insignia), la pestaña «Seguimiento CD-CPS» y el correo diario lo recuerdan cada día. El panel «SECOP II» muestra
          además, en solo lectura, todo lo que publica la API: valores facturado y pagado, fuentes de recursos, personas, facturas,
          modificaciones, adiciones, suspensiones y garantías. Los documentos se consultan en SECOP II; GECON no los copia. En GECON se
          gestionan la dependencia, la clasificación TRD, el código de proceso, el personal asignado, el supervisor, los documentos, las
          firmas y los informes. Las garantías, las facturas y los pagos se consultan en el panel «SECOP II»; no se digitan en GECON.
        </p>
        <p>
          <strong>Código de proceso.</strong> Cada expediente se identifica con el código del Manual A-BS-MA01 (num. 6.2): prefijo de la
          modalidad o de la causal, consecutivo de cuatro dígitos por vigencia y año (LP, SA-MC, SA-SI, SA-EBE, SA-LPD, SA-AMP, SA-BP, CM, MC, CD-CPS, CD-CI,
          CD-UM, CD-UO, CD-ACT, CD-A, CD-AI, CD-C, CD-E). Ejemplo: <code>CD-CPS-0012-2026</code>. Se asigna al crear el expediente; si el
          proceso ya tenía código, se escribe. Aparece en el encabezado, los listados, el inicio, los pendientes y la exportación a Excel, y sirve para
          buscar. Si cambian la modalidad o la causal, se asigna uno nuevo y queda en la bitácora.
        </p>
        <p>
          <strong>Datos generales</strong> (modalidad, tipo de contrato, valor, dependencia, número de contrato, fechas y contratista): se corrigen con
          «Editar datos generales» mientras el expediente no esté enlazado con SECOP II; después solo se editan la dependencia y el código
          de proceso. Cambiar un contratista ya vinculado pide confirmación; el anterior pierde el acceso.
        </p>
      </Seccion>

      <Seccion n={5} id="editar-sin-traza" icono={Scale} titulo="Edición sin registro en la bitácora" admin>
        <p>
          Administrador y Jefe de Contratación pueden editar el nombre, reemplazar el archivo o eliminar un documento sin registro en
          la bitácora ni en la cadena de hash. Lo mismo aplica a la validación de documentos.
        </p>
        <p className="text-xs text-stone-400">
          Reemplazar el archivo invalida las firmas y solicitudes de firma registradas sobre el anterior.
        </p>
        <p>Personal de Contratación y Supervisor / Interventor sí quedan registrados.</p>
      </Seccion>
    </>
  );

  const grupoFirma = (
    <>
      <Seccion n={6} id="firma" icono={PenLine} titulo="Firma electrónica asignada">
        <p>
          En cada documento, <strong>Asignar firmantes</strong> define quién firma, quién da visto bueno y quién solo consulta.
        </p>
        <Tabla encabezados={["Calidad", "Efecto"]}>
          <tr><td className="px-2.5 py-1.5"><strong>Debe firmar</strong></td><td className="px-2.5 py-1.5">Firma electrónica con hash SHA-256, IP, agente de usuario y sello de tiempo. Admite varios firmantes.</td></tr>
          <tr><td className="px-2.5 py-1.5"><strong>Visto bueno</strong></td><td className="px-2.5 py-1.5">Constancia de revisión, sin firma.</td></tr>
          <tr><td className="px-2.5 py-1.5"><strong>Solo lectura</strong></td><td className="px-2.5 py-1.5">Acceso al documento sin acción pendiente.</td></tr>
        </Tabla>
        <p>
          El número de turno ordena las firmas: los del mismo número firman en cualquier orden; un número mayor espera a los
          anteriores.
        </p>
        <p>
          Los pendientes llegan al <Link href="/contratacion/buzon" className="font-medium text-cdmb-700 hover:underline">Buzón de firmas</Link>,
          con insignia en el menú y aviso en el Panel. El firmante revisa el documento y firma o rechaza con motivo. El rechazo genera
          un aviso para quien cargó el archivo y se cierra al reemplazarlo; el historial está en «Rechazos al firmar».
        </p>
        <p>
          <Link href="/contratacion/mis-firmas" className="font-medium text-cdmb-700 hover:underline">Mis firmas</Link> reúne lo
          firmado, con el PDF estampado y su ficha técnica. El sello lleva el nombre, el documento, el cargo y, si está registrado, el acto
          administrativo de cada firmante; ese mismo archivo es el que se descarga con «Con firma».
        </p>
      </Seccion>

      <Seccion n={7} id="ficha-tecnica" icono={ShieldCheck} titulo="Ficha técnica y verificación por QR">
        <p>
          El QR del rótulo y de los documentos firmados abre una verificación pública que confirma su existencia sin mostrar datos
          personales (Ley 1712 de 2014). La ficha técnica de firmas (hash, IP, agente de usuario y sello de tiempo) exige iniciar
          sesión (Ley 1581 de 2012).
        </p>
        <p className="text-xs text-stone-400">
          El documento y el correo del firmante se toman de su usuario y, si faltan, del registro de contratista vinculado.
        </p>
      </Seccion>
    </>
  );

  const grupoDatos = (
    <>
      <Seccion n={8} id="contratistas" icono={UserSquare2} titulo="Registro de contratistas">
        <p>
          El contratista es un usuario de la plataforma. Sus datos (documento, nombre o razón social, contacto, dirección,
          departamento, ciudad e información tributaria) se registran en Usuarios y GECON los toma de allí. Para iniciar el contrato
          deben estar completos; los completa el administrador del sistema.
        </p>
        <p>
          <strong>Registro.</strong> En «Registrar contratista» se indica primero el usuario de red. Si ya existe en la plataforma,
          se muestra la persona y se vincula directamente. Si no existe, se registra un perfil mínimo (documento, nombre y contacto)
          que queda asociado a ese usuario de red y se vincula cuando la persona ingresa por primera vez; en ese momento sus datos
          se trasladan a su usuario. El registro se hace también desde «Nuevo expediente», en el buscador de contratista, sin esperar a
          SECOP II: así el expediente tiene contratista desde Precontractual.
        </p>
        <p>
          <strong>Vinculación con el directorio activo.</strong> Al registrar el perfil, GECON consulta la cédula en el directorio activo:
          si la persona ya tiene cuenta de dominio, crea o encuentra su usuario con los datos del directorio y lo vincula de inmediato. Si
          aún no la tiene, el perfil queda pendiente (o con cuenta temporal, desde «Crear usuario» en su ficha) y se vincula solo cuando
          sistemas cree sus credenciales: cada noche se consultan por cédula los contratistas sin usuario y las cuentas temporales, y al
          primer ingreso por directorio activo el perfil se vincula con la cédula que reporta el dominio. Si el dominio no reporta la
          cédula, el inicio le pide su documento («¿Es contratista de la CDMB?») y el personal de contratación confirma la solicitud en
          Contratistas, «Vinculaciones por confirmar». Si SECOP II reporta un contratista que no está registrado, GECON crea su perfil con
          el documento y el nombre de SECOP II.
        </p>
        <p>
          <strong>Carga masiva.</strong> Administrador y Jefe de Contratación pueden importar perfiles mínimos desde un archivo CSV
          en Contratistas. La pantalla ofrece la plantilla y la descripción de cada columna, revisa el archivo fila por fila y omite
          los documentos ya registrados.
        </p>
        <p>
          En <Link href="/contratacion/contratistas" className="font-medium text-cdmb-700 hover:underline">Contratistas</Link> se
          consulta quién tiene contratos en ejecución o en precontractual y sus contratos por vigencia. Un contratista se vincula a un expediente una sola vez,
          en cualquier etapa, desde el expediente o desde su ficha («Vincular otro expediente»). Al vincularlo recibe el rol
          Contratista y el acceso a GECON.
        </p>
        <p>
          Un contratista sin expedientes puede eliminarse desde su ficha (Administrador o Jefe de Contratación); queda registro en la
          auditoría.
        </p>
      </Seccion>

      <Seccion n={9} id="relacionados" icono={Link2} titulo="Expedientes relacionados">
        <p>
          Cada contrato es un expediente independiente. Una prórroga o continuación se marca como <em>relacionada</em> desde el
          detalle del expediente, entre los demás contratos del mismo contratista.
        </p>
      </Seccion>

      <Seccion n={10} id="filtros" icono={Search} titulo="Filtros y búsqueda">
        <p>
          <Link href="/contratacion/expedientes" className="font-medium text-cdmb-700 hover:underline">Expedientes</Link> filtra
          por número, objeto o contratista, etapa y dependencia solicitante.
        </p>
      </Seccion>
    </>
  );

  const grupoAdministracion = (
    <>
      <Seccion n={11} id="tablero" icono={LayoutDashboard} titulo="Panel">
        <p>
          El menú <Link href="/contratacion/panel" className="font-medium text-cdmb-700 hover:underline">Panel</Link> abre con{" "}
          <strong>Le toca hacer</strong>: cada tarea a su cargo, con su enlace y su vencimiento. Debajo están las pestañas{" "}
          <strong>Pendientes</strong> (firmas, revisiones, requisitos por cargar e informes de periodos cerrados),{" "}
          <strong>Expedientes por etapa</strong> (cantidad por etapa y recientes), <strong>Indicadores</strong> (tiempos por etapa, firmas,
          dependencias y modalidades), <strong>Contratos y recursos</strong> (valores según SECOP II) y <strong>Sistema</strong> (volumen y actividad; Administrador o Jefe de Contratación).
        </p>
        <p>
          <strong>Prestación de servicios → Seguimiento CD-CPS</strong>: dónde va cada contrato de prestación de servicios (A-BS-PR29), quién tiene el paso y desde
          cuándo, con un semáforo por el término del paso (verde en término, ámbar si vence hoy o el siguiente día hábil, rojo vencido, gris
          sin término). Muestra también las solicitudes, los legalizados del mes, los rechazados por PAA o CDP, la duración promedio y los
          tiempos por paso. Cada quien ve los contratos que ve en GECON; la carga por responsable solo la ven el Jefe y el Administrador de
          Contratación, el Servidor designado y Consulta. Los pasos a su cargo suman en la insignia del Panel, que se pone roja si alguno
          está vencido.
        </p>
        <p>
          <strong>Prestación de servicios → Cuentas por pagar</strong> (Tesorería): las cuentas del pago mensual que aprobó el Subdirector y que SECOP II aún no muestra
          pagadas, la más antigua primero, con los días desde la aprobación, la certificación bancaria y los dos PDF para SECOP II. En un contrato
          sin enlace con SECOP II, Tesorería usa «Marcar pagada» con el comprobante de egreso o la referencia del pago; queda en el historial del mes.
        </p>
        <p>
          <strong>Panel → Contratos y recursos</strong> (Administrador y Jefe de Contratación sobre todos los contratos; cada supervisor sobre los
          que supervisa): valor contratado, pagado, facturado y pendiente de pago según SECOP II, ejecución financiera, contratos en
          ejecución, en precontractual, terminados y por liquidar, número de contratistas, valor por modalidad, dependencia, tipo, origen de
          los recursos y destino del gasto, estados en SECOP II, contratistas de mayor valor, contratos que terminan en 30 días y pagos
          rezagados frente al plazo. Se filtra por vigencia (año de suscripción).
        </p>
        <p>
          En el <strong>inicio</strong> del aplicativo, Administrador, Jefe y Personal de Contratación ven el seguimiento de los
          contratos en ejecución con informes por radicar, firmas pendientes o terminación en los próximos 15 días, los más atrasados
          primero. Contratista y Supervisor ven sus contratos con el avance del plazo, los informes por mes y el siguiente paso.
        </p>
      </Seccion>

      <Seccion n={12} id="menu-administracion" icono={Settings2} titulo="Menú y administración" admin>
        <p>
          El menú muestra todas las opciones. Las que el usuario no puede usar aparecen atenuadas, con candado y la indicación de
          quién puede usarlas.
        </p>
        <Tabla encabezados={["Opción", "Quién la usa", "Para qué"]}>
          <tr><td className="px-2.5 py-1.5"><strong>Expedientes → Nuevo expediente</strong></td><td className="px-2.5 py-1.5">Administrador o Jefe de Contratación</td><td className="px-2.5 py-1.5">Abrir un expediente contractual.</td></tr>
          <tr><td className="px-2.5 py-1.5"><strong>Reglas del proceso → Topes de cuantía</strong></td><td className="px-2.5 py-1.5">Administrador o Jefe de Contratación</td><td className="px-2.5 py-1.5">Menor y mínima cuantía de cada año, con su soporte.</td></tr>
          <tr><td className="px-2.5 py-1.5"><strong>Reglas del proceso → Catálogo de requisitos</strong></td><td className="px-2.5 py-1.5">Administrador de Contratación</td><td className="px-2.5 py-1.5">Documentos exigidos por etapa y modalidad.</td></tr>
          <tr><td className="px-2.5 py-1.5"><strong>Reglas del proceso → Flujos de trabajo</strong></td><td className="px-2.5 py-1.5">Administrador o Jefe de Contratación</td><td className="px-2.5 py-1.5">Tareas internas por pasos con responsable y término; se aplican desde la pestaña «Flujo de trabajo» del expediente, o solas al crearlo si el flujo es automático, y no cambian sus etapas. Plantillas: contratación directa, mínima cuantía, estudios previos, informe y pago, modificación, suspensión, incumplimiento y liquidación. Los pasos pendientes aparecen en el panel y en la campana; al cerrar o eliminar el expediente, el flujo en curso termina.</td></tr>
          <tr><td className="px-2.5 py-1.5"><strong>Administración → Bitácora del GECON</strong></td><td className="px-2.5 py-1.5">Administrador o Jefe de Contratación</td><td className="px-2.5 py-1.5">Registro cronológico de la gestión de los expedientes.</td></tr>
          <tr><td className="px-2.5 py-1.5"><strong>Administración → Usuarios y roles</strong></td><td className="px-2.5 py-1.5">Administrador del sistema</td><td className="px-2.5 py-1.5">Acceso a módulos, roles de contratación y datos personales.</td></tr>
          <tr><td className="px-2.5 py-1.5"><strong>Administración → Auditoría de cuentas</strong></td><td className="px-2.5 py-1.5">Administrador o Jefe de Contratación</td><td className="px-2.5 py-1.5">Inicios de sesión, gestión de usuarios, importaciones y configuración.</td></tr>
          <tr><td className="px-2.5 py-1.5"><strong>Administración → Seguridad</strong></td><td className="px-2.5 py-1.5">Administrador o Jefe de Contratación</td><td className="px-2.5 py-1.5">Política de contraseñas, formatos permitidos y sello de tiempo.</td></tr>
          <tr><td className="px-2.5 py-1.5"><strong>Administración → Manual de demostración</strong></td><td className="px-2.5 py-1.5">Administrador del sistema</td><td className="px-2.5 py-1.5">Recorrido del módulo con un contrato de ejemplo.</td></tr>
        </Tabla>
        <p className="text-xs text-stone-400">Seguridad y Auditoría de cuentas aplican a toda la aplicación.</p>
      </Seccion>
    </>
  );

  const grupoPrestacion = (
    <>
      <Seccion n={13} id="solicitud-cps" icono={Send} titulo="Solicitud de prestación de servicios">
        <p>
          La <strong>Unidad Gestora</strong> crea la solicitud en{" "}
          <Link href="/contratacion/prestacion-servicios" className="font-medium text-cdmb-700 hover:underline">Prestación de servicios</Link>
          : la modalidad, la causal CD-CPS y el tipo PS vienen fijos, y la dependencia sale de su ficha. Con «Buscar», el documento del oferente
          trae su nombre y su correo desde GECON o SECOP II, sin reemplazar un correo ya escrito. Carga el RT (A-BS-FO85), el A-BS-FO86 y los
          documentos del oferente del A-BS-FO80, entre ellos la certificación de la cuenta bancaria. Al cargar el RT en PDF, GECON lee el plazo de
          «Condiciones del contrato»; si no lo entiende, se escribe a mano. La hoja de vida y sus soportes van en cinco casillas: la hoja de vida firmada y con
          foto, la educación formal (todos los diplomas o actas de grado, del título más alto al más bajo), la educación no formal, los
          idiomas (opcional) y la experiencia. Al cargar la educación formal en PDF digital, GECON lee los títulos y propone la profesión del oferente; la Unidad Gestora
          la confirma o la corrige en los datos de la solicitud, y al aceptarla queda en la ficha del contratista. Un diploma escaneado no trae
          texto: la profesión se escribe a mano.
        </p>
        <p>
          <strong>Educación y experiencia por tipo.</strong> En la solicitud, en el expediente y en el Panel, estos soportes van en el orden de la
          hoja de vida del SIGEP II: educación formal (del título más alto al más bajo), educación para el trabajo y el desarrollo humano
          (programas de mínimo 160 horas), educación no formal (cursos, diplomados y seminarios), idiomas si se cargó alguno y, al final, la experiencia. Cada documento se ve con el nombre de su archivo, y de ese nombre sale el tipo. Si el archivo no dice qué es, queda «por
          identificar»: con el lápiz del expediente se le pone el nombre («Curso de Excel», «Técnico laboral en sistemas») y pasa a su grupo.
        </p>
        <p>
          Cada documento del oferente tiene un nombre de archivo fijo (01_HOJA_DE_VIDA_SIGEP.pdf, 03A_EDUCACION_FORMAL.pdf, 04_ANTECEDENTES_FISCALES.pdf…),
          que se ve en su casilla. En «Instrucciones para el oferente» está el texto para copiar en el correo: el oferente envía un ZIP llamado
          CC más su cédula, con un PDF por documento. Con «Cargar el ZIP del oferente», GECON abre el ZIP en el navegador, deja solo los PDF y
          propone la casilla de cada uno por su nombre; la Unidad Gestora los ve uno a uno y, en cada uno, confirma, cambia la casilla o lo
          descarta. Nada se carga sin su confirmación. Si el nombre no corresponde a ninguna casilla o el archivo está repetido, la elige ella; si el
          ZIP es de otra cédula, GECON lo advierte. Los antecedentes fiscales, disciplinarios, judiciales y del RNMC, los de la profesión, la
          consulta de inhabilidades por delitos sexuales contra menores (Ley 1918 de 2018) y la libreta militar tienen casilla propia y quedan en
          el requisito de verificación de la Oficina de Contratación. Los antecedentes de la profesión y la consulta de inhabilidades son
          obligatorios: los entrega el oferente y los carga la Unidad Gestora.
        </p>
        <p>
          Ya en el expediente, cada documento precontractual del A-BS-FO80 lo carga quien le corresponde (A-BS-PR29): la Unidad Gestora, el
          RT, el A-BS-FO86 y los documentos del oferente; Talento Humano, la certificación de personal; el Banco de Programas y Proyectos,
          la de registro del proyecto; Presupuesto o el Profesional líder, el CDP; Presupuesto o el Servidor designado, el RP; el Servidor
          designado, el memorando (A-BS-PR29, act. 23 y 24); el Jefe de Contratación, el acta de aprobación de garantías si el estudio
          previo la exige (Manual A-BS-MA01, num. 6.2.7.7); el Profesional líder, la solicitud
          del PAA y del CDP, el certificado del PAA, el análisis del sector, los estudios previos, la invitación, las verificaciones, el
          acta de idoneidad y el anexo complementario; la designación del supervisor, la Unidad Gestora o el jefe de la
          dependencia. En el expediente, el Servidor designado no valida documentos: su revisión es la del paso 8 en la solicitud. A los
          demás GECON les muestra «Lo carga…» en lugar de «Subir». En esa etapa el checklist se ve por responsable (Unidad Gestora,
          Talento Humano, Banco de Proyectos, documentos del oferente, Oficina de Contratación, Presupuesto y legalización), con «Le
          corresponde a usted» en lo suyo, y arriba el recuadro «Paso actual»: el paso del flujo, de quién es el turno, las firmas pendientes y
          lo que falta revisar. Un documento validado por error se vuelve a «Pendiente de revisión» con «Quitar validación» (con el motivo),
          mientras la etapa siga abierta y el documento no tenga firmas. En el flujo del CD-CPS con propuesta, el primer paso del Profesional líder es «Validar la
          documentación de la Unidad Gestora»: no avanza mientras quede algo de ella sin validar o devuelto sin corregir. Cada
          paso de «Paso actual» lleva a su lugar en el Flujo de trabajo. Cuando el responsable de un paso deja listo su documento
          (lo carga, si no lleva firmas, como el CDP o el RP; o queda firmado por todos, como el certificado del PAA), el paso se completa
          solo con la salida normal; para rechazar o devolver se usa el Flujo de trabajo. Talento Humano, Banco de Proyectos,
          Presupuesto y Tesorería, cuando solo tienen una tarea en el expediente, ven los datos básicos, su paso y, en la etapa
          precontractual, solo los documentos de su parte (no los del oferente). Los soportes de educación, idiomas y experiencia del oferente funcionan como en el SIGEP II: cada
          archivo es un registro con sus datos (institución, título o cargo y fechas). La Unidad Gestora los completa con «Completar
          datos» antes de radicar, el Profesional líder valida cada registro y la casilla de experiencia muestra el tiempo total. En la educación formal, la institución
          (colegio para bachiller; universidad o institución del SNIES para los demás niveles) y el programa se buscan en el
          catálogo del Ministerio de Educación, que se actualiza cada mes desde datos.gov.co; si no aparece, se escribe a mano. La Unidad Gestora puede invitar al oferente a cargar él mismo
          sus documentos («Invitar al oferente a cargar sus documentos»): GECON le crea una cuenta temporal y le envía al correo un
          enlace de un solo uso (72 horas) para definir su contraseña; entra con «Oferente invitado (correo personal)», solo ve «Mis
          documentos» y sus casillas, y puede cargar durante 15 días mientras la solicitud está en preparación o devuelta. La Unidad
          Gestora puede reenviar el enlace, quitarle el acceso y seguir cargando por él. El Administrador o el Jefe de contratación puede
          cargar cualquiera para corregir, y si el expediente lo creó Contratación sin solicitud, Contratación también carga lo de los
          demás.
        </p>
        <p>
          En esa misma etapa solo van a firma en GECON los documentos que se elaboran para el contrato (Manual A-BS-MA01, 2.7.1 y 2.7.2;
          A-BS-PR29): la solicitud del PAA y del CDP (la proyecta el Profesional líder y la firma el Director General), el certificado del
          PAA, el análisis del sector, los estudios previos, la invitación y el acta de idoneidad (el Jefe de la Oficina de Contratación),
          el acta de aprobación de garantías, si el estudio previo la exige (el Jefe de la Oficina de Contratación), y la designación del supervisor (el jefe de la
          dependencia). Lo que ya viene firmado de la
          solicitud (RT, A-BS-FO86 y certificación de Talento Humano), los documentos del oferente, las consultas en línea, el CDP, el RP y
          el anexo complementario al contrato, que no lleva firma (A-BS-PR29, act. 18), solo se revisan y se aprueban: no muestran
          «Requiere firma» ni «Asignar firmantes».
        </p>
        <p>
          El RT y el A-BS-FO86 los firma el jefe de la dependencia que aprueba (la propia o la indicada en «Dependencias que aprueban»). Cuando
          aprueba otra dependencia (la SAF aprueba, suscribe y remite el RT de la Dirección General, ADEI, OCI y CDI: Manual A-BS-MA01, num. 2.7.2),
          se firma en orden: Proyectó, quien lo carga; Revisó, el jefe de la oficina; y por último el jefe que aprueba. La certificación de
          Talento Humano la firma el Coordinador del Grupo; si la carga otra persona del grupo, ella firma antes como Proyectó. Talento
          Humano carga y firma su certificación y Banco de Proyectos la suya si es proyecto de inversión; cada uno carga sin esperar a los demás.
          En las casillas con firma cuenta la última versión. «Radicar a Contratación» se habilita cuando no falta nada; para radicar se exigen
          nombre, documento, correo personal y profesión del oferente, y un plazo legible.
        </p>
        <p>
          El <strong>Servidor designado</strong> verifica primero (paso 8) 1 el RT, 2 la solicitud de personal idóneo, 3 la certificación de
          Talento Humano y 4.1 la hoja de vida SIGEP II: marca «Cumple» o «No cumple» con la observación. Si las cuatro cumplen, acepta la
          solicitud (el expediente recibe su número, su código CD-CPS y el profesional líder); si algo no cumple, la devuelve a la Oficina
          Gestora y la devolución lleva esas observaciones. No carga documentos: el resto lo revisa el Profesional líder en el expediente.
          La solicitud no aparece en listados ni tableros hasta que se acepta.
        </p>
      </Seccion>
      <Seccion n={14} id="flujo-cps" icono={FileCheck2} titulo="Pasos del A-BS-PR29 y propuesta del oferente">
        <p>
          Al aceptar la solicitud arranca el flujo «Contratación directa CD-CPS (A-BS-PR29)» en la pestaña «Flujo de trabajo» del expediente:
          PAA y CDP (con salida de rechazo), análisis del sector, estudio previo e invitación con revisión del Jefe, propuesta del oferente,
          asignación del abogado de la propuesta (Servidor designado), verificación de la propuesta, idoneidad, número y fecha del contrato
          (profesional líder), contrato electrónico, memorando, RP y envío a la dependencia. En prestación de servicios no hay paso de
          garantías porque no se exigen. Cada paso le corresponde a una persona o a un rol de GECON, que recibe el aviso; los pasos a cargo
          de cada quien suman en la insignia del Panel («N por hacer») y salen arriba del Panel, en «Le toca hacer», cada uno con su
          enlace y su vencimiento. «Paso actual» lleva al documento, al grupo, a los datos del contrato o al bloque de SECOP II del paso, y
          el botón «Subir al inicio» regresa arriba en las páginas largas.
        </p>
        <p>
          <strong>Cuenta de dominio.</strong> Al completar el paso «Invitación publicada», GECON pide a la Mesa de Ayuda la cuenta de dominio
          del oferente (o su reactivación hasta la fecha de fin del contrato) y le avisa la invitación a su correo personal. El expediente
          muestra si la cuenta se pidió; si no se pudo, ofrece «Pedir cuenta de dominio a la Mesa de Ayuda». La CDMB no envía ni pide
          contraseñas por correo.
        </p>
        <p>
          <strong>Mi propuesta.</strong> El oferente entra desde el correo o el Panel, ve la invitación y solo sus documentos, carga y firma su
          propuesta en PDF (carta de presentación, A-BS-FO80 n.º 12), acepta uno por uno los documentos cargados a su nombre, con observación
          opcional que llega a quien los cargó, y envía. GECON genera la constancia en PDF y completa el paso a nombre del oferente. El abogado
          elige «Propuesta válida» o «Devolver al oferente»; tras una devolución, el oferente debe cargar y firmar una versión nueva.
        </p>
      </Seccion>
      <Seccion n={15} id="pdf-unico" icono={FileStack} titulo="PDF único del expediente">
        <p>
          El botón «PDF único» del expediente arma un solo archivo para SECOP II con portada, índice y folio en cada página («folio X de N»),
          con los documentos que la persona puede ver, en el orden del checklist de cada etapa y al final los que no están en el catálogo. Los
          firmados van con su rótulo de firma; lo que no es PDF ni imagen queda con una página de aviso. La descarga queda en la auditoría.
        </p>
      </Seccion>
    </>
  );

  const grupos = [
    { id: "secciones", label: "Qué hay en cada sección", contenido: <SeccionesMenu modulo="GECON" /> },
    { id: "general", label: "Alcance y roles", contenido: grupoGeneral },
    { id: "expediente", label: "Expediente y documentos", contenido: grupoExpediente },
    { id: "firma", label: "Firma y verificación", contenido: grupoFirma },
    { id: "datos", label: "Contratistas y filtros", contenido: grupoDatos },
    { id: "administracion", label: "Panel y administración", contenido: grupoAdministracion },
    { id: "prestacion", label: "Prestación de servicios", contenido: grupoPrestacion },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/contratacion/panel" className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Volver al panel
        </Link>
        <div className="flex items-center gap-2">
          {permisos.esAdmin && (
            <Link href="/contratacion/manual-demostracion" className="rounded-md border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:border-cdmb-300 hover:text-cdmb-700">
              Manual de demostración
            </Link>
          )}
          <BotonImprimir variante="secundario">Imprimir</BotonImprimir>
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 print:border-0 print:p-0">
        <div className="flex items-center gap-3 border-b border-stone-200 pb-4">
          {config.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.logoUrl} alt="CDMB" className="h-12 w-auto" />
          ) : (
            <span className="text-lg font-bold text-cdmb-700">CDMB</span>
          )}
          <div>
            <p className="text-sm font-semibold text-stone-900">Corporación Autónoma Regional para la Defensa de la Meseta de Bucaramanga</p>
            <p className="text-xs text-stone-500">GECON · Gestión de Expedientes de Contratación · Guía de referencia</p>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-stone-500">
          Roles, ciclo del expediente, firma electrónica asignada y registro de contratistas. Marco: Manual A-BS-MA01 de la CDMB,
          Ley 527 de 1999 y Decreto 1074 de 2015.
        </p>
      </div>

      <AyudaTabs grupos={grupos} />

    </div>
  );
}
