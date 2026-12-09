/**
 * Categorías de fácil búsqueda de Negocios Verdes (Café, Miel, Turismo…), tomadas del Excel
 * «Categorías para micrositio de NV» de la Ventanilla (columna «Producto», con su equivalencia en la
 * clasificación oficial). Son aparte de la clasificación oficial del Plan Nacional: la ciudadanía
 * busca por estas; el panel guarda las dos.
 *
 * También trae la clasificación automática de los negocios ya cargados (por palabras del producto o
 * del nombre, y por su actividad productiva oficial). Es solo un punto de partida:
 * todo queda editable en el panel.
 */
import { normalizarTexto } from "@/lib/negocios-verdes";

export type CategoriaBusquedaCatalogo = {
  slug: string;
  nombre: string;
  icono: string;
  categoriaOficial: string;
  subcategoriaOficial: string;
  actividadOficial: string;
  /** Palabras (sobre texto sin tildes y en minúsculas) que la identifican. */
  claves: RegExp;
  /** Si aparece esto, no se asigna (p. ej. «miel» dentro de un shampoo). */
  excluye?: RegExp;
  /** Solo se asigna si ninguna otra categoría coincidió con el mismo texto (p. ej. «reciclaje»). */
  respaldo?: boolean;
};

const BIO = "Bioproductos y servicios sostenibles";
const ECO = "Ecoproductos industriales";
const CAL = "Productos por la calidad ambiental";

/**
 * Categorías que no están en el Excel. Se agregaron para que ningún negocio quede sin categoría:
 * educación y consultoría, ganadería, piscicultura, aguas, residuos orgánicos y «Otros negocios verdes»
 * (la última, para lo que no encaje en ninguna otra).
 */
function CATEGORIAS_AGREGADAS_NV(): CategoriaBusquedaCatalogo[] {
  return [
    { slug: "educacion-y-consultoria-ambiental", nombre: "Educación y consultoría ambiental", icono: "🎓", categoriaOficial: CAL, subcategoriaOficial: "", actividadOficial: "", claves: /consultori|educacion|capacitacion|asesori|ingenieria ambiental/ },
    { slug: "ganaderia-sostenible", nombre: "Ganadería y porcicultura sostenible", icono: "🐖", categoriaOficial: BIO, subcategoriaOficial: "Agrosistemas sostenibles", actividadOficial: "Ganadería sostenible", claves: /cerdo|porcin|porcicola|ternero|ganad|bovin|piel de pollo/ },
    { slug: "piscicultura", nombre: "Piscicultura (trucha y tilapia)", icono: "🐟", categoriaOficial: BIO, subcategoriaOficial: "Agrosistemas sostenibles", actividadOficial: "", claves: /tilapia|trucha|piscicol|psicola|\bpeces\b|cachama|mojarra/ },
    { slug: "tratamiento-de-aguas", nombre: "Tratamiento de aguas", icono: "🚰", categoriaOficial: ECO, subcategoriaOficial: "Tecnologías verdes", actividadOficial: "", claves: /tratamientos? de aguas|tramiento de aguas|aguas residual|potabiliza/ },
    { slug: "residuos-organicos", nombre: "Residuos orgánicos y saneamiento", icono: "🍂", categoriaOficial: ECO, subcategoriaOficial: "Aprovechamiento y valoración de residuos", actividadOficial: "Aprovechamiento de residuos orgánicos", claves: /residuos organicos|saneamiento|sanamiento|desechos de poda|poda de arboles|escombr|limpieza urbana|valorizacion de residuos|tratamiento, aprovechamiento/ },
    { slug: SLUG_OTROS_NV, nombre: "Otros negocios verdes", icono: "🌱", categoriaOficial: "", subcategoriaOficial: "", actividadOficial: "", claves: /(?!)/ },
  ];
}

/** Categoría para lo que no encaja en ninguna otra: así todo negocio tiene al menos una. */
export const SLUG_OTROS_NV = "otros-negocios-verdes";

