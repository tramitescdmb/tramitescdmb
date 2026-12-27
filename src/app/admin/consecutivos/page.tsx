import Link from "next/link";
import { redirect } from "next/navigation";
import { Hash, ListOrdered, Tag } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { CabeceraTablero } from "@/components/tablero";
import {
  ANIO_MAX_CONSECUTIVO,
  ANIO_MIN_CONSECUTIVO,
  anioConsecutivoValido,
  aniosConsecutivos,
  ETIQUETA_MODULO_CONSECUTIVO,
  listarConsecutivos,
  listarSiglasOficina,
  listarSiglasTramite,
  type ModuloConsecutivo,
} from "@/lib/consecutivos";
import { formatearNumeroMemorando, trdSugeridaMemorando } from "@/lib/memorandos-formato";
import { listarSeriesVigentes } from "@/lib/trd";
import { formatearNumeroSigla } from "@/lib/siglas-tramite";
import { partesColombia } from "@/lib/planeador";

const MODULOS: ModuloConsecutivo[] = ["TRAMITES", "PLANEADOR", "GECON", "SGDEA", "MEMORANDOS"];

type Vista = "numeracion" | "siglas";

const BOTON = "rounded-md border border-stone-200 bg-white px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50";

export default async function ConsecutivosPage({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string; vista?: string; ok?: string; error?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.rol !== "ADMIN") return <AccesoRestringido titulo="Consecutivos" quien="administrador del sistema" volverHref="/" volverLabel="Ir al inicio" />;

  const sp = await searchParams;
  const vista: Vista = sp.vista === "siglas" ? "siglas" : "numeracion";
  const actual = Number(partesColombia(new Date()).fecha.slice(0, 4));
  const pedido = Number(sp.anio);
  const anios = await aniosConsecutivos(actual, sp.anio ? pedido : null);
  const anio = sp.anio && anioConsecutivoValido(pedido) ? pedido : actual;

  const pestana = (v: Vista, etiqueta: string, Icono: typeof Hash) => (
    <Link
      href={`/admin/consecutivos?vista=${v}&anio=${anio}`}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ${
        v === vista ? "bg-cdmb-200 text-cdmb-950" : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
      }`}
    >
      <Icono className="h-3.5 w-3.5" aria-hidden /> {etiqueta}
    </Link>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <CabeceraTablero
        icon={Hash}
        titulo="Consecutivos"
        descripcion="Cómo se numeran los expedientes de trámite, los conceptos técnicos, los contratos, los radicados del SGDEA y los memorandos de cada oficina."
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-soft">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
            <Tag className="h-4 w-4 text-cdmb-600" aria-hidden /> Sigla
          </h2>
          <p className="mt-1 text-xs text-stone-600">
            Las letras que identifican la serie: <span className="font-mono">CA</span> en <span className="font-mono">CA-0082-{actual}</span> o{" "}
            <span className="font-mono">ADEI</span> en <span className="font-mono">ADEI – 054 /{actual}</span>. Es la misma para todos los años.
            Cambiarla solo afecta a los números nuevos y <strong>no</strong> reinicia la cuenta.
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-soft">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
            <ListOrdered className="h-4 w-4 text-cdmb-600" aria-hidden /> Consecutivo
          </h2>
          <p className="mt-1 text-xs text-stone-600">
            El número que sigue dentro de cada serie. Va por año: empieza en 1 cada vigencia, salvo los expedientes de trámite, que siguen
            después del último número que asignó SINCA. Solo se puede subir, nunca bajar de un número ya usado.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {pestana("numeracion", "Numeración por año", ListOrdered)}
        {pestana("siglas", "Siglas", Tag)}
      </div>

      {sp.ok && <div className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      {vista === "siglas" ? <VistaSiglas actual={actual} /> : <VistaNumeracion anio={anio} anios={anios} />}
    </div>
  );
}

async function VistaNumeracion({ anio, anios }: { anio: number; anios: number[] }) {
  const series = await listarConsecutivos(anio);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-soft">
        <form action="/admin/consecutivos" method="get" className="flex items-end gap-2">
          <input type="hidden" name="vista" value="numeracion" />
          <label className="text-xs font-medium text-stone-600">
            Vigencia
            <select name="anio" defaultValue={anio} className="mt-1 block rounded-md border border-stone-200 px-2 py-1.5 text-sm">
              {anios.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded-md bg-cdmb-200 px-3 py-1.5 text-xs font-medium text-cdmb-950 hover:bg-cdmb-300">
            Ver
          </button>
        </form>
        <form action="/admin/consecutivos" method="get" className="flex items-end gap-2">
          <input type="hidden" name="vista" value="numeracion" />
          <label className="text-xs font-medium text-stone-600">
            Agregar vigencia
            <input
              type="number"
              name="anio"
              required
              min={ANIO_MIN_CONSECUTIVO}
              max={ANIO_MAX_CONSECUTIVO}
              placeholder={String(Math.max(...anios) + 1)}
              aria-describedby="ayuda-agregar-vigencia"
              className="mt-1 block w-24 rounded-md border border-stone-200 px-2 py-1.5 text-sm tabular-nums"
            />
          </label>
          <button type="submit" className={BOTON}>
            Agregar
          </button>
          <p id="ayuda-agregar-vigencia" className="max-w-[16rem] text-[11px] text-stone-500">
            Abre la vigencia para fijar sus números. Queda en la lista al guardar el primer consecutivo de ese año.
          </p>
        </form>
        <form action="/api/consecutivos" method="post" className="max-w-sm text-right">
          <input type="hidden" name="accion" value="reiniciar_libres" />
          <input type="hidden" name="anio" value={anio} />
          <button type="submit" className={BOTON}>
            Empezar en 1 las series sin registros de {anio}
          </button>
          <p className="mt-1 text-[11px] text-stone-500">Útil después de borrar datos de prueba: no toca las series que ya tienen registros en {anio}.</p>
        </form>
      </div>

      {MODULOS.map((m) => {
        const filas = series.filter((s) => s.modulo === m);
        if (filas.length === 0) return null;
        const registros = filas.reduce((n, f) => n + f.registros, 0);
        return (
          <details key={m} open={m !== "TRAMITES" || registros > 0} className="group rounded-2xl border border-stone-200 bg-white shadow-soft">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-stone-900">
              {ETIQUETA_MODULO_CONSECUTIVO[m]}
              <span className="text-xs font-normal text-stone-500">
                {filas.length} serie{filas.length === 1 ? "" : "s"} · {registros} registro{registros === 1 ? "" : "s"} en {anio}
              </span>
            </summary>
            <div className="overflow-x-auto border-t border-stone-100">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-left text-[11px] uppercase tracking-wide text-stone-500">
                    <th className="px-4 py-2 font-medium">Serie</th>
                    <th className="px-2 py-2 font-medium">Así sale el siguiente</th>
                    <th className="px-2 py-2 text-right font-medium">Registros en {anio}</th>
                    <th className="px-2 py-2 text-right font-medium">Último usado</th>
                    <th className="px-4 py-2 font-medium">Siguiente número</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((s) => (
                    <tr key={s.serie} className="border-b border-stone-100 last:border-0">
                      <td className="px-4 py-1.5">
                        {s.nombre}
                        {!s.configurada && <span className="ml-1.5 rounded-sm bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-800">sin configurar</span>}
                      </td>
                      <td className="px-2 py-1.5 font-mono text-xs text-stone-600">{s.ejemplo}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{s.registros}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{s.ultimoUsado || "—"}</td>
                      <td className="px-4 py-1.5">
                        <form action="/api/consecutivos" method="post" className="flex items-center gap-1.5">
                          <input type="hidden" name="serie" value={s.serie} />
                          <input type="hidden" name="anio" value={anio} />
                          <input type="hidden" name="nombre" value={s.nombre} />
                          <input
                            type="number"
                            name="siguiente"
                            min={s.ultimoUsado + 1}
                            max={999999}
                            defaultValue={s.siguiente}
                            aria-label={`Siguiente número de ${s.nombre} en ${anio}`}
                            className="w-24 rounded-md border border-stone-200 px-2 py-1 text-right text-xs tabular-nums"
                          />
                          <button type="submit" className={BOTON}>
                            Guardar
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        );
      })}
    </div>
  );
}

async function VistaSiglas({ actual }: { actual: number }) {
  const [tramites, oficinas, seriesTrd] = await Promise.all([listarSiglasTramite(), listarSiglasOficina(), listarSeriesVigentes()]);
  // TRD que el formulario de memorandos preselecciona para cada oficina (quien escribe la puede cambiar).
  const trdMemorando = new Map(
    oficinas.map((o) => {
      const sug = trdSugeridaMemorando(seriesTrd, o.id);
      const serie = sug ? seriesTrd.find((x) => x.id === sug.serieId) : null;
      const sub = serie?.subseries.find((x) => x.id === sug?.subserieId);
      return [o.id, serie && sub ? { texto: `${serie.codigo}.${sub.codigo} ${sub.nombre}` } : null] as const;
    })
  );
  const sinTrd = oficinas.filter((o) => !trdMemorando.get(o.id)).length;
  const repetidas = oficinas.filter((o) => o.repetida).length;

  return (
    <div className="space-y-4">
      <section id="siglas-tramites" className="rounded-2xl border border-stone-200 bg-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h2 className="text-sm font-semibold text-stone-900">Expedientes de trámite — sigla por trámite</h2>
          <span className="text-xs text-stone-500">
            {tramites.filter((s) => s.sigla).length} de {tramites.length} trámites con sigla
          </span>
        </div>
        <p className="border-t border-stone-100 px-4 py-2 text-xs text-stone-600">
          Los expedientes nuevos se numeran con la sigla del trámite, igual que en SINCA (por ejemplo {formatearNumeroSigla("CA", actual, 82)}). Los
          trámites con la misma sigla comparten el consecutivo. Deje el campo vacío para volver a la sigla por defecto. De 2 a 4 letras.
        </p>
        <div className="overflow-x-auto border-t border-stone-100">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-[11px] uppercase tracking-wide text-stone-500">
                <th className="px-4 py-2 font-medium">Procedimiento</th>
                <th className="px-2 py-2 font-medium">Trámite</th>
                <th className="px-4 py-2 font-medium">Sigla</th>
              </tr>
            </thead>
            <tbody>
              {tramites.map((t) => (
                <tr key={t.codigo} className="border-b border-stone-100 last:border-0">
                  <td className="whitespace-nowrap px-4 py-1.5 font-mono text-xs text-stone-600">{t.codigo}</td>
                  <td className="px-2 py-1.5">
                    {t.nombre}
                    {!t.sigla && <span className="ml-1.5 rounded-sm bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-800">sin sigla</span>}
                  </td>
                  <td className="px-4 py-1.5">
                    <form action="/api/consecutivos" method="post" className="flex items-center gap-1.5">
                      <input type="hidden" name="accion" value="sigla" />
                      <input type="hidden" name="codigo" value={t.codigo} />
                      <input type="hidden" name="anio" value={actual} />
                      <input type="hidden" name="nombre" value={t.nombre} />
                      <input
                        type="text"
                        name="sigla"
                        maxLength={4}
                        pattern="[A-Za-z]{2,4}"
                        defaultValue={t.siglaGuardada ?? ""}
                        placeholder={t.siglaPorDefecto ?? "—"}
                        aria-label={`Sigla de ${t.nombre}`}
                        className="w-16 rounded-md border border-stone-200 px-2 py-1 text-center font-mono text-xs uppercase"
                      />
                      <button type="submit" className={BOTON}>
                        Guardar
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="siglas-oficinas" className="rounded-2xl border border-stone-200 bg-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h2 className="text-sm font-semibold text-stone-900">Memorandos — sigla por oficina</h2>
          <span className="text-xs text-stone-500">
            {oficinas.filter((o) => o.siglaGuardada).length} de {oficinas.length} oficinas con sigla propia
            {repetidas > 0 && ` · ${repetidas} con sigla repetida`}
            {sinTrd > 0 && ` · ${sinTrd} sin subserie de memorandos`}
          </span>
        </div>
        <p className="border-t border-stone-100 px-4 py-2 text-xs text-stone-600">
          Cada oficina numera sus memorandos con su sigla (por ejemplo {formatearNumeroMemorando("ADEI", 54, actual)}). Si no tiene sigla propia, se
          toma la última parte en mayúsculas de su nombre. Cambiarla no reinicia el consecutivo de la oficina ni cambia los memorandos ya
          numerados. De 2 a 12 caracteres: letras, números o guion. Deje el campo vacío para volver a la sigla del nombre. La columna «TRD preseleccionada» es la subserie que el formulario propone para los memorandos de la oficina: la de
          memorandos o comunicaciones internas de su TRD. Si no la tiene, no se preselecciona nada y la elige quien escribe.
        </p>
        <div className="overflow-x-auto border-t border-stone-100">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-[11px] uppercase tracking-wide text-stone-500">
                <th className="px-4 py-2 font-medium">Código</th>
                <th className="px-2 py-2 font-medium">Oficina</th>
                <th className="px-2 py-2 font-medium">Así sale</th>
                <th className="px-2 py-2 font-medium">TRD preseleccionada</th>
                <th className="px-4 py-2 font-medium">Sigla</th>
              </tr>
            </thead>
            <tbody>
              {oficinas.map((o) => (
                <tr key={o.id} className="border-b border-stone-100 last:border-0">
                  <td className="whitespace-nowrap px-4 py-1.5 font-mono text-xs text-stone-600">{o.codigo}</td>
                  <td className="px-2 py-1.5">
                    {o.nombre}
                    {o.repetida && (
                      <span className="ml-1.5 rounded-sm bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-800" title="Otra oficina numera con la misma sigla">
                        sigla repetida
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5 font-mono text-xs text-stone-600">{formatearNumeroMemorando(o.sigla, 1, actual)}</td>
                  <td className="px-2 py-1.5 text-xs text-stone-700">
                    {(() => {
                      const t = trdMemorando.get(o.id);
                      if (!t) return <span className="rounded-sm bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">sin preselección</span>;
                      return t.texto;
                    })()}
                  </td>
                  <td className="px-4 py-1.5">
                    <form action="/api/consecutivos" method="post" className="flex items-center gap-1.5">
                      <input type="hidden" name="accion" value="sigla_oficina" />
                      <input type="hidden" name="dependenciaId" value={o.id} />
                      <input type="hidden" name="anio" value={actual} />
                      <input
                        type="text"
                        name="sigla"
                        maxLength={12}
                        pattern="[A-Za-zÑñ][A-Za-zÑñ0-9\-]{1,11}"
                        defaultValue={o.siglaGuardada ?? ""}
                        placeholder={o.siglaPorDefecto}
                        aria-label={`Sigla de memorandos de ${o.nombre}`}
                        className="w-28 rounded-md border border-stone-200 px-2 py-1 text-center font-mono text-xs uppercase"
                      />
                      <button type="submit" className={BOTON}>
                        Guardar
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="px-1 text-xs text-stone-500">
        Los radicados del SGDEA (CDMB-R, CDMB-E, CDMB-I), los expedientes del archivo (CDMB-X), los expedientes contractuales (CDMB-CTO) y los
        conceptos técnicos tienen un formato fijo y no usan sigla editable.
      </p>
    </div>
  );
}
