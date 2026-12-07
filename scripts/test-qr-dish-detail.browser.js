// Open a local Vite tab before running this file with playwright-cli run-code.
async page => {
  const assert = (condition, message) => { if (!condition) throw Error(message); };
  const id = '10000000-0000-4000-8000-000000000001';
  const noTextId = '10000000-0000-4000-8000-000000000002';
  const initialUrl = new URL(page.url());
  const origin = initialUrl.hostname === '127.0.0.1' ? initialUrl.origin : 'http://127.0.0.1:3198';
  const instructions = 'Primer paso guardado.\n\nSegundo paso guardado íntegro.';
  const meal = {
    libraryMealId: id, title: 'Salmón QR con guarnición de nombre largo',
    description: 'Descripción comercial de prueba.', priceClp: 10690, photoUrl: '/qr-fixture.svg',
    availableForPlans: true, commercialReady: true, ingredients: ['Salmón'],
    rethermalizationInstructions: instructions
  };
  const link = mealId => origin + '/producto/mealprep-biblioteca-' + mealId;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/qr-fixture.svg') return route.fulfill({contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="teal"/></svg>'});
    if (url.pathname === '/api/commerce/stock-letter') return route.fulfill({json: {data: {enabled: true, items: [
      meal, {...meal, libraryMealId: noTextId, title: 'Plato sin instrucciones', rethermalizationInstructions: '  '}
    ]}}});
    if (url.pathname.startsWith('/api/')) return route.fulfill({status: 404, json: {}});
    return route.continue();
  });
  await page.goto(link(id));
  await page.getByRole('heading', {name: meal.title}).waitFor();
  const heating = page.getByRole('region', {name: 'Cómo calentar tu plato'});
  for (const width of [320, 390, 1024]) {
    await page.setViewportSize({width, height: 780});
    assert(await heating.locator('p').textContent() === instructions, 'Se alteró el texto original.');
    assert(await heating.locator('p').evaluate(node => getComputedStyle(node).whiteSpace) === 'pre-wrap', 'Se perdieron los saltos.');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Hay desborde a ' + width);
    const layout = await page.locator('.product-detail-dish').evaluate(node => {
      const find = selector => node.querySelector(selector);
      const box = selector => find(selector).getBoundingClientRect();
      return {
        photoGap: box('.product-detail-media').top - box('.product-detail-back').bottom,
        labelOffset: box('.product-detail-copy .eyebrow').top - box('.product-detail-media').top,
        heatingGap: box('.product-detail-heating-link').top - box('.product-detail-media').bottom,
        titleSize: parseFloat(getComputedStyle(find('h1')).fontSize)
      };
    });
    assert(Math.abs(layout.photoGap - 20) < 1, 'La foto no quedó a 20 px del botón Volver.');
    assert(layout.heatingGap >= 0 && layout.heatingGap <= 16, 'El acceso a termalización no quedó debajo de la foto.');
    assert(layout.titleSize <= (width > 760 ? 42 : 24), 'El título sigue demasiado grande.');
    if (width > 760) assert(Math.abs(layout.labelOffset) < 1, 'El eyebrow no está alineado con la foto.');
  }
  await page.setViewportSize({width: 390, height: 780});
  await page.getByRole('link', {name: 'Cómo calentar tu plato'}).click();
  assert(new URL(page.url()).hash === '#termalizacion', 'El acceso directo no lleva a termalización.');
  assert(await page.getByRole('link', {name: 'Elegir en Arma tu Mix'}).getAttribute('href') === '/tienda#mix', 'Cambió el enlace a la tienda.');
  await page.goto(link(noTextId));
  await page.getByRole('heading', {name: 'Plato sin instrucciones'}).waitFor();
  const missing = await heating.locator('p').textContent();
  assert(missing.includes('no tenemos instrucciones') && !missing.includes(meal.description), 'La descripción reemplazó las instrucciones.');
  return 'PASS: ficha QR y termalización íntegras; foto a 20 px, acceso bajo foto, título compacto y sin desborde a 320/390/1024 px.';
}
