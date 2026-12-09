# Publicación y compra de menús especiales — 2026-12-09

- Backoffice → Menús especiales: oculto (borrador), visible sin compra o visible con compra online. El estado se aplica al guardar. La Carta del local se mantiene separada.
- La tienda ofrece los menús publicados en `/tienda#menus-especiales`; sólo los habilitados pueden entrar al carrito. Los menús no cuentan para Rewards.
- Se reutilizan las migraciones `20261201205002` y `20261207131721`. La validación de estado, precio y cantidad se repite en el servidor y en SQL.
- Referencia visual de Stitch: proyecto Fullness Lab `14591150104259298217`, pantalla `f890bfaa2e88419384ed99739a269471`.
- QA aislada: estados de publicación, importe de $139.900, pago simulado en CLP, y combinación con Rewards sin descuento en el menú. No genera cargos reales.
- Playwright: estados público/oculto, botón, carrito y cotización en 320, 390 y 1100 px (`scripts/test-restaurant-menus.browser.js`).
