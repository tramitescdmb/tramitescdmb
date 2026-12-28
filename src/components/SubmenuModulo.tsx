"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconChevronDown, IconLock, IconExternalLink } from "@tabler/icons-react";
import { actividadMenu, type GrupoMenu, type ItemMenu, type SeccionMenu } from "@/components/BarraModulo";
import type { MenuPublicado } from "@/components/MenuModulo";

type Insignia = NonNullable<GrupoMenu["insignia"]>;

function Contador({ insignia }: { insignia: Insignia }) {
  if (insignia.valor <= 0) return null;
  return (
    <span
      title={insignia.titulo}
      aria-label={insignia.titulo}
      className={`ml-auto rounded-sm px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums ${insignia.alerta ? "insignia-menu" : "bg-white/20 text-white"}`}
    >
      {insignia.valor}
      {insignia.texto ? ` ${insignia.texto}` : ""}
    </span>
  );
}

const FILA = "flex w-full items-center gap-2.5 py-2 pr-4 text-[13.5px] transition-colors";

function claseFila(activo: boolean) {
  return `${FILA} rounded-md ${activo ? "bg-white/[0.12] font-semibold text-white shadow-[inset_3px_0_0_rgb(var(--menu-acento))]" : "text-white/75 hover:bg-white/[0.07] hover:text-white"}`;
}

function Bloqueado({ label, motivo, sangria }: { label: string; motivo: string; sangria: string }) {
  return (
    <span aria-disabled="true" title={motivo} className={`${FILA} ${sangria} cursor-not-allowed text-white/35`}>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <IconLock className="h-3.5 w-3.5 flex-none" stroke={1.75} aria-hidden />
      <span className="sr-only">{motivo}</span>
    </span>
  );
}

