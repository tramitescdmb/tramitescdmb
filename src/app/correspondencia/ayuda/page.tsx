import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  Inbox,
  Send,
  FolderOpen,
  Users,
  Settings2,
  Archive,
  ScrollText,
  LayoutDashboard,
  Tags,
  Workflow,
  CalendarDays,
  Scale,
  Mail,
  Box,
  HardDrive,
} from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeAdministrarArchivo } from "@/lib/permisos";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { ETIQUETA_NIVEL_ACCESO, CLASE_NIVEL_ACCESO } from "@/lib/nivel-acceso";
import { ETIQUETA_DISPOSICION } from "@/lib/trd";
import { ACCIONES_BITACORA, ETIQUETA_ACCION_BITACORA } from "@/lib/correspondencia-bitacora";
import { ETIQUETA_TIPO_PASO, ETIQUETA_ASIGNACION } from "@/lib/flujos";
import { ETIQUETA_TIPO_CAMPO } from "@/lib/metadatos";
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
        {admin && <Chip tono="stone">Solo administración</Chip>}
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

const DESCRIPCION_ACCION_BITACORA: Record<string, string> = {
  CREA: "Se creó un registro (comunicación, expediente, serie, dependencia, etc.).",
  LEE: "Se consultó el detalle de un registro. Incluida la sola lectura queda trazada.",
  MODIFICA: "Se modificó un campo de un registro existente.",
  EXPORTA: "Se exportó un conjunto de datos a un archivo descargable (CSV/XML).",
  ELIMINA: "Se eliminó un registro. Uso restringido: la bitácora misma nunca se elimina.",
  DISTRIBUYE: "La ventanilla repartió una comunicación a una dependencia o a uno o varios funcionarios.",
  DEVUELVE_REPARTO: "El funcionario al que se le repartió devolvió la comunicación a la ventanilla, con un motivo (no le corresponde).",
  DESPACHA: "La ventanilla de salida registró el envío efectivo de un oficio de salida (correo/físico) — cierra el ciclo.",
  FIRMA: "Se firmó electrónicamente un oficio de salida o memorando (hash SHA-256 del contenido). Incluye la firma en lote.",
  CLASIFICA: "Se asignó o cambió la serie/subserie documental (TRD) de un registro.",
  ARCHIVA: "Se archivó una comunicación dentro de un expediente.",
  ANULA: "Se anuló una comunicación, con justificación registrada.",
  SUSPENDE: "Se suspendió el término de ley de una PQRSD (Art. 17 CPACA/Ley 1437).",
  REACTIVA: "Se reactivó un término de ley previamente suspendido.",
  TRASLADA_TRAMITE: "La comunicación recibida se convirtió en un expediente de trámite ambiental; desde ahí corren los términos del trámite.",
  TRANSFIERE: "Se transfirió un expediente del archivo de gestión al archivo central.",
  DISPONE: "Se ejecutó la disposición final de una subserie vencida.",
  ACCESO_DENEGADO: "Un usuario sin permiso intentó entrar a una sección restringida del módulo.",
  APLAZA: "Se aplazó una disposición final ya vencida (ej. proceso judicial en curso) — distinto de suspender un término de ley.",
  RESPONDE: "El funcionario asignado guardó o editó el borrador de respuesta de una comunicación recibida.",
  PRESTA: "Se prestó un expediente documental a un funcionario.",
  DEVUELVE: "Se registró la devolución de un expediente prestado.",
  REABRE: "Se reabrió un expediente documental cerrado, con motivo obligatorio (Art. 4.3.2.4 Acuerdo 001/2024 AGN).",
  CARGA_FALLIDA: "Se rechazó un intento de agregar un documento a un expediente (validación de tipo, cierre, u otra regla).",
  ERROR_EJECUCION: "Falla registrada por el propio sistema durante una operación automática (cálculo de términos, cargue, etc.). Alimenta el aviso de incidencias del Panel.",
  FLUJO: "Se aplicó un flujo de trabajo a una comunicación o a un expediente, se completó un paso o se canceló el flujo.",
};

export default async function CorrespondenciaAyudaPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const [permisos, config] = await Promise.all([obtenerPermisosUsuario(session.userId), getConfiguracionSitio()]);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/correspondencia");
  const esAdministrador = puedeAdministrarArchivo(permisos);

  const grupoCiclo = (
    <>
      <Seccion n={1} id="organizacion" icono={LayoutDashboard} titulo="Cómo se organiza el módulo">
        <p>
          El SGDEA funciona como un sistema aparte: al entrar, el menú lateral muestra solo sus opciones y, arriba,
          el enlace «Volver al SIC» regresa al resto de la plataforma. Cuando el menú lateral está contraído, las mismas
          opciones aparecen en la barra superior del módulo. Todo lo relacionado
          con el sistema — incluidos usuarios y roles, auditoría de cuentas, seguridad de contraseñas y el
          calendario laboral de la entidad — es alcanzable desde aquí sin salir del módulo (MoReq cap. 6).
        </p>
        <Tabla encabezados={["Elemento", "Qué es", "Para quién"]}>
          <tr>
            <td className="px-2.5 py-1.5"><strong>Panel de control</strong></td>
            <td className="px-2.5 py-1.5">
              Único tablero del módulo, con cuatro vistas: <em>Resumen</em>, <em>Radicación</em>, <em>Archivo</em> y{" "}
              <em>Sistema</em>. El resumen abre con los radicados totales, recibidas, enviadas, PQRSD, en gestión, vencidas
              y respondidas, y una línea de cuadre (radicados = en gestión + respondidas + archivadas + trasladadas a
              trámite; las anuladas no se cuentan). Los funcionarios ven además lo que tienen asignado; las cuentas de
              administración ven solo la vista general. Cada cifra abre la lista filtrada que cuenta, con regreso al panel.
            </td>
            <td className="px-2.5 py-1.5">Todos; la vista «Sistema» solo el administrador de archivo</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>Menú del SGDEA</strong></td>
            <td className="px-2.5 py-1.5">
              El menú lateral se divide en tres bloques. <em>Operación</em>: Panel de control, Ventanilla única (radicación
              de entrada, de salida y por correo, PQRSD, reparto y despacho), Correspondencia (bandeja de radicados y tareas de
              flujo) y Firma electrónica. <em>Archivo</em>: Archivo de gestión (expedientes), Archivo central (transferencias,
              disposición final y actas de eliminación), Archivo histórico y Archivo físico. <em>Configuración</em>, plegado
              hasta que se abre: TRD y metadatos (tabla de retención, esquema de metadatos y vocabulario controlado), Terceros,
              Plantillas y, para el administrador, Administración. Dentro de cada grupo las opciones principales van primero
              (por ejemplo, las radicaciones en Ventanilla única) y las demás en orden alfabético.
            </td>
            <td className="px-2.5 py-1.5">Según el rol; los grupos sin permiso no aparecen</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>Ruta de ubicación</strong></td>
            <td className="px-2.5 py-1.5">
              Bajo la barra, una línea del tipo «SGDEA › Administración › Flujos de trabajo › Editar flujo»
              indica en todo momento en qué pantalla se está y permite volver a cualquier nivel.
            </td>
            <td className="px-2.5 py-1.5">Todos</td>
          </tr>
        </Tabla>
      </Seccion>

      <Seccion n={2} id="radicacion" icono={Inbox} titulo="Radicación unificada">
        <p>
          Todo documento que entra o sale de la entidad por este módulo recibe un <strong>radicado</strong> —
          consecutivo atómico, inalterable, asignado dentro de una transacción de base de datos para excluir
          números repetidos bajo concurrencia. El formato es <span className="font-mono text-xs">SIGLA-{"{"}R|E|I{"}"}-AAAA-NNNNNN</span>,
          donde la sigla es la de la entidad, la letra identifica el tipo y la numeración reinicia cada año.
        </p>
        <p>
          La radicación se hace en el menú <strong>Ventanilla única</strong>, punto único de entrada y salida de las comunicaciones
          oficiales: radicación de entrada, radicación de salida y radicación por correo. Desde el mismo menú se consultan las
          PQRSD recibidas, las comunicaciones pendientes de reparto y distribución y las pendientes de despacho. El enlace al
          formulario público de PQRSD está en Administración. Las comunicaciones internas se tramitan en el módulo de memorandos.
        </p>
        <Tabla encabezados={["Tipo", "Letra", "Origen", "Firma", "Ciclo posterior"]}>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="cdmb">RECIBIDA</Chip></td>
            <td className="px-2.5 py-1.5 font-mono">R</td>
            <td className="px-2.5 py-1.5">Un tercero (petición, PQRSD, oficio externo)</td>
            <td className="px-2.5 py-1.5">No aplica al radicar</td>
            <td className="px-2.5 py-1.5">Multietapa — ver «Ciclo de la comunicación recibida»</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="emerald">ENVIADA</Chip></td>
            <td className="px-2.5 py-1.5 font-mono">E</td>
            <td className="px-2.5 py-1.5">La entidad, hacia un tercero</td>
            <td className="px-2.5 py-1.5">Electrónica con hash, en el acto de radicar</td>
            <td className="px-2.5 py-1.5">Ninguno — queda definitiva</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="emerald">INTERNA</Chip></td>
            <td className="px-2.5 py-1.5 font-mono">I</td>
            <td className="px-2.5 py-1.5">Una dependencia, hacia otra</td>
            <td className="px-2.5 py-1.5">Electrónica con hash, en el acto de radicar</td>
            <td className="px-2.5 py-1.5">Ninguno — queda definitiva</td>
          </tr>
        </Tabla>

        <p className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-400">Rótulo y verificación (Acuerdo 060/2001 AGN)</p>
        <p>
          Cada radicado tiene un <strong>rótulo imprimible</strong> (detalle → «Rótulo con código de barras»):
          el número, la fecha, un <strong>código de barras Code 128</strong> generado automáticamente del
          radicado, y un <strong>QR</strong>. Se adhiere al documento físico. Para un documento electrónico
          (PDF), el botón «Con rótulo» descarga una copia con ese rótulo y — si la comunicación está firmada —
          el sello de firma estampados en la primera página; el archivo original nunca se modifica.
        </p>
        <p>
          El QR abre una <strong>página pública de verificación</strong> (<span className="font-mono text-xs">/verificar/&lt;radicado&gt;</span>):
          confirma que el número existe y muestra su tipo, fecha y estado, <strong>sin revelar el contenido</strong>.
        </p>
        <p className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-400">Datos del tercero y adjuntos</p>
        <p>
          El remitente o destinatario se busca por <strong>documento, nombres, apellidos o razón social</strong> en el
          registro de <strong>Terceros</strong> del SGDEA (base propia, distinta de los solicitantes de Trámites ambientales
          2.0); al elegirlo se cargan sus datos. Si es la primera vez, quedan guardados al radicar. Departamento y ciudad
          se eligen de la lista oficial del país. Los <strong>adjuntos</strong> admiten hasta 10 archivos por radicado, cada uno de máximo 2 MB
          (PDF, imagen, Word o Excel); de cada uno se calcula el hash SHA-256 al subirlo.
        </p>
      </Seccion>

      <Seccion n={3} id="recibida" icono={Inbox} titulo="Ciclo de la comunicación recibida">
        <p>
          Es el único tipo con un ciclo de varios estados — entra desde fuera de la entidad y por eso
          requiere reparto y trámite antes de cerrarse. El detalle de cada comunicación calcula y muestra
          cuál de estas transiciones aplica a continuación.
        </p>
        <p className="rounded-md bg-stone-50 px-3 py-2 text-xs text-stone-600">
          <strong>Quién hace qué:</strong> la <strong>ventanilla</strong> radica de entrada, <strong>reparte</strong> el
          trámite (a una o varias personas) y, al final, registra el <strong>despacho</strong> de salida. El
          <strong> funcionario al que se le repartió</strong> solo redacta el borrador de respuesta —y puede
          <strong> devolverlo a la ventanilla</strong> con un motivo si no le corresponde, salvo que falten 3 días
          hábiles o menos para el vencimiento. La <strong>ventanilla de salida</strong> radica el oficio (consecutivo
          + firma) y después registra el envío efectivo al peticionario, que es lo que cierra el ciclo.
        </p>
        <Tabla encabezados={["Estado", "Descripción técnica", "Acción disponible", "Quién"]}>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="cdmb">RADICADA</Chip></td>
            <td className="px-2.5 py-1.5">Ingresó por ventanilla; consecutivo, fecha y hora quedan inalterables.</td>
            <td className="px-2.5 py-1.5">Repartir a dependencia o funcionario(s)</td>
            <td className="px-2.5 py-1.5">Ventanilla (OPERADOR_VENTANILLA)</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="cdmb">EN_REPARTO</Chip></td>
            <td className="px-2.5 py-1.5">Pendiente de asignarse; o fue devuelta por quien la recibió.</td>
            <td className="px-2.5 py-1.5">Repartir (admite varios destinatarios a la vez)</td>
            <td className="px-2.5 py-1.5">Ventanilla</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="cdmb">ASIGNADA</Chip></td>
            <td className="px-2.5 py-1.5">Repartida a una dependencia o a funcionario(s) específicos.</td>
            <td className="px-2.5 py-1.5">Redactar el borrador de respuesta, o devolverla a la ventanilla con motivo</td>
            <td className="px-2.5 py-1.5">Solo el/los funcionario(s) del reparto vigente</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="cdmb">EN_TRAMITE</Chip></td>
            <td className="px-2.5 py-1.5">Hay un borrador de respuesta en curso (aún no es oficio firmado).</td>
            <td className="px-2.5 py-1.5">Radicar el borrador como oficio de salida</td>
            <td className="px-2.5 py-1.5">Ventanilla de salida (OPERADOR_VENTANILLA / ADMIN_ARCHIVO)</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="amber">INFORMACION_ADICIONAL_REQUERIDA</Chip></td>
            <td className="px-2.5 py-1.5">Término de ley suspendido (Art. 17 CPACA) hasta que el peticionario responda.</td>
            <td className="px-2.5 py-1.5">Reactivar el término al recibir la información</td>
            <td className="px-2.5 py-1.5">Ventanilla / archivo</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="emerald">RESPONDIDA</Chip></td>
            <td className="px-2.5 py-1.5">Se radicó el oficio de respuesta (ENVIADA). Falta despacharlo.</td>
            <td className="px-2.5 py-1.5">Registrar el despacho efectivo (correo/físico) — cierra el ciclo</td>
            <td className="px-2.5 py-1.5">Ventanilla de salida</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5" colSpan={4}>
              <strong>Devolución del reparto:</strong> en ASIGNADA / EN_TRAMITE, el funcionario que la recibió puede
              devolverla a la ventanilla con un motivo obligatorio (queda en la bitácora, acción «Devolución del
              reparto»); la comunicación vuelve a EN_REPARTO y se borra el borrador. Bloqueado si faltan 3 días
              hábiles o menos para el vencimiento del término de ley.
            </td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="emerald">ARCHIVADA</Chip></td>
            <td className="px-2.5 py-1.5">Quedó archivada dentro de un expediente documental o de trámite.</td>
            <td className="px-2.5 py-1.5">Consulta; disposición final futura de la subserie</td>
            <td className="px-2.5 py-1.5">ADMIN_ARCHIVO (para disposición)</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="stone">ANULADA</Chip></td>
            <td className="px-2.5 py-1.5">Anulada con justificación registrada; no se elimina, queda trazada.</td>
            <td className="px-2.5 py-1.5">Consulta</td>
            <td className="px-2.5 py-1.5">—</td>
          </tr>
        </Tabla>
        <p className="text-xs text-stone-500">
          Sobre una comunicación en trámite se puede aplicar además un <strong>flujo de trabajo</strong>: una
          ruta de pasos con responsable y término propios, en paralelo al estado del radicado.
        </p>
      </Seccion>

      <Seccion n={4} id="enviada" icono={Send} titulo="Comunicación enviada, memorando y firma">
        <p>
          A diferencia de una recibida, un oficio de salida (ENVIADA) o un memorando (INTERNA) se redactan y
          se firman <strong>en el mismo acto</strong> de radicarse — no existe un estado de borrador
          posterior. La firma electrónica captura identidad del funcionario, marca de tiempo, intención y el
          hash SHA-256 del contenido (Ley 527/1999, Decreto 1074/2015); a partir de ahí el documento es
          definitivo y no editable.
        </p>
        <p className="text-xs font-medium uppercase tracking-wide text-stone-400">El sello de firma</p>
        <p>
          Al pie del documento aparece un sello con el <strong>nombre</strong> del firmante, su{" "}
          <strong>denominación del empleo</strong> (con la forma femenina o masculina según el sexo
          registrado) y su <strong>oficina</strong>, la fecha‑hora, los primeros dígitos del hash SHA‑256 y la
          cita legal (Ley 527/1999 · Decreto 1074/2015). La denominación se administra en la ficha de cada
          usuario y es distinta del cargo de trámites.
        </p>
        <p>
          <strong>Estampado cronológico.</strong> Cada firma lleva un sello de tiempo. Por defecto es la propia
          bitácora encadenada por hash del SGDEA (orden verificable e inmutable). Si el administrador configura
          la URL de una <strong>autoridad de sello de tiempo RFC‑3161</strong> en Administración → Políticas de seguridad,
          cada firma además pide un token verificable por un tercero.
        </p>
        <p>
          <strong>Quién puede firmar.</strong> Cualquier funcionario del módulo cuya ficha tenga marcado
          «puede firmar electrónicamente» (por defecto, sí). Un administrador puede retirar ese acceso por
          persona; no afecta las firmas ya registradas.
        </p>
        <Tabla encabezados={["Tipo", "Al radicarse", "Barra de estado", "Paso siguiente"]}>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="emerald">ENVIADA</Chip></td>
            <td className="px-2.5 py-1.5">Firma electrónica + hash SHA-256</td>
            <td className="px-2.5 py-1.5">Radicado y firmado</td>
            <td className="px-2.5 py-1.5">Registrar el despacho efectivo (ventanilla de salida)</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="emerald">INTERNA</Chip></td>
            <td className="px-2.5 py-1.5">Firma electrónica + hash SHA-256</td>
            <td className="px-2.5 py-1.5">100% — &quot;Memorando firmado&quot;</td>
            <td className="px-2.5 py-1.5">Ninguno; queda definitivo. Distribuir es opcional, solo seguimiento interno</td>
          </tr>
        </Tabla>
        <p>
          <strong>Firma en lote.</strong> Desde la bandeja, quien tiene permiso para radicar puede marcar
          varios oficios de salida o memorandos que aún no llevan su firma y firmarlos en una sola acción. El
          sistema omite los que no apliquen (ya firmados por esa persona, anulados) sin abortar el lote; cada
          documento firmado conserva su propio hash SHA-256 y su registro en la bitácora.
        </p>
        <p className="text-xs font-medium uppercase tracking-wide text-stone-400">Despacho — cierre del ciclo</p>
        <p>
          Radicar y firmar un oficio de salida <strong>no significa que ya salió</strong>. Cuando el oficio se
          envía de verdad al destinatario, la <strong>ventanilla de salida / gestión documental</strong> registra
          el <strong>despacho efectivo</strong> en el detalle del oficio: medio (correo electrónico, físico,
          mensajería, entrega personal), destino y fecha. Ese paso — no la radicación — es el que cierra el ciclo
          de la comunicación recibida a la que responde. Ni el funcionario que redactó ni quien firmó despachan.
        </p>
        <p>
          Al despachar, si el oficio tiene clasificación TRD, una casilla (marcada por defecto) archiva la
          recibida y la respuesta en un <strong>expediente documental de la subserie</strong>, creándolo si no
          existe. La bandeja muestra el vínculo entre el radicado de entrada y el de salida, con un indicador de
          si ya se despachó, un <strong>filtro «Despacho»</strong> (sin despachar / despachadas) y un aviso —
          también en el Panel — con los oficios de salida radicados y firmados que faltan por despachar.
        </p>
      </Seccion>

      <Seccion n={5} id="captura-correo" icono={Mail} titulo="Radicación por correo">
        <p>
          Un mensaje de correo se radica sin digitarlo. Hay dos caminos, y ninguno copia buzones completos:
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Cargar mensajes</strong> en{" "}
            <Link href="/correspondencia/captura-correo" className="text-cdmb-700 underline hover:no-underline">Ventanilla única → Radicación por correo</Link>:
            hasta 20 archivos <span className="font-mono text-xs">.eml</span> de 25&nbsp;MB cada uno. Cada mensaje, con sus adjuntos, queda como un solo
            documento; del encabezado se toman remitente, destinatarios, fecha y asunto, y el medio queda como «Correo electrónico».
          </li>
          <li>
            <strong>Buzones gestionados</strong> (Administración → Cuentas de correo): el administrador registra la dirección del buzón con «Conectar buzón»: el sistema comprueba el acceso y crea
            las carpetas «Radicar recibidos» y «Radicar enviados» con su subcarpeta «Radicados», y la tabla de buzones muestra el estado de cada revisión. Quien atiende el buzón deja allí solo lo que
            debe radicarse; el sistema lo revisa cada pocos minutos, lo radica y lo mueve a «Radicados». Un mensaje que falla se queda en su carpeta.
          </li>
        </ul>
        <p className="text-xs text-stone-500">El mismo mensaje no se radica dos veces: se reconoce por su identificador. La revisión automática requiere que el servicio de correo conceda al sistema permiso de lectura y movimiento sobre las cuentas gestionadas.</p>
      </Seccion>
    </>
  );

  const grupoExpedientes = (
    <>
      <Seccion n={6} id="expediente" icono={FolderOpen} titulo="Expediente documental">
        <p>
          Unidad documental que agrupa varios documentos y/o comunicaciones de un mismo asunto o
          procedimiento de una dependencia (Art. 4.3.2 Acuerdo 001/2024 AGN). Se abre directamente en{" "}
          <Link href="/correspondencia/expedientes" className="text-cdmb-700 underline hover:no-underline">Expedientes</Link>,
          sin necesidad de que el contenido llegue por correspondencia.
        </p>
        <p>
          <strong>Vista de carpetas.</strong> El listado se muestra por defecto como carpetas agrupadas en
          cajones por dependencia — igual que un archivador físico —, cada una con su número, asunto,
          clasificación, número de archivos y estado (abierta / cerrada con candado). El botón «Tabla» cambia a la
          vista de filas, que también es la que se usa al imprimir y para el FUID. La búsqueda funciona igual en
          las dos vistas, incluyendo por el nombre de un archivo que esté dentro de algún expediente.
        </p>
        <p>
          <strong>Documentos: por separado, no en un solo archivo.</strong> Cada documento se guarda aparte, con
          su propia huella SHA-256, su tipo documental y su lugar en el índice electrónico firmado — así se puede
          versionar, cotejar o reemplazar uno sin tocar los demás (Art. 4.3.2.3 AGN). Para tener el expediente
          «en un solo PDF», el botón <strong>«PDF consolidado»</strong> arma al vuelo un documento con portada,
          índice y cada archivo foliado: primero las respuestas (oficios de salida) con su rótulo y su sello de
          firma, luego las solicitudes con sus adjuntos, y al final los documentos cargados directo. Los archivos
          que no son PDF ni imagen quedan como una hoja de referencia (no se convierten). Es una vista para
          imprimir o entregar, no reemplaza los originales.
        </p>
        <Tabla encabezados={["Estado", "Descripción técnica", "Acción disponible"]}>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="cdmb">ABIERTO</Chip></td>
            <td className="px-2.5 py-1.5">Recibe documentos propios y comunicaciones ya radicadas que se le archiven.</td>
            <td className="px-2.5 py-1.5">Subir documentos, archivar comunicaciones, prestar</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><Chip tono="emerald">CERRADO</Chip></td>
            <td className="px-2.5 py-1.5">Índice electrónico firmado (hash SHA-256 del índice de documentos).</td>
            <td className="px-2.5 py-1.5">Solo consulta. Integridad verificable comparando el hash almacenado contra el recálculo del índice actual. Reabrir (motivo obligatorio, auditado) exige ADMIN_ARCHIVO.</td>
          </tr>
        </Tabla>
        <p className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-400">Nivel de acceso a la información (Ley 1712/2014, arts. 6, 18 y 19)</p>
        <Tabla encabezados={["Nivel", "Quién puede verlo"]}>
          {(["PUBLICA", "CLASIFICADA", "RESERVADA"] as const).map((n) => (
            <tr key={n}>
              <td className="px-2.5 py-1.5">
                <span className={`inline-flex items-center rounded-sm px-2 py-0.5 font-mono text-[10.5px] font-medium ${CLASE_NIVEL_ACCESO[n]}`}>
                  {ETIQUETA_NIVEL_ACCESO[n]}
                </span>
              </td>
              <td className="px-2.5 py-1.5">
                {n === "PUBLICA" ? "Cualquier usuario con acceso al módulo" : "Solo la dependencia responsable del expediente, o ADMIN_ARCHIVO"}
              </td>
            </tr>
          ))}
        </Tabla>
        <p>
          <strong>Préstamo:</strong> un expediente admite un único préstamo activo a la vez (motivo, fecha de
          préstamo, fecha de devolución esperada); registrar la devolución lo deja disponible de nuevo.{" "}
          <strong>Documentos:</strong> cada uno admite una fecha propia (si es distinta de la de carga) y un
          tipo documental, restringido a los definidos en la subserie del expediente.
        </p>
        <p className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-400">Índice electrónico y foliación</p>
        <p>
          Cada expediente lleva un <strong>índice electrónico</strong>: la lista de sus documentos en el orden
          real de incorporación, con el número de folios (hojas) de cada uno y el <strong>rango de folios
          acumulado</strong> (MoReq 1.19/1.51). El índice se exporta a CSV y a XML. Al cerrar, ese índice se
          firma con hash SHA-256; desde entonces el sistema lo recalcula en cada consulta y avisa si el orden,
          el nombre o la huella de algún documento cambió después del cierre (cotejo de integridad, MoReq 1.26).
        </p>
        <p>
          La <strong>serie</strong> del expediente fija dos parámetros que se aplican a todos sus expedientes:
          desde cuándo cuenta la retención — la radicación de cada documento (por defecto) o el cierre del
          expediente (MoReq 2.6) — y el máximo de folios por tomo. Con él la ficha del expediente conforma los tomos («Tomo 1 de 3»)
          sin partir ningún documento, con foliación continua, y el FUID y el paquete de exportación los
          reflejan (MoReq 1.43).
        </p>
      </Seccion>

      <Seccion n={7} id="archivo-fisico" icono={Box} titulo="Archivo físico y expedientes híbridos">
        <p>
          El menú <strong>Archivo físico</strong> es para los expedientes que todavía están en papel u otro soporte físico, o que tienen una parte física.
          Dice exactamente dónde está cada uno y acompaña su paso a digital.
        </p>
        <Tabla encabezados={["Pantalla", "Para qué sirve"]}>
          <tr>
            <td className="px-2.5 py-1.5"><strong>Armario y cajas</strong></td>
            <td className="px-2.5 py-1.5">
              El archivo se ve como un escenario: cada sede o depósito muestra sus armarios, cada armario sus estantes y cada estante sus cajas, con los stickers de color
              de la TRD y la cantidad de expedientes. «Agregar» crea sedes, depósitos y armarios; «Armar el armario» crea de una vez sus estantes y las cajas de cada uno.
              Una caja se crea siempre indicando el armario o estante donde va, y una carpeta la caja. En un armario o estante, «Por colocar» permite arrastrar las cajas
              sueltas a un estante y los expedientes a una caja (o marcarlos y usar «Poner aquí»).
              Al abrir una caja se ve abierta, con una carpeta por expediente.
            </td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>Guardar expedientes en un lugar</strong></td>
            <td className="px-2.5 py-1.5">En la caja, el panel «Guardar expedientes en este lugar» busca por número o asunto; se marcan los que se pusieron en la caja y se guardan de una vez. Si estaban en otro lugar, se mueven. «Sacar de aquí» los deja sin ubicación.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>Crear expediente físico</strong></td>
            <td className="px-2.5 py-1.5">Registra un expediente que existe solo en papel: asunto, dependencia, serie y subserie, número que ya lleva rotulado, fecha de apertura, soporte, folios y caja.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>Expedientes físicos</strong></td>
            <td className="px-2.5 py-1.5">Lista con filtros: ubicados, por ubicar, solo en papel y digitalizados. El buscador «¿Dónde está un expediente?» del inicio responde con el camino completo hasta la caja.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>Rótulos</strong></td>
            <td className="px-2.5 py-1.5">Cada caja tiene su rótulo imprimible, armado con lo que contiene (series y subseries, fechas extremas, folios), con código de barras y un QR que lleva a su pantalla. «Rótulos de todas las cajas» imprime los de un armario o estante.</td>
          </tr>
        </Tabla>
        <p>
          <strong>Paso a digital.</strong> Se suben al expediente las copias escaneadas de sus documentos. Luego, en la caja, «Digitalizado: dar de baja el físico» libera
          su lugar —exige al menos una copia digital y la confirmación de quien lo hace— y deja constancia de quién, cuándo y dónde estaba. Cuando la caja queda vacía,
          «Dar de baja la caja» la retira del armario con su fecha. El índice firmado del expediente no cambia.
        </p>
        <p className="text-xs text-stone-500">Quien gestiona el archivo hace estas operaciones; los demás usuarios con acceso al módulo consultan. La estructura (renombrar, desactivar, quitar lugares) la administra el administrador de archivo en «Estructura del archivo».</p>
      </Seccion>

      <Seccion n={8} id="metadatos" icono={Tags} titulo="Metadatos de una comunicación">
        <p>
          Además del radicado, la fecha y la clasificación TRD, una comunicación admite dos tipos de metadato
          adicionales que se llenan y modifican en cualquier momento desde su detalle (MoReq cap. 5), con
          constancia en la bitácora.
        </p>
        <Tabla encabezados={["Tipo", "Qué es", "Quién lo edita"]}>
          <tr>
            <td className="px-2.5 py-1.5"><strong>Palabras clave</strong></td>
            <td className="px-2.5 py-1.5">
              Términos tomados del <strong>vocabulario controlado</strong> de la entidad — una lista cerrada
              que administra el archivo — para búsqueda y recuperación homogénea.
            </td>
            <td className="px-2.5 py-1.5">Quien puede distribuir</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5"><strong>Campos de metadato adicionales</strong></td>
            <td className="px-2.5 py-1.5">
              Campos que define el administrador de archivo ({Object.values(ETIQUETA_TIPO_CAMPO).join(", ").toLowerCase()}),
              con ámbito (comunicaciones, expedientes o ambos) y, opcionalmente, ligados a una serie. Un campo
              ligado a una serie aporta su valor por defecto como valor inicial heredado.
            </td>
            <td className="px-2.5 py-1.5">Quien puede distribuir</td>
          </tr>
        </Tabla>
        <p>
          Los valores se validan por tipo y por obligatoriedad. Desactivar o eliminar un campo no borra los
          valores ya capturados.
        </p>
      </Seccion>
    </>
  );

  const grupoFlujos = (
    <>
      <Seccion n={9} id="flujos" icono={Workflow} titulo="Flujos de trabajo configurables">
        <p>
          Un flujo define los <strong>pasos</strong> por los que pasa una comunicación, quién responde por
          cada uno y a dónde va después. No está fijo en el código: lo arma el administrador de archivo en{" "}
          <span className="font-mono text-xs">Administración → Flujos de trabajo</span> (MoReq cap. 7). «Cargar
          plantillas» crea los flujos precargados del módulo (PQRSD, derecho de petición, acceso a información, traslado por
          competencia, ente de control, oficios, notificación, memorandos y transferencia documental), que se editan y activan.
        </p>
        <p>
          Con «Aplica a: Expedientes documentales» el flujo se usa sobre un expediente (revisión, préstamo, transferencia u otra tarea
          interna) desde su pestaña «Flujo de trabajo». Ahí la dependencia responsable es la del expediente y «quien radicó» es quien lo
          abrió; los pasos de firma se completan a mano. Sus pasos pendientes aparecen en «Mis tareas de flujo».
        </p>
        <p>
          <strong>Inicio automático.</strong> Un flujo activo marcado así se aplica solo a cada comunicación nueva del tipo indicado o a cada
          expediente documental que se abre; hay uno automático por tipo de comunicación y uno para expedientes. <strong>Cierre.</strong> Al
          cerrar el expediente o anular la comunicación, el flujo en curso termina y queda en la bitácora con el paso en que estaba.{" "}
          <strong>Indicadores.</strong> La pestaña «Uso e indicadores» de cada flujo mide en días hábiles el tiempo promedio y máximo por paso,
          las veces que superó el término y las aplicaciones en curso.
        </p>
        <p>
          <strong>Versiones.</strong> «Nueva versión» copia el flujo como versión siguiente; al activarla queda vigente y las anteriores se
          desactivan, mientras los flujos en curso terminan con su versión original. <strong>Vencimientos.</strong> En cada paso con término se
          elige qué hacer al vencer: marcarlo como vencido para su responsable (aparece en la campana) o avanzar solo por una salida. Lo ejecuta
          cada mañana el proceso «Vencimientos de flujos de trabajo» (Administración del SIC → Procesos programados).
        </p>
        <p className="text-xs font-medium uppercase tracking-wide text-stone-400">Cómo se arma</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Editor visual (lienzo).</strong> Los pasos y los conectores se arrastran; también se
            editan como lista. El paso 1 es siempre el inicial y cada paso — salvo los de tipo «Fin» —
            necesita al menos una salida. El flujo solo se activa cuando la estructura no tiene errores (sin
            pasos inalcanzables, con un «Fin» alcanzable).
          </li>
          <li><strong>Tipo de paso:</strong> {Object.values(ETIQUETA_TIPO_PASO).join(", ")}.</li>
          <li>
            <strong>Responsable de cada paso:</strong> {Object.values(ETIQUETA_ASIGNACION).join(", ").toLowerCase()}.
            Un paso puede llevar un <strong>término sugerido</strong> en días hábiles.
          </li>
          <li>
            <strong>Simulador.</strong> Recorre el flujo desde el paso inicial eligiendo la salida en cada
            bifurcación y muestra el camino resultante, sin tocar ninguna comunicación real.
          </li>
          <li>
            <strong>Duplicar</strong> crea una copia inactiva y editable para trabajar una versión nueva sin
            tocar la que está en uso. <strong>Descargar BPMN</strong> genera un XML BPMN 2.0 del flujo, que
            abre en cualquier herramienta de modelado (MoReq 7.13).
          </li>
          <li>
            <strong>Quién opera el flujo:</strong> sin restricción, el administrador de archivo y los jefes de
            dependencia; si se marcan dependencias, solo quienes pertenecen a una de ellas (más el administrador
            de archivo) — MoReq 7.8.
          </li>
        </ul>
        <p className="text-xs font-medium uppercase tracking-wide text-stone-400">Cómo se usa</p>
        <p>
          Desde el detalle de una comunicación, quien puede operar aplica un flujo activo compatible con el
          tipo de comunicación. A partir de ahí el detalle muestra el diagrama con el paso actual, el{" "}
          <strong>responsable resuelto</strong>, el <strong>término del paso</strong> (verde; ámbar si vence
          en un día hábil o menos; rojo si ya venció) y las opciones para avanzar. Cada paso completado y la
          cancelación quedan en la bitácora como acción «Flujo de trabajo». Aplicar un flujo <strong>no</strong>{" "}
          cambia el estado del radicado ni el documento firmado — es una capa de seguimiento.
        </p>
        <p className="text-xs font-medium uppercase tracking-wide text-stone-400">Quién completa cada paso</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Aplicar y cancelar un flujo lo hacen quienes operan flujos. <strong>Completar un paso</strong> lo hace su
            responsable: una persona de la dependencia de la comunicación o de la dependencia fija, quien tenga el cargo
            elegido (del catálogo de cargos), quien radicó, quien completó el paso anterior o la persona asignada. El
            administrador de archivo puede completar cualquier paso.
          </li>
          <li>
            Si el siguiente paso <strong>se asigna a mano</strong>, quien completa el paso actual elige a la persona; el
            administrador de archivo puede reasignarlo.
          </li>
          <li>
            Volver a un paso anterior (<strong>devolver</strong>) exige escribir el motivo, que queda en el historial del flujo.
          </li>
          <li>
            Cada persona ve sus pasos en <span className="font-mono text-xs">Correspondencia → Mis tareas de flujo</span>,
            con el término de cada uno; el número aparece también en el menú y en la campana.
          </li>
          <li>
            Un paso que ya se usó no se puede eliminar del flujo: para cambiar la ruta se duplica el flujo y se desactiva
            el anterior.
          </li>
          <li>
            Un paso de tipo <strong>Firma electrónica</strong> no se completa a mano: el flujo avanza solo cuando todos los
            firmantes del documento firman, o toma la salida de rechazo («Rechazado» o «Devolver») si alguien rechaza, con el
            motivo en el historial. Si el documento ya estaba firmado al llegar al paso, avanza de inmediato.
          </li>
          <li>
            Un flujo con <strong>inicio automático</strong> se aplica solo a cada comunicación nueva de su tipo al radicarla,
            incluidas las PQRSD del formulario público. Solo puede haber uno automático activo por tipo.
          </li>
          <li>
            Crear, modificar, activar y desactivar flujos es exclusivo del administrador del sistema y del administrador de
            archivo. Hay plantillas listas para PQRSD, derecho de petición con revisión jurídica, acceso a información pública,
            traslado por competencia, requerimientos de entes de control, oficios con firma, notificación de actos y memorandos.
          </li>
        </ul>
      </Seccion>

      <Seccion n={10} id="roles" icono={Users} titulo="Roles y permisos del módulo">
        <p>
          Acceso denegado por defecto: sin uno de estos cuatro roles asignado (o ser administrador de la
          plataforma, que siempre tiene acceso completo) no se entra al módulo. Un rol puede tener{" "}
          <strong>vigencia</strong> — al vencer, se retira automáticamente sin intervención manual.
        </p>
        <Tabla encabezados={["Rol", "Radica", "Reparte / despacha", "Administra TRD/dependencias", "Alcance"]}>
          <tr>
            <td className="px-2.5 py-1.5 font-mono text-[11px]">OPERADOR_VENTANILLA</td>
            <td className="px-2.5 py-1.5">Sí</td>
            <td className="px-2.5 py-1.5">Sí — reparte, despacha, ve toda la info y los metadatos</td>
            <td className="px-2.5 py-1.5">No</td>
            <td className="px-2.5 py-1.5">Todas las dependencias (ventanilla única). No redacta respuestas</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5 font-mono text-[11px]">FUNCIONARIO_DEPENDENCIA</td>
            <td className="px-2.5 py-1.5">No</td>
            <td className="px-2.5 py-1.5">No</td>
            <td className="px-2.5 py-1.5">No</td>
            <td className="px-2.5 py-1.5">Su dependencia. Solo responde lo que le repartan (o lo devuelve)</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5 font-mono text-[11px]">JEFE_DEPENDENCIA</td>
            <td className="px-2.5 py-1.5">No</td>
            <td className="px-2.5 py-1.5">No</td>
            <td className="px-2.5 py-1.5">No</td>
            <td className="px-2.5 py-1.5">Su dependencia. Opera flujos de trabajo de su área</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5 font-mono text-[11px]">ADMIN_ARCHIVO</td>
            <td className="px-2.5 py-1.5">Sí</td>
            <td className="px-2.5 py-1.5">Sí</td>
            <td className="px-2.5 py-1.5">Sí</td>
            <td className="px-2.5 py-1.5">Todas las dependencias</td>
          </tr>
        </Tabla>
        <p>
          El <strong>reparto</strong> del trámite (a una o varias personas) y las acciones archivísticas sobre un
          radicado — clasificación TRD, palabras clave, metadatos, nivel de acceso, detener/reanudar el término —
          las hace la <strong>ventanilla</strong> (<span className="font-mono text-[11px]">OPERADOR_VENTANILLA</span>),
          el <span className="font-mono text-[11px]">ADMIN_ARCHIVO</span> y el administrador. La ventanilla ve toda
          la información y los metadatos del radicado; lo único que no ve es el espacio para redactar la respuesta —
          eso es del funcionario al que se le repartió.
        </p>
        <p>
          <strong>Flujos de trabajo:</strong> crearlos y editarlos es exclusivo de{" "}
          <span className="font-mono text-[11px]">ADMIN_ARCHIVO</span>; aplicarlos y avanzarlos, de{" "}
          <span className="font-mono text-[11px]">ADMIN_ARCHIVO</span> y{" "}
          <span className="font-mono text-[11px]">JEFE_DEPENDENCIA</span>, con la restricción por dependencia que
          tenga cada flujo.
        </p>
        <p>
          <strong>Firma electrónica:</strong> puede firmar cualquier funcionario del módulo con «puede firmar»
          marcado en su ficha (por defecto, sí) — el administrador de la plataforma lo retira por persona.
          Además, un administrador puede <strong>ocultar todo el módulo SGDEA</strong> a los funcionarios
          (Administración → Políticas de seguridad) mientras se despliega.
        </p>
        <p>
          El rol se asigna desde <Link href="/usuarios" className="text-cdmb-700 underline hover:no-underline">Usuarios</Link>,
          en la ficha de cada persona.
        </p>
      </Seccion>
    </>
  );

  const grupoAdmin = (
    <>
      <Seccion n={11} id="administracion" icono={Settings2} titulo="Administración — TRD/CCD, dependencias y configuración" admin>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Dependencias</strong>: organigrama jerárquico (código, nombre, dependencia padre).
            Desactivar una no borra su historial de comunicaciones ni expedientes, solo deja de estar
            disponible para nuevas asignaciones. Se administra en{" "}
            <Link href="/correspondencia/admin" className="text-cdmb-700 underline hover:no-underline">TRD y metadatos → Tabla de retención (TRD)</Link>.
          </li>
          <li>
            <strong>TRD/CCD</strong>: cada serie y subserie define clasificación, retención (gestión y
            central) y disposición final. Admite <strong>versión</strong> con vigencia (desde/hasta), para
            tener TRD anterior y nueva a la vez. Se carga de a una desde el formulario, o completa por
            CSV/XML — reimportar un archivo con el mismo código actualiza la serie existente en vez de
            duplicarla.
          </li>
          <li>
            <strong>Flujos de trabajo</strong>: ver la pestaña «Flujos y roles». Se administran en{" "}
            <Link href="/correspondencia/admin/flujos" className="text-cdmb-700 underline hover:no-underline">Administración → Flujos de trabajo</Link>.
          </li>
          <li>
            <strong>Campos de metadato</strong>: crear, editar (nombre, ayuda, opciones, obligatoriedad,
            ámbito, serie, valor por defecto), activar/desactivar y eliminar los campos adicionales. Desactivar
            o borrar no toca los valores ya capturados.
          </li>
          <li>
            <strong>Vocabulario controlado</strong>: la lista cerrada de palabras clave de la entidad. Se
            exporta a CSV y XML.
          </li>
          <li>
            <strong>Calendario laboral</strong>: jornada de la entidad y días no laborados — ver la
            sección siguiente.
          </li>
          <li>
            <strong>Vigencia del rol</strong>: al asignar un rol de correspondencia se puede fijar una
            fecha de vencimiento; al vencer, el acceso se retira sin necesidad de una acción manual
            posterior.
          </li>
          <li>
            <strong>Disponibilidad del módulo</strong> y <strong>sello de tiempo</strong> (Administración →
            Seguridad): ocultar el SGDEA a los funcionarios mientras se despliega, y — opcional — la URL de
            una autoridad de sello de tiempo RFC‑3161 que agrega a cada firma un token verificable por un
            tercero. Sin ella, el sello de tiempo queda respaldado por la bitácora inalterable encadenada por
            hash y la huella SHA‑256 de cada firma.
          </li>
          <li>
            <strong>Cuentas de correo</strong>: registro de los buzones de radicación, con el estado de cada revisión. Ver «Radicación por correo».
          </li>
          <li>
            <strong>Matriz de cumplimiento MoReq</strong> y <strong>Manual de demostración</strong>: la matriz lista los requisitos con su estado y la evidencia de cada
            uno, y el manual recorre las funciones del sistema con ejemplos. Ambos se consultan e imprimen desde Administración.
          </li>
          <li>
            <strong>Intercambio XML</strong> (MoReq 3.27): además de la TRD, se exportan con esquema propio
            el organigrama de dependencias, el vocabulario controlado, el índice electrónico de cada
            expediente y la bitácora de auditoría.
          </li>
        </ul>
      </Seccion>

      <Seccion n={12} id="calendario" icono={CalendarDays} titulo="Calendario laboral y términos de ley" admin>
        <p>
          En <span className="font-mono text-xs">Administración → Calendario laboral</span> se define la{" "}
          <strong>jornada</strong> de la entidad: qué días de la semana cuentan como hábiles y el
          horario — <strong>continuo</strong> (un solo bloque) o <strong>partido</strong> (mañana y tarde,
          p. ej. 8–12 y 2–6). De ahí sale el número de horas hábiles por día.
        </p>
        <p>
          Los <strong>festivos de ley de Colombia</strong> (Ley 51/1983) se descuentan solos. Aparte se
          registran los <strong>días no laborados</strong> propios de la entidad — compensados, puentes
          internos, cierres — y los <strong>días hábiles</strong> por decisión de la entidad (un festivo o fin de
          semana que se labora), con motivo. Todo esto alimenta el cálculo de los términos de ley de las PQRSD
          y de los términos de los pasos de un flujo. Al registrar, desactivar o eliminar una excepción, los
          vencimientos de las PQRSD y memorandos en curso que incluyen ese día se corren un día hábil; un cambio
          de jornada afecta los cálculos <strong>hacia adelante</strong>.
        </p>
      </Seccion>

      <Seccion n={13} id="disposicion" icono={Archive} titulo="Disposición final y conservación" admin>
        <p>
          Cada comunicación clasificada recorre, según los años de retención de su subserie, tres fases:{" "}
          <strong>gestión</strong> (en la dependencia que la produjo) → <strong>archivo central</strong>{" "}
          (transferida, con retención adicional) → <strong>disposición final</strong>, ejecutada en{" "}
          <Link href="/correspondencia/disposicion" className="text-cdmb-700 underline hover:no-underline">Archivo central → Disposición final</Link>.
        </p>
        <Tabla encabezados={["Disposición final", "Significado"]}>
          {(["CONSERVACION_TOTAL", "ELIMINACION", "SELECCION", "MICROFILMACION_DIGITALIZACION"] as const).map((d) => (
            <tr key={d}>
              <td className="px-2.5 py-1.5 font-mono text-[11px]">{ETIQUETA_DISPOSICION[d]}</td>
              <td className="px-2.5 py-1.5">
                {d === "CONSERVACION_TOTAL" && "Se conserva permanentemente, por su valor histórico o cultural."}
                {d === "ELIMINACION" && "Se destruye, con acta. No se ejecuta si la comunicación sigue archivada en un expediente aún abierto."}
                {d === "SELECCION" && "Se conserva una muestra representativa; el resto se elimina."}
                {d === "MICROFILMACION_DIGITALIZACION" && "Se reproduce en otro soporte antes de decidir su destino final."}
              </td>
            </tr>
          ))}
        </Tabla>
        <p>
          Los pendientes se pueden agrupar por serie o subserie, ejecutar de a uno o por lotes
          (compartiendo una sola acta cuando la disposición exige eliminar o seleccionar), y{" "}
          <strong>aplazar</strong> una disposición ya vencida cuando haga falta — distinto de{" "}
          <strong>suspender</strong> un término de ley: el aplazamiento afecta la disposición final de un
          expediente, la suspensión afecta el plazo de respuesta de una PQRSD.
        </p>
      </Seccion>

      <Seccion n={14} id="bitacora" icono={ScrollText} titulo="Trazabilidad — bitácora de auditoría" admin>
        <p>
          Cada fila de la{" "}
          <Link href="/correspondencia/bitacora" className="text-cdmb-700 underline hover:no-underline">bitácora</Link>{" "}
          queda encadenada por hash SHA-256 sobre la fila anterior — alterar o borrar una rompe la cadena y
          queda detectable. Registra también lecturas y exportaciones, no solo cambios. Es exportable a CSV y
          a XML con los mismos filtros de la pantalla, y tiene vista de impresión.
        </p>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 border-t border-stone-100 pt-3 sm:grid-cols-2">
          {ACCIONES_BITACORA.map((a) => (
            <div key={a} className="flex items-baseline gap-2">
              <dt className="flex-none">
                <Chip tono="cdmb">{ETIQUETA_ACCION_BITACORA[a]}</Chip>
              </dt>
              <dd className="text-xs text-stone-500">{DESCRIPCION_ACCION_BITACORA[a]}</dd>
            </div>
          ))}
        </dl>
      </Seccion>

      <Seccion n={15} id="copias-indicadores" icono={HardDrive} titulo="Copias de seguridad e indicadores de servicio" admin>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Copias de seguridad</strong> (Administración → Copias de seguridad): copia diaria de la información del SGDEA y de sus documentos, incremental y con
            comprobación de integridad. Se puede generar una en cualquier momento y se ve su avance. La pantalla lista las copias guardadas, el historial de
            ejecuciones y explica qué incluye cada copia y cómo se recupera.
          </li>
          <li>
            <strong>Indicadores de servicio</strong> (Administración → Indicadores de servicio): disponibilidad de las últimas 24 horas, los últimos 30 días, el trimestre
            y el año frente a sus metas; última copia y prueba de restauración con su tiempo; tiempos de búsqueda y de recuperación, que se pueden medir en el momento con
            «Medir tiempos ahora»; y volumen, espacio y estado de los índices.
          </li>
          <li>
            <strong>Digitalización desde escáneres</strong> (Ventanilla única → Bandeja de digitalización): los multifuncionales de red escanean a una carpeta
            compartida que el sistema revisa cada 10 minutos. Un documento con el rótulo del radicado adherido, o precedido de la hoja de digitalización de un
            radicado o expediente, se asigna solo; varias hojas en un mismo escaneo lo separan en varios documentos. Lo que no trae código espera en la bandeja
            para asignarlo o descartarlo. Cada escáner se agrega en Administración → Escáneres: el sistema crea la carpeta, el usuario de red y el recurso compartido, y muestra la ruta, el usuario y la contraseña que se escriben una vez en el equipo, con una guía por marca; el área de tecnología no crea nada a mano.
          </li>
          <li>
            <strong>Reconocimiento de texto (OCR)</strong> (Administración → Reconocimiento de texto): los PDF escaneados y las imágenes de radicados y
            expedientes pasan por reconocimiento óptico de caracteres en el propio servidor, al cargarlos y cada 10 minutos para los pendientes. El texto
            queda disponible en la búsqueda por contenido y el archivo original no cambia. La pantalla muestra el estado del motor, los pendientes, los
            resultados de cada documento y permite procesar en el momento, reintentar y ajustar idiomas y máximo de páginas.
          </li>
          <li>
            <strong>Almacenamiento</strong> (Administración → Almacenamiento): muestra lo que ocupa el SGDEA en el servidor y en la unidad de red de documentos, frente a la
            capacidad asignada, con umbrales de aviso por correo. Las rutas y la capacidad se editan en la propia pantalla; el espacio de la unidad se mide solo por lo
            que ocupan los documentos del sistema, no por el volumen completo que comparten otros sistemas.
          </li>
          <li>
            <strong>Complementos</strong> (Administración → Complementos): lista las herramientas del servidor (reconocimiento de texto, conversión a PDF/A, digitalización,
            correo, interoperabilidad) con su estado y un enlace a su configuración; el administrador del sistema activa o desactiva con un botón el reconocimiento de texto, la conversión a PDF/A,
            la digitalización, la radicación por correo y la interoperabilidad, y el cambio queda en la bitácora. Un complemento desactivado conserva su configuración
            y sus resultados. Debajo, cada serie con disposición final definida puede pasar a disposición automática (acta a nombre del responsable indicado; por defecto es manual).
          </li>
          <li>
            <strong>Formatos de preservación</strong> (Administración → Formatos de preservación): de cada PDF, imagen o documento de Word y Excel de radicados y
            expedientes se genera, en el propio servidor, una copia de preservación en PDF/A (PDF/A-2b por defecto, o PDF/A-1b), al cargar el documento y cada 10
            minutos para los pendientes. El original no cambia y conserva su huella y sus firmas; la copia queda aparte con su propia huella. Un PDF que ya es PDF/A
            no se duplica. La pantalla muestra el estado de las herramientas, los pendientes, las copias, los errores y el espacio ocupado; permite convertir en el
            momento, reintentar, ajustar formato y tamaño máximo, y descargar cada copia (queda en la bitácora).
          </li>
          <li>
            <strong>Interoperabilidad</strong> (Administración → Interoperabilidad): los metadatos de los expedientes de acceso público se publican con OAI-PMH 2.0
            (cosecha en Dublin Core por dependencia y fecha) y con CMIS 1.1, enlace Browser (carpetas y documentos con su huella, en solo lectura). El contenido de los
            documentos exige iniciar sesión con permiso sobre el archivo. La pantalla muestra las direcciones, lo publicado y enlaces para probar cada operación.
          </li>
          <li>
            <strong>Exportación y migración</strong> (ficha del expediente y Administración → Exportación y migración): el expediente se descarga completo en un ZIP, con
            sus documentos, comunicaciones y las comunicaciones relacionadas por «responde a» aunque estén en otro expediente, copias PDF/A cuando existen, índice en
            JSON y CSV con la huella de cada archivo y un informe de las reglas aplicadas. La pantalla muestra el catálogo de reglas y las últimas exportaciones.
          </li>
          <li>
            <strong>Usuarios, auditoría y seguridad</strong> se operan dentro del propio SGDEA: «Usuarios y roles», «Auditoría de cuentas» y «Políticas de seguridad».
          </li>
        </ul>
      </Seccion>
    </>
  );

  const grupoReglas = (
    <>
      <Seccion n={16} id="reglas" icono={Scale} titulo="Reglas y decisiones de diseño del SGDEA">
        <p>
          Todo lo que el sistema hace o <strong>no deja hacer a propósito</strong>, con su razón y su
          fundamento. Se consigna aquí para que no se pierda con el tiempo: si una de estas restricciones
          molesta, primero hay que entender por qué está — muchas protegen un requisito legal.
        </p>

        <p className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-400">Términos de ley y tiempos</p>
        <Tabla encabezados={["Regla", "Por qué / norma"]}>
          <tr>
            <td className="px-2.5 py-1.5">El término de una PQRSD (15 / 10 / 30 días hábiles según el tipo) es fijo en código, <strong>no configurable</strong>.</td>
            <td className="px-2.5 py-1.5">Hacerlo editable abriría la puerta a incumplir la Ley 1755/2015. El SLA de cada paso de un flujo sí se parametriza — eso es política interna, no norma.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">Un funcionario <strong>no puede devolver</strong> un reparto a la ventanilla si faltan 3 días hábiles o menos para el vencimiento.</td>
            <td className="px-2.5 py-1.5">Cerca del plazo hay que atender la comunicación, no rebotarla. Antes de eso sí puede devolverla con motivo.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">Al reanudar un término suspendido se cuenta por los <strong>días hábiles que faltaban</strong>, no se reinicia.</td>
            <td className="px-2.5 py-1.5">Art. 17 CPACA. Piso defensivo de 1 día.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">Cambiar la jornada o el calendario laboral afecta los cálculos <strong>hacia adelante</strong>; los términos ya calculados no cambian solos.</td>
            <td className="px-2.5 py-1.5">Un radicado mantiene el plazo con el que se calculó — la trazabilidad exige que no se altere retroactivamente.</td>
          </tr>
        </Tabla>

        <p className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-400">Firma y sello de tiempo</p>
        <Tabla encabezados={["Regla", "Por qué / norma"]}>
          <tr>
            <td className="px-2.5 py-1.5">La firma es <strong>electrónica con hash</strong> (SHA-256 + identidad + marca de tiempo), no firma digital con certificado de una entidad de certificación acreditada.</td>
            <td className="px-2.5 py-1.5">Ley 527/1999 y Decreto 1074/2015: la firma electrónica tiene plena validez para la gestión documental interna. La firma digital con CA exige un contrato con la entidad de certificación; el sistema ya tiene el punto de conexión listo (abstracción de proveedor, formatos PAdES/CAdES en el modelo).</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">El sello de tiempo por defecto es la <strong>bitácora encadenada por hash</strong>.</td>
            <td className="px-2.5 py-1.5">Da orden verificable e inmutable sin depender de terceros. Si el administrador configura una autoridad de sello de tiempo RFC-3161, cada firma pide además un token verificable por un tercero.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">Todos los funcionarios del módulo pueden firmar, salvo que el administrador retire el «acceso a firma» a alguien puntualmente.</td>
            <td className="px-2.5 py-1.5">No afecta las firmas ya registradas.</td>
          </tr>
        </Tabla>

        <p className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-400">Roles y ciclo de la comunicación</p>
        <Tabla encabezados={["Regla", "Por qué / norma"]}>
          <tr>
            <td className="px-2.5 py-1.5">El <strong>reparto lo hace la ventanilla</strong> (y el rol de archivo / admin como supervisión). Ni el jefe de dependencia ni el funcionario reparten.</td>
            <td className="px-2.5 py-1.5">El reparto está centralizado para que el control de qué atiende cada quién quede en un solo punto.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">El borrador de respuesta lo escribe <strong>solo el funcionario del reparto vigente</strong>. La ventanilla ve toda la información y los metadatos, pero no el espacio para redactar la respuesta.</td>
            <td className="px-2.5 py-1.5">La respuesta es responsabilidad de quien conoce el trámite; la ventanilla la radica y la despacha.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">El <strong>despacho efectivo</strong> (envío real al destinatario) es lo que cierra el ciclo, no la radicación del oficio.</td>
            <td className="px-2.5 py-1.5">Una firma y un radicado no significan que el oficio ya salió. El despacho lo registra la ventanilla de salida.</td>
          </tr>
        </Tabla>

        <p className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-400">Nada se borra — se marca con constancia</p>
        <Tabla encabezados={["Regla", "Por qué / norma"]}>
          <tr>
            <td className="px-2.5 py-1.5">Un radicado <strong>nunca se borra</strong>. Un radicado por error se <strong>anula</strong> con motivo y queda trazado.</td>
            <td className="px-2.5 py-1.5">Ley 594/2000. El consecutivo es inalterable (Acuerdo 060/2001 AGN).</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">La disposición final <strong>nunca borra</strong> la fila de la comunicación — la marca. El original físico se destruye con acta, el registro sobrevive.</td>
            <td className="px-2.5 py-1.5">El registro de qué existió y bajo qué autorización se dispuso es evidencia (Acuerdo 004/2019 AGN).</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">La <strong>bitácora de auditoría nunca se elimina</strong>, ni siquiera al limpiar datos de prueba.</td>
            <td className="px-2.5 py-1.5">Es una cadena de hash: borrar una fila la rompe y queda en evidencia. Un usuario de prueba se desactiva, no se borra, si ya aparece en la bitácora.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">Un archivo <strong>retirado del índice</strong> de un expediente abierto no se borra: queda como constancia, fuera del índice, del hash y del FUID.</td>
            <td className="px-2.5 py-1.5">Mismo principio. Un expediente ya cerrado no admite ningún cambio — el índice quedó firmado (Art. 4.3.2.4 Acuerdo 001/2024 AGN).</td>
          </tr>
        </Tabla>

        <p className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-400">Clasificación, expedientes y adjuntos</p>
        <Tabla encabezados={["Regla", "Por qué / norma"]}>
          <tr>
            <td className="px-2.5 py-1.5">Una <strong>serie sin subserie está prohibida</strong>: o las dos, o ninguna.</td>
            <td className="px-2.5 py-1.5">MoReq 1.34: todo documento debe quedar asociado a una TRD completa. El código de serie no es único globalmente — solo dentro de su dependencia.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">Una subserie con <strong>0 años de retención en gestión</strong> se trata como «no configurada» y se excluye de la disposición final.</td>
            <td className="px-2.5 py-1.5">Un 0 real es prácticamente inexistente en archivística; casi siempre significa que falta configurar la TRD.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">El expediente <strong>no se guarda como un solo PDF</strong>: cada archivo va aparte con su hash, tipo documental, versión y lugar en el índice firmado.</td>
            <td className="px-2.5 py-1.5">Art. 4.3.2.3 Acuerdo 001/2024 AGN. El «PDF consolidado» es una vista armada al vuelo para imprimir o entregar, no reemplaza los originales.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">La <strong>foliación</strong> (número de hojas por documento) la declara quien sube el archivo — por defecto 1.</td>
            <td className="px-2.5 py-1.5">No se detecta automáticamente: no hay librería de conteo de páginas y buena parte del archivo real no es PDF.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">Adjuntos del SGDEA: <strong>máximo 10 archivos por radicado, 2 MB cada uno</strong>. No se aceptan comprimidos (.zip, .rar).</td>
            <td className="px-2.5 py-1.5">Un radicado debe ser liviano y consultable. Trámites Ambientales 2.0 tiene el mismo límite de 2 MB por archivo.</td>
          </tr>
          <tr>
            <td className="px-2.5 py-1.5">La verificación pública de un radicado (<span className="font-mono text-[11px]">/verificar</span>) muestra existencia, tipo, fecha y estado — <strong>nunca el contenido</strong>.</td>
            <td className="px-2.5 py-1.5">Ley 1712/2014: el acceso al contenido está sujeto a las reglas de clasificación y reserva.</td>
          </tr>
        </Tabla>

        <p className="pt-1 text-xs font-medium uppercase tracking-wide text-stone-400">Fuera de alcance — decisiones conscientes</p>
        <ul className="list-disc space-y-1 pl-5 text-xs text-stone-500">
          <li><strong>El PDF consolidado no convierte archivos:</strong> los que no son PDF ni imagen quedan en él como hoja de referencia. Las copias PDF/A se generan aparte, en Administración → Formatos de preservación.</li>
          <li><strong>Sin controladores de escáner en el navegador (TWAIN/WIA) ni reconocimiento ICR/OMR</strong> ni con la API de una empresa de mensajería — la digitalización desde escáneres de red (escanear a carpeta), el código de barras, el registro del despacho y el reconocimiento de texto (OCR) sí están. Las copias digitales de un expediente físico se suben ya escaneadas.</li>
          <li><strong>La interoperabilidad es de solo lectura:</strong> OAI-PMH y CMIS publican los expedientes de acceso público (Administración → Interoperabilidad). Para entregar expedientes completos se usa Exportación y migración.</li>
          <li><strong>Sin país geolocalizado</strong> en la auditoría (requeriría un servicio de GeoIP externo); sí quedan usuario, fecha/hora, IP y navegador/dispositivo.</li>
          <li><strong>Cuatro roles de correspondencia de fábrica</strong>, no roles arbitrarios nuevos.</li>
          <li><strong>Firma digital con entidad de certificación acreditada, formatos PAdES/CAdES/XAdES y estampado con TSA acreditada:</strong> requieren un contrato de la entidad con un proveedor de certificación — el punto de conexión ya está listo en el modelo.</li>
        </ul>
      </Seccion>
    </>
  );

  const grupos = [
    { id: "secciones", label: "Qué hay en cada sección", contenido: <SeccionesMenu modulo="SGDEA" ver={(s) => esAdministrador || !s.rol?.startsWith("Administrador")} /> },
    { id: "ciclo", label: "Radicación y ciclo", contenido: grupoCiclo },
    { id: "expedientes", label: "Expedientes y datos", contenido: grupoExpedientes },
    { id: "flujos", label: "Flujos y roles", contenido: grupoFlujos },
    { id: "reglas", label: "Reglas y decisiones", contenido: grupoReglas },
    ...(esAdministrador ? [{ id: "admin", label: "Administración", contenido: grupoAdmin }] : []),
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/correspondencia" className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Volver a la bandeja
        </Link>
        <BotonImprimir variante="secundario">Imprimir</BotonImprimir>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 print:border-0 print:p-0">
        <div className="flex items-center gap-3 border-b border-stone-200 pb-4">
          {config.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.logoUrl} alt="Logo de la entidad" className="h-12 w-auto" />
          ) : (
            <span className="text-lg font-bold text-cdmb-700">SGDEA</span>
          )}
          <div>
            <p className="text-sm font-semibold text-stone-900">Sistema de Gestión de Documentos Electrónicos de Archivo (SGDEA)</p>
            <p className="text-xs text-stone-500">Documento de referencia técnica</p>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-stone-500">
          Describe, por tipo de radicado y por función del módulo, el estado técnico, la acción disponible y
          el rol mínimo requerido. Base normativa: Ley 594/2000, Ley 1437/2011 (CPACA), Ley 1712/2014, Ley
          527/1999 y Decreto 1074/2015, Acuerdo 060/2001 AGN y Acuerdo Único de la Función Archivística
          (Acuerdo 001/2024 AGN). No sustituye ese marco normativo, lo referencia. Se muestra por pestañas;
          al imprimir se expande completo.
        </p>
      </div>

      <AyudaTabs grupos={grupos} />
    </div>
  );
}
