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
   bash /root/extraer-visitas.sh
   ```

   Pide usuario y clave de Oracle sin mostrarlos (la clave va a sqlplus por la entrada
   estándar, no por la línea de comandos). Solo deja `/root/visitas-sinca-AAAAMMDD.txt` si
   la consulta terminó bien, termina en la línea `FIN` y las cantidades cuadran.

2. Pasar el archivo a la VM sin dejarlo legible para todos. En martin queda como
   `root:root 600`. Desde el PC de oficina (PowerShell, con PuTTY instalado):

   ```powershell
   pscp root@192.168.7.40:/root/visitas-sinca-AAAAMMDD.txt .
   scp .\visitas-sinca-AAAAMMDD.txt administrador@192.168.7.61:/home/administrador/
   del .\visitas-sinca-AAAAMMDD.txt
   ```

   En la VM, como root (PuTTY), moverlo a una carpeta solo del usuario `tramites`:

   ```bash
   install -d -o tramites -g tramites -m 700 /opt/tramites/importar
   install -o tramites -g tramites -m 600 /home/administrador/visitas-sinca-AAAAMMDD.txt /opt/tramites/importar/
   rm /home/administrador/visitas-sinca-AAAAMMDD.txt
   ```

3. Cargarlo (como root en la VM):

   ```bash
   sudo -u tramites bash -lc "cd /opt/tramites/app && npm run sinca:visitas -- /opt/tramites/importar/visitas-sinca-AAAAMMDD.txt"
   ```

   El cargador vuelve a exigir la línea `FIN` con las mismas cantidades y ninguna línea
   extraña; si algo no cuadra, no cambia nada.

La respuesta dice cuántas visitas llegaron, cuántas son válidas, cuántas quedan fuera de la
zona de la CDMB y cuántas solicitudes coinciden con el histórico.

## Formato del archivo

```
V|nroSolicitud|fechaVisita|latGrados|latMin|latSeg|lonGrados|lonMin|lonSeg|altitud|esUltima(S/N)
E|nroSolicitud|etapa|fechaEntrada
FIN|cantidadV|cantidadE
```

`esUltima` = S cuando la visita es la más reciente de la solicitud entre todas sus visitas
(tengan o no coordenadas). La ficha solo muestra esa; si la última visita no tiene
coordenadas, no se muestra ninguna.

La longitud viene con grados negativos y el signo aplica a toda la coordenada.
Los valores se guardan tal como vienen; el decimal solo se calcula si son válidos.