function Subgrupo({ grupo, activo, itemActivo, sangrias }: { grupo: GrupoMenu; activo: boolean; itemActivo: (it: ItemMenu) => boolean; sangrias: Sangrias }) {
  const [abierto, setAbierto] = useState(activo);
  const pathname = usePathname();
  useEffect(() => {
    if (activo) setAbierto(true);
  }, [activo, pathname]);
  const Icon = grupo.icon;
  const items = grupo.items ?? [];

  return (
    <li>
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)} className={`${claseFila(false)} ${sangrias.grupo} ${activo ? "!text-white" : ""}`}>
        <Icon className="h-4 w-4 flex-none" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-left">{grupo.label}</span>
        {grupo.insignia && <Contador insignia={grupo.insignia} />}
        <IconChevronDown className={`h-4 w-4 flex-none opacity-70 transition-transform ${abierto ? "" : "-rotate-90"}`} stroke={1.75} aria-hidden />
      </button>
      {abierto && (
        <ul>
          {items.map((it) => {
            const motivo = it.bloqueadoPara ?? grupo.bloqueadoPara;
            if (motivo) {
              return (
                <li key={it.href}>
                  <Bloqueado label={it.label} motivo={motivo} sangria={sangrias.item} />
                </li>
              );
            }
            const act = itemActivo(it);
            return (
              <li key={it.href}>
                <Link prefetch={false} href={it.href} target={it.externo ? "_blank" : undefined} aria-current={act ? "page" : undefined} className={`${claseFila(act)} ${sangrias.item}`}>
                  <span className="min-w-0 flex-1 truncate">{it.label}</span>
                  {it.insignia && <Contador insignia={it.insignia} />}
                  {it.externo && <IconExternalLink className="h-3.5 w-3.5 flex-none opacity-60" stroke={1.75} aria-hidden />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

type Sangrias = { grupo: string; item: string };
const SANGRIAS_SUBMENU: Sangrias = { grupo: "pl-7", item: "pl-[3.25rem]" };
const SANGRIAS_COMPLETO: Sangrias = { grupo: "pl-3", item: "pl-10" };

/**
 * Menú publicado por el módulo. `completo`: el módulo ocupa todo el menú lateral (sistema aparte, como el SGDEA),
 * sin el recuadro de submenú y con menos sangría.
 */
export function SubmenuModulo({ menu, completo = false }: { menu: MenuPublicado; completo?: boolean }) {
  const pathname = usePathname() ?? "";
  const { itemActivo, grupoActivo } = actividadMenu(pathname, menu.esItemActivo);
  const ordenados = [...menu.grupos.filter((g) => g.lado !== "derecha"), ...menu.grupos.filter((g) => g.lado === "derecha")];
  const sangrias = completo ? SANGRIAS_COMPLETO : SANGRIAS_SUBMENU;

  const fila = (g: GrupoMenu) => {
    if (g.items) return <Subgrupo key={g.label} grupo={g} activo={grupoActivo(g)} itemActivo={itemActivo} sangrias={sangrias} />;
    if (g.bloqueadoPara) {
      return (
        <li key={g.label}>
          <Bloqueado label={g.label} motivo={g.bloqueadoPara} sangria={sangrias.grupo} />
        </li>
      );
    }
    const Icon = g.icon;
    const act = grupoActivo(g);
    return (
      <li key={g.label}>
        <Link prefetch={false} href={g.href!} aria-current={act ? "page" : undefined} className={`${claseFila(act)} ${sangrias.grupo}`}>
          <Icon className="h-4 w-4 flex-none" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{g.label}</span>
          {g.insignia && <Contador insignia={g.insignia} />}
        </Link>
      </li>
    );
  };

  const bloques = agruparPorSeccion(ordenados);

  return (
    <ul className={completo ? "mx-2 space-y-0.5" : "mx-2 mt-0.5 rounded-md bg-black/15 py-1"}>
      {bloques.map((b, i) =>
        b.seccion ? (
          <Seccion key={b.seccion.titulo} seccion={b.seccion} activa={b.grupos.some(grupoActivo)} primera={i === 0} sangria={sangrias.grupo}>
            {b.grupos.map(fila)}
          </Seccion>
        ) : (
          b.grupos.map(fila)
        ),
      )}
    </ul>
  );
}

/** Junta los grupos seguidos que comparten sección, conservando el orden. */
export function agruparPorSeccion(grupos: GrupoMenu[]): { seccion?: SeccionMenu; grupos: GrupoMenu[] }[] {
  const bloques: { seccion?: SeccionMenu; grupos: GrupoMenu[] }[] = [];
  for (const g of grupos) {
    const ultimo = bloques[bloques.length - 1];
    if (ultimo && ultimo.seccion?.titulo === g.seccion?.titulo) ultimo.grupos.push(g);
    else bloques.push({ seccion: g.seccion, grupos: [g] });
  }
  return bloques;
}

function Seccion({
  seccion,
  activa,
  primera,
  sangria,
  children,
}: {
  seccion: SeccionMenu;
  activa: boolean;
  primera: boolean;
  sangria: string;
  children: ReactNode;
}) {
  // Una sección plegada siempre se muestra abierta si contiene la página actual.
  const [desplegada, setDesplegada] = useState(false);
  const abierta = !seccion.plegada || activa || desplegada;
  const titulo = `${sangria} ${primera ? "pt-1" : "pt-3"} pb-1 pr-4 text-[11px] font-semibold uppercase tracking-wider text-white/45`;

  return (
    <li>
      {seccion.plegada ? (
        <button type="button" aria-expanded={abierta} disabled={activa} onClick={() => setDesplegada((v) => !v)} className={`flex w-full items-center gap-2 hover:text-white/80 ${titulo}`}>
          <span className="flex-1 text-left">{seccion.titulo}</span>
          <IconChevronDown className={`h-3.5 w-3.5 flex-none transition-transform ${abierta ? "" : "-rotate-90"}`} stroke={1.75} aria-hidden />
        </button>
      ) : (
        <p className={titulo}>{seccion.titulo}</p>
      )}
      {abierta && <ul className="space-y-0.5">{children}</ul>}
    </li>
  );
}
