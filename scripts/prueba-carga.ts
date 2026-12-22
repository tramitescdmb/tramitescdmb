/**
 * Prueba de carga y tiempos de respuesta (MoReq 8.4, 8.5 y 8.6). Solo hace consultas (GET); no cambia datos.
 *
 * Uso en la VM (como el usuario del servicio, en la carpeta de la aplicación):
 *   npm run prueba:carga -- --correo usuario@entidad.gov.co [--url http://127.0.0.1:3000] [--niveles 1,10,25,50] [--segundos 20]
 *
 * La cuenta indicada debe existir y estar activa; la prueba entra con ella (sesión firmada con SESSION_SECRET).
 * Mide cada ruta en niveles crecientes de usuarios simultáneos y deja un informe en Markdown en /tmp.
 */
import "../src/lib/cargar-env";
import fs from "fs";
import { SignJWT } from "jose";
import { db } from "../src/lib/db";

type Ruta = { grupo: "Búsqueda sencilla" | "Búsqueda compleja" | "Funcionalidad"; nombre: string; ruta: string; limite: number };

const RUTAS: Ruta[] = [
  { grupo: "Búsqueda sencilla", nombre: "Buscador general", ruta: "/api/buscar?q=agua", limite: 3 },
  { grupo: "Búsqueda sencilla", nombre: "Radicados por texto", ruta: "/correspondencia?q=solicitud", limite: 3 },
  { grupo: "Búsqueda sencilla", nombre: "Expedientes del SGDEA por texto", ruta: "/correspondencia/expedientes?q=2026", limite: 3 },
  { grupo: "Búsqueda compleja", nombre: "Radicados con varios filtros", ruta: "/correspondencia?q=a&tipo=RECIBIDA&vencimiento=vencidas&orden=antiguos", limite: 5 },
  { grupo: "Búsqueda compleja", nombre: "Histórico SINCA con filtros", ruta: "/historico/solicitudes?q=licencia&page=2", limite: 5 },
  { grupo: "Búsqueda compleja", nombre: "Contratos con filtros", ruta: "/contratacion/expedientes?q=prestacion&vigencia=2026", limite: 5 },
  { grupo: "Funcionalidad", nombre: "Estado del servicio", ruta: "/api/salud", limite: 5 },
  { grupo: "Funcionalidad", nombre: "Dashboard", ruta: "/dashboard", limite: 5 },
  { grupo: "Funcionalidad", nombre: "SGDEA: panel", ruta: "/correspondencia/panel", limite: 5 },
  { grupo: "Funcionalidad", nombre: "SGDEA: bandeja", ruta: "/correspondencia", limite: 5 },
  { grupo: "Funcionalidad", nombre: "SGDEA: matriz MoReq", ruta: "/correspondencia/matriz-moreq", limite: 5 },
  { grupo: "Funcionalidad", nombre: "SGDEA: bitácora", ruta: "/correspondencia/bitacora", limite: 5 },
  { grupo: "Funcionalidad", nombre: "Memorandos", ruta: "/memorandos", limite: 5 },
  { grupo: "Funcionalidad", nombre: "GECON: panel", ruta: "/contratacion/panel", limite: 5 },
  { grupo: "Funcionalidad", nombre: "Histórico SINCA", ruta: "/historico/solicitudes", limite: 5 },
  { grupo: "Funcionalidad", nombre: "Mi cuenta", ruta: "/mi-cuenta", limite: 5 },
];

