import { cambioLluvia, kilos, textoMeses } from "@/lib/red-monitoreo-cargas-texto";
import type { DatoPanel } from "@/components/red-monitoreo/PanoramaVista";
import { resumirCargas, type FilaMunicipio, type Panorama } from "@/lib/red-monitoreo-panorama";
import { CATEGORIAS_AGUA, categoriaAgua, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, plural } from "@/lib/red-monitoreo-formato";
import { claseAgua, claseCarga, VISTAS_RELIEVE } from "@/lib/red-monitoreo-panorama-vistas";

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
    baja: Math.min(...p.municipios.map((f) => f.baja)),
    alta: Math.max(...p.municipios.map((f) => f.alta)),
    aire: mayor && { ...mayor, estaciones: conAire.reduce((t, a) => t + a.estaciones, 0), sobre: conAire.reduce((t, a) => t + a.sobre, 0) },
    agua: p.medianaAgua !== null ? { mediana: p.medianaAgua, categoria: CATEGORIAS_AGUA[categoriaAgua(p.medianaAgua)], puntos: conAgua.reduce((t, a) => t + a.puntos, 0), cumplen: conAgua.reduce((t, a) => t + a.cumplen, 0), evaluados: conAgua.reduce((t, a) => t + a.evaluados, 0) } : null,
    carga: resumirCargas(p.puntos.filter((x) => x.municipio)),
    lluvia: p.lluviaTotal,
    incendios: p.rangoIncendios && p.focos.length,
  };
}

