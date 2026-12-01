import "../src/lib/cargar-env";
import { readFileSync } from "node:fs";
import { cargarVisitasSinca } from "../src/lib/sinca-visitas";

// Uso: npm run sinca:visitas -- /ruta/visitas-sinca.txt
async function main() {
  const archivo = process.argv[2];
  if (!archivo) {
    console.error("Falta el archivo. Uso: npm run sinca:visitas -- /ruta/visitas-sinca.txt");
    process.exit(1);
  }
  const r = await cargarVisitasSinca(readFileSync(archivo, "utf8"));
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}

main();
