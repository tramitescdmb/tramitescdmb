"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ExternalLink, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { type AlertasDocumento as Alertas, type AlertasPersona, type Consulta, type ResumenAlertas } from "@/lib/gecon-alertas-externas";
import { AvisoConsultas } from "@/components/gecon/AvisoConsultas";
import { formatearFechaCalendario } from "@/lib/fecha";
import { filasAntecedentes, resumenAntecedentes, type CertificadoExpediente, type FilaAntecedente, type ResultadoAntecedente } from "@/lib/gecon-certificados";
import { formatearPesosCO } from "@/lib/moneda";
import { documentoValido } from "@/lib/secop-contratista";

const DIRECTORIO_SIGEP = "https://www.funcionpublica.gov.co/sigep2/directorio";

type Tono = "alerta" | "aviso" | "bien" | "neutro";
const TONO: Record<Tono, string> = {
  alerta: "border-red-200 bg-red-50 text-red-900",
  aviso: "border-amber-200 bg-amber-50 text-amber-900",
  bien: "border-stone-200 bg-white text-stone-700",
  neutro: "border-stone-200 bg-stone-50 text-stone-600",
};

function Tarjeta({ titulo, tono, children }: { titulo: string; tono: Tono; children: ReactNode }) {
  const Icono = tono === "alerta" || tono === "aviso" ? ShieldAlert : tono === "bien" ? ShieldCheck : ShieldQuestion;
  return (
    <div className={`rounded-lg border px-3 py-2 text-xs ${TONO[tono]}`}>
      <p className="flex items-center gap-1.5 font-semibold">
        <Icono className="h-4 w-4 flex-none" aria-hidden />
        {titulo}
      </p>
      <div className="mt-1 space-y-1">{children}</div>
    </div>
  );
}

const RESUMEN: Record<ResumenAlertas["tono"], { clase: string; Icono: typeof ShieldCheck }> = {
  alerta: { clase: "border-red-300 bg-red-100 text-red-900", Icono: ShieldAlert },
  aviso: { clase: "border-amber-300 bg-amber-50 text-amber-900", Icono: ShieldAlert },
  bien: { clase: "border-emerald-300 bg-emerald-50 text-emerald-900", Icono: ShieldCheck },
  incompleto: { clase: "border-amber-300 bg-amber-50 text-amber-900", Icono: ShieldQuestion },
};

