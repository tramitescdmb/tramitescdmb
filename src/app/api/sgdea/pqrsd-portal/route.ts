import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { datosPeticion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { registrarEjecucion } from "@/lib/procesos-programados";
import { importarFilas, leerLibroPortal, PROCESO_PQRSD_PORTAL, revisarFilas, TAMANO_MAXIMO_LIBRO_MB } from "@/lib/pqrsd-portal";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Revisión (sin radicar) e importación del libro de PQRSD descargado del portal web de la entidad.
 * accion=revisar devuelve qué filas son nuevas; accion=importar radica las nuevas (o las elegidas).
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    return NextResponse.json({ error: "Solo la administración del SGDEA puede importar PQRSD del portal." }, { status: 403 });
  }
  const form = await req.formData();
  const archivo = form.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return NextResponse.json({ error: "Seleccione el libro de Excel descargado del portal." }, { status: 400 });
  if (archivo.size > TAMANO_MAXIMO_LIBRO_MB * 1024 * 1024) return NextResponse.json({ error: `El libro pesa más de ${TAMANO_MAXIMO_LIBRO_MB} MB.` }, { status: 400 });

  const { filas, errores } = await leerLibroPortal(await archivo.arrayBuffer());
  if (filas.length === 0) return NextResponse.json({ error: errores[0] ?? "El libro no trae solicitudes." }, { status: 400 });

  const texto = (k: string) => String(form.get(k) ?? "").trim() || null;
  const incluirCerradas = form.get("incluirCerradas") === "si";

  if (texto("accion") !== "importar") {
    return NextResponse.json({ avisos: errores, filas: await revisarFilas(filas, { incluirCerradas }) });
  }

  const serieId = texto("serieId");
  const subserieId = texto("subserieId");
  if (Boolean(serieId) !== Boolean(subserieId)) return NextResponse.json({ error: "Elija serie y subserie, o deje ambas vacías." }, { status: 400 });
  const numeros = String(form.get("numeros") ?? "").split(",").map((n) => n.trim()).filter(Boolean);

  const resultado = await registrarEjecucion(PROCESO_PQRSD_PORTAL, "manual", session.userId, () =>
    importarFilas(filas, {
      usuarioId: session.userId,
      incluirCerradas,
      dependenciaId: texto("dependenciaId"),
      serieId,
      subserieId,
      avisarPeticionario: form.get("avisar") === "si",
      numeros: numeros.length ? numeros : null,
    })
  );

  const { ip, userAgent } = datosPeticion(req.headers);
  for (const f of resultado.filas) {
    if (f.estado !== "RADICADA" || !f.comunicacionId) continue;
    await registrarAuditoriaDoc({
      entidad: "Comunicacion",
      entidadId: f.comunicacionId,
      accion: "CREA",
      usuarioId: session.userId,
      ip,
      userAgent,
      detalle: `Radicó ${f.radicado} desde la solicitud ${f.numero} del portal web (archivo «${archivo.name.slice(0, 120)}»)`,
    });
  }
  return NextResponse.json({ avisos: errores, ...resultado });
}
