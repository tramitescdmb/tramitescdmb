# Red de monitoreo: carga desde Oracle

`extraer-red-monitoreo.sh` corre en el servidor Oracle de la CDMB y copia a la plataforma las estaciones y los
datos diarios de calidad del aire (`CAI_*`), corrientes (`MDC_*`) e hidrometeorología (`RHC_*`). Solo consulta.

- La primera vez se define `RED_DESDE=1979-01-01`. Después basta con la corrida normal (últimos 120 días).
- `RED_SOLO_ARCHIVO=1` deja el resultado en un archivo para revisarlo sin enviar nada.
- El uso está en el encabezado del programa. La clave de Oracle se escribe en el momento, no se guarda aquí.

La consulta queda en `/red-monitoreo`. Solo la ven los administradores hasta marcar «Red de monitoreo — Consulta
pública» en Administración → Módulos.

## Criterios

- Aire: se usa `CAI_DEPURAR` (un registro por día con sus 24 horas). Un día con menos de 18 horas válidas se
  grafica con aviso y no entra al ICA ni al resumen mensual.
- El resumen mensual solo incluye meses con datos en al menos el 75 % de los días.
- El ICA redondea la concentración al entero, igual que los reportes semanales del SVCA.
- Los límites de PM2.5 (37) y PM10 (75) son los de la Resolución 2254 de 2017 para 24 horas; la tabla de normas de
  Oracle trae otro valor para PM2.5.
- Los parámetros con `unidad: null` en `src/lib/red-monitoreo.ts` solo los ve el administrador hasta confirmar la unidad.
- Corrientes: solo puntos de la red de calidad y de ordenamiento (`CAL` y `ORD`).
