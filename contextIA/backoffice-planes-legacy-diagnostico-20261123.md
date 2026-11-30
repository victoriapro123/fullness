# Planes antiguos en el backoffice — 23/11/2026

Carlos indica que en el modelo vigente se publican mealpreps para Arma tu Mix, no planes fijos. Diagnóstico sin cambios de aplicación ni de producción. Se consultó ContextIA transitorio; Cerebro central pendiente.

La migración dejó visibles para administradores las entradas Planes y Calendario de menús, con editor antiguo. Biblioteca de mealpreps es el módulo inicial y la fuente de los individuales de Arma tu Mix. El despliegue actual eee8e2a37a5a5bf8e680192e56b0672724f36ef3 (Git/main, Fullness Production READY) corresponde al aviso por correo; ese lote no modificó backoffice ni catálogo.

GET público /tienda y /api/commerce/stock-letter: 200 y Mix habilitado con 15 fichas en la respuesta. La pantalla /tienda usa ApprovedShop con esa carta y los familiares, sin pasar planes fijos. Consulta SQL de sólo lectura: cuatro planes inactivos y uno activo con precio, Semana 1 antinflamatorio, última actualización 02/11/2026 20:24 hora Chile. Esto es estado actual, no atribuye quién activó ni cuándo se cambió el flag. El cargador de fichas directas aún incluye planes activos; no asumir que dejar de mostrarlos en la vitrina retira sus enlaces ni se probó compra real.

Propuesta pendiente: enfocar el menú de Cecilia en Mealpreps (Arma tu Mix) y Platos familiares, retirar de la operación diaria Planes y Calendario de menús, despublicar la ficha fija remanente y conservar recetas, registros y pedidos históricos. Sin mutaciones, pruebas de compra ni despliegue en este diagnóstico.

## Ajuste de navegación solicitado por Carlos

Planes y Calendario de menús quedan en «Paneles anteriores», al final y cerrado por defecto. Biblioteca de mealpreps primero; sus fichas alimentan Arma tu Mix. Los paneles anteriores siguen disponibles para administradores. El cambio no despublica fichas ni altera rutas públicas, datos ni pedidos.

Referencia de [Stitch: Fullness Lab](https://stitch.withgoogle.com/projects/14591150104259298217), pantalla `987158ab59fb447ebfb6d809afbf2cd8`. Se aplicó el plegado nativo al final de la lista, conservando estilos y variables del sitio. Validación focal y build local. Sin autorización de publicación para este lote.

## Autorización del 30/11/2026

Carlos autorizó publicar sólo este ajuste sobre la versión actual de producción, sin tocar carta, tienda ni datos. El ajuste conserva disponibles los dos editores históricos en el grupo cerrado por defecto.
