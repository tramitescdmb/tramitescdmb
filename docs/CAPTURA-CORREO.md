# Captura de correo electrónico

El SGDEA registra mensajes de correo como radicados de dos maneras. En ninguna se copia un buzón completo: solo se radica lo que una persona decide registrar.

## Carga manual (Correspondencia → Captura de correo)

- Se cargan hasta 20 correos guardados (`.eml`) de una vez, de hasta 25 MB cada uno.
- Se elige si son recibidos (comunicación recibida) o enviados (comunicación enviada), la dependencia, la serie y subserie y, opcionalmente, el número de un expediente abierto donde quedan archivados.
- Cada correo queda como **un solo documento** (el mensaje completo con sus adjuntos, con huella SHA-256). Del encabezado se guardan remitente, destinatarios, copias, fecha, asunto e identificador del mensaje; se ven en el detalle del radicado.
- Un mismo mensaje (mismo identificador) no se registra dos veces en la misma dirección.

## Cuentas de correo gestionadas (Administración → Cuentas de correo gestionadas)

La pantalla explica el flujo en tres pasos, dibuja el buzón con sus carpetas y muestra tres indicadores: correo institucional conectado, revisión automática funcionando (última revisión programada, alerta si pasan más de 30 minutos) y buzones activos.

Al escribir la dirección y pulsar «Conectar y preparar buzón» (o «Preparar buzón» en una cuenta existente) el sistema comprueba el acceso y **crea en el correo** las carpetas de radicación, por defecto «Radicar recibidos» y «Radicar enviados», con su subcarpeta «Radicados». Si una carpeta se borra, la siguiente revisión la vuelve a crear. Las personas dejan allí los correos que deben radicarse (moverlos o copiarlos). Cada 10 minutos el servidor:

1. lee **solo** esas carpetas,
2. radica cada mensaje como se describe arriba, con la dependencia y la clasificación de la cuenta,
3. mueve el mensaje a la subcarpeta «Radicados» para que la carpeta vigilada quede corta.

Un mensaje que no se pueda registrar queda en la carpeta y se reintenta en la siguiente revisión. La cuenta se activa, desactiva, ajusta o quita desde la misma pantalla, que además muestra el resultado de la última revisión y el historial.

### Requisitos del buzón

La aplicación de correo institucional (la misma que envía los avisos) necesita permiso de aplicación **Mail.ReadWrite** sobre los buzones gestionados. Sin él, la pantalla muestra «La aplicación no tiene permiso para leer y mover correos de este buzón».

### Instalación del temporizador (una vez, como root)

```
cp /opt/tramites/app/deploy/systemd/tramites-captura-correo.* /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now tramites-captura-correo.timer
```

El botón «Revisar ahora» de la pantalla hace la misma revisión a mano.