/** En el orden del Excel. */
export const CATEGORIAS_BUSQUEDA_NV: CategoriaBusquedaCatalogo[] = [
  { slug: "cafe-en-pergamino", nombre: "Café en pergamino", icono: "🫘", categoriaOficial: BIO, subcategoriaOficial: "Agrosistemas sostenibles", actividadOficial: "Agricultura sostenible", claves: /pergamino/ },
  { slug: "miel", nombre: "Miel", icono: "🍯", categoriaOficial: BIO, subcategoriaOficial: "Agrosistemas sostenibles", actividadOficial: "Agricultura sostenible", claves: /\bmiel(es)?\b/, excluye: /shampoo|champu|jabon|crema/ },
  { slug: "frutas-y-hortalizas", nombre: "Frutas y hortalizas", icono: "🍓", categoriaOficial: BIO, subcategoriaOficial: "Agrosistemas sostenibles", actividadOficial: "Agricultura sostenible", claves: /\bfruta|hortaliz|verdura|\bfresas?\b|\bmoras?\b|pitaya|gulupa|guayaba organica|cebolla|brotes|germinad|aromatica|hierbas|hiervas|\bmaca\b|aguacate hass/, excluye: /pulpa|vino|bocadillo|salsa|licor|jugo|yogu|aceite|vela|jabon|artesan/ },
  { slug: "pulpa-de-aloe-vera", nombre: "Pulpa de aloe vera", icono: "🌵", categoriaOficial: BIO, subcategoriaOficial: "Agrosistemas sostenibles", actividadOficial: "Agroecología", claves: /aloe|sabila/ },
  { slug: "chocolate-y-derivados", nombre: "Chocolate y derivados", icono: "🍫", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /chocolat|cacao|chucula/ },
  { slug: "bebidas-naturales", nombre: "Bebidas naturales", icono: "🧃", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /bebida|kombucha|\bte\b|agua natural|jugo|infusion|infunsion|pulpas? de (fruta|limon)|pulpa de/, excluye: /aloe/ },
  { slug: "vinos-y-aperitivos", nombre: "Vinos y aperitivos", icono: "🍷", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /\bvinos?\b|licor|aperitiv|hidromiel|cerveza artesanal/ },
  { slug: "productos-apicolas", nombre: "Productos apícolas", icono: "🐝", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /polen|propoleo|cera de abeja|apicol|jalea real/ },
  { slug: "cafe", nombre: "Café", icono: "☕", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /\bcafe(s|tal|tera)?\b/, excluye: /pergamino/ },
  { slug: "bocadillo", nombre: "Bocadillo", icono: "🍬", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /bocadillo|dulce de guayaba|arequipe/ },
  { slug: "vinagre", nombre: "Vinagre", icono: "🫙", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /vinagre/ },
  { slug: "aceite", nombre: "Aceite", icono: "🫒", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /\baceites?\b/, excluye: /esencial|cocina|usado|un solo uso|motor|lubricant/ },
  { slug: "leche-y-derivados", nombre: "Leche y derivados", icono: "🥛", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /leche|yogu|queso|lacteo|kumis|mantequilla|\bghee\b/ },
  { slug: "colageno", nombre: "Colágeno", icono: "🦴", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /colageno|caldo de hueso/ },
  { slug: "tamales-arepas-y-otros", nombre: "Tamales, arepas y otros", icono: "🫓", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /tamal|arepa|ayaco|ayaca|panader|pasteler|harina|esponjad|gomas? de|salsa|granola|snack|galleta|mermelada/ },
  { slug: "setas-orellanas", nombre: "Setas orellanas", icono: "🍄", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial alimentario", claves: /\bsetas?\b|orellana|hongos? comestible/ },
  { slug: "aceites-esenciales-y-cosmetica-natural", nombre: "Aceites esenciales y cosmética natural", icono: "🧴", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial no alimentario", claves: /esencial|cosmet|jabon|shampoo|champu|desodorante|talco|serum|crema (facial|corporal)|fitoterap|plantas medicinales|botanica natural/, excluye: /cannabis/ },
  { slug: "velas", nombre: "Velas", icono: "🕯️", categoriaOficial: BIO, subcategoriaOficial: "Agroindustrial sostenible", actividadOficial: "Agroindustrial no alimentario", claves: /\bvelas?\b|\bcirios?\b/ },
  { slug: "plantaciones-de-bambu", nombre: "Plantaciones de bambú", icono: "🎋", categoriaOficial: BIO, subcategoriaOficial: "Biocomercio", actividadOficial: "Maderables", claves: /bambu|guadua/ },
  { slug: "plantas-ornamentales-y-orquideas", nombre: "Plantas ornamentales y orquídeas", icono: "🌸", categoriaOficial: BIO, subcategoriaOficial: "Biocomercio", actividadOficial: "Productos derivados de la fauna silvestre", claves: /orquide|ornamental|vivero|planta en fibra|kokedama|suculenta|\bplantas\b|arreglos florales|\bflores\b/, excluye: /tratamiento|tramiento|aguas|medicinal|plantacion/ },
  { slug: "derivados-de-cannabis", nombre: "Derivados de cannabis", icono: "🌿", categoriaOficial: BIO, subcategoriaOficial: "Biocomercio", actividadOficial: "Recursos genéticos y productos derivados", claves: /cannabis|canamo|\bcbd\b/ },
  { slug: "acuarios-plantados", nombre: "Acuarios plantados (naturales)", icono: "🐠", categoriaOficial: BIO, subcategoriaOficial: "Biocomercio", actividadOficial: "Productos derivados de la fauna silvestre", claves: /acuario/ },
  { slug: "micorrizas", nombre: "Micorrizas", icono: "🦠", categoriaOficial: BIO, subcategoriaOficial: "Biotecnología", actividadOficial: "Productos de la biotecnología", claves: /micorriz/ },
  { slug: "turismo", nombre: "Turismo", icono: "🏞️", categoriaOficial: BIO, subcategoriaOficial: "Turismo sostenible", actividadOficial: "Servicios de turismo de naturaleza", claves: /turis|hotel|hospedaje|glamping|senderis|avistamiento|aviturismo|\bavifauna\b|parador|gastronom|reserva natural|ecoparque/ },
  { slug: "abonos-y-fertilizantes", nombre: "Abonos y fertilizantes", icono: "🌱", categoriaOficial: ECO, subcategoriaOficial: "Aprovechamiento y valoración de residuos", actividadOficial: "Aprovechamiento de residuos orgánicos", claves: /abono|fertiliz|compost|humus|lombri|enmienda|biochar|acondicionador de suelo/ },
  { slug: "proteina-animal", nombre: "Proteína animal", icono: "🐛", categoriaOficial: ECO, subcategoriaOficial: "Aprovechamiento y valoración de residuos", actividadOficial: "Aprovechamiento de residuos orgánicos", claves: /proteina|insecto|mosca soldado|larva/ },
  { slug: "madera-plastica-y-otros", nombre: "Madera plástica y otros", icono: "🪵", categoriaOficial: ECO, subcategoriaOficial: "Aprovechamiento y valoración de residuos", actividadOficial: "Aprovechamiento de residuos inorgánicos", claves: /madera plastica|postes? plastic|manguera|caucho reciclado|llantas|vidrio reciclado|materas/ },
  { slug: "reciclaje", nombre: "Reciclaje plástico, chatarra, papel entre otros", icono: "♻️", categoriaOficial: ECO, subcategoriaOficial: "Aprovechamiento y valoración de residuos", actividadOficial: "Aprovechamiento de residuos inorgánicos", claves: /recicla|chatarra|carton|\bpapel\b|\bpet\b|polipropileno|polietileno|poliestireno|materia prima plastica|economia circular|empaques de primero|aceites? de cocina|residuos (solidos|aprovechables)/, respaldo: true },
  { slug: "hormas-para-zapatos", nombre: "Hormas para zapatos", icono: "👞", categoriaOficial: ECO, subcategoriaOficial: "Aprovechamiento y valoración de residuos", actividadOficial: "Aprovechamiento de residuos inorgánicos", claves: /horma/ },
  { slug: "prendas-sostenibles", nombre: "Prendas sostenibles", icono: "👕", categoriaOficial: ECO, subcategoriaOficial: "Moda sostenible", actividadOficial: "Textiles sostenibles", claves: /prenda|\bropa\b|camiseta|moda sostenible|upcycling|vestuario/ },
  { slug: "bolsos", nombre: "Bolsos", icono: "👜", categoriaOficial: ECO, subcategoriaOficial: "Moda sostenible", actividadOficial: "Confección y manufactura", claves: /\bbolsos?\b|morral|mochila/ },
  { slug: "zapatos", nombre: "Zapatos", icono: "👟", categoriaOficial: ECO, subcategoriaOficial: "Moda sostenible", actividadOficial: "Confección y manufactura", claves: /zapato|calzado/, excluye: /horma/ },
  { slug: "panales-ecologicos", nombre: "Pañales ecológicos", icono: "👶", categoriaOficial: ECO, subcategoriaOficial: "Moda sostenible", actividadOficial: "Confección y manufactura", claves: /panal(es)? (ecologic|de tela|reutiliz)|\bpanales\b/ },
  { slug: "accesorios-para-mascotas", nombre: "Accesorios para mascotas", icono: "🐾", categoriaOficial: ECO, subcategoriaOficial: "Moda sostenible", actividadOficial: "Confección y manufactura", claves: /mascota/ },
  { slug: "bisuteria", nombre: "Bisutería", icono: "📿", categoriaOficial: ECO, subcategoriaOficial: "Moda sostenible", actividadOficial: "Joyería, artesanía y bisutería", claves: /bisuter/ },
  { slug: "artesanias", nombre: "Artesanías", icono: "🧺", categoriaOficial: ECO, subcategoriaOficial: "Moda sostenible", actividadOficial: "Joyería, artesanía y bisutería", claves: /\bartesanias?\b|productos artesanales elaborados|totuma|lamparas? artesanal|jarron|porta accesorios|cenizario/ },
  { slug: "joyeria", nombre: "Joyería", icono: "💍", categoriaOficial: ECO, subcategoriaOficial: "Moda sostenible", actividadOficial: "Joyería, artesanía y bisutería", claves: /joyer|\bplata\b|\banillos?\b|\baretes\b/ },
  { slug: "carretes", nombre: "Carretes", icono: "🧵", categoriaOficial: ECO, subcategoriaOficial: "Construcción e infraestructura sostenible", actividadOficial: "Biomateriales, ecomateriales y equipo ecoeficiente", claves: /carrete/ },
  { slug: "jardines-verticales", nombre: "Jardines verticales", icono: "🪴", categoriaOficial: ECO, subcategoriaOficial: "Construcción e infraestructura sostenible", actividadOficial: "Biomateriales, ecomateriales y equipo ecoeficiente", claves: /jardin(es)? vertical|muros? verde|techos? verde/ },
  { slug: "impresion-3d", nombre: "Impresión 3D", icono: "🖨️", categoriaOficial: ECO, subcategoriaOficial: "Construcción e infraestructura sostenible", actividadOficial: "Biomateriales, ecomateriales y equipo ecoeficiente", claves: /impresion 3d|\b3d\b/ },
  { slug: "bolsas", nombre: "Bolsas", icono: "🛍️", categoriaOficial: ECO, subcategoriaOficial: "Empaques y envases ecológicos", actividadOficial: "Biopolímeros, fibras naturales, empaques y envases reciclables", claves: /\bbolsas?\b/ },
  { slug: "platos", nombre: "Platos", icono: "🍽️", categoriaOficial: ECO, subcategoriaOficial: "Empaques y envases ecológicos", actividadOficial: "Biopolímeros, fibras naturales, empaques y envases reciclables", claves: /\bplatos?\b|vajilla|cubiertos|pilon biodegradable|desechables biodegradables/ },
  { slug: "ecolavado", nombre: "Ecolavado", icono: "🚿", categoriaOficial: CAL, subcategoriaOficial: "Tecnologías verdes", actividadOficial: "Tecnología de información ambiental y otras tecnologías limpias", claves: /ecolavado|lavado (en seco |ecologico )?de vehiculo/ },
  { slug: "bioaditivo-para-gasolina-y-diesel", nombre: "Bioaditivo para gasolina y diésel", icono: "⛽", categoriaOficial: CAL, subcategoriaOficial: "Tecnologías verdes", actividadOficial: "Tecnología de información ambiental y otras tecnologías limpias", claves: /bioaditivo|aditivo/ },
  { slug: "software", nombre: "Software", icono: "💻", categoriaOficial: CAL, subcategoriaOficial: "Tecnologías verdes", actividadOficial: "Tecnología de información ambiental y otras tecnologías limpias", claves: /software|plataformas? (de|digital|web)|aplicacion (movil|web)/ },
  { slug: "marketplace", nombre: "Marketplace", icono: "🛒", categoriaOficial: CAL, subcategoriaOficial: "Tecnologías verdes", actividadOficial: "Tecnología de información ambiental y otras tecnologías limpias", claves: /marketplace|tienda virtual|comercio electronico/ },
  { slug: "sistemas-de-riego-solar", nombre: "Sistemas de riego solar", icono: "💧", categoriaOficial: CAL, subcategoriaOficial: "Tecnologías verdes", actividadOficial: "Tecnología de información ambiental y otras tecnologías limpias", claves: /riego/ },
  { slug: "equipos-electronicos-de-ahorro", nombre: "Equipos electrónicos de ahorro", icono: "🔌", categoriaOficial: CAL, subcategoriaOficial: "Tecnologías verdes", actividadOficial: "Tecnología de información ambiental y otras tecnologías limpias", claves: /eficiencia energetica|ahorro (de )?energ|equipos electronicos/ },
  { slug: "paneles-solares", nombre: "Paneles solares", icono: "☀️", categoriaOficial: CAL, subcategoriaOficial: "Tecnologías verdes", actividadOficial: "Tecnología de información ambiental y otras tecnologías limpias", claves: /panel(es)? solar|fotovolt|energia solar|fuentes no convencionales/ },
  { slug: "restauracion", nombre: "Restauración de ecosistemas", icono: "🌳", categoriaOficial: CAL, subcategoriaOficial: "Negocios asociados con la preservación y restauración de ecosistemas", actividadOficial: "Restauración", claves: /restaura|recuperacion de ecosistemas|reforesta|paisajismo|semillas y plantas/ },
  { slug: "patinetas-electricas", nombre: "Patinetas eléctricas", icono: "🛴", categoriaOficial: CAL, subcategoriaOficial: "Transporte sostenible", actividadOficial: "Motorizado", claves: /patineta|scooter|vehiculos? electric|bicicletas? electric|movilidad electrica/ },
  // Agregadas para que todo negocio tenga al menos una categoría (no están en el Excel).
  ...CATEGORIAS_AGREGADAS_NV(),
];

/**
 * Si no coincidió ninguna palabra, la actividad productiva oficial decide cuando solo hay una
 * categoría de búsqueda posible para ella.
 */
const POR_ACTIVIDAD: Record<string, string> = {
  "servicios-turismo-naturaleza": "turismo",
  "otros-servicios-turismo-sostenible": "turismo",
  maderables: "plantaciones-de-bambu",
  restauracion: "restauracion",
  motorizado: "patinetas-electricas",
  "generacion-comercializacion-energia-fncer": "paneles-solares",
  "aprovechamiento-residuos-inorganicos": "reciclaje",
  "aprovechamiento-residuos-organicos": "residuos-organicos",
  "ganaderia-sostenible": "ganaderia-sostenible",
};

function coincidencias(texto: string): string[] {
  const t = normalizarTexto(texto);
  if (!t) return [];
  const hallados = CATEGORIAS_BUSQUEDA_NV.filter((c) => !c.respaldo && c.claves.test(t) && !(c.excluye && c.excluye.test(t))).map((c) => c.slug);
  if (hallados.length > 0) return hallados;
  return CATEGORIAS_BUSQUEDA_NV.filter((c) => c.respaldo && c.claves.test(t) && !(c.excluye && c.excluye.test(t))).map((c) => c.slug);
}

export type DatosClasificacionNV = { nombre: string; producto?: string | null; actividades?: string[] };
export type ResultadoClasificacionNV = { slugs: string[]; motivo: "producto" | "nombre" | "actividad" | "otros" };

/**
 * Propone las categorías de búsqueda de un negocio: primero por el producto; si no dice nada, por el
 * nombre; luego por la actividad productiva oficial, y si nada sirve, «Otros negocios verdes». La descripción no se usa: menciona de
 * todo («café», «frutas»…) y daba resultados equivocados.
 */
export function clasificarNegocioNV(n: DatosClasificacionNV): ResultadoClasificacionNV {
  const porProducto = coincidencias(n.producto ?? "");
  if (porProducto.length) return { slugs: porProducto, motivo: "producto" };
  const porNombre = coincidencias(n.nombre);
  if (porNombre.length) return { slugs: porNombre, motivo: "nombre" };
  const porActividad = [...new Set((n.actividades ?? []).map((a) => POR_ACTIVIDAD[a]).filter(Boolean))];
  if (porActividad.length) return { slugs: porActividad, motivo: "actividad" };
  return { slugs: [SLUG_OTROS_NV], motivo: "otros" };
}
