import { fechaDePortal, type FilaPortal } from "@/lib/pqrsd-portal";

/**
 * Envío de PQRSD desde el administrador del portal web (plataforma de sitios GOV.CO) al SGDEA.
 *
 * El portal solo entrega las solicitudes a la sesión personal de quien ingresa por Autenticación Digital,
 * y esa sesión vive en su navegador. Por eso el envío lo hace un pequeño programa que se carga en la propia
 * página del administrador (un marcador del navegador): lee las solicitudes con la sesión que ya está abierta
 * y las entrega al SGDEA con la sesión del SGDEA del mismo funcionario. El SGDEA no recibe ni guarda ninguna
 * credencial del portal.
 */

export const RUTA_CONECTOR = "/api/sgdea/pqrsd-portal/conector";
export const MAX_SOLICITUDES_POR_ENVIO = 25;

type Json = Record<string, unknown>;

const texto = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

function primero(o: Json, ...claves: string[]): string {
  for (const c of claves) {
    const v = texto(o[c]);
    if (v) return v;
  }
  return "";
}

function nombreDe(v: unknown): string {
  if (typeof v === "string") return v.trim();
  if (v && typeof v === "object") return primero(v as Json, "name", "nombre", "description", "title");
  return "";
}

const ESTADOS: Record<string, string> = { "1": "Abierta", "2": "Cerrada", "3": "Agendada", "4": "En discusión judicial" };

/** Primera dirección de archivo que traiga la solicitud: el adjunto principal o, si no, el primero de la lista. */
function adjuntoDe(o: Json): string {
  const directo = primero(o, "filePath", "urlFile", "fileUrl");
  if (directo) return directo;
  const lista = Array.isArray(o.files) ? (o.files as unknown[]) : [];
  for (const f of lista) {
    if (f && typeof f === "object") {
      const u = primero(f as Json, "filePath", "url", "urlFile");
      if (u) return u;
    }
  }
  return "";
}

function sinHtml(v: string): string {
  return v.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}

/**
 * Convierte una solicitud tal como la entrega el servicio del portal (lista o ficha) en la misma fila que
 * produce el libro de «Descarga», para radicarla por el mismo camino. Devuelve null si no trae número.
 */
export function filaDesdePortal(o: Json, tipoPorId: Record<string, string> = {}): FilaPortal | null {
  const numero = primero(o, "trackingID", "trackingId", "number", "numero");
  if (!numero) return null;
  const nombre = [primero(o, "firstName"), primero(o, "lastName"), primero(o, "firstSurName"), primero(o, "lastSurName")].filter(Boolean).join(" ");
  const idTipo = texto(o.complaintFormTypeID);
  const tipo = primero(o, "complaintFormTypeName", "typeName", "type") || nombreDe(o.complaintFormType) || (idTipo ? tipoPorId[idTipo] ?? "" : "");
  const estado = typeof o.status === "number" ? ESTADOS[String(o.status)] ?? String(o.status) : primero(o, "statusName", "status");
  const descripcion = primero(o, "description") || sinHtml(primero(o, "descriptionHtml"));
  const persona = nombreDe(o.personType) || primero(o, "personTypeName");
  return {
    numero,
    fecha: fechaDePortal(primero(o, "date", "createdDate", "creationDate")),
    usuario: nombre || primero(o, "userName", "user", "email"),
    tipo,
    anonima: o.anonymous === true || texto(o.anonymous).toLowerCase() === "true",
    tipoPersona: persona,
    tipoDocumento: nombreDe(o.identificationType) || primero(o, "identificationTypeName"),
    identificacion: primero(o, "identification"),
    pais: primero(o, "countryNamePersonal", "countryName"),
    departamento: primero(o, "deptoNamePersonal", "deptoName"),
    ciudad: primero(o, "cityNamePersonal", "cityName"),
    direccion: primero(o, "addressPersonal", "address"),
    barrio: primero(o, "neighborhoodPersonal", "neighborhood"),
    telefono: primero(o, "phoneNumberPersonal", "phoneNumber"),
    celular: primero(o, "mobileNumberPersonal", "mobileNumber"),
    correo: primero(o, "emailPersonal", "email"),
    descripcion,
    adjunto: adjuntoDe(o),
    correoRespuesta: primero(o, "email"),
    departamentoRespuesta: primero(o, "deptoName"),
    ciudadRespuesta: primero(o, "cityName"),
    direccionRespuesta: primero(o, "address"),
    telefonoRespuesta: primero(o, "phoneNumber"),
    celularRespuesta: primero(o, "mobileNumber"),
    estado,
    origen: "Portal web",
  };
}

