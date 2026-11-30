import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const source = await readFile(new URL("../src/main.jsx", import.meta.url), "utf8");
const mainModules = source.slice(source.indexOf("const adminModuleItems ="), source.indexOf("const legacyAdminModuleItems ="));
assert.match(mainModules, /id:\s*"meal-library-recipes".*Arma tu Mix/);
assert.doesNotMatch(mainModules, /id:\s*"(meal-preps|dispatch-calendar)"/);
assert.match(source, /const legacyAdminModuleItems = activeIsAdmin \? \[\s*\{id:"meal-preps"[\s\S]*?\{id:"dispatch-calendar"/);
assert.match(source, /useState\("meal-library-recipes"\)/);
assert.match(source, /adminModuleItems\.map\(renderBackofficeModuleButton\)[\s\S]*?<details className="backoffice-legacy-modules" open=\{legacyBackofficeModuleIds\.has\(activeBackofficeModule\)\}>\s*<summary>Paneles anteriores<\/summary>[\s\S]*?legacyAdminModuleItems\.map\(renderBackofficeModuleButton\)[\s\S]*?<\/details>/);
assert.match(source, /if \(legacyBackofficeModuleIds\.has\(activeBackofficeModule\)\) setActiveBackofficeModule\("meal-library-recipes"\)/);
console.log("PASS: navegación diaria sin planes; módulos anteriores sólo para administradores, plegados al entrar.");
