# Manifold 3.5.5 runtime attribution review

**Scope:** This file records attribution evidence and remaining public-distribution review work. It is not an implementation, local build, Android debug APK, internal test, CI, source-commit or pull-request gate. Development can proceed while attribution questions remain open. Retain the actual notice files and dependency integrity checks. The owner has explicitly authorized separate expiring Actions debug APK test artifacts with retained notices and existing dependency/package checks; this is not attribution clearance or a production release. Public repository artifacts are not private. Preserve applicable third-party terms and exclude unapproved assets.

The original npm lock identifies manifold-3d 3.5.5 (Apache-2.0), and the retained original Manifold license matches upstream v3.5.5 LICENSE. The original JS/WASM bundle has been reproduced byte-for-byte from that lock in CI. The upstream [publish workflow](https://github.com/elalish/manifold/blob/v3.5.5/.github/workflows/publish_npm.yml) specifies EMSDK 5.0.2, MinSizeRel, and MANIFOLD_PAR=OFF. The [dependency configuration](https://github.com/elalish/manifold/blob/v3.5.5/cmake/manifoldDeps.cmake) identifies Clipper2 revision 46f639177fe418f9689e8ddb74f08a870c71f5b4 for the default cross-section backend. Retain its Boost 1.0 notice, Emscripten's MIT/NCSA notices, and the original Manifold Apache license. The WASM package's upstream license is also retained in this directory. oneTBB is fetched by upstream but parallel compilation is off; test dependencies are not evidence of runtime linkage.

The existing npm lock also lists glTF Transform, JSCAD 3MF export, commander, fast-xml-parser, fflate, and source-map tooling; installation in a development tree is not proof of inclusion in the browser bundle. For a future distribution review, collect actual esbuild input/metafile evidence and resolve native WASM runtime/LLVM attribution using available reliable evidence. The upstream release recipe is not an independently verified native link map. Do not claim transitive clearance on this evidence alone.

## Native runtime notice extension

Upstream EMSDK 5.0.2 maps to release package revision 0a320d2395858e63288b3632b81535444ca2c59d in [emsdk release tags](https://github.com/emscripten-core/emsdk/blob/5.0.2/emscripten-releases-tags.json). The exact upstream Emscripten 5.0.2 source notices below are retained conservatively for the possible linked C/C++ runtime libraries, not represented as a proven list of compiled objects.

| Notice | Upstream Emscripten 5.0.2 path | Git blob |
| --- | --- | --- |
| musl-COPYRIGHT.txt | system/lib/libc/musl/COPYRIGHT | c1628e9ac84f927fe791124ec172fb61c760bb9b |
| libcxx-LICENSE.txt | system/lib/libcxx/LICENSE.TXT | e159d283443f92ac78b964d2bccebe8f95d5d445 |
| libcxxabi-LICENSE.txt | system/lib/libcxxabi/LICENSE.TXT | b75c0441bcd5be32b5a07e2a1ffc7e67b6d99f16 |
| compiler-rt-LICENSE.txt | system/lib/compiler-rt/LICENSE.TXT | 5a79a1b9d5cb0af9a779751f07033e44ca3b14d8 |

The upstream dlmalloc.c source (blob 7dc91503f1bec86e4be64da7fd0ad4b3670578ea) identifies Doug Lea's public-domain allocator. The retained Emscripten license covers Emscripten contributions. Native runtime object-level linkage cannot be inferred solely from SDK defaults. Useful remaining evidence includes SHA-256, imports, exports, producer metadata and, where obtainable, an upstream native link map or matching native rebuild. Native attribution is an open release-readiness item, not a claimed completion or a mandatory independent sign-off for development. No publishing workflow was dispatched.
