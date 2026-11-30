"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, DownloadCloud, Eraser, ExternalLink, Info, UserPlus } from "lucide-react";
import type { ContratoSecop } from "@/lib/secop-datos";
import { formatearFechaCalendario } from "@/lib/fecha";
import { documentoValido, partirNombreCompleto, type ContratoOtraEntidad, type DatosBasicosSecop } from "@/lib/secop-contratista";
import type { DatosPersona } from "@/lib/datos-persona";
import type { ContratistaElegido } from "@/components/BuscadorContratistaUsuario";
import { RegistrarContratistaForm } from "@/components/RegistrarContratistaForm";

export type ContratoSecopRespuesta = ContratoSecop & {
  usuario: { id: string; nombre: string; email: string; cedulaONit: string | null } | null;
  expedienteExistente: { id: string; numero: string; codigoProceso: string | null } | null;
};

const pesos = (v: number) => `$ ${v.toLocaleString("es-CO")}`;

export function TarjetaContratoSecop({ contrato: c, accion, aviso }: { contrato: ContratoSecopRespuesta; accion: ReactNode; aviso?: ReactNode }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs">
      <p className="font-semibold text-stone-900">
        Contrato {c.numeroContrato ?? "sin número"} · {c.contratista.nombre ?? "sin contratista"}
        {c.contratista.documento && <span className="font-normal text-stone-500"> ({c.contratista.documento})</span>}
      </p>
      <p className="line-clamp-2 text-stone-600">{c.objeto}</p>
      <p className="text-stone-700">
        Firma {formatearFechaCalendario(c.fechaSuscripcion)} · {formatearFechaCalendario(c.fechaInicio)} – {formatearFechaCalendario(c.fechaFin)}
        {c.valor !== null && ` · ${pesos(c.valor)}`}
        {c.estado && ` · ${c.estado}`}
      </p>
      <p className="text-stone-500">
        {c.modalidadSecop} · {c.justificacionSecop} · {c.tipoSecop}
      </p>
      {aviso}
      <div className="mt-1.5 flex flex-wrap items-center gap-3">
        {c.expedienteExistente ? (
          <Link href={`/contratacion/expedientes/${c.expedienteExistente.id}`} className="font-medium text-amber-800 underline">
            Ya existe el expediente {c.expedienteExistente.codigoProceso ?? c.expedienteExistente.numero}
          </Link>
        ) : (
          accion
        )}
        {c.url && (
          <a href={c.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cdmb-700 hover:underline">
            Ver en SECOP II <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        )}
      </div>
    </div>
  );
}

type FichaContratista = {
  documento: string;
  enPlataforma: {
    usuario: { usuarioId: string; nombre: string; identificacion: string; faltantes: string[] } | null;
    perfil: { contratistaId: string; nombre: string; identificacion: string } | null;
  };
  contratosCdmb: ContratoSecopRespuesta[];
  basicos: DatosBasicosSecop | null;
  otrasEntidades: ContratoOtraEntidad[];
  errorSecop: string | null;
};

const AYUDA_SECOP =
  "Los datos se consultan en SECOP II (datos abiertos de datos.gov.co): los contratos con la CDMB y, si no los tiene, sus contratos con otras entidades públicas o el registro de proveedores. Solo se leen; revíselos antes de crear el expediente.";

function textoFuente(b: DatosBasicosSecop): string {
  if (b.fuente === "CDMB") return `según su contrato con la CDMB${b.fechaFirma ? ` firmado el ${formatearFechaCalendario(b.fechaFirma)}` : ""}`;
  if (b.fuente === "OTRA_ENTIDAD") return `según su contrato con ${b.entidad ?? "otra entidad pública"}${b.fechaFirma ? ` (${formatearFechaCalendario(b.fechaFirma)})` : ""}`;
  return "según el registro de proveedores de SECOP II";
}

/** Nombre completo y documento (datos mínimos); con contacto incluye correo, teléfono y dirección. */
function personaDesdeBasicos(b: DatosBasicosSecop, conContacto: boolean): Partial<DatosPersona> {
  const nombre = b.tipoPersona === "JURIDICA" ? { razonSocial: b.nombre } : partirNombreCompleto(b.nombre);
  const persona: Partial<DatosPersona> = { tipoPersona: b.tipoPersona, tipoIdentificacion: b.tipoIdentificacion, identificacion: b.documento, ...nombre };
  if (!conContacto) return persona;
  const tel = (b.telefono ?? "").replace(/\D/g, "");
  return {
    ...persona,
    ...(b.correo ? { email: b.correo } : {}),
    ...(tel ? (/^3\d{9}$/.test(tel) ? { celular: tel } : { telefono: tel }) : {}),
    ...(b.direccion ? { direccion: b.direccion } : {}),
  };
}

