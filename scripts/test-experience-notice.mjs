import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const main=await readFile(new URL('../src/main.jsx',import.meta.url),'utf8');
assert.doesNotMatch(main,/ExperienceNotice|experience-notice|fase beta/i);
assert.match(main,/currentPath === "\/" && !currentProductSlug && subscriptionPopupOpen && \(\s*<SubscriptionLightbox\s+settings={subscriptionPopupSettings}/);
assert.match(main,/currentPath === "\/" && <IntroScrollSequence \/>/);
console.log('PASS: Arma tu Mix sin el aviso beta; animación y lightbox original conservados en Inicio.');
