"use client";

import { usePathname } from "next/navigation";
import { productoDeRuta } from "@/lib/tema-sgdea";

/** Nombre del producto en el que está la persona: el SGDEA se presenta aparte del SIC. */
export function NombreProducto() {
  return productoDeRuta(usePathname() ?? "") === "sgdea" ? "SGDEA — Sistema de Gestión de Documentos Electrónicos de Archivo" : "SIC CDMB";
}
