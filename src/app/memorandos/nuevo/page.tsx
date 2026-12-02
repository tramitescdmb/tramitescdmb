import Link from "next/link";
import { redirect } from "next/navigation";
import { FileEdit, Reply } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { listarDependenciasActivas } from "@/lib/dependencias";
import { listarSeriesVigentes } from "@/lib/trd";
import { subserieBuscable } from "@/lib/trd-presentacion";
import { listarPlantillas } from "@/lib/plantillas";
import { db } from "@/lib/db";
import { anioColombia } from "@/lib/fecha";
import { cargoDelFirmante } from "@/lib/jerarquia-firma";
import { contarDestinatariosMasivos, contextoMemorandos, idsConPermisoMemorandos, memorandoPendienteDe, PERMISO_RECIBIR_MEMORANDOS, puedeRecibirMemorando, tieneCargoDeMemorandos, TEXTO_QUIEN_ENVIA } from "@/lib/memorandos";
import { oficinaDeUsuario, selectOficina, whereUsuariosConOficina } from "@/lib/contrato-vigente";
import { CIUDAD_MEMORANDO, fechaLargaMemorando } from "@/lib/memorandos-formato";
import { MemorandoForm, type BorradorEnFormulario, type ModoMemorando, type PersonaOpcion, type RespuestaA } from "@/components/memorandos/MemorandoForm";
import { firmantesParaBorrador, leerDatosBorrador, oficinaParaBorradores, type FirmanteBorrador, puedeRevisarBorrador, TEXTO_SIN_OFICINA_BORRADOR } from "@/lib/memorandos-borradores";
import { CabeceraTablero } from "@/components/tablero";

