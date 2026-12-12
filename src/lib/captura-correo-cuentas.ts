import { db } from "@/lib/db";
import { prepararEnvio, type EnvioPreparado } from "@/lib/correo-microsoft";
import { capturarCorreo, type DireccionCorreo } from "@/lib/captura-correo";

export const PROCESO_CAPTURA_CORREO = "captura-correo";
const POR_REVISION = 50;
const MAX_PAGINAS = 4;

export type ResultadoCuenta = { cuenta: string; capturados: number; repetidos: number; fallidos: number; ok: boolean; mensaje?: string };
export type ResultadoCapturaCuentas = { ok: boolean; cuentas: number; capturados: number; repetidos: number; fallidos: number; detalle: ResultadoCuenta[] };

type Cliente = Pick<EnvioPreparado, "graph">;
type MensajeGraph = { id: string };
type CuentaCaptura = {
  id: string;
  correo: string;
  activa: boolean;
  capturaEntrada: boolean;
  capturaSalida: boolean;
  carpetaEntrada: string;
  carpetaSalida: string;
  dependenciaId: string | null;
  serieId: string | null;
  subserieId: string | null;
  creadaPorId: string | null;
};

export const CARPETA_RADICADOS = "Radicados";

async function mensajeDeFalla(r: Response | { error: string }): Promise<string | null> {
  if (!(r instanceof Response)) return r.error;
  if (r.ok) return null;
  if (r.status === 403) return "La aplicación no tiene permiso para leer y mover correos de este buzón (Mail.ReadWrite).";
  if (r.status === 404) return "El buzón no existe en Microsoft 365.";
  const cuerpo = (await r.json().catch(() => ({}))) as { error?: { code?: string; message?: string } };
  return `Microsoft 365 respondió ${r.status}${cuerpo.error?.code ? ` · ${cuerpo.error.code}` : ""}: ${cuerpo.error?.message ?? "sin detalle"}`;
}

type Carpeta = { id: string };

async function buscarCarpeta(cliente: Cliente, ruta: string, nombre: string): Promise<{ carpeta: Carpeta | null; falla: string | null }> {
  const r = await cliente.graph(`${ruta}?$top=100&$select=id,displayName`);
  const falla = await mensajeDeFalla(r);
  if (falla || !(r instanceof Response)) return { carpeta: null, falla: falla ?? "Sin respuesta de Microsoft 365." };
  const datos = (await r.json()) as { value?: { id: string; displayName: string }[] };
  const buscado = nombre.trim().toLowerCase();
  const hallada = (datos.value ?? []).find((f) => f.displayName.trim().toLowerCase() === buscado);
  return { carpeta: hallada ? { id: hallada.id } : null, falla: null };
}

/** La carpeta vigilada puede estar al nivel del buzón o dentro de la bandeja de entrada. */
async function resolverCarpeta(cliente: Cliente, buzon: string, nombre: string): Promise<{ carpeta: Carpeta | null; falla: string | null }> {
  for (const ruta of [`${buzon}/mailFolders`, `${buzon}/mailFolders/inbox/childFolders`]) {
    const r = await buscarCarpeta(cliente, ruta, nombre);
    if (r.falla || r.carpeta) return r;
  }
  return { carpeta: null, falla: `No existe la carpeta «${nombre}» en el buzón. Créela en el correo y deje allí los mensajes que deben radicarse.` };
}

/** Carpeta «Radicados» dentro de la vigilada: allí se mueven los mensajes ya registrados para que la vigilada quede corta. */
async function carpetaDeRadicados(cliente: Cliente, buzon: string, vigilada: Carpeta): Promise<Carpeta | null> {
  const ruta = `${buzon}/mailFolders/${encodeURIComponent(vigilada.id)}/childFolders`;
  const existente = await buscarCarpeta(cliente, ruta, CARPETA_RADICADOS);
  if (existente.carpeta) return existente.carpeta;
  if (existente.falla) return null;
  const creada = await cliente.graph(ruta, { method: "POST", body: JSON.stringify({ displayName: CARPETA_RADICADOS }) });
  if (!(creada instanceof Response) || !creada.ok) return null;
  const datos = (await creada.json()) as { id?: string };
  return datos.id ? { id: datos.id } : null;
}

