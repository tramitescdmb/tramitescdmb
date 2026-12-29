import katex from "katex";
import "katex/dist/katex.min.css";

/** Las fuentes van con la aplicación para que la fórmula se vea igual en cualquier equipo y en el PDF. Solo recibe LaTeX del código, nunca texto de usuarios. */
export function Formula({ latex }: { latex: string }) {
  return (
    <div
      className="overflow-x-auto py-2 text-sm text-stone-900 [&_.katex-display]:my-0 [&_.katex]:text-[1.1em]"
      dangerouslySetInnerHTML={{ __html: katex.renderToString(latex, { displayMode: true, throwOnError: false }) }}
    />
  );
}
