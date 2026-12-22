/** Lectura técnica de las cifras de la consulta. No se muestra si no hay nada que decir. */
export function Comentario({ parrafos }: { parrafos: string[] }) {
  if (parrafos.length === 0) return null;
  return (
    <section className="break-inside-avoid rounded-md border border-stone-200 bg-white px-5 py-4">
      <h2 className="text-sm font-semibold text-stone-900">Comentario técnico</h2>
      <div className="mt-1.5 space-y-1.5 text-sm leading-relaxed text-stone-700">
        {parrafos.map((t) => (
          <p key={t}>{t}</p>
        ))}
      </div>
    </section>
  );
}