function arg(nombre: string, porOmision: string): string {
  const i = process.argv.indexOf(`--${nombre}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1]! : porOmision;
}

function percentil(ordenados: number[], p: number): number {
  if (!ordenados.length) return 0;
  return ordenados[Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1)]!;
}

type Medida = { n: number; errores: number; p50: number; p95: number; p99: number; max: number; rps: number };

async function medir(url: string, cookie: string, concurrencia: number, segundos: number): Promise<Medida> {
  const tiempos: number[] = [];
  let errores = 0;
  const fin = Date.now() + segundos * 1000;
  const trabajador = async () => {
    while (Date.now() < fin) {
      const t0 = performance.now();
      try {
        const r = await fetch(url, { headers: { cookie }, redirect: "manual" });
        await r.arrayBuffer();
        if (r.status >= 400) errores++;
      } catch {
        errores++;
      }
      tiempos.push((performance.now() - t0) / 1000);
    }
  };
  const t0 = Date.now();
  await Promise.all(Array.from({ length: concurrencia }, trabajador));
  const dur = (Date.now() - t0) / 1000;
  tiempos.sort((a, b) => a - b);
  return { n: tiempos.length, errores, p50: percentil(tiempos, 50), p95: percentil(tiempos, 95), p99: percentil(tiempos, 99), max: tiempos.at(-1) ?? 0, rps: tiempos.length / dur };
}

const s = (x: number) => `${x.toFixed(2)} s`;

async function main() {
  const correo = arg("correo", "");
  const base = arg("url", "http://127.0.0.1:3000").replace(/\/$/, "");
  const niveles = arg("niveles", "1,10,25,50").split(",").map(Number).filter((n) => n > 0);
  const segundos = Math.max(5, Number(arg("segundos", "20")));
  if (!correo) throw new Error("Indique la cuenta con --correo usuario@entidad.gov.co");
  const secreto = process.env.SESSION_SECRET;
  if (!secreto) throw new Error("SESSION_SECRET no está en el .env");

  const u = await db.usuario.findUnique({ where: { email: correo }, select: { id: true, email: true, nombre: true, rol: true, activo: true } });
  if (!u || !u.activo) throw new Error(`La cuenta ${correo} no existe o no está activa.`);
  const loginAt = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({ userId: u.id, email: u.email, nombre: u.nombre, rol: u.rol, cargos: [], cargosEncargo: [], loginAt })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(new TextEncoder().encode(secreto));
  const cookie = `sinca_session=${token}`;

  const [docs, radicados, expedientes] = await Promise.all([db.documentoArchivo.count(), db.comunicacion.count(), db.expedienteDocumental.count()]);
  const inicio = new Date();
  const filas: string[] = [];
  let incumple = 0;
  console.log(`Prueba de carga contra ${base} con ${u.nombre}. Niveles: ${niveles.join(", ")} usuarios simultáneos, ${segundos} s cada uno.\n`);

  for (const r of RUTAS) {
    // Calentamiento: la primera visita compila y llena cachés; no se cuenta.
    await fetch(base + r.ruta, { headers: { cookie }, redirect: "manual" }).then((x) => x.arrayBuffer()).catch(() => {});
    for (const c of niveles) {
      const m = await medir(base + r.ruta, cookie, c, segundos);
      const ok = m.p95 <= r.limite && m.errores === 0;
      if (!ok) incumple++;
      const linea = `| ${r.grupo} | ${r.nombre} | ${c} | ${m.n} | ${m.rps.toFixed(1)} | ${s(m.p50)} | ${s(m.p95)} | ${s(m.p99)} | ${s(m.max)} | ${m.errores} | ${r.limite} s | ${ok ? "Cumple" : "NO cumple"} |`;
      filas.push(linea);
      console.log(`${ok ? "✓" : "✗"} ${r.nombre.padEnd(34)} ${String(c).padStart(3)} usuarios · p95 ${s(m.p95)} · máx ${s(m.max)} · ${m.rps.toFixed(1)} consultas/s · errores ${m.errores}`);
    }
  }

  const nombre = `/tmp/prueba-carga-${inicio.toISOString().slice(0, 16).replace(/[-:T]/g, "")}.md`;
  const informe = [
    `# Prueba de carga y tiempos de respuesta`,
    ``,
    `- Fecha: ${inicio.toLocaleString("es-CO", { timeZone: "America/Bogota" })} (hora de Bogotá)`,
    `- Destino: ${base} (aplicación en la VM, sin pasar por la red)`,
    `- Volumen en la base: ${radicados.toLocaleString("es-CO")} radicados, ${expedientes.toLocaleString("es-CO")} expedientes documentales, ${docs.toLocaleString("es-CO")} documentos de archivo`,
    `- Niveles: ${niveles.join(", ")} usuarios simultáneos, ${segundos} s por nivel y ruta, sin pausa entre consultas`,
    `- Criterio: percentil 95 dentro del límite (3 s búsqueda sencilla, 5 s compleja y demás funcionalidades) y cero errores`,
    ``,
    `| Grupo | Ruta | Usuarios | Consultas | Consultas/s | p50 | p95 | p99 | Máximo | Errores | Límite | Resultado |`,
    `|---|---|---|---|---|---|---|---|---|---|---|---|`,
    ...filas,
    ``,
    incumple === 0 ? `Resultado: todas las mediciones cumplen.` : `Resultado: ${incumple} medición(es) no cumplen.`,
  ].join("\n");
  fs.writeFileSync(nombre, informe + "\n");
  console.log(`\n${incumple === 0 ? "TODAS CUMPLEN" : `${incumple} medición(es) NO cumplen`}. Informe: ${nombre}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect().finally(() => process.exit()));
