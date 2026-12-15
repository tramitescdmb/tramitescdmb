"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { GrupoMenu, ItemMenu } from "@/components/BarraModulo";

export type MenuPublicado = { grupos: GrupoMenu[]; esItemActivo?: (item: ItemMenu, pathname: string) => boolean };

type Contexto = {
  menu: MenuPublicado | null;
  publicar: (menu: MenuPublicado | null) => void;
  expandido: boolean;
  setExpandido: (valor: boolean) => void;
};

const MenuModuloContext = createContext<Contexto>({ menu: null, publicar: () => {}, expandido: false, setExpandido: () => {} });

const CLAVE = "menu-lateral";

export function ProveedorMenuModulo({ children }: { children: ReactNode }) {
  const [menu, publicar] = useState<MenuPublicado | null>(null);
  const [expandido, setEstado] = useState(true);
  const actual = useRef(true);
  useEffect(() => {
    actual.current = expandido;
  }, [expandido]);

  useEffect(() => {
    // Primero lo guardado en el perfil (atributo que pone el layout), luego lo de este navegador.
    const delPerfil = document.documentElement.dataset.menuContraido;
    try {
      if (delPerfil ? delPerfil === "1" : localStorage.getItem(CLAVE) === "contraido") setEstado(false);
    } catch {}
  }, []);

  function setExpandido(valor: boolean) {
    setEstado(valor);
    try {
      localStorage.setItem(CLAVE, valor ? "expandido" : "contraido");
    } catch {}
    document.documentElement.dataset.menuContraido = valor ? "0" : "1";
    window.dispatchEvent(new CustomEvent("preferencias:menu", { detail: { contraido: !valor } }));
  }

  // Atajo de teclado «contraer o expandir el menú» (panel de accesibilidad).
  useEffect(() => {
    const alternar = () => setExpandido(!actual.current);
    window.addEventListener("atajo:menu", alternar);
    return () => window.removeEventListener("atajo:menu", alternar);
  }, []);

  return <MenuModuloContext.Provider value={{ menu, publicar, expandido, setExpandido }}>{children}</MenuModuloContext.Provider>;
}

export function useMenuModulo() {
  return useContext(MenuModuloContext);
}

function firma(grupos: GrupoMenu[]) {
  return JSON.stringify(
    grupos.map((g) => [g.seccion?.titulo, g.label, g.href, g.bloqueadoPara, g.insignia, (g.items ?? []).map((i) => [i.href, i.label, i.separador, i.bloqueadoPara, i.insignia])])
  );
}

export function usePublicarMenu(menu: MenuPublicado) {
  const { publicar } = useMenuModulo();
  const clave = firma(menu.grupos);
  useEffect(() => {
    publicar(menu);
    return () => publicar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, publicar]);
}
