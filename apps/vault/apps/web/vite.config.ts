import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// A release build passes the counted version (scripts/app-version.py). Other builds show MAJOR.MINOR.0.
const version = process.env.KARTOTEK_VERSION || (JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string }).version;

// In development the sign-in page is a static file; the server answers /login in production.
const loginPage: Plugin = {
  name: "mana-vault-login-page",
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      if (request.url === "/login") request.url = "/login.html";
      next();
    });
  },
};

// The text recognition engine, its worker and the English model are served by ManaWorks Vault itself under /ocr,
// so scanning works without the internet.
const require = createRequire(import.meta.url);
const ocrFiles: Record<string, string> = {
  "worker.min.js": join(dirname(require.resolve("tesseract.js/package.json")), "dist", "worker.min.js"),
  "tesseract-core-simd-lstm.wasm.js": join(dirname(require.resolve("tesseract.js-core/package.json")), "tesseract-core-simd-lstm.wasm.js"),
  "tesseract-core-lstm.wasm.js": join(dirname(require.resolve("tesseract.js-core/package.json")), "tesseract-core-lstm.wasm.js"),
  "eng.traineddata.gz": join(dirname(require.resolve("@tesseract.js-data/eng/package.json")), "4.0.0_best_int", "eng.traineddata.gz"),
};
// What pdf.js loads when a PDF needs it: character maps, standard fonts, picture decoders and color profiles, with their licenses.
const pdfRoot = dirname(require.resolve("pdfjs-dist/package.json"));
const pdfFiles: Record<string, string> = Object.fromEntries(["cmaps", "standard_fonts", "wasm", "iccs"].flatMap((folder) =>
  readdirSync(join(pdfRoot, folder)).filter((name) => !name.startsWith("quickjs")).map((name) => [`${folder}/${name}`, join(pdfRoot, folder, name)])));
const PDF_TYPES: Record<string, string> = { js: "text/javascript", wasm: "application/wasm" };
const pdfAssets: Plugin = {
  name: "kartotek-pdf-files",
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const name = request.url?.match(/^\/pdf\/([^?]+)/)?.[1];
      const path = name ? pdfFiles[name] : undefined;
      if (!path) return next();
      response.setHeader("content-type", PDF_TYPES[path.split(".").pop()!] ?? "application/octet-stream");
      response.end(readFileSync(path));
    });
  },
  generateBundle() {
    for (const [name, path] of Object.entries(pdfFiles)) this.emitFile({ type: "asset", fileName: `pdf/${name}`, source: readFileSync(path) });
  },
};

const ocrAssets: Plugin = {
  name: "mana-vault-ocr-files",
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const name = request.url?.match(/^\/ocr\/([^?]+)/)?.[1];
      const path = name ? ocrFiles[name] : undefined;
      if (!path) return next();
      response.setHeader("content-type", name!.endsWith(".js") ? "text/javascript" : "application/octet-stream");
      response.end(readFileSync(path));
    });
  },
  generateBundle(_options, bundle) {
    // Record actual chunk inputs and separately copied offline OCR assets, not absolute host paths.
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const inputs = new Set<string>();
    for (const chunk of Object.values(bundle)) if (chunk.type === "chunk") {
      for (const id of Object.keys(chunk.modules)) if (id.includes("node_modules")) {
        inputs.add(relative(root, id.replace(/^\0/, "").replace(/\?.*$/, "")).replaceAll("\\", "/"));
      }
    }
    for (const path of Object.values(ocrFiles)) inputs.add(relative(root, path).replaceAll("\\", "/"));
    this.emitFile({ type: "asset", fileName: "license-inputs.json", source: JSON.stringify([...inputs].sort()) });
    for (const [name, path] of Object.entries(ocrFiles)) this.emitFile({ type: "asset", fileName: `ocr/${name}`, source: readFileSync(path) });
  },
};

export default defineConfig({
  // Android 11 ships a WebView that cannot parse logical assignment operators.
  build: { target: "chrome83" },
  plugins: [react(), loginPage, ocrAssets, pdfAssets],
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: {
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
});
