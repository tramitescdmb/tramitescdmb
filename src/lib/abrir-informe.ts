/**
 * Abre un informe HTML de los visores en una pestaña nueva, listo para «Imprimir / Guardar como PDF».
 * Si el navegador bloquea la ventana emergente, se descarga el mismo archivo para abrirlo a mano.
 */
export function abrirInformeHtml(html: string, nombreArchivo: string): "abierto" | "descargado" {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const ventana = window.open(url, "_blank");
  if (ventana) {
    // La pestaña nueva ya tomó el documento; se libera la URL después de que cargue.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return "abierto";
  }
  const a = Object.assign(document.createElement("a"), { href: url, download: nombreArchivo });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "descargado";
}
