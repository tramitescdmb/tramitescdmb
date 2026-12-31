"use client";

import { Calculator, LayoutDashboard, Upload, Users } from "lucide-react";
import { BarraModulo, type GrupoMenu } from "@/components/BarraModulo";
import { MigaModulo, type RutaMiga } from "@/components/MigaModulo";
import { NOMBRE_INSTRUMENTOS } from "@/lib/instrumentos";

/** Cada tasa es un bloque del menú del módulo. */
const TASA = { titulo: "Tasa retributiva" };

export function TasaTabs({ carga }: { carga: boolean }) {
  const grupos: GrupoMenu[] = [
    { label: "Tablero", icon: LayoutDashboard, seccion: TASA, href: "/tasa-retributiva", coincide: /^\/tasa-retributiva$/ },
    { label: "Usuarios y puntos", icon: Users, seccion: TASA, href: "/tasa-retributiva/usuarios", coincide: /^\/tasa-retributiva\/(usuarios|puntos)/ },
    { label: "Liquidador", icon: Calculator, seccion: TASA, href: "/tasa-retributiva/liquidador" },
    ...(carga ? [{ label: "Cargar informes", icon: Upload, seccion: TASA, href: "/tasa-retributiva/cargar" }] : []),
  ];
  return <BarraModulo grupos={grupos} ariaLabel={`Secciones de ${NOMBRE_INSTRUMENTOS}`} />;
}

const RUTAS: RutaMiga[] = [
  { re: /^\/tasa-retributiva\/usuarios\/[^/]+/, trail: ["Tasa retributiva", "Usuarios y puntos", "Usuario"] },
  { re: /^\/tasa-retributiva\/usuarios/, trail: ["Tasa retributiva", "Usuarios y puntos"] },
  { re: /^\/tasa-retributiva\/puntos/, trail: ["Tasa retributiva", "Usuarios y puntos", "Punto de vertimiento"] },
  { re: /^\/tasa-retributiva\/liquidador/, trail: ["Tasa retributiva", "Liquidador"] },
  { re: /^\/tasa-retributiva\/cargar/, trail: ["Tasa retributiva", "Cargar informes"] },
  { re: /^\/tasa-retributiva/, trail: ["Tasa retributiva", "Tablero"] },
];

export function MigaTasa() {
  return <MigaModulo inicio={{ label: NOMBRE_INSTRUMENTOS, href: "/tasa-retributiva" }} inicioGrupo={{ "Tasa retributiva": "/tasa-retributiva", "Usuarios y puntos": "/tasa-retributiva/usuarios" }} rutas={RUTAS} />;
}
