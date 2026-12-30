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
- `contar-red-monitoreo.sh` cuenta en Oracle los registros y las fechas de cada consulta, y las demás tablas `CAI_`, `MDC_` y `RHC_` con fechas.
- `RED_SOLO_ARCHIVO=1` deja el resultado en un archivo para revisarlo sin enviar nada.
- El uso está en el encabezado del programa. La clave de Oracle se escribe en el momento, no se guarda aquí.

El tablero queda en `/red-monitoreo/tablero`, la consulta en `/red-monitoreo`, la minería en `/red-monitoreo/mineria`, los informes del SVCA en Word en `/red-monitoreo/informes` y el estado de la red (días con dato válido y mediciones que dejaron de reportar, con aviso por correo al administrador al cerrar la sincronización) en `/red-monitoreo/estado`. El recorrido de cada río, con el cumplimiento de los objetivos de calidad por tramo, queda en `/red-monitoreo/rios`; los tramos, los objetivos y las coordenadas
de los puntos salen de los informes de la CDMB y están en `src/lib/red-monitoreo-rios.ts`. En Administración → Módulos
hay dos casillas: «Red de monitoreo» lo habilita para los funcionarios que tengan un rol del módulo (Consulta o Analista) y «Red de monitoreo — Consulta pública» lo abre a la
ciudadanía. Ambas empiezan desmarcadas; los administradores siempre pueden entrar por la dirección.

`incendios-historicos.mjs` arma el archivo de incendios detectados por satélite (NASA FIRMS, NOAA-20) que usan «Pronóstico del aire» e
«Incendios y calidad del aire». Se corre una vez al año, cuando la NASA publica el año anterior:
`node scripts/red-monitoreo/incendios-historicos.mjs 2022 2026`.
Cuenta los de los 13 municipios de la jurisdicción y los que ocurren hasta 300 km de su límite. Requiere Node 22.18 o posterior.

El año en curso lo lee la aplicación: sin clave, solo los últimos siete días; con `FIRMS_MAP_KEY` en el `.env` (gratuita, en
https://firms.modaps.eosdis.nasa.gov/api/map_key/), todo lo que va del año.

## Criterios

- Aire: se usa `CAI_DEPURAR` (un registro por día con sus 24 horas). Un día con menos de 18 horas válidas se
  grafica con aviso y no entra al ICA ni al resumen mensual.
- El resumen mensual solo incluye meses con datos en al menos el 75 % de los días.
- El ICA redondea la concentración al entero, igual que los reportes semanales del SVCA.
- Los límites de PM2.5 (37) y PM10 (75) son los de la Resolución 2254 de 2017 para 24 horas; la tabla de normas de
  Oracle trae otro valor para PM2.5.
- Los parámetros con `unidad: null` en `src/lib/red-monitoreo.ts` solo los ve el administrador hasta confirmar la unidad.
- Periodos: tablero, consulta y minería aceptan fechas libres y accesos rápidos. Los accesos se cuentan hacia atrás desde el
  último dato de la serie, no desde hoy, porque hay series que terminaron hace años.
- Corrientes: en el tablero cada punto se clasifica con la mediana de sus muestras en el periodo.
- Minería: cada tarjeta indica el algoritmo, el resultado y su interpretación (`src/lib/red-monitoreo-lecturas.ts`).
  Tendencia: Mann-Kendall (95 %) y pendiente de Sen, con cinco años o más. Mes: Kruskal-Wallis. Día de la semana: Friedman por
  semanas completas. Lluvia: Mann-Whitney. Atípicos: mediana y MAD (|z| ≥ 3,5), igual que en la minería de SINCA 1.0.
  Comparación de estaciones: k-medias con tres grupos; si los valores difieren más de 100 veces, sobre el logaritmo.
- Hidrometeorología: las tablas `RHC_*` tienen lluvia hasta enero de 2011 y temperatura y humedad hasta junio de 2003. Desde 2010
  esos datos los registran las estaciones automáticas, que Oracle guarda en `CAI_DEPURAR`. Se cargan también en esta red con el
  código de la estación precedido de «A» (`RHC:A10`), y siguen en calidad del aire para el análisis de lluvia y partículas.
- Corrientes: solo puntos de la red de calidad y de ordenamiento (`CAL` y `ORD`).

## Sismos

`sismos-observatorio.py` corre en el servidor del observatorio sismológico, como root. Solo lee el archivo de señales, el
inventario de la base del sistema sísmico y el catálogo del USGS, y envía a la plataforma el resumen que muestra
«Panorama → Sismos». No instala nada (Python 3.8 o posterior, `mysql` y `curl`). No cambia el esquema de la base: el resumen
queda en la carpeta `RedMonitoreo/Sismologia` del almacén.

1. Copiar el script a `/root/sismos-observatorio.py`.
2. Crear `/root/.sic-sismos.conf` (permisos 600) con `SIC_URL`, `SIC_TOKEN` (el `FONDO_INGEST_TOKEN`) y, si la plataforma se
   alcanza por la red interna, `SIC_IP`.
3. Probar sin enviar: `python3 /root/sismos-observatorio.py --probar`. La primera vez recorre los datos desde 2024 y tarda
   varios minutos; después guarda lo calculado en `/var/lib/sic-sismos`.
4. Programar en `/etc/cron.d/sic-sismos`:
   `*/15 * * * * root flock -n /run/sic-sismos.lock nice -n 19 ionice -c3 /usr/bin/python3 /root/sismos-observatorio.py >> /var/log/sic-sismos.log 2>&1`