/** Las seis cifras del panel, iguales para la jurisdicción y para cada municipio. */
export function cifrasPanel(p: Panorama, f: FilaMunicipio): DatoPanel[] {
  const total = f.municipio === "";
  const color = (c: { fondo: string } | null | undefined) => (c ? { fondo: c.fondo, texto: "#000000" } : undefined);
  return [
    f.aire
      ? { icono: "Calidad del aire", vista: "relieve", rotulo: "Calidad del aire, PM2.5", valor: `${f.aire.ica} · ${f.aire.categoria.nombre}`, color: f.aire.categoria, detalle: `ICA más alto de ${plural(f.aire.estaciones, "estación", "estaciones")}, ${p.periodo ? "en su día típico (mediana)" : "último día válido"}. ${f.aire.sobre ? plural(f.aire.sobre, "día", "días") : "Ningún día"} sobre el límite en ${p.periodo ? "el periodo" : "el último año con datos"}.` }
      : { icono: "Calidad del aire", vista: "relieve", rotulo: "Calidad del aire, PM2.5", valor: "Sin estación", detalle: `El SVCA no tiene estación con datos ${p.periodo ? "de esas fechas" : "recientes"} en ${total ? "la jurisdicción" : "el municipio"}.` },
    f.agua?.evaluados
      ? { icono: "Corrientes hídricas", vista: "agua", rotulo: "Objetivos de calidad del agua", valor: `${parte(f.agua.cumplen, f.agua.evaluados)} %`, color: color(claseAgua(f.agua.cumplen / f.agua.evaluados)), detalle: `${entero(f.agua.cumplen)} de ${entero(f.agua.evaluados)} resultados cumplen, en ${plural(p.prioridades.filter((x) => (total ? x.municipio : x.municipio === f.municipio)).length, "punto", "puntos")} con objetivo fijado. ICA7 central: ${textoIca7(f.agua.mediana)}, ${f.agua.categoria.nombre.toLowerCase()}.` }
      : f.agua
        ? { icono: "Corrientes hídricas", vista: "agua", rotulo: "Calidad del agua, ICA7", valor: `${textoIca7(f.agua.mediana)} · ${f.agua.categoria.nombre}`, color: f.agua.categoria, detalle: `Valor central de ${plural(f.agua.puntos, "punto", "puntos")}. Sus corrientes no tienen objetivos de calidad cargados.` }
        : { icono: "Corrientes hídricas", vista: "agua", rotulo: "Calidad del agua", valor: "Sin muestras", detalle: p.periodo ? "Ningún punto con ICA7 en esas fechas." : "Ningún punto con muestra en los dos últimos años con datos." },
    f.carga
      ? {
          icono: "Carga contaminante",
          vista: "carga",
          rotulo: "Carga contaminante, DBO5",
          valor: `${f.carga.mayor.menorQue ? "< " : ""}${kilos(f.carga.mayor.kg)} kg/día`,
          color: f.carga.evaluados ? color(claseCarga(f.carga.pasan / f.carga.evaluados)) : undefined,
          // En Resumen, cuántos superan su máximo lo dice «Situación por tema».
          breve: `La más alta, en ${f.carga.mayor.codigo} (${f.carga.mayor.corriente}), ${fechaTexto(f.carga.mayor.fecha)}.`,
          detalle: `La más alta, en ${f.carga.mayor.codigo} (${f.carga.mayor.corriente}), ${fechaTexto(f.carga.mayor.fecha)}. ${f.carga.evaluados ? `${f.carga.pasan} de ${plural(f.carga.evaluados, "punto supera", "puntos superan")} su carga máxima.` : "Sus puntos no tienen objetivo de calidad para DBO5."}`,
        }
      : { icono: "Carga contaminante", vista: "carga", rotulo: "Carga contaminante, DBO5", valor: "Sin caudal", detalle: "Ninguna muestra de esas fechas trae caudal y DBO5." },
    f.lluvia
      ? { icono: "Lluvia", vista: "lluvia", rotulo: `Lluvia, ${textoMeses(p.rangoLluvia!)}`, valor: `${entero(f.lluvia.mm)} mm`, color: color(VISTAS_RELIEVE.lluvia.de!(f, p)), breve: `Lo normal son ${entero(f.lluvia.normal)} mm. Estimación por satélite, NASA IMERG.`, detalle: `${cambioLluvia(f.lluvia)[0].toUpperCase()}${cambioLluvia(f.lluvia).slice(1)} (${entero(f.lluvia.normal)} mm). Estimación por satélite, NASA IMERG.` }
      : { icono: "Lluvia", vista: "lluvia", rotulo: "Lluvia", valor: p.lluviaPedida ? "Sin respuesta" : "Sin mes completo", detalle: p.lluviaPedida ? "La NASA no respondió la consulta." : "El satélite entrega meses completos, desde 2001. El periodo no incluye ninguno." },
    f.incendios !== null && p.rangoIncendios
      ? { icono: "Incendios y calidad del aire", vista: "incendios", rotulo: "Puntos de incendio", valor: entero(f.incendios), color: total ? { fondo: "#f6b26b", texto: "#000000" } : color(VISTAS_RELIEVE.incendios.de!(f, p)), detalle: `Detectados por satélite del ${fechaTexto(p.rangoIncendios.desde)} al ${fechaTexto(p.rangoIncendios.hasta)}, NASA FIRMS.` }
      : { icono: "Incendios y calidad del aire", vista: "incendios", rotulo: "Puntos de incendio", valor: "Sin archivo", detalle: "El archivo de la NASA que usa el SIC empieza en 2022." },
    { icono: "Panorama", vista: "territorio", rotulo: "Páramo", valor: `${entero(f.paramo)} ha`, color: color(VISTAS_RELIEVE.territorio.de!(f, p)), detalle: `${((f.paramo / f.hectareas) * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })} % ${total ? "de la jurisdicción" : "del municipio"}. En áreas protegidas: ${entero(f.protegida)} ha.` },
  ];
}

export const subtitulo = (f: FilaMunicipio) => `${f.municipio ? "" : "13 municipios, "}${entero(f.hectareas)} hectáreas, de ${entero(f.baja)} a ${entero(f.alta)} m de altura`;
