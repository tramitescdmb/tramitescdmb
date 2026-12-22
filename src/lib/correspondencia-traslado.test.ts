import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/permisos", () => ({
  puedeDistribuir: (p: { reparto?: boolean }) => Boolean(p.reparto),
  puedeAdministrarArchivo: (p: { archivo?: boolean }) => Boolean(p.archivo),
}));

import { motivoNoTrasladable, prellenadoDesdeComunicacion, puedeTrasladarATramite } from "@/lib/correspondencia-traslado";
import type { PermisosUsuario } from "@/lib/permisos";

const permisos = (x: Record<string, unknown>) => ({ esAdmin: false, ...x }) as unknown as PermisosUsuario;

describe("motivoNoTrasladable", () => {
  it("permite una recibida abierta sin expediente", () => {
    for (const estado of ["RADICADA", "EN_REPARTO", "ASIGNADA", "EN_TRAMITE", "INFORMACION_ADICIONAL_REQUERIDA"]) {
      expect(motivoNoTrasladable({ tipo: "RECIBIDA", estado, expedienteId: null })).toBeNull();
    }
  });
  it("rechaza enviadas, memorandos, cerradas, ya trasladadas o ya archivadas en un trámite", () => {
    expect(motivoNoTrasladable({ tipo: "ENVIADA", estado: "RADICADA", expedienteId: null })).toMatch(/recibida/);
    expect(motivoNoTrasladable({ tipo: "INTERNA", estado: "RADICADA", expedienteId: null })).toMatch(/recibida/);
    for (const estado of ["RESPONDIDA", "ARCHIVADA", "ANULADA"]) {
      expect(motivoNoTrasladable({ tipo: "RECIBIDA", estado, expedienteId: null })).toMatch(/cerrado/);
    }
    expect(motivoNoTrasladable({ tipo: "RECIBIDA", estado: "TRASLADADA_TRAMITE", expedienteId: "e1" })).toMatch(/ya se trasladó/);
    expect(motivoNoTrasladable({ tipo: "RECIBIDA", estado: "ASIGNADA", expedienteId: "e1" })).toMatch(/ya está archivada/);
  });
});

describe("puedeTrasladarATramite", () => {
  it("solo administrador y quien gestiona correspondencia o archivo", () => {
    expect(puedeTrasladarATramite(permisos({ esAdmin: true }))).toBe(true);
    expect(puedeTrasladarATramite(permisos({ reparto: true }))).toBe(true);
    expect(puedeTrasladarATramite(permisos({ archivo: true }))).toBe(true);
    expect(puedeTrasladarATramite(permisos({}))).toBe(false);
  });
});

describe("prellenadoDesdeComunicacion", () => {
  it("persona natural: parte el nombre y toma contacto y municipio", () => {
    const d = prellenadoDesdeComunicacion({
      terceroTipo: "NATURAL",
      terceroIdentificacion: " 91234567 ",
      terceroNombre: "Carlos Arturo Ávila Muñoz",
      terceroEmail: "carlos@ejemplo.com",
      terceroTelefono: "3001234567",
      terceroDireccion: "Calle 1 # 2-3",
      terceroMunicipio: "Floridablanca",
    });
    expect(d).toMatchObject({
      tipo: "NATURAL",
      identificacion: "91234567",
      nombres: "Carlos Arturo",
      apellidos: "Ávila Muñoz",
      razonSocial: "",
      email: "carlos@ejemplo.com",
      telefono: "3001234567",
      direccion: "Calle 1 # 2-3",
      municipioSolicitante: "Floridablanca",
      municipio: "",
      predioDireccion: "",
    });
  });
  it("persona jurídica con datos del tercero cuando la comunicación no los trae", () => {
    const d = prellenadoDesdeComunicacion({
      terceroTipo: "JURIDICA",
      terceroIdentificacion: "900123456-1",
      terceroNombre: "Empresa S.A.S.",
      terceroEmail: "no es correo",
      terceroTelefono: null,
      terceroDireccion: null,
      terceroMunicipio: null,
      tercero: { tipo: "JURIDICA", nombres: null, apellidos: null, razonSocial: "Empresa Ejemplo S.A.S.", email: null, celular: "3100000000", telefono: null, direccion: "Km 5 vía", ciudad: "Bogotá" },
    });
    expect(d.tipo).toBe("JURIDICA");
    expect(d.razonSocial).toBe("Empresa Ejemplo S.A.S.");
    expect(d.nombres).toBe("");
    expect(d.email).toBe("");
    expect(d.telefono).toBe("3100000000");
    expect(d.direccion).toBe("Km 5 vía");
    expect(d.municipioSolicitante).toBe("Fuera de la jurisdicción");
  });
});
