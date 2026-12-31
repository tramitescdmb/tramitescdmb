/** Los sismos dentro del panorama y de la ficha: la misma cuenta de la pantalla «Sismos», para la jurisdicción o un municipio. */
import type { DatoPanel } from "@/components/red-monitoreo/PanoramaVista";
import type { Rango } from "@/lib/red-monitoreo";
import { fechaTexto, plural } from "@/lib/red-monitoreo-formato";
import { diaColombia, estacionesDe, nivelDe, rangoSismos, sismosDe, type EnvioSismos, type SismoVista } from "@/lib/red-monitoreo-sismos";

export type SismosLugar = {
  /** «Últimos 12 meses» o las fechas elegidas; null si el periodo termina antes de que empiecen los registros. */
  cuando: string | null;
  rango: { desde: string; hasta: string };
  conEstacion: boolean;
  sismos: SismoVista[];
  dentro: number;
  mayor: SismoVista | null;
};

export function sismosDelLugar(envio: EnvioSismos, municipio: string | null, periodo: Rango | null): SismosLugar {
  const estaciones = estacionesDe(envio);
  const rango = rangoSismos(periodo ?? {}, envio);
  const antes = periodo !== null && periodo.hasta < envio.desde;
  const sismos = antes ? [] : sismosDe(envio, estaciones, { municipio, inicio: rango.inicio, fin: rango.fin });
  return {
    cuando: antes ? null : periodo ? `Del ${fechaTexto(rango.desde)} al ${fechaTexto(rango.hasta)}` : "Últimos 12 meses",
    rango: { desde: rango.desde, hasta: rango.hasta },
    conEstacion: !municipio || estaciones.some((e) => e.municipio === municipio),
    sismos,
    dentro: sismos.filter((s) => s.epicentro).length,
    mayor: sismos.reduce<SismoVista | null>((m, s) => (s.maxima && (!m?.maxima || s.maxima.pga > m.maxima.pga) ? s : m), null),
  };
}

export function cifraSismos(envio: EnvioSismos, municipio: string | null, periodo: Rango | null): DatoPanel {
  const l = sismosDelLugar(envio, municipio, periodo);
  const base = { icono: "Sismos", vista: "relieve" as const };
  if (!l.cuando) return { ...base, rotulo: "Sismos", valor: "Sin datos", detalle: `Los registros de sismos empiezan en ${envio.desde.slice(0, 4)}.` };
  const valor = l.sismos.length ? plural(l.sismos.length, "sismo", "sismos") : "Ninguno";
  if (!l.conEstacion) return { ...base, rotulo: "Sismos con epicentro en el municipio", valor, detalle: `${l.cuando}. Sin estación sísmica en el municipio: no se dispone de medición del movimiento del suelo. Fuente: USGS.` };
  const nivel = l.mayor?.maxima ? nivelDe(l.mayor.maxima.pga) : null;
  const epicentro = `Con epicentro ${municipio ? "en el municipio" : "dentro de la jurisdicción"}: ${l.dentro}.`;
  const movimiento = nivel ? ` Mayor movimiento del suelo: ${nivel.nombre.toLowerCase()}, con el sismo de magnitud ${l.mayor!.magnitud.toLocaleString("es-CO", { maximumFractionDigits: 1 })} del ${fechaTexto(diaColombia(l.mayor!.fecha))}.` : "";
  return {
    ...base,
    rotulo: "Sismos registrados",
    valor,
    color: nivel ? { fondo: nivel.color, texto: nivel.tinta } : undefined,
    breve: `${l.cuando}. ${epicentro}${nivel ? ` Mayor movimiento: ${nivel.nombre.toLowerCase()}.` : ""}`,
    detalle: `${l.cuando}. ${epicentro}${movimiento} Fuente: USGS y estaciones de la jurisdicción.`,
  };
}
