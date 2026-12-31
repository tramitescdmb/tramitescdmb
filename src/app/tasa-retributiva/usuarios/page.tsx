import Link from "next/link";
import { Users } from "lucide-react";
import { CabeceraTablero, Chip } from "@/components/tablero";
import { Paginador } from "@/components/Paginador";
import { FiltrosTasa } from "@/components/tasa-retributiva/FiltrosTasa";
import { SinAccesoTasa, SinDatosTasa } from "@/components/tasa-retributiva/partes";
import { accesoTasa } from "@/lib/tasa-retributiva-acceso";
import { RUTA_TASA, agrupar, anioElegido, aniosTasa, coincideUsuario, nombreLugar, puntosDelAnio, usuariosTasa } from "@/lib/tasa-retributiva-datos";
import { fijo, numero, pesosEnteros } from "@/lib/tasa-retributiva";

export const dynamic = "force-dynamic";
const POR_PAGINA = 25;

export default async function UsuariosTasaPage({ searchParams }: { searchParams: Promise<{ anio?: string; municipio?: string; q?: string; page?: string }> }) {
  const acceso = await accesoTasa();
  if (!acceso.ver) return <SinAccesoTasa />;
  const sp = await searchParams;
  const anios = await aniosTasa();
  const anio = anioElegido(anios, sp.anio);
  if (anio === null) return <SinDatosTasa cargar={acceso.cargar} />;

  const todos = await puntosDelAnio(anio);
  const municipios = agrupar(todos, (p) => p.municipio ?? "-", (p) => nombreLugar(p.municipio));
  const municipio = municipios.find((m) => m.clave === sp.municipio)?.clave;
  const q = (sp.q ?? "").trim();
  const usuarios = usuariosTasa(municipio ? todos.filter((p) => (p.municipio ?? "-") === municipio) : todos).filter((u) => !q || coincideUsuario(u, q));
  const max = Math.max(...usuarios.map((u) => u.valor), 1);
  const totalPaginas = Math.max(1, Math.ceil(usuarios.length / POR_PAGINA));
  const pagina = Math.min(totalPaginas, Math.max(1, Math.trunc(Number(sp.page)) || 1));
  const hrefPagina = (p: number) => {
    const s = new URLSearchParams({ anio: String(anio) });
    if (municipio) s.set("municipio", municipio);
    if (q) s.set("q", q);
    if (p > 1) s.set("page", String(p));
    return `${RUTA_TASA}/usuarios?${s}`;
  };

  return (
    <div className="space-y-3">
      <CabeceraTablero icon={Users} titulo="Usuarios y puntos de vertimiento" contador={usuarios.length} descripcion={`Quiénes pagan la tasa retributiva de ${anio} y cuánto. Abra un usuario para ver sus puntos.`} />
      <FiltrosTasa
        ruta={`${RUTA_TASA}/usuarios`}
        anio={anio}
        anios={anios.map((a) => a.anio)}
        municipio={municipio ?? ""}
        municipios={municipios.map((m) => ({ valor: m.clave, etiqueta: m.etiqueta })).sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"))}
        buscar={q}
      />
      <div className="overflow-hidden rounded-md border border-stone-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-left text-xs font-medium text-stone-600">
                <th className="w-[34%] px-4 py-2.5">Usuario</th>
                <th className="px-2 py-2.5">Municipio</th>
                <th className="px-2 py-2.5 text-right">Puntos</th>
                <th className="px-2 py-2.5 text-right">DBO5 (kg/año)</th>
                <th className="px-2 py-2.5 text-right">SST (kg/año)</th>
                <th className="px-2 py-2.5 text-right">Factor regional</th>
                <th className="w-[17%] px-4 py-2.5 text-right">Valor facturado</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA).map((u) => {
                const incompleto = u.sinDetalle > 0;
                return (
                  <tr key={u.clave} className="border-b border-stone-100 hover:bg-stone-50">
                    <td className="px-4 py-2.5">
                      <Link href={`${RUTA_TASA}/usuarios/${u.clave}?anio=${anio}`} className="font-medium text-cdmb-700 hover:underline">{u.etiqueta}</Link>
                      {incompleto && <span className="ml-2"><Chip tono="ambar">Valor corregido</Chip></span>}
                    </td>
                    <td className="px-2 py-2.5 text-stone-700">{u.municipios.length > 2 ? `${u.municipios.length} municipios` : u.municipios.join(", ")}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{u.puntos}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{incompleto ? "Por cargar" : numero(u.dbo5, 0)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{incompleto ? "Por cargar" : numero(u.sst, 0)}</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">
                      {u.factorMin === null ? "Por cargar" : u.factorMin === u.factorMax ? fijo(u.factorMin) : `${fijo(u.factorMin)} a ${fijo(u.factorMax!)}`}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className="font-semibold tabular-nums text-stone-900">{pesosEnteros(u.valor)}</span>
                      <span className="mt-1 flex h-1.5 justify-end rounded-full bg-stone-100" aria-hidden>
                        <span className="block rounded-full" style={{ width: `${Math.max((u.valor / max) * 100, 0.5)}%`, backgroundColor: "rgb(var(--marca-300))" }} />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {usuarios.length === 0 && <p className="px-4 py-10 text-center text-sm text-stone-500">Ningún usuario coincide con la búsqueda.</p>}
        <Paginador paginaActual={pagina} totalPaginas={totalPaginas} total={usuarios.length} porPagina={POR_PAGINA} hrefPagina={hrefPagina} />
      </div>
    </div>
  );
}
