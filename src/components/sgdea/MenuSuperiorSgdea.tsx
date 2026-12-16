"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconArrowLeft, IconChevronDown, IconExternalLink, IconLock } from "@tabler/icons-react";
import { actividadMenu, type GrupoMenu, type ItemMenu } from "@/components/BarraModulo";
import { useMenuModulo } from "@/components/MenuModulo";
import { agruparPorSeccion } from "@/components/SubmenuModulo";
import { SelectorColorMenu } from "@/components/SelectorColorMenu";

/**
 * Menú horizontal del SGDEA para los temas «Soft» (distribución de la página de EME Soft: marca a la izquierda y
 * opciones en una sola barra con desplegables) y «Verde» (barra blanca con opciones en píldora, como el sitio de
 * Negocios Verdes; estilos en globals.css sobre las clases msg-*). Usa el mismo menú que publica el módulo para el menú lateral, así
 * que los permisos y las opciones son idénticos. Solo se ve con esos temas en pantallas anchas (globals.css,
 * clase `menu-superior-sgdea`); en ese caso se oculta el menú lateral. En el celular sigue el menú de siempre.
 *
 * Los desplegables se abren al pasar el puntero (como en la página) o con clic / Enter; se cierran al salir,
 * con Escape, con clic fuera o al escoger una opción.
 *
 * Distribución: los grupos de la primera sección (Operación) van directo en la barra; cada sección siguiente
 * (Archivo, Configuración…) es un solo desplegable con sus grupos en columnas.
 */