function Resumen({ r }: { r: ResumenAlertas }) {
  const { clase, Icono } = RESUMEN[r.tono];
  return (
    <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 ${clase}`}>
      <Icono className="mt-0.5 h-5 w-5 flex-none" aria-hidden />
      <div>
        <p className="text-sm font-semibold">{r.titulo}</p>
        {r.detalle && <p className="text-xs">{r.detalle}</p>}
      </div>
    </div>
  );
}

const NO_RESPONDIO = "La fuente no respondió: no se sabe si hay registros. Consulte de nuevo en unos minutos.";

function Sanciones({ c, de }: { c: Consulta<Extract<AlertasPersona["sanciones"], { ok: true }>["datos"]>; de: string }) {
  if (!c.ok) return <Tarjeta titulo={`Procuraduría (SIRI)${de}`} tono="neutro"><p>{NO_RESPONDIO}</p></Tarjeta>;
  if (c.datos.length === 0) return <Tarjeta titulo={`Procuraduría (SIRI)${de}`} tono="bien"><p>Sin sanciones publicadas.</p></Tarjeta>;
  return (
    <Tarjeta titulo={`Procuraduría (SIRI)${de}: ${c.datos.length === 1 ? "1 registro de sanción" : `${c.datos.length} registros de sanción`}`} tono="alerta">
      <ul className="space-y-1.5">
        {c.datos.map((s, i) => (
          <li key={s.numeroSiri ?? i}>
            <p className="font-medium">{s.sanciones.map((x) => (x.duracion ? `${x.nombre} (${x.duracion})` : x.nombre)).join(" · ")}</p>
            <p>
              Efectos desde {formatearFechaCalendario(s.fechaEfectos)}
              {[s.cargo, s.entidad, s.autoridad && `Autoridad: ${s.autoridad}`, s.numeroSiri && `SIRI ${s.numeroSiri}`].filter(Boolean).map((x) => ` · ${x}`)}
            </p>
          </li>
        ))}
      </ul>
      <p>Verifique en el certificado de la Procuraduría si la sanción sigue vigente.</p>
    </Tarjeta>
  );
}

function Pep({ c, de }: { c: AlertasPersona["pep"]; de: string }) {
  if (!c.ok) return <Tarjeta titulo={`Persona Expuesta Políticamente${de}`} tono="neutro"><p>{NO_RESPONDIO}</p></Tarjeta>;
  if (c.datos.length === 0) return <Tarjeta titulo={`Persona Expuesta Políticamente${de}`} tono="bien"><p>No figura en el listado del SIGEP.</p></Tarjeta>;
  const vigente = c.datos.some((x) => x.vigente);
  return (
    <Tarjeta titulo={`Persona Expuesta Políticamente${de}: ${vigente ? "sí" : "lo fue; pasaron más de dos años"}`} tono={vigente ? "aviso" : "bien"}>
      <ul className="space-y-1">
        {c.datos.map((x, i) => (
          <li key={i}>
            {[x.cargo, x.entidad].filter(Boolean).join(" · ") || "Cargo sin descripción"} ({x.desde ? formatearFechaCalendario(x.desde) : "sin fecha"} –{" "}
            {x.hasta ? formatearFechaCalendario(x.hasta) : "sin fecha de retiro"})
            {x.hojaVidaSigep && (
              <a href={x.hojaVidaSigep} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-1 font-medium underline">
                Hoja de vida SIGEP <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            )}
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}

function Multas({ c }: { c: Alertas["multas"] }) {
  if (!c.ok) return <Tarjeta titulo="Multas y sanciones en SECOP" tono="neutro"><p>{NO_RESPONDIO}</p></Tarjeta>;
  if (c.datos.length === 0) return <Tarjeta titulo="Multas y sanciones en SECOP" tono="bien"><p>Sin multas ni sanciones de contratos publicadas.</p></Tarjeta>;
  return (
    <Tarjeta titulo={`Multas y sanciones en SECOP: ${c.datos.length}`} tono="aviso">
      <ul className="space-y-1">
        {c.datos.map((m, i) => (
          <li key={i}>
            <span className="font-medium">{m.tipo}</span>
            {[
              m.entidad,
              m.acto && `Acto ${m.acto}`,
              m.contrato && `Contrato ${m.contrato}`,
              m.valor !== null && formatearPesosCO(m.valor),
              m.fecha && formatearFechaCalendario(m.fecha),
              m.plataforma,
            ]
              .filter(Boolean)
              .map((x) => ` · ${x}`)}
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}

const RESULTADO: Record<ResultadoAntecedente, { texto: string; clase: string; Icono: typeof ShieldCheck }> = {
  REGISTRA: { texto: "REGISTRA", clase: "bg-red-100 text-red-900", Icono: ShieldAlert },
  NO_REGISTRA: { texto: "NO REGISTRA", clase: "bg-emerald-100 text-emerald-900", Icono: ShieldCheck },
  SIN_VERIFICAR: { texto: "SIN VERIFICAR", clase: "bg-amber-100 text-amber-900", Icono: ShieldQuestion },
};

function Antecedentes({ filas }: { filas: FilaAntecedente[] }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white">
      <h4 className="border-b border-stone-100 px-3 py-2 text-xs font-semibold text-stone-800">Antecedentes por entidad</h4>
      <ul className="divide-y divide-stone-100">
        {filas.map((f) => {
          const { texto, clase, Icono } = RESULTADO[f.resultado];
          return (
            <li key={f.clave} className="flex flex-col gap-1 px-3 py-2 text-xs sm:flex-row sm:gap-3">
              <span className={`inline-flex h-fit w-32 flex-none items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${clase}`}>
                <Icono className="h-3.5 w-3.5 flex-none" aria-hidden />
                {texto}
              </span>
              <div className="min-w-0 flex-1 text-stone-600">
                <p className="text-stone-500">{f.titulo}</p>
                {f.conclusion && <p className="font-semibold text-stone-900">{f.conclusion}</p>}
                <p>
                  {f.fecha && `PDF del ${formatearFechaCalendario(f.fecha)}. `}
                  {f.soporte}.{" "}
                  {f.sitio && (
                    <a href={f.sitio} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cdmb-700 hover:underline">
                      Verificar en el sitio oficial <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  )}
                </p>
                <p className="text-stone-500">{f.efecto}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Mercantil({ c }: { c: Alertas["mercantil"] }) {
  if (!c.ok) return <Tarjeta titulo="Registro mercantil" tono="neutro"><p>{NO_RESPONDIO}</p></Tarjeta>;
  if (c.datos.length === 0) return <Tarjeta titulo="Registro mercantil" tono="bien"><p>Sin matrícula publicada. Es lo normal en una persona que no es comerciante.</p></Tarjeta>;
  return (
    <Tarjeta titulo="Registro mercantil" tono={c.datos.some((m) => m.activa) ? "bien" : "aviso"}>
      <ul className="space-y-1">
        {c.datos.slice(0, 5).map((m, i) => (
          <li key={i}>
            <span className="font-medium">{m.razonSocial ?? "Sin nombre"}</span>
            {[
              m.estado && `Matrícula ${m.estado.replace(/^MATR[IÍ]CULA /, "").toLowerCase()}`,
              m.ultimoAnoRenovado && `renovada hasta ${m.ultimoAnoRenovado}`,
              m.camara && `Cámara de ${m.camara}`,
              m.organizacion,
              m.representante?.nombre && `Representante legal: ${m.representante.nombre}`,
            ]
              .filter(Boolean)
              .map((x) => ` · ${x}`)}
          </li>
        ))}
      </ul>
      {c.datos.length > 5 && <p>Hay {c.datos.length - 5} matrículas más.</p>}
    </Tarjeta>
  );
}

/**
 * Alertas de una cédula o NIT con datos abiertos. Con `automatico` consulta al mostrarse; si no, con un botón
 * (cada consulta queda en la auditoría).
 */
export function AlertasDocumento({ documento, automatico = false, expedienteId }: { documento: string; automatico?: boolean; /** Para leer también los certificados cargados. */ expedienteId?: string }) {
  const doc = documentoValido(documento);
  const [r, setR] = useState<{ doc: string; alertas: Alertas | null; certificados: CertificadoExpediente[] | null; error: string | null } | null>(null);
  const [pedido, setPedido] = useState(automatico ? 1 : 0);

  useEffect(() => {
    if (!doc || pedido === 0) return;
    const corte = new AbortController();
    const pedir = async (url: string) => {
      const res = await fetch(url, { signal: corte.signal });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudieron consultar las alertas.");
      return body;
    };
    Promise.all([
      pedir(`/api/contratacion/alertas?doc=${encodeURIComponent(doc)}`),
      expedienteId ? pedir(`/api/contratacion/expedientes/${expedienteId}/antecedentes`) : null,
    ])
      .then(([alertas, exp]) => setR({ doc, alertas: alertas as Alertas, certificados: exp ? (exp.certificados as CertificadoExpediente[]) : null, error: null }))
      .catch((err) => {
        if (!corte.signal.aborted) setR({ doc, alertas: null, certificados: null, error: err instanceof Error ? err.message : "No se pudieron consultar las alertas." });
      });
    return () => corte.abort();
  }, [doc, pedido, expedienteId]);

  if (!doc) return null;
  const actual = r?.doc === doc ? r : null;
  const a = actual?.alertas;
  const cargando = pedido > 0 && !actual;
  const consultar = () => {
    setR(null);
    setPedido((n) => n + 1);
  };
  const rl = a?.representante;
  const deRl = rl ? ` · representante legal${rl.nombre ? ` ${rl.nombre}` : ""}` : "";

  return (
    <section aria-label="Alertas por documento" aria-live="polite" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-semibold text-stone-800">Antecedentes, sanciones y registro mercantil</h3>
        {cargando ? (
          <span className="text-xs text-stone-500">Consultando…</span>
        ) : (
          <button type="button" onClick={consultar} className="rounded border border-stone-200 bg-white px-2 py-0.5 text-xs font-medium text-stone-700 hover:bg-stone-50">
            {actual ? "Consultar de nuevo" : "Consultar"}
          </button>
        )}
      </div>
      {!actual && !cargando && <AvisoConsultas />}
      {actual?.error && <p className="rounded-md bg-amber-50 px-3 py-1.5 text-xs text-amber-900">{actual.error}</p>}
      {a && (
        <>
          <Resumen r={resumenAntecedentes(a, actual.certificados)} />
          <Antecedentes filas={filasAntecedentes(a, actual.certificados)} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Sanciones c={a.sanciones} de="" />
            <Pep c={a.pep} de="" />
            {rl && <Sanciones c={rl.sanciones} de={deRl} />}
            {rl && <Pep c={rl.pep} de={deRl} />}
            <Multas c={a.multas} />
            <Mercantil c={a.mercantil} />
          </div>
          <p className="text-[11px] text-stone-500">
            Datos abiertos de la Procuraduría, Colombia Compra Eficiente, Función Pública y Confecámaras (datos.gov.co). Orientan la revisión y no reemplazan los certificados.{" "}
            <a href={DIRECTORIO_SIGEP} target="_blank" rel="noreferrer" className="text-cdmb-700 hover:underline">
              Directorio del SIGEP II
            </a>
          </p>
        </>
      )}
    </section>
  );
}