/**
 * El navegador solo manda la sesión del SGDEA a otro sitio del mismo dominio (cookie SameSite=Lax),
 * así que el envío se acepta desde https en el dominio de la entidad: el host del SGDEA sin su primer
 * nombre (sic.entidad.gov.co → entidad.gov.co) o cualquiera de sus subdominios.
 */
export function origenConectorPermitido(origen: string | null, hostSgdea: string | null): boolean {
  if (!origen || !hostSgdea) return false;
  let u: URL;
  try {
    u = new URL(origen);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  const host = hostSgdea.split(":")[0].toLowerCase();
  const partes = host.split(".");
  if (partes.length < 4) return false; // sic.entidad.gov.co como mínimo: nunca aceptar todo gov.co
  const dominio = partes.slice(1).join(".");
  const h = u.hostname.toLowerCase();
  return h !== host && (h === dominio || h.endsWith(`.${dominio}`));
}

export function dominioEntidad(hostSgdea: string): string | null {
  const partes = hostSgdea.split(":")[0].toLowerCase().split(".");
  return partes.length >= 4 ? partes.slice(1).join(".") : null;
}

/** Marcador que se arrastra a la barra de favoritos: carga el programa del conector desde el SGDEA. */
export function marcadorConector(urlSgdea: string, dias?: number): string {
  const src = `${urlSgdea}${RUTA_CONECTOR}${dias === undefined ? "" : `?dias=${dias}`}`;
  return `javascript:(()=>{const s=document.createElement('script');s.src=${JSON.stringify(src)}+(${JSON.stringify(src)}.includes('?')?'&':'?')+'v='+Date.now();document.body.appendChild(s);})();`;
}

/** Días hacia atrás que lee el conector: 0 = todas las solicitudes del portal; por defecto 60. */
export function diasConector(valor: string | null | undefined): number {
  if (valor === null || valor === undefined || valor.trim() === "") return 60;
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 0) return 60;
  return Math.min(n, 3650);
}

/**
 * Programa que corre en la página del administrador de PQRDS del portal. Usa la clave de sesión que el portal
 * ya guardó en el navegador; nunca la envía al SGDEA.
 */
