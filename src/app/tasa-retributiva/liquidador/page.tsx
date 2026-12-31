import { Calculator } from "lucide-react";
import { CabeceraTablero } from "@/components/tablero";
import { BotonImprimir } from "@/components/BotonImprimir";
import { SinAccesoTasa } from "@/components/tasa-retributiva/partes";
import { Liquidador } from "@/components/tasa-retributiva/Liquidador";
import { accesoTasa } from "@/lib/tasa-retributiva-acceso";
import { aniosTasa, entradaDesdePunto, etiquetaPunto, puntoTasa, puntosDelAnio } from "@/lib/tasa-retributiva-datos";
import { SIN_AVANCES, TARIFAS, type EntradaLiquidacion } from "@/lib/tasa-retributiva";

export const dynamic = "force-dynamic";

export default async function LiquidadorTasaPage({ searchParams }: { searchParams: Promise<{ punto?: string }> }) {
  if (!(await accesoTasa()).ver) return <SinAccesoTasa />;
  const { punto: id } = await searchParams;
  const [anios, elegido] = await Promise.all([aniosTasa(), id ? puntoTasa(id) : null]);
  const entrada = elegido ? entradaDesdePunto(elegido) : null;
  const punto = entrada ? elegido : null;
  const anio = punto?.anio ?? anios[0]?.anio;
  // Solo los puntos con detalle completo: a los demás les falta la carga con la que se facturaron.
  const puntos = (anio ? await puntosDelAnio(anio) : []).filter((p) => p.factor !== null);
  const usuarios = [...Map.groupBy(puntos, (p) => p.usuarioClave)]
    .map(([clave, propios]) => ({ clave, nombre: propios[0]!.usuario, puntos: propios.map((p) => ({ id: p.id, etiqueta: etiquetaPunto(p) })) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const tarifas = puntos[0] ? { dbo5: puntos[0].tarifaDbo5, sst: puntos[0].tarifaSst } : TARIFAS[2025]!;
  const vacia: EntradaLiquidacion = {
    metodo: "CARACTERIZACION",
    meses: 12,
    dias: 30.4,
    horas: 24,
    caudal: 0,
    dbo5: 0,
    sst: 0,
    habitantes: 0,
    factorHabitante: 50,
    ica: 0.5,
    caudalVertido: 0,
    caudalRio: 0,
    dbo5Relacion: 0,
    dqo: 0,
    ccm: 1,
    cnbi: 5.5,
    prestador: false,
    avances: SIN_AVANCES,
    tarifaDbo5: tarifas.dbo5,
    tarifaSst: tarifas.sst,
  };

  return (
    <div className="space-y-3">
      <CabeceraTablero
        icon={Calculator}
        titulo="Liquidador de tasa retributiva"
        descripcion={punto ? <>{`${punto.usuario}, ${etiquetaPunto(punto)}, ${punto.anio}`}</> : "Calcula el valor de un punto de vertimiento con los datos que se escriban."}
        acciones={<BotonImprimir variante="secundario" />}
      />
      <Liquidador key={punto?.id ?? "propio"} usuarios={usuarios} usuarioInicial={punto?.usuarioClave ?? ""} puntoInicial={punto?.id ?? ""} entrada={entrada ?? vacia} facturado={punto?.valor ?? null} />
    </div>
  );
}
