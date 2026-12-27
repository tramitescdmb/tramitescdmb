"use client";

import { TIPOS_CONTRATO } from "@/lib/tipo-contrato";
import { CAUSALES_CONTRATACION_DIRECTA, errorCombinacionContrato, tiposPermitidos } from "@/lib/compatibilidad-modalidad";
import { prefijoProceso } from "@/lib/codigo-proceso";
import { errorCuantia, minimaCuantia, topeDeAnio, type TopeCuantia } from "@/lib/cuantias";
import { formatearPesosCO } from "@/lib/moneda";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, X } from "lucide-react";
import { CampoMoneda } from "@/components/CampoMoneda";
import { BuscadorDependencia } from "@/components/BuscadorDependencia";
import { AYUDA_GECON } from "@/lib/ayudas-gecon";
import { AyudaCampo } from "@/components/Field";

type ModalidadOpcion = { valor: string; etiqueta: string };
type Dependencia = { id: string; nombre: string };

export function EditarDatosContratoForm({
  expedienteId,
  modalidadActual,
  tipoContratoActual,
  causalActual,
  codigoProcesoActual,
  topes,
  modalidades,
  valorActual,
  dependenciaActualId,
  dependencias,
  numeroContratoActual,
  numeroProcesoSecopActual,
  fechaSuscripcionActual,
  fechaInicioActual,
  fechaFinEstimadaActual,
  enlazadoSecop,
}: {
  expedienteId: string;
  modalidadActual: string;
  tipoContratoActual: string;
  causalActual: string | null;
  codigoProcesoActual: string | null;
  topes: TopeCuantia[];
  modalidades: ModalidadOpcion[];
  valorActual: string | null;
  dependenciaActualId: string;
  dependencias: Dependencia[];
  numeroContratoActual: string | null;
  numeroProcesoSecopActual: string | null;
  fechaSuscripcionActual: string | null;
  fechaInicioActual: string | null;
  fechaFinEstimadaActual: string | null;
  enlazadoSecop: boolean;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [modalidadSeleccion, setModalidadSeleccion] = useState(modalidadActual);
  const [tipoContrato, setTipoContrato] = useState(tipoContratoActual);
  const [causal, setCausal] = useState(causalActual ?? "");
  const [codigoProceso, setCodigoProceso] = useState(codigoProcesoActual ?? "");
  const prefijo = prefijoProceso(modalidadSeleccion, causal || null);
  const codigoEnviado = prefijo && codigoProceso.startsWith(`${prefijo}-`) ? codigoProceso.trim() : null;
  const permitidos: string[] = tiposPermitidos(modalidadSeleccion, causal);
  const combinacion = tipoContrato ? errorCombinacionContrato(modalidadSeleccion, tipoContrato, causal || null) : "Seleccione el tipo de contrato.";

  function ajustarTipo(lista: string[]) {
    if (lista.length === 1) setTipoContrato(lista[0]!);
    else if (!lista.includes(tipoContrato)) setTipoContrato("");
  }
  const [valor, setValor] = useState(valorActual ?? "");
  const [dependenciaSolicitanteId, setDependenciaSolicitanteId] = useState(dependenciaActualId);
  const [numeroContrato, setNumeroContrato] = useState(numeroContratoActual ?? "");
  const [numeroProcesoSecop, setNumeroProcesoSecop] = useState(numeroProcesoSecopActual ?? "");
  const [fechaSuscripcion, setFechaSuscripcion] = useState(fechaSuscripcionActual ?? "");
  const [fechaInicio, setFechaInicio] = useState(fechaInicioActual ?? "");
  const [fechaFinEstimada, setFechaFinEstimada] = useState(fechaFinEstimadaActual ?? "");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    if (combinacion && !enlazadoSecop) return setError(combinacion);
    if (!dependenciaSolicitanteId) return setError("Debe elegir la dependencia solicitante.");
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/contratacion/expedientes/${expedienteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          enlazadoSecop
            ? { dependenciaSolicitanteId, codigoProceso: codigoEnviado }
            : {
          modalidadSeleccion,
          tipoContrato,
          causalContratacionDirecta: modalidadSeleccion === "CONTRATACION_DIRECTA" ? causal || null : null,
          codigoProceso: codigoEnviado,
          valor: valor.trim() || null,
          dependenciaSolicitanteId,
          numeroContrato: numeroContrato.trim() || null,
          numeroProcesoSecop: numeroProcesoSecop.trim() || null,
          fechaSuscripcion: fechaSuscripcion || null,
          fechaInicio: fechaInicio || null,
          fechaFinEstimada: fechaFinEstimada || null,
              }
        ),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudo guardar.");
      setAbierto(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        title="Editar modalidad, valor, dependencia, número de contrato y fechas"
        className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden />
        Editar datos generales
      </button>

      {abierto && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-900">Datos generales del expediente</h3>
              <button type="button" onClick={() => setAbierto(false)} className="text-stone-400 hover:text-stone-600">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            {enlazadoSecop ? (
              <div className="space-y-3">
                <p className="rounded-md bg-cdmb-50 px-3 py-2 text-xs text-cdmb-900">
                  Este expediente está enlazado con SECOP II, la fuente oficial: modalidad, causal, tipo, valor, números de contrato y de proceso,
                  fechas y contratista se actualizan cada día desde allí y no se editan en GECON.
                </p>
                <label className="block text-xs font-medium text-stone-600">
                  Dependencia solicitante
                  <div className="mt-1">
                    <BuscadorDependencia dependencias={dependencias} value={dependenciaSolicitanteId} onChange={setDependenciaSolicitanteId} />
                  </div>
                </label>
                <label className="block text-xs font-medium text-stone-600">
                  <span className="inline-flex items-center gap-1">Código de proceso <AyudaCampo texto={AYUDA_GECON.codigoProceso} /></span>
                  <input
                    value={codigoProceso}
                    onChange={(e) => setCodigoProceso(e.target.value.toUpperCase())}
                    placeholder={`${prefijo ?? "Elija la causal"}-0000-AAAA`}
                    className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                  />
                </label>
              </div>
            ) : (
            <div className="space-y-3">
                            <label className="block text-xs font-medium text-stone-600">
                Modalidad de selección
                <select
                  value={modalidadSeleccion}
                  onChange={(e) => {
                    setModalidadSeleccion(e.target.value);
                    setCausal("");
                    ajustarTipo(tiposPermitidos(e.target.value, null));
                  }}
                  className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                >
                  {modalidades.map((m) => (
                    <option key={m.valor} value={m.valor}>{m.etiqueta}</option>
                  ))}
                </select>
              </label>
              {modalidadSeleccion === "CONTRATACION_DIRECTA" && (
                <label className="block text-xs font-medium text-stone-600">
                  Causal de contratación directa
                  <select
                    value={causal}
                    onChange={(e) => {
                      setCausal(e.target.value);
                      ajustarTipo(tiposPermitidos(modalidadSeleccion, e.target.value));
                    }}
                    className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                  >
                    <option value="">Seleccione…</option>
                    {CAUSALES_CONTRATACION_DIRECTA.map((c) => (
                      <option key={c.valor} value={c.valor}>{c.codigo} · {c.etiqueta}</option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block text-xs font-medium text-stone-600">
                Tipo de contrato
                <select value={tipoContrato} onChange={(e) => setTipoContrato(e.target.value)} className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm">
                  <option value="">Seleccione…</option>
                  {TIPOS_CONTRATO.filter((t) => permitidos.includes(t.valor)).map((t) => (
                    <option key={t.valor} value={t.valor}>{t.codigo} · {t.etiqueta}</option>
                  ))}
                </select>
                {(tipoContrato === "OBRA") !== (tipoContratoActual === "OBRA") && (
                  <span className="mt-1 block text-[11px] font-normal text-amber-700">
                    Cambia los informes exigidos: {tipoContrato === "OBRA" ? "informe de supervisión para obra pública" : "informe de supervisión"}.
                  </span>
                )}
              </label>
              <label className="block text-xs font-medium text-stone-600">
                Dependencia solicitante
                <div className="mt-1">
                  <BuscadorDependencia dependencias={dependencias} value={dependenciaSolicitanteId} onChange={setDependenciaSolicitanteId} />
                </div>
              </label>

              <label className="block text-xs font-medium text-stone-600">
                Valor del contrato
                <CampoMoneda value={valor} onChange={setValor} className="mt-1" />
                {(() => {
                  const tope = topeDeAnio(topes, Number((fechaSuscripcion || String(new Date().getFullYear())).slice(0, 4)));
                  if (!tope) return null;
                  const error = errorCuantia(modalidadSeleccion, valor ? Number(valor) : null, tope);
                  return (
                    <span className={`mt-1 block text-[11px] font-normal ${error ? "text-amber-700" : "text-stone-400"}`}>
                      {error ?? `Topes ${tope.anio}: menor cuantía ${formatearPesosCO(tope.menorCuantia)} · mínima ${formatearPesosCO(minimaCuantia(tope))}`}
                    </span>
                  );
                })()}
              </label>

              <label className="block text-xs font-medium text-stone-600">
                <span className="inline-flex items-center gap-1">Código de proceso <AyudaCampo texto={AYUDA_GECON.codigoProceso} /></span>
                <input
                  value={codigoProceso}
                  onChange={(e) => setCodigoProceso(e.target.value.toUpperCase())}
                  placeholder={`${prefijo ?? "Elija la causal"}-0000-AAAA`}
                  className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                />
                {prefijo && codigoProceso && !codigoProceso.startsWith(`${prefijo}-`) && (
                  <span className="mt-1 block text-[11px] font-normal text-amber-700">
                    No corresponde a la modalidad elegida: al guardar se asigna un código {prefijo}- nuevo.
                  </span>
                )}
              </label>
              <label className="block text-xs font-medium text-stone-600">
                <span className="inline-flex items-center gap-1">Número de proceso SECOP <AyudaCampo texto={AYUDA_GECON.procesoSecop} /></span>
                <input
                  value={numeroProcesoSecop}
                  onChange={(e) => setNumeroProcesoSecop(e.target.value)}
                  placeholder="Ej. CO1.BDOS.10549540"
                  className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                />
              </label>
              <label className="block text-xs font-medium text-stone-600">
                <span className="inline-flex items-center gap-1">Número de contrato <AyudaCampo texto={AYUDA_GECON.numeroContrato} /></span>
                <input
                  value={numeroContrato}
                  onChange={(e) => setNumeroContrato(e.target.value)}
                  placeholder="Ej. 210-17017-8"
                  className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-xs font-medium text-stone-600">
                  Fecha de suscripción
                  <input
                    type="date"
                    value={fechaSuscripcion}
                    onChange={(e) => setFechaSuscripcion(e.target.value)}
                    className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-stone-600">
                  Fecha de inicio (acta de inicio)
                  <input
                    type="date"
                    value={fechaInicio}
                    onChange={(e) => setFechaInicio(e.target.value)}
                    className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-stone-600">
                  Fin estimado
                  <input
                    type="date"
                    value={fechaFinEstimada}
                    onChange={(e) => setFechaFinEstimada(e.target.value)}
                    className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                  />
                </label>
              </div>
              <p className="text-[11px] text-stone-400">
                Los plazos y vencimientos de los informes se calculan desde la fecha de inicio (acta de inicio).
              </p>
            </div>
            )}

            <button
              type="button"
              onClick={guardar}
              disabled={guardando}
              className="mt-3 w-full rounded-md bg-acento-200 px-3 py-1.5 text-xs font-medium text-acento-950 hover:bg-acento-300 disabled:opacity-50"
            >
              {guardando ? "Guardando…" : "Guardar"}
            </button>
            {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
          </div>
        </div>
      )}
    </>
  );
}
