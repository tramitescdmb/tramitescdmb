import { cambioLluvia, kilos, textoMeses } from "@/lib/red-monitoreo-cargas-texto";
import type { DatoPanel } from "@/components/red-monitoreo/PanoramaVista";
import { resumirCargas, type FilaMunicipio, type Panorama } from "@/lib/red-monitoreo-panorama";
import { CATEGORIAS_AGUA, categoriaAgua, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, intervalo, plural, textoSinCalor } from "@/lib/red-monitoreo-formato";
import { claseAgua, claseCarga, VISTAS_RELIEVE, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";

const entero = (n: number) => Math.round(n).toLocaleString("es-CO");
const parte = (a: number, b: number) => Math.floor((a / b) * 100);

/** Toda la jurisdicción como una fila más: suma lo que se cuenta y toma lo más alto del aire. */
export function totalJurisdiccion(p: Panorama): FilaMunicipio {
  const suma = (de: (f: FilaMunicipio) => number) => p.municipios.reduce((t, f) => t + de(f), 0);
  const conAire = p.municipios.flatMap((f) => (f.aire ? [f.aire] : []));
  const mayor = conAire.length ? conAire.reduce((a, b) => (b.ica > a.ica ? b : a)) : null;
  const conAgua = p.municipios.flatMap((f) => (f.agua ? [f.agua] : []));
  return {
    municipio: "",
    hectareas: suma((f) => f.hectareas),
    paramo: suma((f) => f.paramo),
    protegida: suma((f) => f.protegida),
    conservacion: suma((f) => f.conservacion),
    baja: Math.min(...p.municipios.map((f) => f.baja)),
    alta: Math.max(...p.municipios.map((f) => f.alta)),
    aire: mayor && { ...mayor, peor: conAire.flatMap((a) => (a.peor ? [a.peor] : [])).reduce<NonNullable<FilaMunicipio["aire"]>["peor"]>((m, x) => (x.ica > (m?.ica ?? mayor.ica) ? x : m), null), estaciones: conAire.reduce((t, a) => t + a.estaciones, 0), sobre: conAire.reduce((t, a) => t + a.sobre, 0) },
    agua: p.medianaAgua !== null ? { mediana: p.medianaAgua, categoria: CATEGORIAS_AGUA[categoriaAgua(p.medianaAgua)], puntos: conAgua.reduce((t, a) => t + a.puntos, 0), cumplen: conAgua.reduce((t, a) => t + a.cumplen, 0), evaluados: conAgua.reduce((t, a) => t + a.evaluados, 0) } : null,
    carga: resumirCargas(p.puntos.filter((x) => x.municipio)),
    lluvia: p.lluviaTotal,
    incendios: p.rangoIncendios && p.focos.length,
  };
}

/** De qué fechas son las cifras de cada vista. Salen de los datos cargados: cambian solas con cada carga. */
export function fechasVista(p: Panorama): Record<ClaveVista, string> {
  const de = (r: { desde: string; hasta: string } | null) => (r ? intervalo(r.desde, r.hasta) : "sin datos");
  const agua = de(p.rangoAgua);
  const lluvia = p.rangoLluvia ? textoMeses(p.rangoLluvia) : "sin datos";
  const temas: [string, string][] = [["aire", de(p.rangoAire)], ["agua y carga", agua], ["lluvia", lluvia], ["puntos de calor", de(p.rangoIncendios)]];
  return {
    relieve: `Datos usados: ${temas.map(([t, f]) => `${t}, ${f}`).join("; ")}`,
    zonas: agua,
    agua,
    carga: agua,
    // Compara dos periodos: los nombra la pantalla.
    avance: "",
    caudal: p.periodo ? agua : "último aforo de cada punto",
    lluvia,
    incendios: de(p.rangoIncendios),
    territorio: "",
  };
}

/** Las seis cifras del panel, iguales para la jurisdicción y para cada municipio. */
export function cifrasPanel(p: Panorama, f: FilaMunicipio): DatoPanel[] {
  const total = f.municipio === "";
  const delLugar = p.puntos.filter((x) => x.red === "AIRE" && (total ? x.municipio : x.municipio === f.municipio));
  const mayorAire = f.aire && delLugar.find((x) => x.valor === String(f.aire!.ica));
  const entre = (r: { desde: string; hasta: string } | null) => (!r ? "" : r.desde === r.hasta ? ` el ${fechaTexto(r.desde)}` : ` entre el ${fechaTexto(r.desde)} y el ${fechaTexto(r.hasta)}`);
  const color = (c: { fondo: string } | null | undefined) => (c ? { fondo: c.fondo, texto: "#000000" } : undefined);
  return [
    f.aire
      ? { icono: "Calidad del aire", vista: "relieve", rotulo: "Calidad del aire, PM2.5", valor: `${f.aire.ica} · ${f.aire.categoria.nombre}`, color: f.aire.categoria, detalle: `ICA más alto de ${plural(f.aire.estaciones, "estación", "estaciones")}, ${p.periodo || !mayorAire ? "valor central (mediana) del periodo" : `medido el ${fechaTexto(mayorAire.fecha)}`}. ${f.aire.sobre ? plural(f.aire.sobre, "día", "días") : "Ningún día"} sobre el límite${entre(p.rangoAire)}.${f.aire.peor ? ` Con todos los contaminantes, el ICA más alto es ${f.aire.peor.ica} (${f.aire.peor.categoria}), por ${f.aire.peor.contaminante}.` : ""}` }
      : { icono: "Calidad del aire", vista: "relieve", rotulo: "Calidad del aire, PM2.5", valor: "Sin estación", detalle: `El SVCA no tiene estación con datos ${p.rangoAire ? entre(p.rangoAire).trim() : ""} en ${total ? "la jurisdicción" : "el municipio"}.` },
    f.agua?.evaluados
      ? { icono: "Corrientes hídricas", vista: "agua", rotulo: "Objetivos de calidad del agua", valor: `${parte(f.agua.cumplen, f.agua.evaluados)} %`, color: color(claseAgua(f.agua.cumplen / f.agua.evaluados)), detalle: `${entero(f.agua.cumplen)} de ${entero(f.agua.evaluados)} resultados cumplen, en ${plural(p.prioridades.filter((x) => (total ? x.municipio : x.municipio === f.municipio)).length, "punto", "puntos")} con objetivo fijado. ICA7 central de los puntos: ${textoIca7(f.agua.mediana)}, ${f.agua.categoria.nombre.toLowerCase()}.` }
      : f.agua
        ? { icono: "Corrientes hídricas", vista: "agua", rotulo: "Calidad del agua, ICA7", valor: `${textoIca7(f.agua.mediana)} · ${f.agua.categoria.nombre}`, color: f.agua.categoria, detalle: `Valor central de ${plural(f.agua.puntos, "punto", "puntos")}. Las corrientes no tienen objetivo de calidad registrado.` }
        : { icono: "Corrientes hídricas", vista: "agua", rotulo: "Calidad del agua", valor: "Sin muestras", detalle: `Ningún punto con ICA7${entre(p.rangoAgua)}.` },
    f.carga
      ? {
          icono: "Carga contaminante",
          vista: "carga",
          rotulo: "Carga contaminante, DBO5",
          valor: `${f.carga.mayor.menorQue ? "< " : ""}${kilos(f.carga.mayor.kg)} kg/día`,
          color: f.carga.evaluados ? color(claseCarga(f.carga.pasan / f.carga.evaluados)) : undefined,
          // En Resumen, cuántos superan su máximo lo dice «Situación por tema».
          breve: `Mayor carga: ${f.carga.mayor.codigo} (${f.carga.mayor.corriente}), ${fechaTexto(f.carga.mayor.fecha)}.`,
          detalle: `Mayor carga: ${f.carga.mayor.codigo} (${f.carga.mayor.corriente}), ${fechaTexto(f.carga.mayor.fecha)}. ${f.carga.evaluados ? `${f.carga.pasan} de ${plural(f.carga.evaluados, "punto supera", "puntos superan")} su carga máxima.` : "Los puntos no tienen objetivo de calidad para DBO5."}`,
        }
      : { icono: "Carga contaminante", vista: "carga", rotulo: "Carga contaminante, DBO5", valor: "Sin caudal", detalle: "Sin muestras con caudal y DBO5 en el periodo." },
    f.lluvia
      ? { icono: "Lluvia", vista: "lluvia", rotulo: `Lluvia, ${textoMeses(p.rangoLluvia!)}`, valor: `${entero(f.lluvia.mm)} mm`, color: color(VISTAS_RELIEVE.lluvia.de!(f, p)), breve: `Normal para esas fechas: ${entero(f.lluvia.normal)} mm. Estimación por satélite, NASA IMERG.`, detalle: `${cambioLluvia(f.lluvia)[0].toUpperCase()}${cambioLluvia(f.lluvia).slice(1)} (${entero(f.lluvia.normal)} mm). Estimación por satélite, NASA IMERG.` }
      : { icono: "Lluvia", vista: "lluvia", rotulo: "Lluvia", valor: p.lluviaPedida ? "Sin respuesta" : "Sin mes completo", detalle: p.lluviaPedida ? "La consulta a la NASA no obtuvo respuesta." : "El satélite entrega meses completos, desde 2001. El periodo no incluye ninguno." },
    f.incendios !== null && p.rangoIncendios
      ? { icono: "Incendios y calidad del aire", vista: "incendios", rotulo: "Puntos de calor", valor: entero(f.incendios), color: total ? { fondo: "#f6b26b", texto: "#000000" } : color(VISTAS_RELIEVE.incendios.de!(f, p)), detalle: `Detectados por satélite del ${fechaTexto(p.rangoIncendios.desde)} al ${fechaTexto(p.rangoIncendios.hasta)}, NASA FIRMS.` }
      : { icono: "Incendios y calidad del aire", vista: "incendios", rotulo: "Puntos de calor", valor: "Sin datos", detalle: textoSinCalor(p.periodo?.desde, p.calor) },
    { icono: "Panorama", vista: "territorio", rotulo: "Páramo y áreas protegidas", valor: `${entero(f.conservacion)} ha`, color: color(VISTAS_RELIEVE.territorio.de!(f, p)), detalle: `${((f.conservacion / f.hectareas) * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })} % ${total ? "de la jurisdicción" : "del municipio"}. Páramo: ${entero(f.paramo)} ha. Áreas protegidas: ${entero(f.protegida)} ha.${f.paramo + f.protegida > f.conservacion ? " La superficie común se contabiliza una sola vez." : ""}` },
  ];
}

export const subtitulo = (f: FilaMunicipio) => `${f.municipio ? "" : "13 municipios, "}${entero(f.hectareas)} hectáreas, de ${entero(f.baja)} a ${entero(f.alta)} m de altura`;
