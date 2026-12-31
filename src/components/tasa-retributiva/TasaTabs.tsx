"use client";

import { Calculator, LayoutDashboard, Upload, Users } from "lucide-react";
import { BarraModulo, type GrupoMenu } from "@/components/BarraModulo";
import { MigaModulo, type RutaMiga } from "@/components/MigaModulo";

export function TasaTabs({ carga }: { carga: boolean }) {
  const grupos: GrupoMenu[] = [
    { label: "Tablero", icon: LayoutDashboard, href: "/tasa-retributiva", coincide: /^\/tasa-retributiva$/ },
    { label: "Usuarios y puntos", icon: Users, href: "/tasa-retributiva/usuarios", coincide: /^\/tasa-retributiva\/(usuarios|puntos)/ },
    { label: "Liquidador", icon: Calculator, href: "/tasa-retributiva/liquidador" },
    ...(carga ? [{ label: "Cargar informes", icon: Upload, href: "/tasa-retributiva/cargar" }] : []),
  ];
  return <BarraModulo grupos={grupos} ariaLabel="Secciones de tasa retributiva" />;
}

const RUTAS: RutaMiga[] = [
  { re: /^\/tasa-retributiva\/usuarios\/[^/]+/, trail: ["Usuarios y puntos", "Usuario"] },
  { re: /^\/tasa-retributiva\/usuarios/, trail: ["Usuarios y puntos"] },
  { re: /^\/tasa-retributiva\/puntos/, trail: ["Usuarios y puntos", "Punto de vertimiento"] },
  { re: /^\/tasa-retributiva\/liquidador/, trail: ["Liquidador"] },
  { re: /^\/tasa-retributiva\/cargar/, trail: ["Cargar informes"] },
  { re: /^\/tasa-retributiva/, trail: ["Tablero"] },
];

export function MigaTasa() {
  return <MigaModulo inicio={{ label: "Tasa retributiva", href: "/tasa-retributiva" }} inicioGrupo={{ "Usuarios y puntos": "/tasa-retributiva/usuarios" }} rutas={RUTAS} />;
}
