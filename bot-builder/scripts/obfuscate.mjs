// Обфускация JS-бандла после vite build. Запуск: npm run build:protected
// Это барьер от случайного редактирования, а не гарантия (см. SECURITY-AUDIT.md).
import JavaScriptObfuscator from "javascript-obfuscator";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = "dist/assets";
for (const file of readdirSync(dir).filter((f) => f.endsWith(".js"))) {
  const path = join(dir, file);
  const result = JavaScriptObfuscator.obfuscate(readFileSync(path, "utf8"), {
    compact: true,
    controlFlowFlattening: false, // true сильно раздувает размер и тормозит; включайте точечно
    deadCodeInjection: false,
    stringArray: true,
    stringArrayThreshold: 0.75,
    stringArrayEncoding: ["base64"],
    stringArrayRotate: true,
    stringArrayShuffle: true,
    splitStrings: true,
    splitStringsChunkLength: 6,
    identifierNamesGenerator: "hexadecimal",
    renameGlobals: false,
    selfDefending: false,
    sourceMap: false,
    target: "browser",
  });
  writeFileSync(path, result.getObfuscatedCode());
  console.log("obfuscated", path);
}
