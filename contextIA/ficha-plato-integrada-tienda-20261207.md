# Ficha de plato integrada en la tienda · 7 de diciembre de 2026

Por solicitud de Carlos, en /tienda se sustituye el modal de detalle para Arma tu Mix y familiares por una ficha en el contenido principal. La ficha usa desplazamiento de página, imágenes completas y secciones de información sin tope de altura. Volver restaura la posición y el foco de la tarjeta, conservando filtro y selección. La barra de navegación también permite volver a sus secciones.

Se mantienen las instrucciones guardadas y sus saltos de línea; no se restauran versiones ni se cambian datos de Cecilia. Sin cambios en carta, URL de QR, carrito, checkout, Inicio ni esquema. La referencia de Stitch Fullness Lab es `96d34337707344dc957ab3ced307c0af`; sólo se aplicó su estructura, no su contenido de ejemplo.

Validación local: test de la maqueta, reglas de Mix, build y Playwright con productos simulados. Mix a 320, 390, 591 y 1024 px: sin recorte, cambio de foto, texto final visible, selección y regreso. Familiar a 320 px: ficha, texto, selección y retorno del foco al catálogo. Sin push ni despliegue. Se excluyen recibos anteriores y temporales.
