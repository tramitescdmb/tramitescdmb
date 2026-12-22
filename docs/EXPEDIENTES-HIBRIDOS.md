# Expedientes híbridos y armario de archivo

Un expediente es **híbrido** cuando parte de él está en soporte físico. El SGDEA lo maneja con tres piezas, todas visibles en pantalla y guardadas en la base de datos.

## Armario de archivo (Administración → Armario de archivo)

Árbol de lugares físicos: sede → depósito → armario → estante → caja → carpeta. Cada lugar tiene nombre, código opcional y observaciones, se puede activar o desactivar y se quita solo si está vacío. Al cambiar un nombre se actualiza el camino de todo lo que contiene.

- Al abrir un lugar se ve su contenido: un estante muestra sus cajas dibujadas con los stickers de las series de la TRD que guardan, sus expedientes y sus folios.
- **Caja**: se dibuja la caja con su rótulo —código, camino completo, QR, código de barras, serie y subserie de cada expediente, fechas extremas y folios— y se imprime con «Imprimir rótulo».

## Parte física de cada expediente (pestaña «Documentos físicos»)

- **Ubicación** del expediente: un lugar del armario más un detalle libre (carpeta, tomo).
- **Documentos físicos referenciados**: título, descripción, soporte, folios, fecha, ubicación propia (si es distinta) y copia digitalizada enlazada a un documento electrónico del mismo expediente. Se retiran con motivo; no se borran.

## Índice

El índice electrónico (CSV y XML) lista primero los documentos electrónicos y después los físicos (orden F1, F2…), con foliación continua y su localización. La huella SHA-256 del índice firmado al cerrar incluye los documentos físicos referenciados; en un expediente sin ellos la huella es la de siempre.
