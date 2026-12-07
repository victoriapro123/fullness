# Enlaces permanentes para QR · Arma tu Mix y familiares

Carlos pidió un slug por plato, visible en su ficha del backoffice, y descargar todos los enlaces en Excel y CSV. Se usan identificadores originales inmutables: `mealprep-biblioteca-<id de receta>` y `familiar-<id de producto>`. Los slugs anteriores se conservan como accesos válidos de los productos publicados. No hay migración SQL ni reescritura de fichas.

Cada editor muestra la URL fija del dominio y la acción de copiar. Ambos catálogos tienen una descarga conjunta, independiente de la búsqueda; consulta las dos fuentes antes de exportar y no descarga un archivo parcial cuando falla alguna. Columnas: plato, tipo, disponibilidad, slug y enlace. Excel es OOXML con hipervínculos nativos; CSV incluye UTF-8 BOM y neutraliza el texto que Excel podría interpretar como fórmula.

La ficha pública resuelve los mealpreps con el mismo catálogo público de Arma tu Mix y enlaza al constructor sin crear compra individual; los familiares mantienen su compra habitual. Las direcciones de QR de platos no publicados no exponen datos privados y muestran un estado de no disponibilidad. No cambia la carta del local, su QR, la operación de compra ni los datos del catálogo.

Referencia Stitch: Fullness Lab, pantallas `2880120a79d646a19c7ddcfb85dde6be` y `90dd6e9b153c4924b53dace7c936c91f`. Trabajo local sobre el checkout de producción `aaa0f97`; recibo anterior y temporales excluidos. Sin publicación ni cambios remotos.

QA local: pruebas de slug, disponibilidad, compatibilidad y ambos formatos; XML de Excel abierto desde el ZIP; SEO; build; Playwright a 320 px con catálogo simulado: enlace directo de Mix, estado no disponible, controles de las dos fichas y descargas Excel/CSV. No se probó la descarga con la sesión autenticada de Cecilia.
