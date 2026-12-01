import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const source = await readFile(new URL("../src/main.jsx", import.meta.url), "utf8");
const mainModules = source.slice(source.indexOf("const adminModuleItems ="), source.indexOf("const legacyAdminModuleItems ="));
assert.match(mainModules, /id:\s*"meal-library-recipes".*Arma tu Mix/);
assert.doesNotMatch(mainModules, /id:\s*"(meal-preps|dispatch-calendar)"/);
assert.match(source, /const legacyAdminModuleItems = activeIsAdmin \? \[\s*\{id:"meal-preps"[\s\S]*?\{id:"dispatch-calendar"/);
assert.match(source, /useState\("meal-library-recipes"\)/);
const nav=await readFile(new URL("../src/components/backoffice-navigation.jsx",import.meta.url),"utf8");
assert.match(source, /<BackofficeNavigation items=\{adminModuleItems\} legacy=\{legacyAdminModuleItems\} current=\{activeBackofficeModule\} onSelect=\{openBackofficeModule\}/);
assert.match(nav,/\['En el local', \['local-menu'\]\]/);
assert.match(nav,/\['Catálogo y ventas', \['restaurant-menus'/);
assert.match(nav,/className="backoffice-legacy-modules" open=\{Boolean\(previous\)\}>\s*<summary>Paneles anteriores<\/summary>[\s\S]*?legacy\.map\(button\)/);
assert.match(source, /if \(legacyBackofficeModuleIds\.has\(activeBackofficeModule\)\) setActiveBackofficeModule\("meal-library-recipes"\)/);
console.log("PASS: navegación diaria sin planes; módulos anteriores sólo para administradores, plegados al entrar.");
