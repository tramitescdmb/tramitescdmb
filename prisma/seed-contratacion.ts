import "../src/lib/cargar-env";
import { type ModalidadSeleccion, type EtapaContratacion, type CausalContratacionDirecta, type Prisma } from "@/generated/prisma/client";
import { crearPrismaClient } from "../src/lib/db";
import requisitosJson from "../data/contratacion/requisitos.json";

const db = crearPrismaClient();

type RequisitoJson = {
  modalidadSeleccion: ModalidadSeleccion | null;
  etapa: EtapaContratacion;
  orden: number;
  nombre: string;
  codigoFormato: string | null;
  obligatorio: boolean;
  gestionadoEnSecop?: boolean;
  notaOrigenExterno?: string;
  fuente: string;
  aplicaTipoContrato?: "TODOS" | "SOLO_OBRA" | "EXCEPTO_OBRA";
  causalContratacionDirecta?: CausalContratacionDirecta;
};

const requisitos = requisitosJson as RequisitoJson[];

async function main() {
  await db.requisitoDocumentoContratacion.deleteMany({});
  await db.requisitoDocumentoContratacion.createMany({
    data: requisitos satisfies Prisma.RequisitoDocumentoContratacionCreateManyInput[],
  });
  const total = await db.requisitoDocumentoContratacion.count();
  console.log(`Catálogo de Contratación sembrado: ${total} requisitos.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
