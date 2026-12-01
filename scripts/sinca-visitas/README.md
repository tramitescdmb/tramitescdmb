# Coordenadas de visita y última etapa de SINCA

Lleva al histórico de solicitudes (`/historico/solicitudes/<n.º>`) las coordenadas de las
visitas (`C.NCA_VISITA`) y la última etapa (`C.NCA_SOLICITUDEDO` + `C.NCA_ESTADOS`) de la
base Oracle de SINCA. Solo lectura sobre Oracle.

Se guardan en las tablas `SincaVisita` y `SincaEtapa`, aparte de `SincaResolucion`, así la
sincronización con el API de SINCA (que borra y recrea `SincaResolucion`) no las toca.
Cada carga reemplaza la anterior por completo.

## Pasos

1. Llevar `extraer-visitas.sh` al servidor `martin` (192.168.7.40) y correrlo como root:

   ```bash
   FONDO_ORACLE_USER=… FONDO_ORACLE_PASSWORD=… bash /root/extraer-visitas.sh
   ```

   Deja `/root/visitas-sinca-AAAAMMDD.txt`. Si además se pasan
   `SINCA_VISITAS_URL=https://192.168.7.61/api/historico-sinca/visitas` y
   `FONDO_INGEST_TOKEN` (el del `.env` de la VM), lo sube directo y termina ahí.

2. Si no se subió: copiar el archivo a la VM y cargarlo:

   ```bash
   sudo -u tramites bash -lc "cd /opt/tramites/app && npm run sinca:visitas -- /ruta/visitas-sinca-AAAAMMDD.txt"
   ```

La respuesta dice cuántas visitas llegaron, cuántas son válidas, cuántas quedan fuera de la
zona de la CDMB y cuántas solicitudes coinciden con el histórico.

## Formato del archivo

```
V|nroSolicitud|fechaVisita|latGrados|latMin|latSeg|lonGrados|lonMin|lonSeg|altitud
E|nroSolicitud|etapa|fechaEntrada
```

La longitud viene con grados negativos y el signo aplica a toda la coordenada.
Los valores se guardan tal como vienen; el decimal solo se calcula si son válidos.