async function revisarCarpeta(cliente: Cliente, cuenta: CuentaCaptura, direccion: DireccionCorreo, r: ResultadoCuenta): Promise<string | null> {
  const entrada = direccion === "ENTRADA";
  const buzon = `/users/${encodeURIComponent(cuenta.correo)}`;
  const nombre = entrada ? cuenta.carpetaEntrada : cuenta.carpetaSalida;
  const { carpeta, falla: sinCarpeta } = await resolverCarpeta(cliente, buzon, nombre);
  if (!carpeta) return sinCarpeta;
  const radicados = await carpetaDeRadicados(cliente, buzon, carpeta);
  const consulta = [`$orderby=${encodeURIComponent("receivedDateTime asc")}`, `$top=${POR_REVISION}`, `$select=id`].join("&");
  let ruta: string | null = `${buzon}/mailFolders/${encodeURIComponent(carpeta.id)}/messages?${consulta}`;
  for (let pagina = 0; ruta && pagina < MAX_PAGINAS; pagina++) {
    const respuesta = await cliente.graph(ruta);
    const falla = await mensajeDeFalla(respuesta);
    if (falla || !(respuesta instanceof Response)) return falla ?? "Sin respuesta de Microsoft 365.";
    const datos = (await respuesta.json()) as { value?: MensajeGraph[]; "@odata.nextLink"?: string };
    for (const m of datos.value ?? []) {
      const crudo = await cliente.graph(`${buzon}/messages/${encodeURIComponent(m.id)}/$value`);
      const f = await mensajeDeFalla(crudo);
      if (f || !(crudo instanceof Response)) return f ?? "No se pudo leer un mensaje.";
      let registrado = false;
      try {
        const res = await capturarCorreo({
          contenido: Buffer.from(await crudo.arrayBuffer()),
          nombreArchivo: `${m.id.slice(-24)}.eml`,
          direccion,
          usuarioId: entrada ? null : cuenta.creadaPorId,
          dependenciaId: cuenta.dependenciaId,
          serieId: cuenta.serieId,
          subserieId: cuenta.subserieId,
          cuentaId: cuenta.id,
        });
        registrado = true;
        if (res.estado === "CAPTURADO") r.capturados++;
        else r.repetidos++;
      } catch (e) {
        r.fallidos++;
        console.error(`Captura de correo (${cuenta.correo}):`, e);
      }
      if (registrado && radicados) {
        await cliente.graph(`${buzon}/messages/${encodeURIComponent(m.id)}/move`, { method: "POST", body: JSON.stringify({ destinationId: radicados.id }) });
      }
    }
    const siguiente: string | undefined = datos["@odata.nextLink"];
    ruta = siguiente ? siguiente.replace("https://graph.microsoft.com/v1.0", "") : null;
  }
  return null;
}

/** Revisa un buzón gestionado: captura los mensajes nuevos de entrada y salida y recuerda hasta dónde llegó. */
export async function revisarCuentaCaptura(cuenta: CuentaCaptura, cliente?: Cliente | null): Promise<ResultadoCuenta> {
  const r: ResultadoCuenta = { cuenta: cuenta.correo, capturados: 0, repetidos: 0, fallidos: 0, ok: true };
  const c = cliente ?? (await prepararEnvio());
  if (!c) {
    r.ok = false;
    r.mensaje = "El correo institucional no está configurado o no tiene claves vigentes.";
  } else {
    const fallas: string[] = [];
    for (const direccion of ["ENTRADA", "SALIDA"] as const) {
      if (direccion === "ENTRADA" ? !cuenta.capturaEntrada : !cuenta.capturaSalida) continue;
      const falla = await revisarCarpeta(c, cuenta, direccion, r);
      if (falla) fallas.push(`${direccion === "ENTRADA" ? "Recibidos" : "Enviados"}: ${falla}`);
    }
    if (fallas.length) {
      r.ok = false;
      r.mensaje = fallas.join(" ");
    } else if (r.fallidos) {
      r.mensaje = `${r.fallidos} mensaje(s) no se pudieron registrar; quedan en la carpeta y se reintentan en la próxima revisión.`;
    }
  }
  const resumen = r.ok
    ? `${r.capturados} capturado(s), ${r.repetidos} ya registrado(s)${r.mensaje ? `. ${r.mensaje}` : ""}`
    : r.mensaje ?? "Error";
  await db.cuentaCorreoCaptura.update({ where: { id: cuenta.id }, data: { ultimaRevision: new Date(), ultimaRevisionOk: r.ok, ultimoResultado: resumen.slice(0, 1000) } });
  return r;
}

/** Revisa todas las cuentas activas (temporizador del servidor o botón «Revisar ahora»). */
export async function revisarCuentasCaptura(soloId?: string): Promise<ResultadoCapturaCuentas> {
  const cuentas = await db.cuentaCorreoCaptura.findMany({ where: { activa: true, ...(soloId ? { id: soloId } : {}) }, orderBy: { createdAt: "asc" } });
  const detalle: ResultadoCuenta[] = [];
  const cliente = cuentas.length ? await prepararEnvio() : null;
  for (const cuenta of cuentas) detalle.push(await revisarCuentaCaptura(cuenta, cliente));
  return {
    ok: detalle.every((d) => d.ok),
    cuentas: detalle.length,
    capturados: detalle.reduce((a, d) => a + d.capturados, 0),
    repetidos: detalle.reduce((a, d) => a + d.repetidos, 0),
    fallidos: detalle.reduce((a, d) => a + d.fallidos, 0),
    detalle,
  };
}
