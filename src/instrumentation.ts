/**
 * Se ejecuta una vez, al arrancar el servidor. Node abandona a los 250 ms el intento de conexión con cada dirección de un
 * servidor externo. Desde la red de la CDMB, conectar con la NASA puede tardar más, y la consulta fallaba con ETIMEDOUT.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") (await import("node:net")).setDefaultAutoSelectFamilyAttemptTimeout(5000);
}