function Opcion({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2.5">
      <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-stone-800">
        <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-cdmb-100 text-[11px] text-cdmb-800">{n}</span>
        {titulo}
      </p>
      <div className="space-y-2 text-xs text-stone-700">{children}</div>
    </div>
  );
}

const BOTON = "inline-flex items-center gap-1.5 rounded bg-cdmb-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-cdmb-700";

export function TraerDeSecop({
  onAplicar,
  onLimpiar,
  onElegirContratista,
  conDatos = false,
  consulta,
}: {
  onAplicar: (c: ContratoSecopRespuesta) => void;
  onLimpiar?: () => void;
  /** Elige el contratista del expediente sin traer datos del contrato (datos básicos o contratista nuevo). */
  onElegirContratista?: (c: ContratistaElegido) => void;
  conDatos?: boolean;
  consulta?: { texto: string; n: number } | null;
}) {
  const [ref, setRef] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultados, setResultados] = useState<ContratoSecopRespuesta[] | null>(null);
  const [ficha, setFicha] = useState<FichaContratista | null>(null);
  const [aplicado, setAplicado] = useState<ContratoSecopRespuesta | null>(null);
  const [registro, setRegistro] = useState<Partial<DatosPersona> | null>(null);
  const [elegido, setElegido] = useState<string | null>(null);

  function reiniciar() {
    setResultados(null);
    setFicha(null);
    setAplicado(null);
    setRegistro(null);
    setElegido(null);
    setError(null);
  }

  async function consultar(texto = ref) {
    if (texto.trim().length < 3) return setError("Escriba la cédula o el NIT del contratista (o el número del contrato o el ID del proceso en SECOP II).");
    setCargando(true);
    reiniciar();
    const documento = documentoValido(texto);
    try {
      if (documento) {
        const res = await fetch(`/api/contratacion/secop/contratista?doc=${encodeURIComponent(documento)}`);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "No se pudo consultar SECOP II.");
        setFicha(body as FichaContratista);
      } else {
        const res = await fetch(`/api/contratacion/secop?ref=${encodeURIComponent(texto.trim())}`);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "No se pudo consultar SECOP II.");
        setResultados(body.contratos);
        if (body.contratos.length === 0) setError("No se encontró en SECOP II un contrato de la CDMB con ese dato.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    if (!consulta?.texto) return;
    setRef(consulta.texto);
    consultar(consulta.texto);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consulta?.n]);

  function elegir(c: ContratistaElegido, texto: string) {
    onElegirContratista?.(c);
    setElegido(texto);
    setRegistro(null);
  }

  /** Opción 1: datos del contrato y del contratista. Si el contratista no está en la plataforma, se registra con su nombre y documento. */
  function aplicar(c: ContratoSecopRespuesta) {
    onAplicar(c);
    setAplicado(c);
    setResultados(null);
    if (!c.usuario && ficha?.enPlataforma.perfil) {
      const p = ficha.enPlataforma.perfil;
      elegir({ tipo: "contratista", contratistaId: p.contratistaId, nombre: p.nombre, identificacion: p.identificacion }, `Contratista: ${p.nombre}.`);
    } else if (!c.usuario && ficha?.basicos && onElegirContratista) {
      setRegistro(personaDesdeBasicos(ficha.basicos, false));
    }
  }

  /** Opción 2: solo nombre completo y documento, sin datos del contrato. */
  function usarBasicos(f: FichaContratista) {
    const { usuario, perfil } = f.enPlataforma;
    if (usuario) {
      if (usuario.faltantes.length > 0) {
        setError(`${usuario.nombre} no tiene completos sus datos (${usuario.faltantes.join(", ")}). El administrador del sistema debe completarlos en Usuarios.`);
        return;
      }
      elegir({ tipo: "usuario", usuarioId: usuario.usuarioId, nombre: usuario.nombre, identificacion: usuario.identificacion }, `Contratista: ${usuario.nombre}.`);
    } else if (perfil) {
      elegir({ tipo: "contratista", contratistaId: perfil.contratistaId, nombre: perfil.nombre, identificacion: perfil.identificacion }, `Contratista: ${perfil.nombre}.`);
    } else if (f.basicos) {
      setRegistro(personaDesdeBasicos(f.basicos, false));
    }
  }

  function limpiar() {
    setRef("");
    reiniciar();
    onLimpiar?.();
  }

  const hayAlgo = Boolean(ref.trim() || resultados || ficha || error || aplicado || conDatos);
  const anioPasado = new Date().getFullYear() - 1;

  return (
    <div className="space-y-2 rounded-xl border border-cdmb-100 bg-cdmb-50/40 px-4 py-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-xs font-medium text-stone-700">
          <span className="inline-flex items-center gap-1.5">
            Contratista
            <span title={AYUDA_SECOP} aria-label={AYUDA_SECOP} className="inline-flex cursor-help text-cdmb-600">
              <Info className="h-3.5 w-3.5" aria-hidden />
            </span>
          </span>
          <input
            value={ref}
            onChange={(e) => {
              setRef(e.target.value);
              if (resultados || ficha || error) reiniciar();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                consultar();
              }
            }}
            placeholder="Cédula o NIT del contratista (también sirve el n.° de contrato o el ID del proceso en SECOP II)"
            className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm font-normal focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
          />
        </label>
        <button
          type="button"
          onClick={() => consultar()}
          disabled={cargando}
          className="inline-flex items-center gap-1.5 rounded-lg bg-cdmb-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cdmb-700 disabled:opacity-50"
        >
          <DownloadCloud className="h-3.5 w-3.5" aria-hidden />
          {cargando ? "Consultando…" : "Consultar"}
        </button>
        {hayAlgo && (
          <button
            type="button"
            onClick={limpiar}
            disabled={cargando}
            title="Borra la búsqueda y los datos traídos de SECOP II, incluido el contratista"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50"
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden />
            Limpiar
          </button>
        )}
      </div>
      <p className="flex items-start gap-1.5 text-[11px] text-stone-500">
        <Info className="mt-0.5 h-3 w-3 flex-none" aria-hidden />
        Datos de SECOP II (datos abiertos de datos.gov.co). Revise y complete lo que traiga antes de crear el expediente.
      </p>
      {error && <p className="text-xs text-amber-800">{error}</p>}

      {resultados && resultados.length > 1 && (
        <p className="text-xs font-medium text-stone-700">Se encontraron {resultados.length} contratos con la CDMB. Elija el que corresponde a este expediente.</p>
      )}
      {resultados?.map((c) => (
        <TarjetaContratoSecop
          key={c.idContrato ?? c.numeroContrato}
          contrato={c}
          accion={
            <button type="button" onClick={() => aplicar(c)} className={BOTON}>
              Usar estos datos
            </button>
          }
        />
      ))}

      {ficha && !aplicado && (
        <div className="space-y-2">
          <p className="text-xs text-stone-600">
            Documento <span className="font-semibold">{ficha.documento}</span> ·{" "}
            {ficha.enPlataforma.usuario
              ? `ya está en la plataforma: ${ficha.enPlataforma.usuario.nombre}.`
              : ficha.enPlataforma.perfil
                ? `ya está registrado como contratista (sin usuario aún): ${ficha.enPlataforma.perfil.nombre}.`
                : "no está registrado en la plataforma."}
          </p>
          {ficha.errorSecop && (
            <p className="rounded-md bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
              {ficha.errorSecop} Puede buscar al contratista por nombre en la sección «Contratista del expediente» o registrarlo a mano.
            </p>
          )}

          {!ficha.errorSecop && (
            <Opcion n={1} titulo={`Sus contratos con la CDMB en ${anioPasado} y ${anioPasado + 1}`}>
              {ficha.contratosCdmb.length === 0 ? (
                <p className="text-stone-500">No tiene contratos con la CDMB en SECOP II en esos años.</p>
              ) : (
                <>
                  <p>Elija uno para llenar los datos del contrato y del contratista.</p>
                  {ficha.contratosCdmb.map((c) => (
                    <TarjetaContratoSecop
                      key={c.idContrato ?? c.numeroContrato}
                      contrato={c}
                      accion={
                        <button type="button" onClick={() => aplicar(c)} className={BOTON}>
                          Usar estos datos
                        </button>
                      }
                    />
                  ))}
                </>
              )}
            </Opcion>
          )}

          {(ficha.contratosCdmb.length > 0 || ficha.enPlataforma.usuario || ficha.enPlataforma.perfil) && (ficha.basicos || ficha.enPlataforma.usuario || ficha.enPlataforma.perfil) && (
            <Opcion n={2} titulo="Solo sus datos básicos">
              <p>
                <span className="font-semibold text-stone-900">{ficha.enPlataforma.usuario?.nombre ?? ficha.enPlataforma.perfil?.nombre ?? ficha.basicos?.nombre}</span> ·{" "}
                {ficha.basicos?.tipoIdentificacion === "NIT" ? "NIT" : "C.C."} {ficha.documento}
                {!ficha.enPlataforma.usuario && !ficha.enPlataforma.perfil && ficha.basicos && <span className="text-stone-500"> ({textoFuente(ficha.basicos)})</span>}
              </p>
              <p className="text-stone-500">Toma solo el nombre completo y el documento, sin datos de un contrato, para no escribirlos a mano.</p>
              <button type="button" onClick={() => usarBasicos(ficha)} disabled={!onElegirContratista} className={BOTON}>
                Usar solo nombre y documento
              </button>
            </Opcion>
          )}

          {ficha.contratosCdmb.length === 0 && !ficha.enPlataforma.usuario && !ficha.enPlataforma.perfil && (
            <Opcion n={2} titulo="Contratista nuevo">
              {ficha.basicos ? (
                <>
                  <p>Nunca ha tenido un contrato con la CDMB, pero SECOP II tiene sus datos básicos {textoFuente(ficha.basicos)}:</p>
                  <p>
                    <span className="font-semibold text-stone-900">{ficha.basicos.nombre}</span> · {ficha.basicos.tipoIdentificacion === "NIT" ? "NIT" : "C.C."} {ficha.documento}
                    {ficha.basicos.correo && ` · ${ficha.basicos.correo}`}
                  </p>
                  {ficha.otrasEntidades.length > 0 && (
                    <p className="text-stone-500">
                      Contratos recientes: {ficha.otrasEntidades.map((o) => `${o.entidad}${o.fechaFirma ? ` (${formatearFechaCalendario(o.fechaFirma)})` : ""}`).join("; ")}.
                    </p>
                  )}
                </>
              ) : (
                <p>No aparece en SECOP II con la CDMB ni con otras entidades públicas: registre sus datos a mano.</p>
              )}
              <button
                type="button"
                onClick={() => setRegistro(ficha.basicos ? personaDesdeBasicos(ficha.basicos, true) : { identificacion: ficha.documento })}
                disabled={!onElegirContratista}
                className={BOTON}
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden />
                {ficha.basicos ? "Registrar con estos datos" : "Registrar como contratista nuevo"}
              </button>
            </Opcion>
          )}
        </div>
      )}

      {registro && onElegirContratista && (
        <RegistrarContratistaForm
          key={JSON.stringify(registro)}
          consultaInicial={registro.identificacion ?? ficha?.documento}
          inicial={registro}
          onRegistrado={(c) => elegir({ tipo: "contratista", contratistaId: c.contratistaId, nombre: c.nombre, identificacion: c.identificacion }, `Contratista registrado: ${c.nombre}.`)}
          onCancelar={() => setRegistro(null)}
        />
      )}

      {elegido && (
        <p className="flex items-center gap-1.5 rounded-md bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5 flex-none" aria-hidden />
          {elegido} Quedó seleccionado en «Contratista del expediente».
        </p>
      )}

      {aplicado && (
        <p className={`rounded-md px-3 py-1.5 text-xs ${aplicado.usuario || elegido ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
          Se cargaron los datos del contrato {aplicado.numeroContrato}.{" "}
          {aplicado.usuario
            ? `Contratista vinculado: ${aplicado.usuario.nombre} (${aplicado.usuario.email}).`
            : elegido
              ? ""
              : registro
                ? "El contratista no está en la plataforma: revise sus datos abajo y regístrelo."
                : `El contratista con documento ${aplicado.contratista.documento ?? "—"} no tiene usuario en la plataforma: búsquelo o regístrelo en «Contratista del expediente».`}
        </p>
      )}
    </div>
  );
}
