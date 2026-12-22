# Red de monitoreo: carga desde Oracle

`extraer-red-monitoreo.sh` corre en el servidor Oracle de la CDMB y copia a la plataforma las estaciones y los
datos diarios de calidad del aire (`CAI_*`), corrientes (`MDC_*`) e hidrometeorología (`RHC_*`). Solo consulta.

- La primera vez se define `RED_DESDE=1979-01-01`. Después basta con la corrida normal (últimos 120 días).
- Automático: con `RED_AUTOMATICO=1` en el crontab, cada diez minutos el programa pregunta a la plataforma si debe extraer. La
  respuesta es sí una vez al día, desde las 5:00 a. m., y cuando alguien usa el botón de `/red-monitoreo/sincronizacion`. Si no hay
  nada pendiente, no consulta Oracle. Después de un error espera una hora y suspende los reintentos del día al tercer fallo.
- `RED_CONF` señala un archivo de variables con permisos 600 en el servidor Oracle. No se sube al repositorio.
- Oracle se busca en `192.168.7.40:1521`, donde escucha; en `127.0.0.1` no responde. Se cambia con `RED_ORACLE_HOST`.
- En `martin` la tarea programada está en `/etc/cron.d/red-monitoreo` y la salida en `/root/red-monitoreo.log`.
- `RED_SOLO_ARCHIVO=1` deja el resultado en un archivo para revisarlo sin enviar nada.
- El uso está en el encabezado del programa. La clave de Oracle se escribe en el momento, no se guarda aquí.

El tablero queda en `/red-monitoreo/tablero`, la consulta en `/red-monitoreo` y la minería en `/red-monitoreo/mineria`. En Administración → Módulos
hay dos casillas: «Red de monitoreo» lo habilita para los funcionarios que tengan un rol del módulo (Consulta o Analista) y «Red de monitoreo — Consulta pública» lo abre a la
ciudadanía. Ambas empiezan desmarcadas; los administradores siempre pueden entrar por la dirección.

## Criterios

- Aire: se usa `CAI_DEPURAR` (un registro por día con sus 24 horas). Un día con menos de 18 horas válidas se
  grafica con aviso y no entra al ICA ni al resumen mensual.
- El resumen mensual solo incluye meses con datos en al menos el 75 % de los días.
- El ICA redondea la concentración al entero, igual que los reportes semanales del SVCA.
- Los límites de PM2.5 (37) y PM10 (75) son los de la Resolución 2254 de 2017 para 24 horas; la tabla de normas de
  Oracle trae otro valor para PM2.5.
- Los parámetros con `unidad: null` en `src/lib/red-monitoreo.ts` solo los ve el administrador hasta confirmar la unidad.
- Minería: la tendencia usa Mann-Kendall (95 %) y la pendiente de Sen, con cinco años o más. Los valores atípicos se marcan
  con mediana y MAD (|z| ≥ 3,5), igual que en la minería de SINCA 1.0.
- Corrientes: solo puntos de la red de calidad y de ordenamiento (`CAL` y `ORD`).
