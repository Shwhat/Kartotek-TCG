# Vault lock delta triage

Evidence: run 49918301723 attempt 2, job 153864072644. All 74 paths classified for follow-up, not approved. Both audits reported one low minimatch advisory GHSA-3924-r96c-gp9w, affected 11.0.6–11.0.9; proposed 11.0.10 must be registry-verified. Android sync passed; Gradle failed resolving Maven dependencies again, no compilation result. New probe retains original lock and limits Gradle workers; no claim that either change will fix the failure. Compare actual new delta and test results. Newly introduced prerelease WASM packages and major cookie parser change are particularly undesirable unrelated drift. Native and engine scans remain required.

| Path | Before | After | Triage |
|---|---|---|---|
| node_modules/@capacitor/cli | 8.6.2 | 8.7.1 | target or related graph; verify compatibility |
| node_modules/@emnapi/core | — | 2.0.0-beta.2 | native/WASM; verify provenance and platform |
| node_modules/@emnapi/runtime | — | 2.0.0-beta.2 | native/WASM; verify provenance and platform |
| node_modules/@emnapi/wasi-threads | — | 2.2.0 | native/WASM; verify provenance and platform |
| node_modules/@fastify/accept-negotiator | 2.1.2 | 2.1.3 | server; verify security/API |
| node_modules/@fastify/ajv-compiler | 4.0.7 | 4.0.9 | server; verify security/API |
| node_modules/@fastify/error | 4.2.1 | 4.3.0 | server; verify security/API |
| node_modules/@fastify/fast-json-stringify-compiler | 5.1.1 | 5.2.0 | server; verify security/API |
| node_modules/@fastify/proxy-addr | 5.1.2 | 5.1.3 | server; verify security/API |
| node_modules/@isaacs/fs-minipass | 4.0.1 | — | target or related graph; verify compatibility |
| node_modules/@napi-rs/canvas | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/canvas-android-arm64 | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/canvas-darwin-arm64 | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/canvas-darwin-x64 | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/canvas-linux-arm-gnueabihf | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/canvas-linux-arm64-gnu | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/canvas-linux-arm64-musl | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/canvas-linux-riscv64-gnu | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/canvas-linux-x64-gnu | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/canvas-linux-x64-musl | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/canvas-win32-arm64-msvc | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/canvas-win32-x64-msvc | 1.2.0 | 1.2.1 | native/WASM; verify provenance and platform |
| node_modules/@napi-rs/wasm-runtime | — | 1.2.6 | native/WASM; verify provenance and platform |
| node_modules/@rolldown/binding-android-arm-eabi | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-android-arm64 | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-darwin-arm64 | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-darwin-x64 | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-freebsd-x64 | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-linux-arm-gnueabihf | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-linux-arm64-gnu | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-linux-arm64-musl | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-linux-ppc64-gnu | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-linux-s390x-gnu | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-linux-x64-gnu | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-linux-x64-musl | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-openharmony-arm64 | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-wasm32-wasi | — | 1.2.19 | native/WASM; verify provenance and platform |
| node_modules/@rolldown/binding-win32-arm64-msvc | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/binding-win32-x64-msvc | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/@rolldown/pluginutils | 1.0.1 | 1.1.2 | build/test; verify toolchain |
| node_modules/@tybys/wasm-util | — | 0.10.5 | native/WASM; verify provenance and platform |
| node_modules/@types/estree | 1.0.10 | 1.0.11 | build/test; verify toolchain |
| node_modules/brace-expansion | 5.0.12 | 5.1.5 | transitive drift; verify or retain old |
| node_modules/chownr | 3.0.0 | — | target or related graph; verify compatibility |
| node_modules/content-disposition | 3.0.0 | 3.1.0 | server; verify security/API |
| node_modules/cross-spawn | 7.0.6 | 7.1.1 | target or related graph; verify compatibility |
| node_modules/csstype | 3.2.3 | 3.2.4 | transitive drift; verify or retain old |
| node_modules/fast-equals | 5.4.5 | 5.4.8 | server; verify security/API |
| node_modules/fast-json-stringify | 7.3.1 | 7.4.2 | server; verify security/API |
| node_modules/fast-uri | 4.2.3 | 4.2.4 | server; verify security/API |
| node_modules/fastq | 1.20.3 | 1.20.5 | transitive drift; verify or retain old |
| node_modules/find-my-way | 9.10.0 | 9.10.2 | server; verify security/API |
| node_modules/glob | 14.0.4 | 14.0.6 | target or related graph; verify compatibility |
| node_modules/light-my-request | 6.8.0 | 6.8.4 | server; verify security/API |
| node_modules/lru-cache | 11.5.3 | 11.6.0 | transitive drift; verify or retain old |
| node_modules/magic-string | 1.4.5 | 1.5.0 | build/test; verify toolchain |
| node_modules/minimatch | 11.0.5 | 11.0.8 | target or related graph; verify compatibility |
| node_modules/minizlib | 3.1.0 | — | target or related graph; verify compatibility |
| node_modules/path-scurry | 3.0.0 | 3.0.3 | transitive drift; verify or retain old |
| node_modules/postcss | 8.5.32 | 8.5.35 | build/test; verify toolchain |
| node_modules/prosemirror-changeset | 2.4.6 | 2.4.7 | transitive drift; verify or retain old |
| node_modules/prosemirror-history | 1.5.2 | 1.5.3 | transitive drift; verify or retain old |
| node_modules/prosemirror-transform | 1.12.7 | 1.13.0 | transitive drift; verify or retain old |
| node_modules/prosemirror-view | 1.43.0 | 1.44.4 | transitive drift; verify or retain old |
| node_modules/rolldown | 1.2.16 | 1.2.19 | build/test; verify toolchain |
| node_modules/set-cookie-parser | 3.2.2 | 4.1.0 | server; verify security/API |
| node_modules/source-map-js | 1.2.2 | 1.3.0 | build/test; verify toolchain |
| node_modules/string_decoder | 1.3.0 | 1.4.0 | transitive drift; verify or retain old |
| node_modules/tar | 7.5.23 | 8.0.2 | target or related graph; verify compatibility |
| node_modules/tinybench | 6.2.3 | 6.2.5 | build/test; verify toolchain |
| node_modules/tinyexec | 1.3.1 | 1.5.1 | build/test; verify toolchain |
| node_modules/vite | 8.3.6 | 8.3.7 | build/test; verify toolchain |
| node_modules/wasm-feature-detect | 1.9.0 | 1.10.1 | native/WASM; verify provenance and platform |
| node_modules/yallist | 5.0.0 | — | target or related graph; verify compatibility |