export function MenuSuperiorSgdea({ logoUrl }: { logoUrl: string | null }) {
  const { menu } = useMenuModulo();
  const pathname = usePathname() ?? "";
  const [abierto, setAbierto] = useState<string | null>(null);
  const barra = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (barra.current && !barra.current.contains(e.target as Node)) setAbierto(null);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(null);
    };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  const { itemActivo, grupoActivo } = actividadMenu(pathname, menu?.esItemActivo);
  const grupos = menu ? [...menu.grupos.filter((g) => g.lado !== "derecha"), ...menu.grupos.filter((g) => g.lado === "derecha")] : [];
  const bloques = agruparPorSeccion(grupos);

  // Entradas de la barra: grupos sueltos (primera sección) o secciones enteras como un desplegable.
  type Entrada = { clave: string; label: string; grupos: GrupoMenu[]; directo?: GrupoMenu };
  const entradas: Entrada[] = [];
  bloques.forEach((b, i) => {
    if (i === 0 || !b.seccion) {
      for (const g of b.grupos) entradas.push({ clave: g.label, label: g.label, grupos: g.items ? [g] : [], directo: g.items ? undefined : g });
    } else {
      entradas.push({ clave: `seccion:${b.seccion.titulo}`, label: b.seccion.titulo, grupos: b.grupos });
    }
  });

  return (
    <nav ref={barra} aria-label="Navegación del SGDEA" className="menu-superior-sgdea relative z-40 hidden h-16 flex-none items-stretch bg-lateral text-white print:hidden">
      <Link prefetch={false} href="/correspondencia/panel" className="flex flex-none items-center gap-3 pl-6 pr-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="ENTIDAD" className="h-10 w-auto max-w-[6rem] flex-none rounded-md bg-white p-1" />
        ) : (
          <span className="msg-logo flex h-10 w-10 flex-none items-center justify-center rounded-md bg-white text-sm font-bold text-cdmb-700">S</span>
        )}
        <span className="leading-tight">
          <span className="msg-marca block font-titulo text-[18px] font-bold tracking-tight">SGDEA</span>
          <span className="msg-sub block text-[11px] font-semibold uppercase tracking-[0.12em]">Gestión documental</span>
        </span>
      </Link>

      <ul className="flex min-w-0 flex-1 items-stretch">
        {entradas.map((e, indice) => {
          if (e.directo) {
            const g = e.directo;
            if (g.bloqueadoPara) {
              return (
                <li key={e.clave} className="flex items-center px-3.5 text-[14px] font-semibold opacity-60" title={g.bloqueadoPara}>
                  {g.label}
                  <IconLock className="ml-1 h-3.5 w-3.5" stroke={1.75} aria-hidden />
                </li>
              );
            }
            const act = grupoActivo(g);
            return (
              <li key={e.clave} className="flex">
                <Link prefetch={false} href={g.href!} aria-current={act ? "page" : undefined} className={claseEntrada(act)}>
                  {g.label}
                  {g.insignia && g.insignia.valor > 0 && <Contador valor={g.insignia.valor} alerta={g.insignia.alerta} titulo={g.insignia.titulo} />}
                </Link>
              </li>
            );
          }
          const act = e.grupos.some(grupoActivo);
          const esteAbierto = abierto === e.clave;
          const total = e.grupos.reduce((s, g) => s + (g.insignia?.valor ?? 0), 0);
          const columnas = e.grupos.length;
          // Los desplegables de la mitad derecha se alinean a la derecha para no salirse de la pantalla.
          const lado = indice >= entradas.length / 2 ? "right-0" : "left-0";
          return (
            <li key={e.clave} className="relative flex" onMouseEnter={() => setAbierto(e.clave)} onMouseLeave={() => setAbierto((v) => (v === e.clave ? null : v))}>
              <button type="button" aria-expanded={esteAbierto} onClick={() => setAbierto(e.clave)} className={claseEntrada(act)}>
                {e.label}
                {total > 0 && <Contador valor={total} alerta={e.grupos.some((g) => g.insignia?.alerta)} titulo={`${total} pendientes`} />}
                <IconChevronDown className={`h-4 w-4 transition-transform ${esteAbierto ? "rotate-180" : ""}`} stroke={2} aria-hidden />
              </button>
              {esteAbierto && (
                <div
                  onClick={(ev) => {
                    // Al escoger una opción se cierra el desplegable.
                    if ((ev.target as HTMLElement).closest("a")) setAbierto(null);
                  }}
                  className={`absolute ${lado} top-full z-50 grid gap-x-6 border-t-[3px] border-lateral bg-white px-5 py-4 text-stone-700 shadow-soft-lg ${
                    columnas > 1 ? "" : "w-72"
                  }`}
                  style={columnas > 1 ? { gridTemplateColumns: `repeat(${Math.min(columnas, 4)}, minmax(12.5rem, 1fr))` } : undefined}
                >
                  {e.grupos.map((g) => (
                    <div key={g.label} className="min-w-0">
                      {columnas > 1 && <p className="mb-1.5 font-titulo text-[12px] font-bold uppercase tracking-wider text-acento-700">{g.label}</p>}
                      <ListaOpciones grupo={g} itemActivo={itemActivo} />
                    </div>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-none items-center gap-1 pl-2 pr-4">
        <Link prefetch={false} href="/" className="msg-accion flex h-9 items-center gap-1.5 rounded-md px-3 text-[13px] font-semibold hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
          <IconArrowLeft className="h-4 w-4" stroke={2} aria-hidden />
          Volver al SIC
        </Link>
        <SelectorColorMenu abreHacia="abajo" />
      </div>
    </nav>
  );
}

function claseEntrada(activo: boolean) {
  return `msg-entrada ${activo ? "msg-activa" : ""} relative flex items-center gap-1.5 whitespace-nowrap px-3.5 text-[14px] font-semibold transition-colors hover:bg-black/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white ${
    activo ? "bg-black/15 after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:bg-white" : ""
  }`;
}

function Contador({ valor, alerta, titulo }: { valor: number; alerta: boolean; titulo: string }) {
  return (
    <span title={titulo} aria-label={titulo} className={`msg-contador rounded-sm px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums ${alerta ? "bg-red-600 text-white" : "bg-white/25 text-white"}`}>
      {valor}
    </span>
  );
}

function ListaOpciones({ grupo, itemActivo }: { grupo: GrupoMenu; itemActivo: (it: ItemMenu) => boolean }) {
  return (
    <ul className="space-y-0.5">
      {(grupo.items ?? []).map((it) => {
        const motivo = it.bloqueadoPara ?? grupo.bloqueadoPara;
        if (motivo) {
          return (
            <li key={it.href} title={motivo} className="flex cursor-not-allowed items-center gap-2 py-1.5 text-[13.5px] text-stone-400">
              {it.label}
              <IconLock className="h-3.5 w-3.5" stroke={1.75} aria-hidden />
            </li>
          );
        }
        const act = itemActivo(it);
        return (
          <li key={it.href}>
            <Link
              prefetch={false}
              href={it.href}
              aria-current={act ? "page" : undefined}
              className={`flex items-center gap-2 rounded px-2 py-1.5 text-[13.5px] transition-colors hover:bg-acento-50 hover:text-acento-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-acento-500 ${
                act ? "font-semibold text-acento-700" : ""
              }`}
            >
              <span className="min-w-0 flex-1">{it.label}</span>
              {it.insignia && it.insignia.valor > 0 && (
                <span className={`rounded-sm px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums ${it.insignia.alerta ? "bg-red-600 text-white" : "bg-stone-200 text-stone-700"}`}>{it.insignia.valor}</span>
              )}
              {it.externo && <IconExternalLink className="h-3.5 w-3.5 opacity-60" stroke={1.75} aria-hidden />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