export default async function NuevoMemorandoPage({ searchParams }: { searchParams: Promise<{ respondeAId?: string; borradorId?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { respondeAId, borradorId } = await searchParams;
  const permisos = await obtenerPermisosUsuario(session.userId);
  const ctx = await contextoMemorandos(session.userId, permisos);
  const puedeEnviar = ctx.firmante && Boolean(ctx.dependenciaId || ctx.origenLibre);

  // Modo del formulario: quien firma envía; cualquier otra persona de la oficina proyecta un borrador;
  // quien firma abre el borrador que otra persona pasó a revisión.
  let modo: ModoMemorando = puedeEnviar ? "enviar" : "borrador";
  let borrador: BorradorEnFormulario | null = null;
  let oficinaBorrador: string | null = null;
  const irABorradores = (msg: string) => redirect(`/memorandos/borradores?error=${encodeURIComponent(msg)}`);
  if (borradorId) {
    const b = await db.borradorMemorando.findUnique({ where: { id: borradorId }, include: { autor: { select: { id: true, nombre: true } } } });
    if (!b) irABorradores("El borrador no existe.");
    else if (b.autorId === session.userId && (b.estado === "EDICION" || b.estado === "DEVUELTO" || b.estado === "EN_REVISION")) {
      modo = "borrador";
      if (b.avisoAutor) await db.borradorMemorando.update({ where: { id: b.id }, data: { avisoAutor: false } });
    } else if (b.estado === "EN_REVISION" && puedeRevisarBorrador(ctx, b)) {
      modo = "revision";
    } else irABorradores("Ese borrador ya no se puede abrir: fue enviado, devuelto, descartado o no es de su oficina.");
    if (b && (b.estado === "EDICION" || b.estado === "DEVUELTO" || b.estado === "EN_REVISION")) {
      borrador = { id: b.id, estado: b.estado, nota: b.nota, autor: b.autor, datos: leerDatosBorrador(b.datos) };
      oficinaBorrador = b.dependenciaOrigenId;
    }
  } else if (modo === "borrador") {
    oficinaBorrador = await oficinaParaBorradores(session.userId);
    if (!oficinaBorrador) {
      return (
        <div className="mx-auto max-w-lg rounded-md border border-stone-200 bg-white p-6 text-center">
          <h2 className="text-base font-semibold text-stone-900">Proyectar un memorando</h2>
          <p className="mt-2 text-sm text-stone-600">{TEXTO_SIN_OFICINA_BORRADOR}</p>
          <p className="mt-2 text-xs text-stone-500">{TEXTO_QUIEN_ENVIA}</p>
          <Link href="/memorandos" className="mt-4 inline-flex rounded border border-stone-300 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50">
            Ir a la bandeja
          </Link>
        </div>
      );
    }
  }

  // Borrador de quien lo proyecta: a quién puede pasarlo (su jefe, el de la oficina de la que depende o
  // un coordinador) y, con eso, desde qué oficina saldría.
  let firmantes: FirmanteBorrador[] = [];
  if (modo === "borrador") {
    const oficinaAutor = await oficinaParaBorradores(session.userId);
    if (oficinaAutor) {
      firmantes = await firmantesParaBorrador(session.userId, oficinaAutor);
      const elegido = firmantes.find((f) => f.id === borrador?.datos.firmanteId) ?? firmantes.find((f) => f.dependenciaId === oficinaAutor) ?? firmantes[0];
      oficinaBorrador = borrador?.estado === "EN_REVISION" ? oficinaBorrador : elegido?.dependenciaId ?? oficinaAutor;
    }
  }
  const oficinasBorrador = new Set([oficinaBorrador, ...firmantes.map((f) => f.dependenciaId)]);

  const original = respondeAId && modo === "enviar" ? await memorandoPendienteDe(respondeAId, ctx) : null;
  if (respondeAId && !original) redirect(`/memorandos/${respondeAId}?error=${encodeURIComponent("Este memorando ya fue respondido o no está dirigido a su oficina.")}`);

  const [dependencias, series, plantillas, usuarios, totalesMasivos, recibenPorRol] = await Promise.all([
    listarDependenciasActivas(),
    listarSeriesVigentes(),
    listarPlantillas("INTERNA"),
    db.usuario.findMany({
      where: { AND: [{ activo: true }, whereUsuariosConOficina()] },
      select: {
        ...selectOficina(),
        id: true,
        nombre: true,
        denominacionComplemento: true,
        denominacionEncargo: true,
        sexo: true,
        dependenciasResponsable: { select: { id: true } },
      },
      orderBy: { nombre: "asc" },
    }),
    modo === "borrador" ? Promise.resolve(undefined) : contarDestinatariosMasivos(session.userId),
    idsConPermisoMemorandos(PERMISO_RECIBIR_MEMORANDOS),
  ]);
  // Oficina de cada persona: la de su ficha si es de planta; la de su contrato vigente en GECON si es contratista.
  const personas: PersonaOpcion[] = usuarios.map((u) => {
    const oficina = oficinaDeUsuario(u);
    return {
      id: u.id,
      nombre: u.nombre,
      cargo: cargoDelFirmante(u, "SGDEA"),
      dependenciaId: oficina,
      dirige: tieneCargoDeMemorandos(u) || u.dependenciasResponsable.some((d) => d.id === oficina),
      recibe: puedeRecibirMemorando(u, recibenPorRol),
    };
  });
  let yo = personas.find((p) => p.id === session.userId);
  // Quien proyecta un borrador sin salir en la lista de personas con oficina (p. ej. un contratista sin
  // contrato vigente en GECON, que usa la oficina de su ficha) también puede escribirlo.
  if (!yo && (ctx.origenLibre || modo === "borrador")) {
    const u = await db.usuario.findUnique({
      where: { id: session.userId },
      select: { nombre: true, denominacionEmpleo: true, denominacionComplemento: true, denominacionEncargo: true, sexo: true, rolesContratacion: true },
    });
    if (u) yo = { id: session.userId, nombre: u.nombre, cargo: cargoDelFirmante(u, "SGDEA"), dependenciaId: modo === "borrador" ? oficinaBorrador : null, dirige: false, recibe: false };
  }
  const origen = oficinaBorrador
    ? dependencias.find((d) => d.id === oficinaBorrador)
    : dependencias.find((d) => d.id === ctx.dependenciaId) ?? (ctx.origenLibre ? dependencias[0] : undefined);
  if (!yo || !origen) redirect("/memorandos");

  const respondeA: RespuestaA | null =
    original && original.dependenciaOrigenId
      ? {
          id: original.id,
          radicado: original.radicado,
          asunto: original.asunto,
          contenido: original.respuestaTexto,
          dependenciaDestinoId: original.dependenciaOrigenId,
          usuarioDestinoId: personas.find((u) => u.id === original.radicadoPorId && u.dependenciaId === original.dependenciaOrigenId && u.recibe)?.id ?? null,
          proyectoId: original.respuestaPorId,
        }
      : null;

  return (
    <div className="space-y-4">
      <CabeceraTablero
        icon={original ? Reply : FileEdit}
        titulo={original ? `Responder memorando ${original.radicado}` : modo === "revision" ? "Revisar borrador de memorando" : modo === "borrador" ? "Borrador de memorando" : "Nuevo memorando"}
        descripcion={
          modo === "borrador"
            ? "Proyecte el memorando. Lo firma y envía quien está autorizado en su oficina."
            : "Diligencie el formato. Se firma electrónicamente al enviarlo."
        }
      />
      <MemorandoForm
        dependencias={dependencias.map((d) => ({ id: d.id, nombre: d.nombre, codigo: d.codigo, sigla: d.sigla }))}
        origenLibre={Boolean(ctx.origenLibre)}
        series={series
          // Solo la TRD de la oficina que envía (el administrador, que elige la oficina, recibe todas y se filtran en pantalla).
          .filter((s) => (ctx.origenLibre && modo === "enviar") || s.dependenciaId === origen.id || (modo === "borrador" && oficinasBorrador.has(s.dependenciaId)))
          .map((s) => ({
          id: s.id,
          codigo: s.codigo,
          nombre: s.nombre,
          dependenciaId: s.dependenciaId,
          dependenciaNombre: s.dependencia?.nombre ?? null,
          subseries: s.subseries.map(subserieBuscable),
        }))}
        personas={personas}
        remitente={{ id: yo.id, nombre: yo.nombre, cargo: yo.cargo }}
        dependenciaOrigen={{ id: origen.id, nombre: origen.nombre, codigo: origen.codigo, sigla: origen.sigla }}
        anio={anioColombia()}
        ciudad={CIUDAD_MEMORANDO}
        fecha={fechaLargaMemorando(new Date())}
        plantillas={plantillas}
        respondeA={respondeA}
        totalesMasivos={totalesMasivos}
        modo={modo}
        borrador={borrador}
        firmantes={firmantes}
      />
    </div>
  );
}
