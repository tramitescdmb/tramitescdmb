#!/usr/bin/env node
// Recursos compartidos de los escáneres (SGDEA › Administración › Escáneres). Lo corre root cada minuto
// (tramites-escaneres.timer; ver deploy/systemd/INSTALAR.md):
//   1. Pide a la plataforma los equipos configurados en pantalla.
//   2. Crea la carpeta de cada uno dentro del almacenamiento de documentos (NAS), su usuario de red y lo publica
//      por SMB (Samba) solo para la IP del equipo (o la red local); los archivos quedan siempre en el NAS.
//   3. Quita lo que se retiró en pantalla (recurso, usuario, regla del firewall). Nunca borra archivos.
//   4. Informa el resultado a la plataforma.
// Todo lo que llega de la plataforma se vuelve a validar aquí antes de tocar el sistema.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ENV = process.env.ENV_APP || "/opt/tramites/app/.env";
const URL = `${process.env.URL_APP || "http://127.0.0.1:3000"}/api/sgdea/escaneres/red`;
const CONF = process.env.SAMBA_CONF_ESCANERES || "/etc/samba/sic-escaneres.conf";
const SMB_CONF = process.env.SAMBA_CONF || "/etc/samba/smb.conf";
const ESTADO = process.env.ESTADO_ESCANERES || "/var/lib/sic-escaneres/estado.json";

const NOMBRE = /^escaner-[a-z0-9-]{1,40}$/;
const USUARIO_PLATAFORMA = /^[a-z_][a-z0-9_-]{0,31}$/;
const IP = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(\/(3[0-2]|[12]?\d))?$/;
const CLAVE = /^[A-Za-z0-9]{12,64}$/;

function secreto() {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  const linea = fs.readFileSync(ENV, "utf8").split(/\r?\n/).find((l) => l.startsWith("CRON_SECRET="));
  if (!linea) throw new Error("Falta CRON_SECRET");
  return linea.slice("CRON_SECRET=".length).trim().replace(/^"|"$/g, "");
}

function correr(cmd, args, input) {
  const r = spawnSync(cmd, args, { input, encoding: "utf8" });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args[0] ?? ""}: ${(r.stderr || r.stdout || "").trim().slice(0, 300)}`);
  return r.stdout;
}

const existeUsuario = (u) => spawnSync("id", ["-u", u]).status === 0;
const huella = (t) => createHash("sha256").update(t).digest("hex");

function leerEstado() {
  try {
    return JSON.parse(fs.readFileSync(ESTADO, "utf8"));
  } catch {
    return { usuarios: {}, reglas: [] };
  }
}

function validar(cfg) {
  if (!cfg || typeof cfg.raiz !== "string" || !cfg.raiz.startsWith("/") || cfg.raiz.includes("..")) throw new Error("Raíz de escáneres no válida.");
  if (!USUARIO_PLATAFORMA.test(cfg.usuarioPlataforma) || cfg.usuarioPlataforma === "root") throw new Error("Usuario de la plataforma no válido.");
  const raiz = cfg.raiz.replace(/\/+$/, "");
  const vistos = new Set();
  return cfg.recursos.filter((r) => {
    const hosts = String(r.hosts).split(/\s+/).filter(Boolean);
    const ok =
      NOMBRE.test(r.recurso) &&
      NOMBRE.test(r.usuario) &&
      CLAVE.test(r.clave) &&
      typeof r.ruta === "string" &&
      path.dirname(r.ruta) === raiz &&
      !r.ruta.includes("..") &&
      hosts.length > 0 &&
      hosts.every((h) => IP.test(h)) &&
      !vistos.has(r.recurso);
    vistos.add(r.recurso);
    if (!ok) console.error(`Se omite un recurso con datos no válidos: ${r.recurso}`);
    return ok;
  });
}

// Mismo texto que genera la plataforma (src/lib/escaneres-red.ts), armado aquí con los datos ya validados.
function textoSamba(recursos, usuarioPlataforma) {
  const l = ["# Generado por el SIC (SGDEA › Administración › Escáneres). No editar a mano: se reescribe en cada cambio.", ""];
  for (const r of recursos) {
    l.push(
      `[${r.recurso}]`,
      `   comment = Escáner ${r.recurso.slice("escaner-".length)}`,
      `   path = ${r.ruta}`,
      `   valid users = ${r.usuario}`,
      "   writable = yes",
      "   browseable = no",
      `   force user = ${usuarioPlataforma}`,
      "   create mask = 0666",
      "   directory mask = 0777",
      `   hosts allow = 127.0.0.1 ${r.hosts}`,
      "   hosts deny = ALL",
      ""
    );
  }
  return l.join("\n");
}

function asegurarInclude() {
  const actual = fs.readFileSync(SMB_CONF, "utf8");
  const linea = `include = ${CONF}`;
  if (!actual.split(/\r?\n/).some((l) => l.trim() === linea)) fs.appendFileSync(SMB_CONF, `\n# Escáneres del SIC\n${linea}\n`);
}

