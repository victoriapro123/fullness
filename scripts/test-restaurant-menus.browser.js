// Open a local Vite tab before running this file with playwright-cli run-code.
async page => {
  const assert = (value, text) => { if (!value) throw Error(text); };
  const origin = new URL(page.url()).origin;
  const menu = {id: 'menu-qa-id', slug: 'menu-qa', name: 'Menú Navideño QA', price: 139900,
    description: 'Entrada, fondo y postre.', photos: ['/fixture-menu.svg'],
    isActive: true, online: true};
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/fixture-menu.svg') return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="930" height="1600"><rect width="930" height="1600" fill="brown"/></svg>'
    });
    if (url.pathname === '/api/commerce/stock-letter') return route.fulfill({json:{data:{
      enabled: true, items: [], restaurantMenus: [menu,
        {...menu, id:'show-only', slug:'show-only', name:'Menú sólo visible', online:false},
        {...menu, id:'hidden', slug:'hidden', name:'Menú oculto', isActive:false, online:false}]
    }}});
    if (url.pathname === '/api/commerce/checkout-quote') return route.fulfill({json:{data:{
      total:139900, subtotal:139900, discount:0, paymentReady:true
    }}});
    if (url.pathname.startsWith('/api/')) return route.fulfill({status:404,json:{}});
    return route.continue();
  });
  await page.goto(origin + '/robots.txt');
  await page.evaluate(() => localStorage.clear());
  await page.goto(origin + '/tienda#menus-especiales');
  const specials = page.getByRole('region', {name:'Menús especiales'});
  const buy = specials.getByRole('button',{name:/Agregar al carrito.*Navideño/});
  await buy.waitFor();
  assert(await specials.getByRole('heading',{name:'Menú sólo visible'}).count() === 1, 'Falta el menú informativo.');
  assert(await specials.getByRole('button',{name:/sólo visible/}).count() === 0, 'Se ofrece compra de un menú informativo.');
  assert(await specials.getByRole('heading',{name:'Menú oculto'}).count() === 0, 'Se muestra un borrador.');
  for (const width of [320,390,1100]) {
    await page.setViewportSize({width,height:800});
    const button = await buy.boundingBox();
    assert(button?.x >= 0 && button.x + button.width <= width, 'Botón cortado a ' + width);
    assert(await specials.evaluate(node => node.scrollWidth <= node.clientWidth), 'Sección desbordada a ' + width);
  }
  const quote = page.waitForRequest(r => r.url().endsWith('/api/commerce/checkout-quote'));
  await buy.click();
  const dialog = page.getByRole('dialog',{name:/tu selección/i});
  await dialog.getByText(menu.name,{exact:true}).waitFor();
  assert((await dialog.innerText()).includes('$139.900'), 'No se muestra el precio del menú en el carrito.');
  const lines = (await quote).postDataJSON().cart;
  assert(lines.length === 1 && lines[0].slug === menu.slug && lines[0].quantity === 1, 'Cotización incorrecta desde la UI.');
  return 'PASS: catálogo, estados de venta, carrito y cotización a 320/390/1100 px.';
}
