/** Los sismos dentro del panorama y de la ficha: la misma cuenta de la pantalla «Sismos», para la jurisdicción o un municipio. */
import { partes, type Partes } from "@/lib/red-monitoreo-partes";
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

/** La lectura de los sismos de la jurisdicción o de un municipio. */
export function interpretarSismos(l: SismosLugar, municipio: string | null): Partes {
  if (!l.cuando) return partes("Los registros de sismos inician en 2024 y el periodo elegido es anterior.", "Por lo anterior, no hay información de sismos para esas fechas.", "En consecuencia, se recomienda elegir un periodo desde 2024.");
  if (!l.sismos.length) return partes(`${l.cuando}: sin sismos registrados${municipio ? ` para ${municipio}` : ""}.`, "Por lo anterior, no hay sismos que analizar en el periodo.", "En consecuencia, se recomienda mantener el seguimiento.");
  const donde = municipio ? "en el municipio" : "dentro de la jurisdicción";
  const nivel = l.mayor?.maxima ? nivelDe(l.mayor.maxima.pga) : null;
  const movimiento = nivel ? ` El mayor movimiento del suelo medido fue «${nivel.nombre.toLowerCase()}», con el sismo de magnitud ${l.mayor!.magnitud.toLocaleString("es-CO", { maximumFractionDigits: 1 })} del ${fechaTexto(diaColombia(l.mayor!.fecha))}.` : "";
  const efecto = nivel ? `${nivel.efecto[0].toLowerCase()}${nivel.efecto.slice(1)}` : "";
  return partes(
    `${l.cuando}: ${plural(l.sismos.length, "sismo", "sismos")}, ${l.dentro} con epicentro ${donde}.${movimiento}`,
    !l.conEstacion
      ? "Por lo anterior, se conoce dónde ocurrieron los sismos, pero no cuánto se movió el suelo en el municipio, que no tiene estación."
      : nivel
        ? `Por lo anterior, según la escala del USGS, un movimiento de ese nivel se describe así: ${efecto}`
        : "Por lo anterior, ningún sismo del periodo se distingue con claridad en dos estaciones de la jurisdicción.",
    nivel && nivel.hasta > 2.76 ? "En consecuencia, se recomienda verificar en campo posibles daños en las construcciones cercanas a las estaciones." : "En consecuencia, no se requiere una medida; se recomienda mantener el seguimiento.",
  );
}

export function cifraSismos(envio: EnvioSismos, municipio: string | null, periodo: Rango | null): DatoPanel {
  const l = sismosDelLugar(envio, municipio, periodo);
  const base = { icono: "Sismos", vista: "relieve" as const };
  if (!l.cuando) return { ...base, rotulo: "Sismos", valor: "Sin datos", detalle: `Los registros de sismos inician en ${envio.desde.slice(0, 4)}.` };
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
