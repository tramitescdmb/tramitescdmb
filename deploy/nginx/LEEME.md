# nginx de la VM

`tramites` es la configuración de `/etc/nginx/sites-available/tramites` en la VM, con el certificado de
Let's Encrypt para `sic.cdmb.gov.co` (ver `docs/CERTIFICADO-SSL.md`); usa el fragmento `tramites-proxy.conf`
(`/etc/nginx/snippets/`). Es la única configuración habilitada. La versión anterior (certificado propio,
`server_name _`) queda en la VM como `tramites.antes-letsencrypt.<fecha>` al instalar la nueva.

Si se cambia en la VM, actualizar también esta copia. Para aplicar un cambio en la VM:

```bash
sudo cp deploy/nginx/tramites /etc/nginx/sites-available/tramites
sudo nginx -t && sudo systemctl reload nginx
```

La instalación del certificado se hace con `deploy/bin/certificado-letsencrypt.sh` (copia este archivo y el
fragmento). HSTS queda comentado hasta que el certificado lleve dos semanas renovándose sin fallas.

## Negocios Verdes por http (temporal, retirado con el certificado)

Con la configuración de Let's Encrypt, `tramites-http-nv.conf` ya no se usa: el puerto 80 solo atiende los
retos ACME y redirige lo demás a `https://sic.cdmb.gov.co`. Texto anterior:

Mientras no haya certificado, el bloque `listen 80` de `tramites` deja pasar por http solo el sitio
público de Negocios Verdes (y sus archivos `/_next/` e imágenes); el panel y el resto del SIC siguen
yendo a https. Aplicar en la VM (como root):

```bash
cp /home/administrador/tramites-http-nv.conf /etc/nginx/snippets/tramites-http-nv.conf
cp /home/administrador/tramites /etc/nginx/sites-available/tramites
nginx -t && systemctl reload nginx
```

Con el certificado: quitar esas `location` del bloque `listen 80` (que vuelva a ser solo
`return 301 https://$host$request_uri;`) y poner `URL_PUBLICA_NV="https://sic.cdmb.gov.co"`.
