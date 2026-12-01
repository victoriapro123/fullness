async(page)=>{
 const check=(yes,msg)=>{if(!yes)throw Error(msg)};
 const art1='/images/carta-local/fullness-lunch.jpg',art2='/images/carta-local/bowls.jpg';
 let state='pages';const calls=[];
 await page.route('**/*',r=>{
   const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.abort();
   if(u.pathname==='/api/commerce/local-menu'){calls.push(u.pathname);if(state==='error')return r.fulfill({status:503,json:{error:'Error temporal'}});return r.fulfill({json:{data:{published:true,format:'images',images:state==='empty'?[]:[{id:'lunch',title:'Fullness Lunch',alt:'Fullness Lunch',url:art1,transcript:'Menú completo $13.500'},{id:'bowls',title:'Bowls',alt:'Bowls',url:art2}]}}});}
   if(u.pathname.startsWith('/api/')&&u.pathname!=='/api/media'){calls.push(u.pathname);return r.fulfill({status:404,json:{}});}
   if(u.pathname==='/api/media')return r.fulfill({status:204,body:''});
   return r.continue();
 });
 const base=new URL(page.url());check(base.hostname==='127.0.0.1','Ejecuta esta prueba sólo en el servidor local.');
 await page.addInitScript(()=>localStorage.setItem('fullness_viewport_mode','desktop'));
 const open=()=>page.goto(new URL('/carta/',base).href);
 await page.setViewportSize({width:390,height:844});
 await open();
 await page.getByRole('img',{name:'Fullness Lunch',exact:true}).waitFor();
 const btn=n=>page.getByRole('button',{name:n,exact:true});
 check(!await page.locator('.site-header, footer, .local-menu-help, .cart-toggle, .whatsapp-float, .experience-notice').count(),'extra storefront chrome');
 check(await page.locator('html').getAttribute('data-viewport-mode')==='responsive','modo del lector');
 check(await page.title()==='Carta del local | Fullness Lab','title');
 check((await page.locator('link[rel=canonical]').getAttribute('href'))==='https://www.fullnesslab.com/carta','canonical');
 for (const [w,h] of [[320,640],[844,390],[1366,768],[390,844]]){
   await page.setViewportSize({width:w,height:h}); await page.waitForFunction(()=>document.querySelector('.carta-reader img')?.naturalWidth>0);
   const rect=await page.evaluate(()=>{const el=document.querySelector('.carta-reader'),img=el.querySelector('img'),r=img.getBoundingClientRect(),c=el.querySelector('.carta-reader-tools').getBoundingClientRect();return [document.documentElement.scrollWidth<=innerWidth+1,document.documentElement.scrollHeight<=innerHeight+1,r.top>=0,c.bottom<=innerHeight+1,getComputedStyle(img).objectFit,getComputedStyle(el).backgroundColor];});
   check(rect.slice(0,4).every(Boolean)&&rect[4]==='contain'&&rect[5]==='rgb(21, 21, 21)','viewport '+w+' '+JSON.stringify(rect));
 }
 await page.keyboard.press('ArrowRight');await page.getByRole('img',{name:'Bowls',exact:true}).waitFor();
 await page.locator('.carta-carousel-stage').evaluate(el=>{const t=x=>new Touch({identifier:1,target:el,clientX:x,clientY:100});el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[t(80)]}));el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,changedTouches:[t(280)]}));});
 await btn('Leer como texto').click();await page.getByRole('dialog').getByText('Menú completo $13.500',{exact:true}).waitFor();
 await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});
 await btn('Pantalla completa').click();const d=page.getByRole('dialog',{name:'Carta del local a pantalla completa'});await d.getByRole('button',{name:'Página siguiente'}).click();await d.getByRole('img',{name:'Bowls'}).waitFor();
 await d.getByRole('button',{name:'Cerrar pantalla completa'}).click();await btn('Página anterior').click();
 check(await page.getByRole('link',{name:/Ampliar imagen/}).getAttribute('href')===art1,'original');
 state='error';await open();await btn('Volver a intentar').waitFor();state='empty';await btn('Volver a intentar').click();await page.getByText('Por ahora no hay una carta publicada.').waitFor();
 check(calls.every(x=>x==='/api/commerce/local-menu'),'other requests: '+calls.join(','));
 return 'PASS: sólo carta, fondo #151515, imágenes enteras, 4 tamaños, swipe, teclado, lectura, ampliar original, pantalla completa, recuperación y vacío.';
}