function ufwActivo() {
  const r = spawnSync("ufw", ["status"], { encoding: "utf8" });
  return r.status === 0 && /Status: active|Estado: activo/i.test(r.stdout);
}

async function main() {
  const aut = { Authorization: `Bearer ${secreto()}` };
  const respuesta = await fetch(URL, { headers: aut, signal: AbortSignal.timeout(30_000) });
  if (!respuesta.ok) throw new Error(`La plataforma respondió ${respuesta.status}`);
  const cfg = await respuesta.json();
  const recursos = validar(cfg);
  const estado = leerEstado();
  const resultados = [];
  const listos = [];

  for (const r of recursos) {
    try {
      fs.mkdirSync(r.ruta, { recursive: true });
      fs.chmodSync(r.ruta, 0o777);
      if (!existeUsuario(r.usuario)) correr("useradd", ["--system", "--no-create-home", "--home-dir", "/nonexistent", "--shell", "/usr/sbin/nologin", r.usuario]);
      const h = huella(`${r.usuario}:${r.clave}`);
      if (estado.usuarios[r.usuario] !== h) {
        correr("smbpasswd", ["-a", "-s", r.usuario], `${r.clave}\n${r.clave}\n`);
        correr("smbpasswd", ["-e", r.usuario]);
        estado.usuarios[r.usuario] = h;
      }
      listos.push(r);
      resultados.push({ id: r.id, ok: true });
    } catch (e) {
      resultados.push({ id: r.id, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }

  // Usuarios de equipos retirados en pantalla.
  const vigentes = new Set(listos.map((r) => r.usuario));
  for (const u of Object.keys(estado.usuarios)) {
    if (vigentes.has(u) || !NOMBRE.test(u)) continue;
    spawnSync("smbpasswd", ["-x", u]);
    if (existeUsuario(u)) spawnSync("userdel", [u]);
    delete estado.usuarios[u];
  }

  // Samba: se escribe solo si cambió y se valida antes de recargar.
  const nuevo = textoSamba(listos, cfg.usuarioPlataforma);
  const anterior = fs.existsSync(CONF) ? fs.readFileSync(CONF, "utf8") : null;
  if (nuevo !== anterior) {
    fs.writeFileSync(CONF, nuevo, { mode: 0o644 });
    asegurarInclude();
    const prueba = spawnSync("testparm", ["-s", SMB_CONF], { encoding: "utf8" });
    if (prueba.status !== 0) {
      if (anterior === null) fs.rmSync(CONF);
      else fs.writeFileSync(CONF, anterior);
      throw new Error(`La configuración de Samba no es válida: ${(prueba.stderr || "").slice(0, 300)}`);
    }
    spawnSync("systemctl", ["enable", "--now", "smbd"]);
    spawnSync("systemctl", ["reload-or-restart", "smbd"]);
    console.log(`Recursos publicados: ${listos.map((r) => r.recurso).join(", ") || "ninguno"}`);
  }

  // Firewall: el puerto 445 solo para los equipos (o la red local) de los recursos vigentes.
  if (ufwActivo()) {
    const deseadas = [...new Set(listos.flatMap((r) => r.hosts.split(/\s+/)))];
    for (const h of deseadas) if (!estado.reglas.includes(h)) spawnSync("ufw", ["allow", "from", h, "to", "any", "port", "445", "proto", "tcp", "comment", "sic-escaneres"]);
    for (const h of estado.reglas) if (!deseadas.includes(h)) spawnSync("ufw", ["delete", "allow", "from", h, "to", "any", "port", "445", "proto", "tcp"]);
    estado.reglas = deseadas;
  }

  fs.mkdirSync(path.dirname(ESTADO), { recursive: true, mode: 0o700 });
  fs.writeFileSync(ESTADO, JSON.stringify(estado, null, 1), { mode: 0o600 });

  await fetch(URL, {
    method: "POST",
    headers: { ...aut, "Content-Type": "application/json" },
    body: JSON.stringify({ resultados }),
    signal: AbortSignal.timeout(30_000),
  });
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
