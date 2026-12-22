"use client";

import { Inbox, FileEdit, FilePen, Archive } from "lucide-react";
import { BarraModulo, type GrupoMenu } from "@/components/BarraModulo";

export type ConteoMemorandos = { porFirmar: number; porResponder: number; vencidos: number; sinLeer: number };

export type ConteoBorradores = { porRevisar: number; devueltos: number; enviados: number };

export function MemorandosTabs({ conteo, puedeEnviar, borradores }: { conteo: ConteoMemorandos; puedeEnviar: boolean; borradores: ConteoBorradores }) {
  const pendientesBorrador = borradores.porRevisar + borradores.devueltos;
  const insigniaBorradores =
    pendientesBorrador > 0
      ? { valor: pendientesBorrador, alerta: true, titulo: [borradores.porRevisar > 0 ? `${borradores.porRevisar} por revisar` : "", borradores.devueltos > 0 ? `${borradores.devueltos} devuelto(s) para corregir` : ""].filter(Boolean).join(", ") }
      : borradores.enviados > 0
        ? { valor: borradores.enviados, alerta: false, titulo: `${borradores.enviados} borrador(es) suyo(s) ya enviado(s)` }
        : undefined;
  const insignia =
    conteo.porFirmar > 0
      ? { valor: conteo.porFirmar, alerta: true, titulo: `${conteo.porFirmar} memorando(s) por firmar` }
      : conteo.porResponder > 0
      ? {
          valor: conteo.porResponder,
          alerta: conteo.vencidos > 0,
          titulo: `${conteo.porResponder} memorando(s) por responder${conteo.vencidos > 0 ? `, ${conteo.vencidos} con plazo vencido` : ""}`,
        }
      : { valor: conteo.sinLeer, alerta: false, titulo: `${conteo.sinLeer} memorando(s) sin leer` };
  const grupos: GrupoMenu[] = [
    { label: "Bandeja", icon: Inbox, href: "/memorandos", insignia, coincide: /^\/memorandos(\/(?!nuevo|borradores|expedientes)[^/]+)?$/ },
    // Quien no firma memorandos proyecta un borrador que revisa y firma quien está autorizado en su oficina.
    { label: puedeEnviar ? "Nuevo memorando" : "Nuevo borrador", icon: FileEdit, href: "/memorandos/nuevo", coincide: /^\/memorandos\/nuevo/ },
    { label: "Borradores", icon: FilePen, href: "/memorandos/borradores", insignia: insigniaBorradores, coincide: /^\/memorandos\/borradores/ },
    // Archivo propio del módulo: los memorandos no se archivan en el SGDEA.
    { label: "Expedientes", icon: Archive, href: "/memorandos/expedientes", coincide: /^\/memorandos\/expedientes/ },
  ];
  return <BarraModulo grupos={grupos} ariaLabel="Secciones de memorandos" />;
}
