"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AtSign, BadgeCheck, Briefcase, KeyRound, Lock, Network, PenLine, ShieldCheck, UserRound } from "lucide-react";
import { CamposPersona, CLASE_CAMPO_PERSONA } from "@/components/CamposPersona";
import { EncabezadoPaso } from "@/components/sgdea/EncabezadoPaso";
import { nombreCompletoPersona, personaVacia, TIPOS_IDENTIFICACION_USUARIO, type DatosPersona } from "@/lib/datos-persona";
import { CLAVES_DENOMINACION_EMPLEO, DENOMINACIONES_EMPLEO, SEXOS, admiteEncargo, denominacionParaFirma } from "@/lib/denominacion-empleo";
import { esCargoUnico } from "@/lib/cargos-unicos";
import { textoIdentificacionFirma } from "@/lib/identificacion-firma";
import { CampoActoAdministrativo } from "@/components/CampoActoAdministrativo";
import { VistaPreviaSelloFirma } from "@/components/VistaPreviaSelloFirma";
import { cargoParaSexo } from "@/lib/cargos";

type Acceso = "DIRECTORIO_ACTIVO" | "LOCAL";

type PerfilEncontrado = {
  nombres?: string;
  apellidos?: string;
  nombreCompleto?: string;
  email?: string;
  celular?: string;
  telefono?: string;
  direccion?: string;
  documento?: string;
  usuarioRed?: string;
  existente: { id: string; nombre: string; cuentaTemporal: boolean } | null;
};

