import Link from "next/link";
import { cifra, mayuscula } from "@/components/ambiente/PaginaAmbiente";
import { MODULOS_AMBIENTE, NOMBRE_AMBIENTE, RUTA_AMBIENTE, type ModuloAmbiente } from "@/lib/ambiente";
import { accesoAmbiente, HECTAREAS, resumenAire, resumenLluvia, resumenSismos, riosPublicos } from "@/lib/ambiente-datos";
import { diaColombia } from "@/lib/red-monitoreo-sismos";
import { nombreMes } from "@/lib/red-monitoreo-satelite-calculos";

export default async function AmbientePage() {
  if (!(await accesoAmbiente()).puede) return null;
  const [aire, lluvia, sismos] = await Promise.all([resumenAire(), resumenLluvia(), resumenSismos()]);
  const mes = (m: string | undefined) => m && mayuscula(nombreMes(m));
  const pie: Record<ModuloAmbiente, string | undefined> = {
    aire: mes(aire?.mes),
    agua: `${riosPublicos().length} ríos`,
    clima: mes(lluvia?.mes),
    sismos: sismos?.sismos[0] && mes(diaColombia(sismos.sismos[0].fecha).slice(0, 7)),
    naturaleza: `${cifra(HECTAREAS.total)} hectáreas`,
    aprenda: "Guía corta",
  };
  return (
    <>
      <section className="relative h-72 overflow-hidden sm:h-80">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/ambiente/img/portada.svg" alt="" className="absolute inset-0 h-full w-full object-cover object-bottom" />
        <div className="relative mx-auto max-w-6xl px-4 pt-9 sm:px-6 sm:pt-14">
          <h1 className="text-4xl font-bold tracking-tight text-cdmb-900 sm:text-6xl">{NOMBRE_AMBIENTE}</h1>
          <p className="mt-3 max-w-md text-lg leading-snug text-cdmb-900 sm:text-xl">El aire, el agua, el clima y la naturaleza de los 13 municipios de la CDMB.</p>
        </div>
      </section>
      <ul className="relative mx-auto -mt-10 grid max-w-6xl grid-cols-2 gap-3 px-4 sm:gap-5 sm:px-6 lg:grid-cols-3">
        {MODULOS_AMBIENTE.map((m) => (
          <li key={m.clave}>
            <Link prefetch={false} href={`${RUTA_AMBIENTE}/${m.clave}`} className="group flex h-full flex-col overflow-hidden rounded-xl bg-white shadow-[0_2px_10px_#0b4a3618] transition-shadow hover:shadow-[0_6px_20px_#0b4a3630]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/ambiente/img/${m.clave}.svg`} alt="" className="block aspect-[400/190] w-full" />
              <span className="flex flex-1 flex-col p-3 sm:p-5">
                <span className="text-lg font-bold text-cdmb-900 group-hover:underline sm:text-2xl">{m.nombre}</span>
                <span className="mt-1 text-sm leading-snug text-stone-600 sm:text-base">{m.texto}</span>
                {pie[m.clave] && <span className="mt-auto pt-3 text-sm font-semibold text-cdmb-700">{pie[m.clave]}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