export function programaConector(urlSgdea: string, diasAtras = 60): string {
  const config = JSON.stringify({ sgdea: `${urlSgdea}${RUTA_CONECTOR}`, dias: diasAtras, lote: MAX_SOLICITUDES_POR_ENVIO });
  return `(async()=>{
"use strict";
const C=${config};
const ID="sgdea-conector-pqrsd";
if(window.__envioPqrsdSgdea){const c=document.getElementById(ID);if(c)c.style.outline="3px solid #b45309";return;}
window.__envioPqrsdSgdea=true;
document.getElementById(ID)?.remove();
const caja=document.createElement("div");caja.id=ID;
caja.style.cssText="position:fixed;top:16px;right:16px;z-index:2147483647;width:380px;max-height:70vh;overflow:auto;background:#fff;color:#1c1917;border:1px solid #d6d3d1;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.2);font:13px/1.45 system-ui,sans-serif;padding:14px";
caja.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><strong>Envío de PQRSD al SGDEA</strong><button type="button" style="border:0;background:none;font-size:18px;cursor:pointer" aria-label="Cerrar">×</button></div><div></div>';
caja.querySelector("button").onclick=()=>caja.remove();
document.body.appendChild(caja);
const log=caja.lastChild;
const linea=(t,color)=>{const p=document.createElement("p");p.style.margin="2px 0";if(color)p.style.color=color;p.textContent=t;log.appendChild(p);return p;};
const fin=(t,color)=>{linea(t,color||"#b91c1c");};
try{
  const clave=localStorage.getItem("token");
  if(location.origin===new URL(C.sgdea).origin||!clave){fin("Este botón se pulsa en el portal web de la entidad, con la sesión del administrador abierta (Autenticación Digital).");return;}
  let vence=0;try{vence=JSON.parse(atob(clave.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).exp*1000;}catch(e){}
  if(!clave||vence<Date.now()+30000){fin("La sesión del portal no está abierta o ya venció. Ingrese de nuevo con Autenticación Digital y vuelva a pulsar el botón.");return;}
  const usado=performance.getEntriesByType("resource").map(r=>r.name).find(u=>/\\/api\\/v1\\/complaintforms/.test(u));
  const base=usado?new URL(usado).origin:"https://pqrs-api.micolombiadigital.gov.co";
  const portal=async(ruta)=>{const r=await fetch(base+ruta,{headers:{Authorization:"Bearer "+clave}});if(r.status===401)throw new Error("La sesión del portal venció. Ingrese de nuevo y vuelva a pulsar el botón.");if(!r.ok)throw new Error("El portal respondió "+r.status+" al consultar las solicitudes.");return r.json();};
  const sgdea=async(cuerpo)=>{const r=await fetch(C.sgdea,{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify(cuerpo)});const j=await r.json().catch(()=>({}));if(r.status===401)throw new Error("Inicie sesión en el SGDEA en este mismo navegador y vuelva a pulsar el botón.");if(!r.ok)throw new Error(j.error||("El SGDEA respondió "+r.status+"."));return j;};
  const desde=C.dias>0?new Date(Date.now()-C.dias*864e5):null;
  const estado=linea(desde?"Consultando las solicitudes de los últimos "+C.dias+" días…":"Consultando todas las solicitudes del portal…","#57534e");
  const lista=[];
  const fechaDe=x=>{const t=Date.parse(String(x.date||"").replace(" ","T"));return isNaN(t)?null:t;};
  for(let page=0;page<40;page++){
    const q=new URLSearchParams({complaintFormTypeID:"",status:"",page:String(page),pageSize:"50"});
    const r=await portal("/api/v1/complaintforms/?"+q.toString());
    const res=Array.isArray(r.results)?r.results:Array.isArray(r.data)?r.data:[];
    const recientes=res.filter(x=>{const t=fechaDe(x);return !desde||t===null||t>=desde.getTime();});
    lista.push(...recientes);
    estado.textContent="Leídas "+lista.length+" solicitudes del portal…";
    if(!(r.meta&&r.meta.hasNextPage)||res.length===0||recientes.length<res.length)break;
  }
  const abs=p=>{try{return typeof p==="string"&&p&&!/^[a-z]+:/i.test(p)?new URL(p,location.origin).href:p;}catch(e){return p;}};
  const absolutos=o=>{if(!o)return;for(const k of ["filePath","urlFile","fileUrl"])if(o[k])o[k]=abs(o[k]);if(Array.isArray(o.files))for(const a of o.files)if(a)for(const k of ["filePath","url","urlFile"])if(a[k])a[k]=abs(a[k]);};
  const numeros=lista.map(x=>x.trackingID).filter(Boolean);
  const cerradas=lista.filter(x=>String(x.status)==="2").map(x=>x.trackingID).filter(Boolean);
  const rev=await sgdea({accion:"pendientes",numeros,cerradas});
  if(rev.cerradas)linea(rev.cerradas+" ya radicadas quedaron como respondidas porque el portal las muestra cerradas.","#57534e");
  const nuevas=lista.filter(x=>rev.nuevas.includes(x.trackingID));
  estado.textContent=lista.length+" solicitudes en el portal; "+nuevas.length+" sin radicar en el SGDEA.";
  if(nuevas.length===0){linea("No hay solicitudes nuevas.","#047857");return;}
  let radicadas=0,errores=0,omitidas=0;
  for(let i=0;i<nuevas.length;i+=C.lote){
    const grupo=nuevas.slice(i,i+C.lote);
    const fichas=[];
    for(const x of grupo){
      try{const ficha=await portal("/api/v1/complaintforms/"+encodeURIComponent(x.complaintFormID));absolutos(ficha);fichas.push({lista:x,ficha});}
      catch(e){if(/venció/.test(e.message))throw e;fichas.push({lista:x,ficha:null});}
    }
    const r=await sgdea({accion:"radicar",solicitudes:fichas});
    for(const s of r.filas||[]){
      if(s.estado==="RADICADA"){radicadas++;linea(s.numero+" → "+s.radicado,"#047857");}
      else if(s.estado==="ERROR"){errores++;linea(s.numero+": "+(s.mensaje||"error"),"#b91c1c");}
      else if(s.estado==="YA_RADICADA"){linea(s.numero+": ya estaba radicada ("+s.radicado+")","#78716c");}
      else if(s.estado==="OMITIDA"){omitidas++;linea(s.numero+": no se radica ("+(s.mensaje||"")+")","#78716c");}
    }
  }
  linea("Listo: "+radicadas+" radicadas"+(omitidas?", "+omitidas+" que no se radican":"")+(errores?", "+errores+" con error (se reintentan en el próximo envío)":"")+".",errores?"#b45309":"#047857");
}catch(e){fin(e&&e.message?e.message:"No se pudo completar el envío.");}
finally{window.__envioPqrsdSgdea=false;}
})();`;
}