export function NuevoUsuarioForm({
  cargos,
  longitudMinima,
  longitudMaxima,
}: {
  cargos: { id: string; nombre: string }[];
  longitudMinima: number;
  longitudMaxima: number;
}) {
  const router = useRouter();
  const [acceso, setAcceso] = useState<Acceso>("DIRECTORIO_ACTIVO");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [persona, setPersona] = useState<DatosPersona>(personaVacia());
  const [rol, setRol] = useState<"FUNCIONARIO" | "ADMIN">("FUNCIONARIO");
  const [sexo, setSexo] = useState("");
  const [denominacionEmpleo, setDenominacionEmpleo] = useState("");
  const [denominacionComplemento, setDenominacionComplemento] = useState("");
  const [denominacionEncargo, setDenominacionEncargo] = useState(false);
  const [actoAdministrativoCargo, setActoAdministrativoCargo] = useState<string | null>(null);
  const [errorActo, setErrorActo] = useState<string | null>(null);
  const [accesoFirma, setAccesoFirma] = useState(true);
  const [cargoIds, setCargoIds] = useState<Set<string>>(new Set());
  const [cargoEncargoIds, setCargoEncargoIds] = useState<Set<string>>(new Set());
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cedulaConsulta, setCedulaConsulta] = useState("");
  const [consultando, setConsultando] = useState(false);
  const [resultadoConsulta, setResultadoConsulta] = useState<{ ok: boolean; texto: string; enlace?: string } | null>(null);
  const [coincidencias, setCoincidencias] = useState<PerfilEncontrado[]>([]);

  function usarPerfil(p: PerfilEncontrado) {
    setCoincidencias([]);
    if (p.existente) {
      setResultadoConsulta({ ok: false, texto: `${p.existente.nombre} ya tiene cuenta en la plataforma${p.existente.cuentaTemporal ? " (temporal; pasará al dominio en la próxima sincronización)" : ""}.`, enlace: `/usuarios/${p.existente.id}` });
      return;
    }
    if (p.usuarioRed) setEmail(p.usuarioRed.toLowerCase());
    setPersona((prev) => ({
      ...prev,
      tipoPersona: "NATURAL",
      tipoIdentificacion: "CC",
      identificacion: p.documento ?? prev.identificacion,
      nombres: p.nombres ?? prev.nombres,
      apellidos: p.apellidos ?? prev.apellidos,
      email: p.email ?? prev.email,
      celular: p.celular ?? prev.celular,
      telefono: p.telefono ?? prev.telefono,
      direccion: p.direccion ?? prev.direccion,
    }));
    setResultadoConsulta({ ok: true, texto: "Datos traídos del directorio activo. Revíselos y complete el cargo y los roles." });
  }

  async function consultarDirectorio() {
    setConsultando(true);
    setResultadoConsulta(null);
    setCoincidencias([]);
    try {
      const res = await fetch(`/api/usuarios/directorio?q=${encodeURIComponent(cedulaConsulta.trim())}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setResultadoConsulta({ ok: false, texto: data.mensaje || data.error || "No fue posible consultar el directorio activo." });
        return;
      }
      const perfiles = data.perfiles as PerfilEncontrado[];
      if (perfiles.length === 1) usarPerfil(perfiles[0]!);
      else setCoincidencias(perfiles);
    } catch {
      setResultadoConsulta({ ok: false, texto: "No fue posible consultar el directorio activo." });
    } finally {
      setConsultando(false);
    }
  }

  const esRed = acceso === "DIRECTORIO_ACTIVO";

  function alternarCargo(id: string) {
    const estabaActivo = cargoIds.has(id);
    setCargoIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    if (estabaActivo) {
      setCargoEncargoIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  function alternarCargoEncargo(id: string) {
    setCargoEncargoIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function crear() {
    setError(null);
    if (!email.trim()) return setError(esRed ? "Indique el usuario de red." : "Indique el correo con el que inicia sesión.");
    if (!esRed && password.length < longitudMinima) return setError(`La contraseña temporal debe tener al menos ${longitudMinima} caracteres.`);
    if (persona.tipoPersona === "JURIDICA" ? !persona.razonSocial.trim() : !persona.nombres.trim() || !persona.apellidos.trim()) {
      return setError(persona.tipoPersona === "JURIDICA" ? "Indique la razón social." : "Indique los nombres y los apellidos.");
    }
    if (errorActo) return setError(errorActo);
    setGuardando(true);
    try {
      const res = await fetch("/api/usuarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acceso,
          email: email.trim(),
          password: esRed ? undefined : password,
          persona,
          rol,
          sexo: sexo || null,
          denominacionEmpleo: denominacionEmpleo || null,
          denominacionComplemento: denominacionComplemento.trim() || null,
          denominacionEncargo: admiteEncargo(denominacionEmpleo) && denominacionEncargo,
          actoAdministrativoCargo,
          accesoFirma,
          cargoIds: Array.from(cargoIds),
          cargoEncargoIds: Array.from(cargoEncargoIds),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudo crear el usuario.");
      router.push(`/usuarios/${body.id}?ok=${encodeURIComponent("Usuario creado. Configure sus accesos abajo.")}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ocurrió un error inesperado.");
      setGuardando(false);
    }
  }

  return (
    <div className="mt-5 space-y-5">
      <div className="space-y-3">
        <EncabezadoPaso numero={1} icono={<KeyRound className="h-4 w-4" aria-hidden />} titulo="Acceso a la plataforma" />
        <div className="grid max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
          {(
            [
              { valor: "DIRECTORIO_ACTIVO", titulo: "Usuario de red", detalle: "Ingresa con su cuenta del dominio CDMB.", icono: Network },
              { valor: "LOCAL", titulo: "Administrador con correo", detalle: "Solo para administradores del sistema.", icono: KeyRound },
            ] as const
          ).map((o) => (
            <button
              key={o.valor}
              type="button"
              onClick={() => {
                setAcceso(o.valor);
                if (o.valor === "LOCAL") setRol("ADMIN");
              }}
              aria-pressed={acceso === o.valor}
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-left transition ${
                acceso === o.valor ? "border-cdmb-600 bg-cdmb-50" : "border-stone-200 bg-white hover:bg-stone-50"
              }`}
            >
              <o.icono className="mt-0.5 h-4 w-4 flex-none text-cdmb-700" aria-hidden />
              <span>
                <span className="block text-sm font-medium text-stone-800">{o.titulo}</span>
                <span className="block text-xs text-stone-500">{o.detalle}</span>
              </span>
            </button>
          ))}
        </div>
        {esRed && (
          <div className="max-w-xl rounded-lg border border-cdmb-100 bg-cdmb-50/50 p-3">
            <label className="block text-sm font-medium text-stone-700">
              Buscar en el directorio activo
              <div className="mt-1 flex gap-2">
                <input
                  value={cedulaConsulta}
                  onChange={(e) => setCedulaConsulta(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (cedulaConsulta.trim().length >= 3) void consultarDirectorio();
                    }
                  }}
                  placeholder="Cédula, usuario de red, nombre o correo"
                  className={CLASE_CAMPO_PERSONA}
                />
                <button
                  type="button"
                  onClick={consultarDirectorio}
                  disabled={consultando || cedulaConsulta.trim().length < 3}
                  className="flex-none rounded-md bg-cdmb-200 px-3 py-1.5 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:opacity-50"
                >
                  {consultando ? "Consultando…" : "Consultar en el directorio"}
                </button>
              </div>
            </label>
            {coincidencias.length > 0 && (
              <ul className="mt-2 max-h-56 divide-y divide-stone-100 overflow-y-auto rounded-md border border-stone-200 bg-white">
                {coincidencias.map((p) => (
                  <li key={`${p.usuarioRed}-${p.documento}`}>
                    <button type="button" onClick={() => usarPerfil(p)} className="flex w-full items-center gap-3 px-3 py-1.5 text-left text-sm hover:bg-cdmb-50">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-stone-800">{[p.nombres, p.apellidos].filter(Boolean).join(" ") || p.nombreCompleto || p.usuarioRed}</span>
                        <span className="block truncate text-xs text-stone-500">{[p.usuarioRed, p.documento ? `C.C. ${p.documento}` : null, p.email].filter(Boolean).join(" · ")}</span>
                      </span>
                      {p.existente && <span className="flex-none rounded-sm bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-500">Ya tiene cuenta</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {resultadoConsulta && (
              <p className={`mt-2 rounded-md px-2.5 py-1.5 text-xs ${resultadoConsulta.ok ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
                {resultadoConsulta.texto}
                {resultadoConsulta.enlace && (
                  <a href={resultadoConsulta.enlace} className="ml-1 font-medium underline">
                    Ver usuario
                  </a>
                )}
              </p>
            )}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-700">
              <AtSign className="h-4 w-4 flex-none text-cdmb-600" aria-hidden />
              {esRed ? "Usuario de red" : "Correo para iniciar sesión"} <span className="text-red-500">*</span>
            </span>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type={esRed ? "text" : "email"}
              autoComplete="off"
              placeholder={esRed ? "Ej. jperez01" : "nombre@cdmb.gov.co"}
              className={CLASE_CAMPO_PERSONA}
            />
          </label>
          {!esRed && (
            <label className="block">
              <span className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-700">
              <Lock className="h-4 w-4 flex-none text-cdmb-600" aria-hidden />
                Contraseña temporal <span className="text-red-500">*</span>
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={longitudMinima}
                maxLength={longitudMaxima}
                className={CLASE_CAMPO_PERSONA}
              />
            </label>
          )}
        </div>
      </div>

      <div className="space-y-3 border-t border-stone-100 pt-4">
        <EncabezadoPaso numero={2} icono={<UserRound className="h-4 w-4" aria-hidden />} titulo="Datos personales" />
        <CamposPersona
          valor={persona}
          onChange={setPersona}
          tiposIdentificacion={TIPOS_IDENTIFICACION_USUARIO}
          tributaria
          requeridos={{ nombre: true }}
          etiquetaCorreo="Correo de notificación"
        />
      </div>

      <div className="space-y-3 border-t border-stone-100 pt-4">
        <EncabezadoPaso numero={3} icono={<ShieldCheck className="h-4 w-4" aria-hidden />} titulo="Rol y firma" />
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-700">
              <ShieldCheck className="h-4 w-4 flex-none text-cdmb-600" aria-hidden />Rol</span>
            <select value={rol} onChange={(e) => setRol(e.target.value as "FUNCIONARIO" | "ADMIN")} disabled={acceso === "LOCAL"} className={CLASE_CAMPO_PERSONA}>
              <option value="FUNCIONARIO">Funcionario</option>
              <option value="ADMIN">Administrador</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-700">
              <UserRound className="h-4 w-4 flex-none text-cdmb-600" aria-hidden />Sexo</span>
            <select value={sexo} onChange={(e) => setSexo(e.target.value)} className={CLASE_CAMPO_PERSONA}>
              <option value="">Sin especificar</option>
              {SEXOS.map((s) => (
                <option key={s.valor} value={s.valor}>
                  {s.etiqueta}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-700">
              <BadgeCheck className="h-4 w-4 flex-none text-cdmb-600" aria-hidden />Denominación del empleo</span>
            <select
              value={denominacionEmpleo}
              onChange={(e) => {
                setDenominacionEmpleo(e.target.value);
                if (!admiteEncargo(e.target.value)) setDenominacionEncargo(false);
              }}
              className={CLASE_CAMPO_PERSONA}
            >
              <option value="">Sin denominación</option>
              {CLAVES_DENOMINACION_EMPLEO.map((c) => (
                <option key={c} value={c} disabled={esCargoUnico(c)}>
                  {sexo === "F" ? DENOMINACIONES_EMPLEO[c].f : DENOMINACIONES_EMPLEO[c].m}
                  {esCargoUnico(c) ? " (se asigna en la ficha, con la dependencia y el acto)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-700">
              <PenLine className="h-4 w-4 flex-none text-cdmb-600" aria-hidden />Complemento</span>
            <input
              value={denominacionComplemento}
              onChange={(e) => setDenominacionComplemento(e.target.value)}
              maxLength={120}
              placeholder="en Tecnologías de Información"
              className={CLASE_CAMPO_PERSONA}
            />
          </label>
        </div>
        <CampoActoAdministrativo
          valorInicial={null}
          onChange={(valor, err) => {
            setActoAdministrativoCargo(valor);
            setErrorActo(err);
          }}
        />
        {admiteEncargo(denominacionEmpleo) && (
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={denominacionEncargo}
              onChange={(e) => setDenominacionEncargo(e.target.checked)}
              className="rounded border-stone-200"
            />
            Es un encargo (E), no un nombramiento definitivo
          </label>
        )}
        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input type="checkbox" checked={accesoFirma} onChange={(e) => setAccesoFirma(e.target.checked)} className="rounded border-stone-200" />
          Puede firmar electrónicamente oficios y memorandos
        </label>
        <VistaPreviaSelloFirma
          nombre={nombreCompletoPersona(persona)}
          identificacion={textoIdentificacionFirma(persona.identificacion, persona.tipoIdentificacion)}
          cargo={denominacionParaFirma(denominacionEmpleo || null, sexo || null, denominacionComplemento, denominacionEncargo) ?? null}
          actoAdministrativo={actoAdministrativoCargo}
          dependencia={null}
        />
      </div>

      {cargos.length > 0 && (
        <div className="space-y-3 border-t border-stone-100 pt-4">
          <EncabezadoPaso numero={4} icono={<Briefcase className="h-4 w-4" aria-hidden />} titulo="Cargo(s) para Trámites ambientales 2.0" descripcion="Opcional." />
          <div className="flex flex-wrap gap-1.5 rounded-lg border border-stone-200 bg-stone-50/60 p-2.5">
            {cargos.map((c) => {
              const activo = cargoIds.has(c.id);
              const esEncargo = cargoEncargoIds.has(c.id);
              const etiqueta = cargoParaSexo(c.nombre, sexo || null, activo && esEncargo);
              return (
                <span key={c.id} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => alternarCargo(c.id)}
                    aria-pressed={activo}
                    className={`rounded-sm border px-3 py-1 text-xs font-medium transition ${
                      activo ? "border-menu-500 bg-menu-500 text-stone-900" : "border-stone-200 bg-white text-stone-600 hover:border-cdmb-300 hover:text-cdmb-700"
                    }`}
                  >
                    {etiqueta}
                  </button>
                  {activo && (
                    <button
                      type="button"
                      onClick={() => alternarCargoEncargo(c.id)}
                      aria-pressed={esEncargo}
                      title={esEncargo ? "Marcado como encargo (E) — clic para quitar" : "Marcar como encargo (E): interino, no un nombramiento definitivo"}
                      className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                        esEncargo
                          ? "border-amber-400 bg-amber-100 text-amber-800"
                          : "border-stone-200 bg-white text-stone-400 hover:border-amber-300 hover:text-amber-600"
                      }`}
                    >
                      E
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
        <span className="text-sm text-red-700">{error}</span>
        <button
          type="button"
          onClick={crear}
          disabled={guardando}
          className="rounded-md bg-acento-200 px-5 py-2 text-sm font-medium text-acento-950 transition hover:bg-acento-300 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {guardando ? "Creando…" : "Crear usuario"}
        </button>
      </div>
    </div>
  );
}
