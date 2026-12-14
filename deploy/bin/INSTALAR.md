# Scripts de despliegue de la VM

`desplegar.sh` y `auto-desplegar.sh` viven en `/opt/tramites/bin/` de la VM. Aquí está la versión
guardada en el repositorio. No se actualizan solos: se copian a mano (a propósito, para que un cambio
en el repositorio no pueda dañar el propio mecanismo de despliegue).

Instalar o actualizar (como root en la VM, con la plataforma ya desplegada en `main`):

```bash
for f in desplegar.sh auto-desplegar.sh; do
  cp -a /opt/tramites/bin/$f /opt/tramites/bin/$f.$(date +%F-%H%M)    # copia de lo que hay
  cp /opt/tramites/app/deploy/bin/$f /opt/tramites/bin/$f
  chmod +x /opt/tramites/bin/$f
done
bash -n /opt/tramites/bin/desplegar.sh && bash -n /opt/tramites/bin/auto-desplegar.sh && echo "sintaxis ok"
```

Qué cambian respecto a la versión anterior:

- **Un solo despliegue a la vez** (candado), para que un manual y uno automático no se pisen.
- **Referencia del último commit desplegado con éxito** (`/opt/tramites/.desplegado`). Si un despliegue se
  interrumpe (Ctrl+C, corte de luz), el automático lo reintenta; antes se daba por hecho y quedaba apagado.
- **Dependencias:** se reinstalan si falta `node_modules` o cambió `package-lock.json` desde la última
  instalación completa, y también al volver atrás.
- **Cambios del esquema de la base:** el despliegue a mano los aplica con `prisma db push` (sin
  `--accept-data-loss`: si pudiera perder datos, se detiene y vuelve atrás). El automático NO despliega
  cambios de esquema: envía UN correo «actualización pendiente de despliegue manual» (no el de «falló
  tramites-auto-desplegar.service») con el comando, termina sin error y espera el despliegue manual. No
  repite el aviso por cada actualización nueva que llegue mientras tanto (`/opt/tramites/.esquema-avisado`).
  Solo si ese aviso no se puede enviar sale con error, para que llegue el correo genérico.
- **Vuelta atrás:** deja la rama puesta (no un commit suelto), reinstala las dependencias de la versión
  anterior y anota el commit que falló en `/opt/tramites/.despliegue-fallido`: no se reintenta hasta que
  llegue uno nuevo.
- **Comprobación final:** si tras reiniciar `/login` no responde 200, vuelve atrás.
- **Avisos:** un despliegue automático que falla sale con error y, con los avisos de
  `deploy/systemd/INSTALAR.md`, llega un correo. Si GitHub no responde por más de 1 hora, avisa una vez.
- **Copias previas** (`/var/backups/tramites/antes-desplegar-*.dump`): permiso 600 y se borran las de más de 60 días.

## Otros scripts de esta carpeta (se ejecutan como root desde `/opt/tramites/app/deploy/bin/`)

- **`respaldo-diario.sh`**: respaldo diario en la VM (base, configuración, inventario del NAS, huellas) con
  copia externa opcional. Se copia a `/opt/tramites/bin/` y lo corre `tramites-respaldo-diario.timer`. Ver
  `docs/RESPALDOS.md`.
- **`probar-restauracion.sh`**: restaura el último respaldo en una base temporal, compara tablas y filas con
  producción, mide el tiempo y la borra. No toca la base real. Lo corre cada mes `tramites-prueba-restauracion.timer`.
- **`endurecer-vm.sh <red-de-TI>`**: firewall (`ufw`), `fail2ban`, permisos 600 de los respaldos y SSH solo con
  llave. Sin `--aplicar` solo muestra lo que haría; no apaga las contraseñas si hay menos de 2 llaves registradas.
- **`indice-firmas-unicas.sh`**: revisa que no haya firmas duplicadas (misma persona y documento) y, con
  `--aplicar`, crea los índices únicos que lo impiden en la base. No borra ni cambia filas.
- **`limpiar-datos-prueba.sh tramites|gecon|tramites,gecon`**: vista previa de lo que se borraría (por tabla) y,
  con `--ejecutar`, borrado con copia previa y frase de confirmación. Nunca toca usuarios, catálogos, SINCA,
  VITAL, SECOP, contratistas, auditoría ni configuración. Se usa una sola vez, antes del lanzamiento.

## Vigilancia externa

`GET /api/salud` responde 200 si la base de datos y el NAS responden, y 503 si falla alguno. Debe consultarla
desde otro equipo de la CDMB (por ejemplo el monitoreo de TI) cada pocos minutos y avisar si no devuelve 200:
la alerta por correo la envía la propia plataforma y no avisa si la plataforma o la VM están caídas.
