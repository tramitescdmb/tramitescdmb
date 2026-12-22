import "../src/lib/cargar-env";
import fs from "fs";
import path from "path";
import { db } from "../src/lib/db";
import { registrarAuditoriaDoc } from "../src/lib/auditoria-doc";
import { esEstadoMoreq, ETIQUETA_ESTADO_MOREQ } from "../src/lib/matriz-moreq";
import { CLAVES_MATRIZ, MARCA_MATRIZ_MEMORANDOS } from "../src/lib/avisos-correo";

// Uso (en la VM, como el usuario tramites, desde /opt/tramites/app):
//   npm run moreq:aplicar                    → solo muestra lo que cambiaría
//   npm run moreq:aplicar -- --aplicar       → actualiza la matriz MoReq y enciende todas las notificaciones por correo
// Un requisito solo se cambia si su estado actual es el esperado (no pisa lo que alguien editó a mano).
// Cada cambio queda en la bitácora inalterable, igual que una edición desde la pantalla.

type Cambio = { numero: string; desde: string; estado: string; nota: string };

// Todos los lotes de cambios (data/sgdea/matriz-moreq-cambios-*.json), en orden de nombre.
const CARPETA = path.join(__dirname, "..", "data", "sgdea");
const lotes: Cambio[] = fs
  .readdirSync(CARPETA)
  .filter((n) => /^matriz-moreq-cambios-.+\.json$/.test(n))
  .sort()
  .flatMap((n) => JSON.parse(fs.readFileSync(path.join(CARPETA, n), "utf8")) as Cambio[]);

// Si un requisito aparece en varios lotes vale el último; se acepta como estado de partida cualquiera de la cadena
// (así correrlo otra vez no alterna la nota entre lotes ni omite lo que ya llegó a un estado intermedio).
const porNumero = new Map<string, Cambio & { aceptados: Set<string> }>();
for (const c of lotes) {
  const previo = porNumero.get(c.numero);
  const aceptados = new Set([...(previo?.aceptados ?? []), c.desde, c.estado]);
  porNumero.set(c.numero, { ...c, aceptados });
}
const cambios = [...porNumero.values()];

async function main() {
  const aplicar = process.argv.includes("--aplicar");
  console.log(aplicar ? "APLICANDO cambios." : "Vista previa (nada se guarda). Para aplicar: npm run moreq:aplicar -- --aplicar");

  let cambiados = 0;
  let omitidos = 0;
  for (const c of cambios) {
    if (!esEstadoMoreq(c.estado) || !esEstadoMoreq(c.desde)) throw new Error(`Estado no válido en ${c.numero}`);
    const actual = await db.requisitoMoreq.findUnique({ where: { numero: c.numero }, select: { id: true, estado: true, nota: true } });
    if (!actual) {
      console.log(`  ${c.numero}: no existe en la base (se omite)`);
      omitidos++;
      continue;
    }
    if (actual.estado === c.estado && actual.nota === c.nota) continue;
    if (!c.aceptados.has(actual.estado)) {
      console.log(`  ${c.numero}: está en ${ETIQUETA_ESTADO_MOREQ[actual.estado]} y se esperaba ${ETIQUETA_ESTADO_MOREQ[c.desde]}; se omite (alguien lo editó)`);
      omitidos++;
      continue;
    }
    const detalle = actual.estado !== c.estado ? `estado ${ETIQUETA_ESTADO_MOREQ[actual.estado]} → ${ETIQUETA_ESTADO_MOREQ[c.estado]}; nota actualizada` : "nota actualizada";
    console.log(`  ${c.numero}: ${detalle}`);
    cambiados++;
    if (!aplicar) continue;
    await db.requisitoMoreq.update({ where: { id: actual.id }, data: { estado: c.estado, nota: c.nota, actualizadoEn: new Date() } });
    await registrarAuditoriaDoc({ entidad: "RequisitoMoreq", entidadId: c.numero, accion: "MODIFICA", usuarioId: null, detalle: `Matriz MoReq ${c.numero}: ${detalle} (revisión del 12-dic-2026)` });
  }

  const config = await db.configuracionSitio.findUnique({ where: { id: "singleton" }, select: { avisosCorreoActivos: true } });
  const activos = new Set(config?.avisosCorreoActivos ?? []);
  const faltan = CLAVES_MATRIZ.filter((c) => !activos.has(c));
  console.log(`Notificaciones por correo: ${CLAVES_MATRIZ.length - faltan.length} de ${CLAVES_MATRIZ.length} encendidas.${faltan.length ? ` Se encienden: ${faltan.join(", ")}` : ""}`);
  if (aplicar && faltan.length) {
    await db.configuracionSitio.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", avisosCorreoActivos: [...CLAVES_MATRIZ, MARCA_MATRIZ_MEMORANDOS] },
      update: { avisosCorreoActivos: [...new Set([...activos, ...CLAVES_MATRIZ, MARCA_MATRIZ_MEMORANDOS])] },
    });
    await registrarAuditoriaDoc({ entidad: "ConfiguracionSitio", entidadId: "avisosCorreo", accion: "MODIFICA", usuarioId: null, detalle: `Se encienden ${faltan.length} notificaciones por correo: ${faltan.join(", ")}`.slice(0, 500) });
  }

  console.log(`Requisitos: ${cambiados} con cambios, ${omitidos} omitidos.${aplicar ? " Guardado." : ""}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
