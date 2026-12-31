import { avanceCorrientes, textoCambio, textoConteo, type PuntoAvance } from "@/lib/red-monitoreo-avance";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { textoRelacion, type FilaCaudal } from "@/lib/red-monitoreo-caudal";
import { corrientesConExceso } from "@/lib/red-monitoreo-decision";
import { fechaTexto, plural } from "@/lib/red-monitoreo-formato";
import type { FilaMunicipio, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import type { ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { lugarDeZona, motivo, type Zona } from "@/lib/red-monitoreo-zonas";

/** Los temas por fuera de la norma o de lo habitual: cuánto es, dónde es más crítico y qué seguimiento corresponde. */
export type Tema = { vista: ClaveVista; tema: string; cifra: string; situacion: string; critico: string; significado: string; accion: string; nivel: "alto" | "medio" };

/** Lluvia por debajo de esta parte de lo normal. Es el corte de color de la lluvia. */
const SECO = 0.8;

type Datos = { /** El municipio elegido o la jurisdicción. */ lugar: FilaMunicipio; municipios: FilaMunicipio[]; zonas: Zona[]; puntos: PuntoPanorama[]; avance: PuntoAvance[]; base: string | null; caudal: FilaCaudal[]; /** Sin fechas elegidas, el ICA es el del último día medido; con ellas, el del día típico. */ conPeriodo?: boolean };

export function temasDe({ lugar, municipios, zonas, puntos, avance, base, caudal, conPeriodo }: Datos): Tema[] {
  const estacion = puntos.find((p) => p.red === "AIRE" && p.valor === String(lugar.aire?.ica));
  const altas = zonas.filter((z) => z.nivel === "alta");
  const [zona] = altas;
  const corrientes = corrientesConExceso(puntos);
  const [peor] = corrientes;
  const evaluados = puntos.filter((p) => p.carga && p.carga.admite !== null).length;
  const conExceso = corrientes.reduce((n, c) => n + c.pasan, 0);
  const desmejoran = base ? avanceCorrientes(avance, base).filter((c) => c.sentido === "desmejora") : [];
  /** El parámetro que más bajó en la corriente que más desmejoró. */
  const bajo = desmejoran[0]?.parametros.at(-1);
  const parametroBajo = bajo && bajo.cambio < 0 ? bajo : null;
  const comparados = caudal.filter((f) => f.nivel !== "poco");
  const bajos = caudal.filter((f) => f.nivel === "bajo");
  const parteLluvia = lugar.lluvia && lugar.lluvia.mm / lugar.lluvia.normal;
  const quemado = municipios.filter((f) => f.incendios).sort((a, b) => b.incendios! - a.incendios!)[0];
  const falta = (f: FilaMunicipio) => `${Math.round((1 - f.lluvia!.mm / f.lluvia!.normal) * 100)} %`;
  const propio = Boolean(lugar.municipio);
  return [
    ...(lugar.aire && lugar.aire.ica > 100 ? [{ vista: "relieve" as const, tema: "Calidad del aire", cifra: `ICA ${lugar.aire.ica}`, situacion: `Categoría ${lugar.aire.categoria.nombre.toLowerCase()}`, critico: estacion ? `${estacion.nombre}${conPeriodo ? ", valor central del periodo" : `. Medición del ${fechaTexto(estacion.fecha)}`}` : "La estación con el ICA más alto", significado: "Por lo anterior, el aire de esa estación está por encima del nivel aceptable.", accion: "En consecuencia, se recomienda verificar el dato y evaluar la declaratoria de un nivel.", nivel: "alto" as const }] : []),
    ...(zona ? [{ vista: "zonas" as const, tema: "Zonas por visitar", cifra: String(altas.length), situacion: `${altas.length === 1 ? "zona" : "zonas"} de prioridad alta, de ${zonas.length}`, critico: `Zona ${zona.n}, ${lugarDeZona(zona).corriente} (${lugarDeZona(zona).municipio})${peor ? "" : `. ${motivo(zona.puntos[0])}`}`, significado: altas.length === 1 ? "Por lo anterior, esa zona es la primera que requiere visita." : "Por lo anterior, esas zonas son las primeras que requieren visita.", accion: "En consecuencia, se recomienda programar la visita de control y seguimiento.", nivel: "alto" as const }] : []),
    ...(peor ? [{ vista: "carga" as const, tema: "Carga contaminante", cifra: `${conExceso} de ${evaluados}`, situacion: `${evaluados === 1 ? "punto supera" : "puntos superan"} su carga máxima`, critico: `${peor.corriente}, punto ${peor.peor.codigo}. Exceso de ${kilos(peor.peor.carga.kg - peor.peor.carga.admite!)} kg/día de DBO5. Muestra del ${fechaTexto(peor.peor.carga.fecha)}`, significado: "Por lo anterior, en esos puntos la corriente transporta más materia orgánica de la que admite su objetivo.", accion: "En consecuencia, se recomienda revisar los vertimientos con resolución aguas arriba del punto.", nivel: "alto" as const }] : []),
    ...(desmejoran.length ? [{ vista: "avance" as const, tema: "Avance entre años", cifra: String(desmejoran.length), situacion: `${desmejoran.length === 1 ? "corriente desmejoró" : "corrientes desmejoraron"} frente a ${base}`, critico: `${desmejoran[0].corriente}. Cumplimiento: de ${textoCambio(desmejoran[0])} (${textoConteo(desmejoran[0])} resultados)${parametroBajo ? `. Parámetro con mayor reducción: ${parametroBajo.nombre}, de ${textoCambio(parametroBajo)}` : ""}`, significado: "Por lo anterior, la calidad del agua desmejoró en esas corrientes.", accion: parametroBajo ? "En consecuencia, se recomienda identificar los puntos donde disminuyó el cumplimiento de ese parámetro y verificar su causa en campo." : "En consecuencia, se recomienda establecer qué parámetro desmejoró y verificar su causa en campo.", nivel: "medio" as const }] : []),
    ...(bajos.length ? [{ vista: "caudal" as const, tema: "Caudal", cifra: `${bajos.length} de ${comparados.length}`, situacion: `${comparados.length === 1 ? "punto" : "puntos"} con caudal inferior a la mitad del habitual`, critico: `${bajos[0].punto.corriente}, punto ${bajos[0].punto.codigo}. ${textoRelacion(bajos[0].relacion!)} del valor central de sus ${bajos[0].punto.anteriores} aforos anteriores${bajos[0].concesiones ? `, con ${plural(bajos[0].concesiones, "concesión de aguas cerca", "concesiones de aguas cerca")}` : ""}. Aforo del ${fechaTexto(bajos[0].punto.fecha)}`, significado: "Por lo anterior, en esos puntos hay menos agua de la habitual.", accion: "En consecuencia, se recomienda medir de nuevo el caudal y, si se confirma, verificar las captaciones cercanas.", nivel: "medio" as const }] : []),
    ...(parteLluvia !== null && parteLluvia < SECO ? [{ vista: "lluvia" as const, tema: "Lluvia", cifra: `${falta(lugar)}`, situacion: "por debajo de lo normal de la época", critico: propio ? "El déficit se registra en todo el municipio" : "El déficit se registra en toda la jurisdicción. La diferencia entre municipios es menor que el margen de error del satélite", significado: "Por lo anterior, hay un déficit que puede reducir el caudal de las corrientes.", accion: "En consecuencia, se recomienda reforzar el seguimiento del caudal y la prevención de incendios.", nivel: "medio" as const }] : []),
    ...(!propio && lugar.incendios ? [{ vista: "incendios" as const, tema: "Puntos de calor", cifra: `${Math.round((quemado.incendios! / lugar.incendios) * 100)} %`, situacion: "de las detecciones están en un solo municipio", critico: `${quemado.municipio}, con ${quemado.incendios!.toLocaleString("es-CO")} puntos de calor`, significado: "Por lo anterior, los posibles incendios se concentran en ese municipio.", accion: "En consecuencia, se recomienda verificar en campo si hubo incendio.", nivel: "medio" as const }] : []),
  ];
}
