"""Build an isolated verification workspace from the Git index. Never starts services."""
from hashlib import sha256
from pathlib import Path
from shutil import copyfile, copytree, which
from subprocess import run
from tempfile import mkdtemp
import sys

root = Path(__file__).resolve().parents[1]
target = Path(mkdtemp(prefix="kartotek-verify-"))
print("Isolated build at", target, flush=True)


def execute(*command, cwd=target):
    run(command, cwd=cwd, check=True)


execute("git", "-c", "core.autocrlf=false", "checkout-index", "--all",
        "--prefix=" + target.as_posix() + "/", cwd=root)
vault = target / "apps/vault"
forge = target / "apps/forge"
base = target / "apps/vault/dependencies"
for line in (base / "SHA256SUMS").read_text().splitlines():
    expected, name = line.split()
    source = base / name
    if not base in source.resolve().parents or sha256(source.read_bytes()).hexdigest() != expected:
        raise ValueError("Dependency integrity check failed for " + name)
    if source.name in ("package.json", "package-lock.json"):
        copyfile(source, vault / name)
npm = which("npm")
if not npm:
    raise RuntimeError("Install the development npm toolchain")
for folder in (vault, forge):
    execute(npm, "ci", "--ignore-scripts", "--no-fund", cwd=folder)
    execute(npm, "audit", "--audit-level=high", cwd=folder)
compiler = vault / "node_modules/typescript/bin/tsc"
for name in ("../../packages/shared-contracts", "packages/play-core", "packages/playmat-protocol"):
    execute("node", compiler, "-p", name + "/tsconfig.build.json", cwd=vault)
for app in ("server", "web"):
    execute("node", compiler, "-p", "apps/" + app + "/tsconfig.json", cwd=vault)
execute("node", compiler, "--strict", "--noEmit", "--target", "ES2022", "--module", "ESNext",
        "--moduleResolution", "bundler", "--skipLibCheck", "workspace.ts", cwd=forge)
execute("node", "../../node_modules/vite/bin/vite.js", "build", cwd=vault / "apps/web")
execute("node", "scripts/collect-third-party-notices.mjs", "web")
execute(npm, "run", "build:manifold", cwd=forge)
execute("node", "scripts/collect-third-party-notices.mjs", "forge")
execute(sys.executable, "scripts/assemble-forge.py")
execute("node", "scripts/build-forge-workspace.mjs")
copytree(forge / "build/workspace", vault / "apps/web/dist/forge")
for name in ("catalog-integration.mjs", "hosted-forge.mjs", "android-offline.mjs"):
    copyfile(target / "tests" / name, vault / name)
print("Vault Fastify verification root", vault)
print("Offline file", forge / "build/forge-local.html")
