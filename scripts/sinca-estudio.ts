import "../src/lib/cargar-env";
import { cargarSolicitudesEstudio } from "../src/lib/sinca-estudio";

// Uso (en la VM): npm run sinca:estudio
// Solo lee el API de SINCA; reemplaza la tabla de consulta «SINCA en estudio» del SIC.
async function main() {
  console.log("Leyendo solicitudes del API de SINCA (solo lectura, tarda unos minutos)…");
  const r = await cargarSolicitudesEstudio((pagina, ultima) => process.stdout.write(`\r  página ${pagina} de ${ultima}   `));
  process.stdout.write("\n");
  console.log(JSON.stringify(r, null, 2));
  console.log(r.ok ? "OK: cargadas las solicitudes en Estudio." : `NO SE CARGÓ: ${r.error}`);
  process.exit(r.ok ? 0 : 1);
}

main();
