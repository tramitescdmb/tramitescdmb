# PQRSD del portal web (plataforma de sitios GOV.CO)

Las entidades cuyo sitio web está en la plataforma de sitios GOV.CO reciben PQRSD en el módulo «Gestión de PQRDS» de su administrador. La plataforma no ofrece a las entidades un servicio (API) de consulta: su administrador funciona con la sesión personal del autenticador digital. Lo que sí entrega es el libro de Excel del botón «Descarga», que trae, por solicitud, el número del portal, la fecha, el tipo, los datos del peticionario, la descripción completa y el enlace del archivo adjunto.

## Importación (SGDEA → Administración → PQRSD del portal web)

1. En el administrador de PQRDS del portal se elige el rango de fechas y se pulsa «Descarga».
2. En el SGDEA se carga el libro y se pulsa «Revisar libro». Cada fila queda como:
   - **Nueva**: se puede radicar.
   - **Ya radicada**: su número del portal ya está en un radicado (palabras clave `pqrsd-portal-web` y el número).
   - **No se radica**: tipos que no son PQRSD («Agenda tu cita»), cerradas en el portal (salvo que se marque incluirlas), repetidas o con un adjunto que no es de la plataforma.
3. «Radicar» crea una comunicación recibida por la web (`medio WEB`, `origen WEB_PQRSD`) con:
   - el término legal contado desde la fecha de presentación en el portal, no desde la importación;
   - el adjunto descargado al almacenamiento, con su huella SHA-256 (solo de `*.micolombiadigital.gov.co`, por https, máx. 25 MB);
   - los datos de respuesta y el estado en el portal en `metadatos.portalPqrsd`.

Si el adjunto no se puede descargar, la fila no se radica y se reintenta al volver a cargar el libro. Cada importación queda en el historial de procesos (`pqrsd-portal`) y cada radicado en la auditoría.

## Recepción directa

El administrador de PQRDS del portal permite desactivar «Habilitar gestión de solicitudes» e indicar la URL de un sistema externo. Con la dirección del formulario público del SGDEA (`/pqrsd`) las solicitudes nuevas se radican directamente; para ello el SGDEA debe ser accesible desde internet con un certificado válido.
