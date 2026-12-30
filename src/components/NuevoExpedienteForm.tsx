"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Field } from "@/components/Field";
import { Spinner } from "@/components/Spinner";
import { subirArchivoDirecto, subirArchivoSolicitudAmbiental, sha256Hex } from "@/lib/uploads-client";
import { esRequisitoPlano } from "@/lib/uploads-config";
import { ACCEPT_DOCUMENTOS, TAMANO_MAXIMO_PLANO_MB } from "@/lib/uploads-config";
import { MUNICIPIOS_JURISDICCION_CDMB, FUERA_DE_JURISDICCION } from "@/lib/municipios";
import { REGIMENES_TRIBUTARIOS } from "@/lib/regimen-tributario";
import { avisoCedula, avisoNit, avisoTelefono } from "@/lib/formato-visita";
import { MapaUbicacion, type MapaUbicacionHandle } from "@/components/MapaUbicacion";
import {
  IconLayers,
  IconUser,
  IconIdCard,
  IconMapPin,
  IconMail,
  IconPhone,
  IconDocument,
  IconUpload,
  IconX,
  IconSearch,
  IconBriefcase,
  IconBuilding,
} from "@/components/icons";
import { EncabezadoPaso } from "@/components/sgdea/EncabezadoPaso";
import type { PrellenadoVital } from "@/lib/vital-conversion";

export type DesdeVital = {
  solicitudId: string;
  idVital: string;
  tramiteVital: string;
  anexos: { id: string; nombre: string }[];
  anexosReportados: number | null;
  datos: PrellenadoVital;
};

/** Traslado de una comunicación recibida del SGDEA: datos prellenados y documentos que se copian al expediente. */
export type DesdeCorrespondencia = {
  comunicacionId: string;
  radicado: string;
  asunto: string;
  fechaRadicacion: string;
  documentos: { id: string; nombre: string }[];
  datos: PrellenadoVital;
};

