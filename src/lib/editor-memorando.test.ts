import { describe, expect, it } from "vitest";
import { bloquesCuerpo } from "@/lib/memorandos-formato";
import { htmlAMarkup, markupAHtml, type NodoEditor } from "@/lib/editor-memorando";

// Árbol mínimo tipo DOM para probar sin navegador.
const t = (texto: string): NodoEditor => ({ nodeType: 3, nodeName: "#text", textContent: texto, childNodes: [] });
const e = (nombre: string, hijos: NodoEditor[] = [], attrs: Record<string, string> = {}, style: NodoEditor["style"] = {}): NodoEditor => ({
  nodeType: 1,
  nodeName: nombre,
  textContent: null,
  childNodes: hijos,
  getAttribute: (n) => attrs[n] ?? null,
  style,
});
const raiz = (...hijos: NodoEditor[]) => e("DIV", hijos);
const IMG = "/api/memorandos/imagenes/2026-0f8fad5b-d9cb-469f-a165-70867728950e.png";

describe("editor del cuerpo del memorando", () => {
  it("negrilla, subrayado y las dos a la vez", () => {
    const html = raiz(t("Hola "), e("B", [t("mundo")]), t(" y "), e("U", [t("algo")]), t(" "), e("B", [e("U", [t("ambos")])]));
    const md = htmlAMarkup(html);
    expect(md).toBe("Hola **mundo** y ++algo++ **++ambos++**");
    expect(bloquesCuerpo(md)[0]).toEqual({
      tipo: "parrafo",
      lineas: [[
        { texto: "Hola ", negrilla: false },
        { texto: "mundo", negrilla: true },
        { texto: " y ", negrilla: false },
        { texto: "algo", negrilla: false, subrayado: true },
        { texto: " ", negrilla: false },
        { texto: "ambos", negrilla: true, subrayado: true },
      ]],
    });
  });

  it("renglones y párrafos como en el editor (div por renglón, renglón vacío separa párrafos)", () => {
    const html = raiz(t("Primero"), e("DIV", [t("segundo")]), e("DIV", [e("BR")]), e("DIV", [t("Otro párrafo")]));
    expect(htmlAMarkup(html)).toBe("Primero\nsegundo\n\nOtro párrafo");
  });

  it("negrilla por estilo (al pegar) y espacios fuera de las marcas", () => {
    const html = raiz(e("SPAN", [t(" fuerte ")], {}, { fontWeight: "700" }), e("SPAN", [t("raya")], {}, { textDecorationLine: "underline" }));
    expect(htmlAMarkup(html)).toBe(" **fuerte** ++raya++");
  });

  it("tablas: celdas con formato, sin barras dentro; dos tablas seguidas no se unen", () => {
    const tabla = (a: string) => e("TABLE", [e("TBODY", [e("TR", [e("TD", [e("B", [t(a)])]), e("TD", [t("x|y")])]), e("TR", [e("TD", [e("BR")]), e("TD", [t("2")])])])]);
    const md = htmlAMarkup(raiz(t("Antes"), tabla("A"), tabla("B"), e("DIV", [t("Después")])));
    expect(md).toBe("Antes\n| **A** | x/y |\n|   | 2 |\n\n| **B** | x/y |\n|   | 2 |\nDespués");
    expect(bloquesCuerpo(md).map((b) => b.tipo)).toEqual(["parrafo", "tabla", "tabla", "parrafo"]);
  });

  it("solo imágenes del módulo; se descartan scripts, estilos e imágenes externas", () => {
    const html = raiz(
      e("DIV", [t("Texto")]),
      e("DIV", [e("IMG", [], { src: `https://192.168.7.61${IMG}` })]),
      e("IMG", [], { src: "https://otro.sitio/x.png" }),
      e("SCRIPT", [t("alert(1)")]),
      e("DIV", [t("Fin")])
    );
    const md = htmlAMarkup(html);
    expect(md).toBe(`Texto\n![imagen](${IMG})\nFin`);
    expect(bloquesCuerpo(md)).toEqual([
      { tipo: "parrafo", lineas: [[{ texto: "Texto", negrilla: false }]] },
      { tipo: "imagen", src: IMG },
      { tipo: "parrafo", lineas: [[{ texto: "Fin", negrilla: false }]] },
    ]);
    expect(bloquesCuerpo("![x](https://otro.sitio/x.png)")[0]!.tipo).toBe("parrafo");
  });

  it("del texto al editor: escapa HTML y arma tablas e imágenes; ida y vuelta conserva el texto", () => {
    const md = `Hola <script>x</script> **negro** ++sub++\n\n| A | B |\n|---|---|\n| 1 | 2 |\n![imagen](${IMG})`;
    const html = markupAHtml(md);
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("<b>negro</b>");
    expect(html).toContain("<u>sub</u>");
    expect(html).toContain('<table class="tabla-memorando">');
    expect(html).toContain(`<img src="${IMG}"`);
    expect(html.endsWith("<div><br></div>")).toBe(true);
  });

  it("un memorando anterior en texto plano no cambia", () => {
    const viejo = "Señor jefe:\nfirma: ________\n\n3 + 4 = 7";
    expect(bloquesCuerpo(viejo)).toEqual([
      { tipo: "parrafo", lineas: [[{ texto: "Señor jefe:", negrilla: false }], [{ texto: "firma: ________", negrilla: false }]] },
      { tipo: "parrafo", lineas: [[{ texto: "3 + 4 = 7", negrilla: false }]] },
    ]);
  });
});