function numeroONulo(valor: string): number | null {
  const limpio = valor.trim();
  if (!limpio) return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

const iconSm = "h-4 w-4";

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type DocumentoRequerido = {
  id: string;
  nombre: string;
  obligatorio: boolean;
  notas: string | null;
  aplicaA: "NATURAL" | "JURIDICA" | null;
};

type FlujoOpcion = { id: string; nombre: string };

export function NuevoExpedienteForm({
  tramiteId,
  tramiteSlug,
  documentosRequeridos,
  flujos,
  flujoInicialId,
  mostrarDatosPredio,
  desdeVital,
  desdeCorrespondencia,
  publico = false,
  cuentaCiudadana,
}: {
  tramiteId: string;
  tramiteSlug: string;
  documentosRequeridos: DocumentoRequerido[];
  flujos: FlujoOpcion[];
  flujoInicialId: string;
  mostrarDatosPredio: boolean;
  /** Radicación a partir de una solicitud de VITAL: datos prellenados y anexos enlazados. */
  desdeVital?: DesdeVital;
  /** Traslado de una comunicación recibida del SGDEA a este trámite. */
  desdeCorrespondencia?: DesdeCorrespondencia;
  /**
   * Vista pública «Solicitud ambiental»: la radica el propio solicitante, sin sesión. Sin búsqueda
   * de solicitantes registrados ni geocodificador (son internos), con campo trampa, declaración de
   * datos personales y, al final, el número de solicitud para el seguimiento.
   */
  publico?: boolean;
  /**
   * Vista pública con la sesión de «Mis solicitudes» abierta: la solicitud queda en la cuenta, a
   * nombre de su cédula o NIT y con su correo (no se cambian aquí).
   */
  cuentaCiudadana?: {
    correo: string;
    tipo: "NATURAL" | "JURIDICA";
    identificacion: string;
    telefono: string | null;
    nombres?: string | null;
    apellidos?: string | null;
    razonSocial?: string | null;
    representanteLegal?: string | null;
    representanteIdentificacion?: string | null;
    regimenTributario?: string | null;
    granContribuyente?: boolean;
  } | null;
}) {
  const v = desdeVital?.datos ?? desdeCorrespondencia?.datos;
  const desdeOrigen = Boolean(desdeVital || desdeCorrespondencia);
  const router = useRouter();
  const expedienteIdRef = useRef<string>(crypto.randomUUID());
  const [submitting, setSubmitting] = useState(false);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [tsCarga] = useState(() => Date.now());
  const [sitioWeb, setSitioWeb] = useState("");
  const [aceptaTratamiento, setAceptaTratamiento] = useState(false);
  const [radicada, setRadicada] = useState<{ numeroSolicitud: string; numero: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [municipio, setMunicipio] = useState(v?.municipio ?? "");
  const [municipioSolicitante, setMunicipioSolicitante] = useState(v?.municipioSolicitante ?? "");
  const [solicitanteDireccion, setSolicitanteDireccion] = useState(v?.direccion ?? "");
  const [predioDireccion, setPredioDireccion] = useState(v?.predioDireccion ?? "");
  const mapaSolicitanteRef = useRef<MapaUbicacionHandle>(null);
  const mapaPredioRef = useRef<MapaUbicacionHandle>(null);
  const [tipoSolicitante, setTipoSolicitante] = useState<"NATURAL" | "JURIDICA">(v?.tipo ?? cuentaCiudadana?.tipo ?? "NATURAL");
  const esJuridica = tipoSolicitante === "JURIDICA";
  const [solicitanteIdentificacion, setSolicitanteIdentificacion] = useState(v?.identificacion ?? cuentaCiudadana?.identificacion ?? "");
  const [solicitanteNombres, setSolicitanteNombres] = useState(v?.nombres ?? cuentaCiudadana?.nombres ?? "");
  const [solicitanteApellidos, setSolicitanteApellidos] = useState(v?.apellidos ?? cuentaCiudadana?.apellidos ?? "");
  const [solicitanteRazonSocial, setSolicitanteRazonSocial] = useState(v?.razonSocial ?? cuentaCiudadana?.razonSocial ?? "");
  const [representanteLegal, setRepresentanteLegal] = useState(v?.representanteLegal ?? cuentaCiudadana?.representanteLegal ?? "");
  const [representanteIdentificacion, setRepresentanteIdentificacion] = useState(v?.representanteIdentificacion ?? cuentaCiudadana?.representanteIdentificacion ?? "");
  const [solicitanteEmail, setSolicitanteEmail] = useState(v?.email ?? cuentaCiudadana?.correo ?? "");
  const [solicitanteTelefono, setSolicitanteTelefono] = useState(v?.telefono ?? cuentaCiudadana?.telefono ?? "");
  const [regimenTributario, setRegimenTributario] = useState(cuentaCiudadana?.regimenTributario ?? "");
  const [granContribuyente, setGranContribuyente] = useState(cuentaCiudadana?.granContribuyente ?? false);
  const [buscandoSolicitante, setBuscandoSolicitante] = useState(false);
  const [mensajeBusqueda, setMensajeBusqueda] = useState<{ tipo: "ok" | "info" | "error"; texto: string } | null>(null);

  const [claseSolicitud, setClaseSolicitud] = useState<string>(mostrarDatosPredio ? v?.claseSolicitud ?? "" : "");
  const [predioNombre, setPredioNombre] = useState(mostrarDatosPredio ? v?.predioNombre ?? "" : "");
  const [predioCatastral, setPredioCatastral] = useState(mostrarDatosPredio ? v?.predioCatastral ?? "" : "");
  const [predioMatricula, setPredioMatricula] = useState(mostrarDatosPredio ? v?.predioMatricula ?? "" : "");
  const [predioAreaM2, setPredioAreaM2] = useState("");
  const [predioAreaCultivosM2, setPredioAreaCultivosM2] = useState("");
  const [predioAreaBosqueM2, setPredioAreaBosqueM2] = useState("");
  const [predioViviendas, setPredioViviendas] = useState("");

  async function buscarSolicitante() {
    const id = solicitanteIdentificacion.trim();
    if (!id) {
      setMensajeBusqueda({ tipo: "error", texto: "Debe ingresarse primero el número de identificación." });
      return;
    }
    setBuscandoSolicitante(true);
    setMensajeBusqueda(null);
    try {
      const res = await fetch(`/api/solicitantes/buscar?identificacion=${encodeURIComponent(id)}`);
      const sinca = "Se tomaron de SINCA 1.0 la razón social y el representante legal; verifíquelos.";
      if (res.ok) {
        const s = await res.json();
        setSolicitanteIdentificacion(s.identificacion ?? id);
        setTipoSolicitante(s.tipo === "JURIDICA" ? "JURIDICA" : "NATURAL");
        setSolicitanteNombres(s.nombres ?? "");
        setSolicitanteApellidos(s.apellidos ?? "");
        setSolicitanteRazonSocial(s.razonSocial ?? "");
        setRepresentanteLegal(s.representanteLegal ?? s.sugerencia?.representanteLegal ?? "");
        setRepresentanteIdentificacion(s.representanteIdentificacion ?? s.sugerencia?.representanteIdentificacion ?? "");
        setSolicitanteEmail(s.email ?? "");
        setSolicitanteTelefono(s.telefono ?? "");
        setSolicitanteDireccion(s.direccion ?? "");
        setMunicipioSolicitante(s.municipio ?? "");
        setRegimenTributario(s.regimenTributario ?? "");
        setGranContribuyente(Boolean(s.granContribuyente));
        const nombreEncontrado = s.tipo === "JURIDICA" ? s.razonSocial : [s.nombres, s.apellidos].filter(Boolean).join(" ");
        setMensajeBusqueda({
          tipo: "ok",
          texto: `Registro existente: se completaron los datos de "${nombreEncontrado}". Verifique la información y actualice lo que corresponda.${s.sugerencia ? ` El representante legal se tomó de SINCA 1.0; verifíquelo.` : ""}`,
        });
      } else if (res.status === 404) {
        const { sugerencia } = await res.json().catch(() => ({ sugerencia: null }));
        if (sugerencia) {
          setTipoSolicitante("JURIDICA");
          if (sugerencia.razonSocial) setSolicitanteRazonSocial((r) => r || sugerencia.razonSocial);
          setRepresentanteLegal(sugerencia.representanteLegal ?? "");
          setRepresentanteIdentificacion(sugerencia.representanteIdentificacion ?? "");
        }
        setMensajeBusqueda({
          tipo: "info",
          texto: `No se encontró un solicitante registrado con este número. Se creará un nuevo registro al radicar el expediente.${sugerencia ? ` ${sinca}` : ""}`,
        });
      } else {
        setMensajeBusqueda({ tipo: "error", texto: "No fue posible completar la búsqueda. Intente nuevamente." });
      }
    } catch {
      setMensajeBusqueda({ tipo: "error", texto: "No fue posible completar la búsqueda. Verifique la conexión e intente nuevamente." });
    } finally {
      setBuscandoSolicitante(false);
    }
  }

  const [archivosPorDoc, setArchivosPorDoc] = useState<Record<string, File | null>>({});
  const [archivosExtra, setArchivosExtra] = useState<File[]>([]);
  const docInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const extraInputRef = useRef<HTMLInputElement | null>(null);

  function quitarArchivoDoc(docId: string) {
    setArchivosPorDoc((prev) => ({ ...prev, [docId]: null }));
    const input = docInputRefs.current[docId];
    if (input) input.value = "";
  }

  function quitarArchivoExtra(index: number) {
    setArchivosExtra((prev) => prev.filter((_, i) => i !== index));
  }

  function aplicaAlTipoSolicitante(doc: DocumentoRequerido) {
    return doc.aplicaA === null || (doc.aplicaA === "JURIDICA") === esJuridica;
  }

  function documentoRequerido(doc: DocumentoRequerido) {
    return !desdeOrigen && doc.obligatorio && aplicaAlTipoSolicitante(doc);
  }

  const documentosAplicables = documentosRequeridos.filter(aplicaAlTipoSolicitante);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const form = e.currentTarget;
    const fd = new FormData(form);
    const identificacionTrim = solicitanteIdentificacion.trim();
    const nombresTrim = solicitanteNombres.trim();
    const apellidosTrim = solicitanteApellidos.trim();
    const razonSocialTrim = solicitanteRazonSocial.trim();

    if (!identificacionTrim) {
      setError("Debe indicarse la identificación del solicitante.");
      return;
    }
    if (esJuridica ? !razonSocialTrim : !nombresTrim || !apellidosTrim) {
      setError(esJuridica ? "Debe indicarse la razón social del solicitante." : "Deben indicarse los nombres y apellidos del solicitante.");
      return;
    }
    if (!municipioSolicitante) {
      setError('Debe seleccionarse el municipio del solicitante (o la opción "Fuera de la jurisdicción" si no aplica).');
      return;
    }
    if (!predioDireccion.trim()) {
      setError("Debe indicarse la dirección donde se adelantará el trámite.");
      return;
    }
    if (!municipio) {
      setError("Debe seleccionarse el municipio donde se adelantará el trámite. La CDMB solo tiene competencia dentro de su jurisdicción.");
      return;
    }
    if (publico && !solicitanteEmail.trim() && !solicitanteTelefono.trim()) {
      setError("Indique al menos un medio de contacto (correo electrónico o teléfono) para poder comunicarle novedades de su solicitud.");
      return;
    }
    const documentosFaltantes = documentosAplicables.filter((doc) => documentoRequerido(doc) && !archivosPorDoc[doc.id]);
    if (documentosFaltantes.length > 0) {
      setError(
        `Faltan documentos obligatorios para radicar: ${documentosFaltantes.map((d) => d.nombre).join(", ")}.`
      );
      return;
    }
    if (publico && !aceptaTratamiento) {
      setError("Debe aceptar la declaración y la autorización de tratamiento de datos personales.");
      return;
    }

    setSubmitting(true);
    try {
      const expedienteId = expedienteIdRef.current;
      const documentos: Array<{
        path: string;
        nombre: string;
        descripcion?: string | null;
        mimeType: string;
        tamanoBytes: number;
        documentoRequeridoId?: string;
        hashSha256?: string | null;
      }> = [];

      for (const doc of documentosRequeridos) {
        if (!aplicaAlTipoSolicitante(doc)) continue;
        const file = archivosPorDoc[doc.id];
        if (file) {
          setProgreso(`Subiendo "${doc.nombre}"…`);
          const subido = publico
            ? await subirArchivoSolicitudAmbiental(expedienteId, file, { tramiteId, requisitoId: doc.id, esPlano: esRequisitoPlano(doc.nombre) })
            : await subirArchivoDirecto(expedienteId, file, { nuevo: true, requisitoPlanoId: esRequisitoPlano(doc.nombre) ? doc.id : undefined });
          documentos.push({ ...subido, hashSha256: await sha256Hex(file), descripcion: doc.notas ? `${doc.nombre} — ${doc.notas}` : doc.nombre, documentoRequeridoId: doc.id });
        }
      }

      for (const file of archivosExtra) {
        setProgreso(`Subiendo "${file.name}"…`);
        const subido = publico
          ? await subirArchivoSolicitudAmbiental(expedienteId, file, { tramiteId })
          : await subirArchivoDirecto(expedienteId, file, { nuevo: true });
        documentos.push({ ...subido, hashSha256: await sha256Hex(file), descripcion: "Documento adicional aportado por el solicitante." });
      }

      setProgreso(publico ? "Radicando su solicitud…" : "Guardando expediente…");
      const res = await fetch(publico ? "/api/solicitud-ambiental/radicar" : "/api/expedientes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: expedienteId,
          tramiteTipoId: tramiteId,
          flujoId: String(fd.get("flujoId") || flujoInicialId),
          solicitante: {
            tipo: tipoSolicitante,
            nombres: nombresTrim,
            apellidos: apellidosTrim,
            razonSocial: razonSocialTrim,
            representanteLegal: esJuridica ? representanteLegal.trim() : "",
            representanteIdentificacion: esJuridica ? representanteIdentificacion.trim() : "",
            identificacion: identificacionTrim,
            email: solicitanteEmail,
            telefono: solicitanteTelefono,
            direccion: solicitanteDireccion,
            municipio: municipioSolicitante,
            regimenTributario: regimenTributario || null,
            granContribuyente,
          },
          municipio,
          predioDireccion,
          predio: {
            nombre: predioNombre,
            catastral: predioCatastral,
            matricula: predioMatricula,
            areaM2: numeroONulo(predioAreaM2),
            areaCultivosM2: numeroONulo(predioAreaCultivosM2),
            areaBosqueM2: numeroONulo(predioAreaBosqueM2),
            viviendas: numeroONulo(predioViviendas),
          },
          claseSolicitud: claseSolicitud || null,
          ubicacion: {
            lat: fd.get("ubicacionLat") ? Number(fd.get("ubicacionLat")) : null,
            lon: fd.get("ubicacionLon") ? Number(fd.get("ubicacionLon")) : null,
          },
          solicitanteUbicacion: {
            lat: fd.get("solicitanteUbicacionLat") ? Number(fd.get("solicitanteUbicacionLat")) : null,
            lon: fd.get("solicitanteUbicacionLon") ? Number(fd.get("solicitanteUbicacionLon")) : null,
          },
          documentos,
          solicitudVitalId: desdeVital?.solicitudId ?? null,
          comunicacionId: desdeCorrespondencia?.comunicacionId ?? null,
          ...(publico ? { sitioWeb, tsCarga, aceptaTratamiento } : {}),
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || "No se pudo crear el expediente.");
      }

      const datos = await res.json();
      if (publico) {
        setRadicada({ numeroSolicitud: datos.numeroSolicitud, numero: datos.numero });
        setProgreso(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      // El traslado vuelve a la comunicación (quien gestiona correspondencia puede no tener acceso a Trámites).
      if (desdeCorrespondencia) {
        router.push(`/correspondencia/${desdeCorrespondencia.comunicacionId}?ok=${encodeURIComponent(`Trasladada al trámite ambiental: expediente ${datos.numero}.`)}`);
        return;
      }
      router.push(`/expedientes/${datos.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ocurrió un error inesperado. Intente nuevamente.");
      setSubmitting(false);
      setProgreso(null);
    }
  }

  if (radicada) {
    return (
      <div className="space-y-4 rounded-2xl border border-cdmb-200 bg-white p-6 shadow-soft">
        <h2 className="text-lg font-semibold text-stone-900">Su solicitud quedó radicada</h2>
        <p className="text-sm text-stone-700">
          Su número de solicitud es{" "}
          <span className="font-mono text-base font-semibold text-cdmb-700">{radicada.numeroSolicitud}</span>. Consérvelo: con este
          número y su {esJuridica ? "NIT" : "cédula"} puede consultar el estado en{" "}
          <Link href="/solicitud-ambiental/consultar" className="text-cdmb-700 underline hover:no-underline">
            Consultar solicitud ambiental
          </Link>
          .
        </p>
        <p className="text-sm text-stone-700">
          Número de expediente: <span className="font-mono font-semibold">{radicada.numero}</span>. Cítelo en cualquier comunicación con la
          CDMB sobre este trámite.
        </p>
        {solicitanteEmail.trim() && (
          <p className="text-xs text-stone-500">También le enviamos estos datos al correo {solicitanteEmail.trim()}.</p>
        )}
        {cuentaCiudadana && (
          <p className="text-sm text-stone-700">
            La solicitud ya está en{" "}
            <Link href="/solicitud-ambiental/mis-solicitudes" className="text-cdmb-700 underline hover:no-underline">
              Mis solicitudes
            </Link>
            , donde verá su avance y su historial.
          </p>
        )}
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-md border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 print:hidden"
          >
            Imprimir constancia
          </button>
          <Link href="/solicitud-ambiental" className="rounded-md bg-acento-200 px-4 py-2 text-sm font-medium text-acento-950 hover:bg-acento-300 print:hidden">
            Radicar otra solicitud
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {publico && (
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Sitio web
            <input tabIndex={-1} autoComplete="off" value={sitioWeb} onChange={(e) => setSitioWeb(e.target.value)} />
          </label>
        </div>
      )}
      {publico && cuentaCiudadana && (
        <div className="rounded-xl border border-cdmb-200 bg-cdmb-50 px-4 py-3 text-sm text-cdmb-900">
          Radica con su cuenta <strong>{cuentaCiudadana.correo}</strong>: la solicitud quedará en{" "}
          <Link href="/solicitud-ambiental/mis-solicitudes" className="font-semibold underline hover:no-underline">
            Mis solicitudes
          </Link>
          , a nombre de su {cuentaCiudadana.tipo === "JURIDICA" ? "NIT" : "cédula"}.
        </div>
      )}
      {desdeVital && (
        <div className="rounded-xl border border-cdmb-200 bg-cdmb-50 px-4 py-3 text-sm text-cdmb-900">
          Se radica a partir de la solicitud <strong>VITAL {desdeVital.idVital}</strong> ({desdeVital.tramiteVital}). Los datos se
          tomaron de VITAL: verifíquelos y complete lo que falte. Al radicar, la solicitud queda marcada como convertida en trámite.
        </div>
      )}
      {desdeCorrespondencia && (
        <div className="rounded-xl border border-cdmb-200 bg-cdmb-50 px-4 py-3 text-sm text-cdmb-900">
          Se radica por traslado de la comunicación recibida <strong>{desdeCorrespondencia.radicado}</strong> (radicada el{" "}
          {desdeCorrespondencia.fechaRadicacion}): <span className="italic">{desdeCorrespondencia.asunto}</span>. Los datos del remitente se
          tomaron de la radicación: verifíquelos y complete los del trámite. Al radicar, la comunicación queda en estado «Trasladada a
          trámite» y sus términos de correspondencia dejan de correr.
        </div>
      )}
      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white shadow-soft p-5">
        <EncabezadoPaso numero={1} icono={<IconUser className="h-4 w-4" />} titulo="Datos del solicitante" />

        {flujos.length > 1 && (
          <Field
            label="Tipo de solicitud"
            required
            icon={<IconLayers className={iconSm} />}
            help="Seleccione qué está solicitando el interesado. Cada trámite puede tener más de una modalidad — por ejemplo, una solicitud nueva o la renovación de un permiso vigente."
          >
            <div className="space-y-2">
              {flujos.map((f) => (
                <label key={f.id} className="flex items-start gap-2 text-sm text-stone-700">
                  <input
                    type="radio"
                    name="flujoId"
                    value={f.id}
                    defaultChecked={f.id === flujoInicialId}
                    required
                    className="mt-0.5"
                  />
                  {f.nombre}
                </label>
              ))}
            </div>
          </Field>
        )}
        {flujos.length === 1 && <input type="hidden" name="flujoId" value={flujos[0].id} />}

        <Field label="Tipo de solicitante" required icon={<IconUser className={iconSm} />} help="Defina a nombre de quién queda el expediente. Esta selección determina si se solicita cédula o NIT en los campos siguientes.">
          <select
            name="solicitanteTipo"
            required
            value={tipoSolicitante}
            disabled={Boolean(cuentaCiudadana)}
            onChange={(e) => setTipoSolicitante(e.target.value as "NATURAL" | "JURIDICA")}
            className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
          >
            <option value="NATURAL">Persona natural</option>
            <option value="JURIDICA">Persona jurídica (empresa, entidad)</option>
          </select>
        </Field>

        <Field
          label={esJuridica ? "NIT" : "Cédula de ciudadanía"}
          required
          icon={<IconIdCard className={iconSm} />}
          help={
            (esJuridica
              ? "Número de Identificación Tributaria (NIT) de la empresa o entidad, con dígito de verificación si está disponible."
              : "Número de cédula de ciudadanía o cédula de extranjería de la persona natural.") +
            (publico
              ? " Con este número y el número de solicitud podrá consultar el estado de su trámite."
              : " Si el solicitante ya cuenta con expedientes registrados, verifique su número antes de continuar para evitar duplicar la información.")
          }
        >
          <div className="flex flex-wrap gap-2">
            <input
              name="solicitanteIdentificacion"
              required
              value={solicitanteIdentificacion}
              readOnly={Boolean(cuentaCiudadana)}
              onChange={(e) => setSolicitanteIdentificacion(e.target.value)}
              className="min-w-[160px] flex-1 rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              placeholder={esJuridica ? "Ej: 900123456-1" : "Ej: 91234567"}
            />
            {!publico && (
            <button
              type="button"
              onClick={buscarSolicitante}
              disabled={buscandoSolicitante}
              className="flex items-center gap-1.5 rounded-md border border-stone-200 px-3 py-2 text-sm font-medium text-stone-700 transition-transform hover:bg-stone-50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
            >
              {buscandoSolicitante ? <Spinner /> : <IconSearch className="h-3.5 w-3.5" />}
              {buscandoSolicitante ? "Buscando…" : "Buscar"}
            </button>
            )}
          </div>
          {esJuridica && avisoNit(solicitanteIdentificacion) && <p className="mt-1 text-xs text-amber-700">{avisoNit(solicitanteIdentificacion)}</p>}
          {mensajeBusqueda && (
            <p
              className={`mt-1.5 rounded-md px-2.5 py-1.5 text-xs ${
                mensajeBusqueda.tipo === "ok"
                  ? "bg-cdmb-50 text-cdmb-800"
                  : mensajeBusqueda.tipo === "info"
                    ? "bg-stone-100 text-stone-600"
                    : "bg-red-50 text-red-700"
              }`}
            >
              {mensajeBusqueda.texto}
            </p>
          )}
        </Field>

        {esJuridica ? (
          <Field label="Razón social" required icon={<IconUser className={iconSm} />} help="Nombre legal de la empresa o entidad.">
            <input
              required
              value={solicitanteRazonSocial}
              onChange={(e) => setSolicitanteRazonSocial(e.target.value)}
              className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              placeholder="Ej: Industrias ABC S.A.S."
            />
          </Field>
        ) : null}
        {esJuridica ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Representante legal" icon={<IconUser className={iconSm} />} help="Nombre completo del representante legal; se precarga en los formatos de visita.">
              <input
                value={representanteLegal}
                onChange={(e) => setRepresentanteLegal(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              />
            </Field>
            <Field label="Cédula del representante legal" icon={<IconIdCard className={iconSm} />} help="">
              <input
                value={representanteIdentificacion}
                onChange={(e) => setRepresentanteIdentificacion(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
                placeholder="Ej: 91234567"
              />
              {avisoCedula(representanteIdentificacion) && <p className="mt-1 text-xs text-amber-700">{avisoCedula(representanteIdentificacion)}</p>}
            </Field>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Nombres" required icon={<IconUser className={iconSm} />} help="">
              <input
                required
                value={solicitanteNombres}
                onChange={(e) => setSolicitanteNombres(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
                placeholder="Ej: Juan Pérez"
              />
            </Field>
            <Field label="Apellidos" required icon={<IconUser className={iconSm} />} help="">
              <input
                required
                value={solicitanteApellidos}
                onChange={(e) => setSolicitanteApellidos(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
                placeholder="Ej: Gómez Rodríguez"
              />
            </Field>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Correo electrónico" icon={<IconMail className={iconSm} />} help="Para notificaciones, si el solicitante autoriza este medio.">
            <input
              type="email"
              name="solicitanteEmail"
              value={solicitanteEmail}
              readOnly={Boolean(cuentaCiudadana)}
              onChange={(e) => setSolicitanteEmail(e.target.value)}
              className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              placeholder="correo@ejemplo.com"
            />
          </Field>
          <Field label="Teléfono" icon={<IconPhone className={iconSm} />} help="Número de contacto del solicitante.">
            <input
              name="solicitanteTelefono"
              value={solicitanteTelefono}
              onChange={(e) => setSolicitanteTelefono(e.target.value)}
              className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              placeholder="Ej: 3001234567"
            />
            {avisoTelefono(solicitanteTelefono) && <p className="mt-1 text-xs text-amber-700">{avisoTelefono(solicitanteTelefono)}</p>}
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Régimen tributario (opcional)"
            icon={<IconBriefcase className={iconSm} />}
            help="Para aplicar correctamente retenciones, beneficios o estampillas si la CDMB llega a pagarle a este solicitante."
          >
            <select
              value={regimenTributario}
              onChange={(e) => setRegimenTributario(e.target.value)}
              className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
            >
              <option value="">Sin especificar</option>
              {REGIMENES_TRIBUTARIOS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-sm text-stone-700">
              <input
                type="checkbox"
                checked={granContribuyente}
                onChange={(e) => setGranContribuyente(e.target.checked)}
                className="h-4 w-4 rounded border-stone-200 text-cdmb-600 focus:ring-vivo-500"
              />
              Gran contribuyente
            </label>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-stone-100 bg-stone-50/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            Dirección del solicitante
          </p>

          <Field
            label="Municipio"
            required
            icon={<IconMapPin className={iconSm} />}
            help="Municipio donde reside o tiene su sede el solicitante. Si no corresponde a la jurisdicción de la CDMB, debe seleccionarse esa opción. Permite centrar el mapa y, en el futuro, ubicar los trámites geográficamente."
          >
            <select
              required
              value={municipioSolicitante}
              onChange={(e) => setMunicipioSolicitante(e.target.value)}
              className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
            >
              <option value="" disabled>
                Seleccione un municipio…
              </option>
              <option value={FUERA_DE_JURISDICCION}>Fuera de la jurisdicción / no aplica</option>
              {MUNICIPIOS_JURISDICCION_CDMB.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="Dirección"
            icon={<IconMapPin className={iconSm} />}
            help="Dirección de domicilio o sede del solicitante — no necesariamente la del lugar donde se adelanta el trámite (por ejemplo, una empresa con sede en otra ciudad). El botón ubica esta misma dirección en el mapa."
          >
            <div className="flex flex-wrap gap-2">
              <input
                name="solicitanteDireccion"
                value={solicitanteDireccion}
                onChange={(e) => setSolicitanteDireccion(e.target.value)}
                className="min-w-[200px] flex-1 rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              />
              {!publico && (
              <button
                type="button"
                onClick={() => mapaSolicitanteRef.current?.buscarDireccion(solicitanteDireccion)}
                className="rounded-md border border-stone-200 px-3 py-2 text-sm font-medium text-stone-700 transition-transform hover:bg-stone-50 active:scale-95"
              >
                Buscar en el mapa
              </button>
              )}
            </div>
          </Field>

          <Field
            label="Ubicación en el mapa (opcional)"
            icon={<IconMapPin className={iconSm} />}
            help="El botón anterior ubica la dirección en el mapa. Este campo no es obligatorio."
          >
            <MapaUbicacion ref={mapaSolicitanteRef} municipio={municipioSolicitante} prefijo="solicitanteUbicacion" />
          </Field>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white shadow-soft p-5">
        <EncabezadoPaso numero={2} icono={<IconMapPin className="h-4 w-4" />} titulo="Lugar del trámite" />

        <Field
          label="Municipio donde se adelanta el trámite"
          required
          icon={<IconMapPin className={iconSm} />}
          help="La CDMB solo tiene competencia dentro de su jurisdicción (13 municipios). Si el lugar del trámite se encuentra en otro municipio, este trámite no aplica."
        >
          <select
            name="municipio"
            required
            value={municipio}
            onChange={(e) => setMunicipio(e.target.value)}
            className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
          >
            <option value="" disabled>
              Seleccione un municipio…
            </option>
            {MUNICIPIOS_JURISDICCION_CDMB.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Dirección donde se adelanta el trámite"
          required
          icon={<IconMapPin className={iconSm} />}
          help="Dirección del lugar donde se adelanta el trámite — distinta de la dirección del solicitante. Es un campo obligatorio, requerido para poder ubicar los trámites en un mapa en el futuro. El botón ubica esta misma dirección en el mapa."
        >
          <div className="flex flex-wrap gap-2">
            <input
              name="predioDireccion"
              required
              value={predioDireccion}
              onChange={(e) => setPredioDireccion(e.target.value)}
              className="min-w-[200px] flex-1 rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
            />
            {!publico && (
            <button
              type="button"
              onClick={() => mapaPredioRef.current?.buscarDireccion(predioDireccion)}
              disabled={!municipio}
              className="rounded-md border border-stone-200 px-3 py-2 text-sm font-medium text-stone-700 transition-transform hover:bg-stone-50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
            >
              Buscar en el mapa
            </button>
            )}
          </div>
        </Field>

        <Field
          label="Ubicación exacta (opcional)"
          icon={<IconMapPin className={iconSm} />}
          help="El botón anterior ubica la dirección en el mapa. También puede seleccionarse el punto directamente en el mapa, o registrarse coordenadas de otra fuente (GPS, levantamiento topográfico, plano). Pueden registrarse coordenadas geográficas (grados, minutos y segundos o grados decimales), coordenadas planas o cartesianas; el sistema calcula las demás automáticamente."
        >
          {municipio ? (
            <MapaUbicacion ref={mapaPredioRef} municipio={municipio} prefijo="ubicacion" inicial={v?.ubicacion ?? null} determinantes={!publico} />
          ) : (
            <p className="rounded-md bg-stone-50 px-3 py-2 text-sm text-stone-400">
              Debe seleccionarse primero el municipio para poder ubicar el punto en el mapa.
            </p>
          )}
        </Field>

        {mostrarDatosPredio && (
        <div className="space-y-3 rounded-lg border border-stone-100 bg-stone-50/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            Datos adicionales del predio (opcional)
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Nombre del predio" icon={<IconMapPin className={iconSm} />} help="Como aparece en la escritura o como lo conoce el solicitante.">
              <input
                value={predioNombre}
                onChange={(e) => setPredioNombre(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              />
            </Field>
            <Field label="Clase de solicitud" icon={<IconLayers className={iconSm} />} help="Para fines estadísticos. Si el trámite ya distingue esta información en el tipo de solicitud, puede registrarse el mismo valor aquí.">
              <select
                value={claseSolicitud}
                onChange={(e) => setClaseSolicitud(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              >
                <option value="">Sin especificar</option>
                <option value="NUEVA">Nueva</option>
                <option value="RENOVACION">Renovación</option>
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Nro. Catastral" icon={<IconDocument className={iconSm} />} help="Número de identificación catastral del predio, si se conoce.">
              <input
                value={predioCatastral}
                onChange={(e) => setPredioCatastral(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              />
            </Field>
            <Field label="Matrícula inmobiliaria" icon={<IconDocument className={iconSm} />} help="Número de matrícula ante la Oficina de Registro de Instrumentos Públicos, si se conoce.">
              <input
                value={predioMatricula}
                onChange={(e) => setPredioMatricula(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label="Área predial (m²)">
              <input
                type="number"
                min="0"
                step="any"
                value={predioAreaM2}
                onChange={(e) => setPredioAreaM2(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              />
            </Field>
            <Field label="Área en cultivos (m²)">
              <input
                type="number"
                min="0"
                step="any"
                value={predioAreaCultivosM2}
                onChange={(e) => setPredioAreaCultivosM2(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              />
            </Field>
            <Field label="Área en bosque (m²)">
              <input
                type="number"
                min="0"
                step="any"
                value={predioAreaBosqueM2}
                onChange={(e) => setPredioAreaBosqueM2(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              />
            </Field>
            <Field label="Nro. de viviendas" icon={<IconBuilding className={iconSm} />}>
              <input
                type="number"
                min="0"
                step="1"
                value={predioViviendas}
                onChange={(e) => setPredioViviendas(e.target.value)}
                className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
              />
            </Field>
          </div>
        </div>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white shadow-soft p-5">
        <div>
          <EncabezadoPaso numero={3} icono={<IconDocument className="h-4 w-4" />} titulo="Documentos" />
          {publico ? (
            <p className="text-xs text-stone-500">
              Adjunte los documentos que exige el trámite. Los marcados como <strong>obligatorios</strong> son necesarios para radicar;
              los demás aplican solo en algunos casos. Formatos: PDF, Word, Excel o imagen (JPG/PNG). Tamaño máximo por archivo:{" "}
              <strong>2 MB</strong> ({TAMANO_MAXIMO_PLANO_MB} MB para planos). Si un PDF pesa más, redúzcalo (por ejemplo, escaneando
              en blanco y negro o a menor resolución).
            </p>
          ) : (
            <p className="text-xs text-stone-500">
              Cargue los documentos aportados por el solicitante — sin importar el tamaño del archivo, se
              almacena directamente en el sistema. Los marcados como <strong>Obligatorio</strong> (por
              ejemplo, el recibo o constancia de pago) deben adjuntarse para poder radicar el expediente;
              los demás pueden completarse posteriormente.
            </p>
          )}
        </div>

        {desdeVital && (
          <div className="rounded-md border border-cdmb-200 bg-cdmb-50/60 px-3 py-2 text-sm text-cdmb-900">
            <p className="font-medium">
              Anexos de la solicitud en VITAL ({Math.max(desdeVital.anexos.length, desdeVital.anexosReportados ?? 0)})
            </p>
            <p className="mt-0.5 text-xs text-cdmb-800">
              Quedan enlazados al expediente y se abren desde VITAL (no se copian al NAS). Por eso los requisitos no son
              obligatorios aquí: suba solo lo que el solicitante haya entregado por fuera de VITAL.
            </p>
            {desdeVital.anexos.length > 0 && (
              <ul className="mt-2 space-y-1">
                {desdeVital.anexos.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 text-xs">
                    <IconDocument className="h-3.5 w-3.5 flex-none text-cdmb-600" />
                    <a href={`/api/vital-documentos/${a.id}`} target="_blank" rel="noreferrer" className="truncate text-cdmb-700 hover:underline">
                      {a.nombre}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {desdeCorrespondencia && (
          <div className="rounded-md border border-cdmb-200 bg-cdmb-50/60 px-3 py-2 text-sm text-cdmb-900">
            <p className="font-medium">Documentos de la comunicación {desdeCorrespondencia.radicado} ({desdeCorrespondencia.documentos.length})</p>
            <p className="mt-0.5 text-xs text-cdmb-800">
              Se copian al expediente al radicar, sin cambios (conservan su huella SHA-256). Por eso los requisitos no son obligatorios
              aquí: suba solo lo que falte o haya llegado por otro medio.
            </p>
            {desdeCorrespondencia.documentos.length > 0 && (
              <ul className="mt-2 space-y-1">
                {desdeCorrespondencia.documentos.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 text-xs">
                    <IconDocument className="h-3.5 w-3.5 flex-none text-cdmb-600" />
                    <a href={`/api/correspondencia-documentos/${a.id}`} target="_blank" rel="noreferrer" className="truncate text-cdmb-700 hover:underline">
                      {a.nombre}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {documentosAplicables.length === 0 && (
          <p className="rounded-md bg-stone-50 px-3 py-2 text-sm text-stone-500">
            Sin lista fija de documentos para este tipo de solicitante: use «Otros documentos».
          </p>
        )}

        {documentosAplicables.map((doc) => {
          const requerido = documentoRequerido(doc);
          const archivo = archivosPorDoc[doc.id] ?? null;
          return (
            <Field
              key={doc.id}
              label={doc.nombre}
              required={requerido}
              icon={<IconDocument className={iconSm} />}
              help={
                (doc.notas ?? (requerido ? "Documento obligatorio." : "Documento opcional. Aplica solo en algunos casos.")) +
                " Formatos aceptados: PDF, Word, Excel o imagen (JPG/PNG)."
              }
            >
              <input
                ref={(el) => {
                  docInputRefs.current[doc.id] = el;
                }}
                type="file"
                accept={ACCEPT_DOCUMENTOS}
                disabled={submitting}
                onChange={(e) => setArchivosPorDoc((prev) => ({ ...prev, [doc.id]: e.target.files?.[0] ?? null }))}
                className="block w-full text-sm text-stone-600 file:mr-3 file:rounded-md file:border-0 file:bg-cdmb-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-cdmb-700 hover:file:bg-cdmb-100"
              />
              {archivo && (
                <div className="mt-1.5 flex items-center gap-2 rounded-md bg-cdmb-50 px-2.5 py-1.5 text-xs text-cdmb-800">
                  <IconDocument className="h-3.5 w-3.5 flex-none text-cdmb-500" />
                  <span className="min-w-0 flex-1 truncate">
                    {archivo.name} <span className="text-cdmb-500">({formatBytes(archivo.size)})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => quitarArchivoDoc(doc.id)}
                    disabled={submitting}
                    title="Quitar este archivo"
                    className="flex-none rounded p-0.5 text-cdmb-500 hover:bg-cdmb-100 hover:text-red-600"
                  >
                    <IconX className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </Field>
          );
        })}

        <Field
          label="Otros documentos"
          icon={<IconUpload className={iconSm} />}
          help="Cualquier otro soporte que no esté incluido en la lista anterior. Pueden seleccionarse varios archivos, incluso en distintos momentos."
        >
          <input
            ref={extraInputRef}
            type="file"
            accept={ACCEPT_DOCUMENTOS}
            multiple
            disabled={submitting}
            onChange={(e) => {
              const nuevos = e.target.files ? Array.from(e.target.files) : [];
              if (nuevos.length > 0) setArchivosExtra((prev) => [...prev, ...nuevos]);
              if (extraInputRef.current) extraInputRef.current.value = "";
            }}
            className="block w-full text-sm text-stone-600 file:mr-3 file:rounded-md file:border-0 file:bg-stone-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-stone-700 hover:file:bg-stone-200"
          />
          {archivosExtra.length > 0 && (
            <ul className="mt-1.5 space-y-1">
              {archivosExtra.map((archivo, i) => (
                <li key={i} className="flex items-center gap-2 rounded-md bg-stone-100 px-2.5 py-1.5 text-xs text-stone-700">
                  <IconDocument className="h-3.5 w-3.5 flex-none text-stone-500" />
                  <span className="min-w-0 flex-1 truncate">
                    {archivo.name} <span className="text-stone-400">({formatBytes(archivo.size)})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => quitarArchivoExtra(i)}
                    disabled={submitting}
                    title="Quitar este archivo"
                    className="flex-none rounded p-0.5 text-stone-400 hover:bg-stone-200 hover:text-red-600"
                  >
                    <IconX className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Field>
      </section>

      {publico && (
        <label className="flex items-start gap-2 rounded-2xl border border-stone-200 bg-white p-4 text-sm text-stone-700 shadow-soft">
          <input
            type="checkbox"
            checked={aceptaTratamiento}
            onChange={(e) => setAceptaTratamiento(e.target.checked)}
            className="mt-0.5 h-4 w-4 flex-none rounded border-stone-300 text-cdmb-600 focus:ring-vivo-500"
          />
          <span>
            Declaro que la información y los documentos aportados son verídicos, y autorizo a la CDMB a tratar mis datos personales
            para adelantar este trámite y comunicarme sus novedades, conforme a la Ley 1581 de 2012.
          </span>
        </label>
      )}

      {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {progreso && (
        <div className="flex items-center gap-2 rounded-md bg-cdmb-50 px-3 py-2 text-sm text-cdmb-800">
          <span className="h-3 w-3 flex-none animate-spin rounded-full border-2 border-cdmb-600 border-t-transparent" />
          {progreso}
        </div>
      )}

      <div className="flex items-center justify-end gap-3">
        <Link
          href={
            publico
              ? "/solicitud-ambiental"
              : desdeVital
                ? `/vital/${desdeVital.solicitudId}`
                : desdeCorrespondencia
                  ? `/correspondencia/${desdeCorrespondencia.comunicacionId}`
                  : `/tramites/${tramiteSlug}`
          }
          className="text-sm text-stone-500 hover:text-stone-700"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={submitting}
          className="flex items-center gap-2 rounded-md bg-acento-200 px-5 py-2 text-sm font-medium text-acento-950 transition-transform hover:bg-acento-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
        >
          {submitting && <span className="h-3.5 w-3.5 flex-none animate-spin rounded-full border-2 border-white border-t-transparent" />}
          {submitting ? "Radicando…" : publico ? "Radicar solicitud" : "Radicar expediente"}
        </button>
      </div>
    </form>
  );
}
