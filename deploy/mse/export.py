"""Launch only for an active export. Restrict the entire subprocess tree before starting X or Wine."""
import ctypes as c
import errno
import os
from pathlib import Path
import socket
import tempfile
import time
import shutil
import struct
import sys

ROOT = Path("/data/mse")
WORK = ROOT / "work"
HERE = Path(__file__).parent


def restrict():
    # Landlock ABI 1-3, Linux x86-64. Refuse to run without filesystem isolation.
    libc = c.CDLL(None, use_errno=True)

    def checked(result):
        if result < 0:
            raise OSError(c.get_errno(), "Cannot isolate template export")
        return result

    abi = checked(libc.syscall(444, 0, 0, 1))
    access = (1 << (15 if abi >= 3 else 14 if abi >= 2 else 13)) - 1
    rules = checked(libc.syscall(444, struct.pack("Q", access), 8, 0))

    def allow(path, rights):
        fd = os.open(path, os.O_PATH | os.O_CLOEXEC)
        try:
            checked(libc.syscall(445, rules, 1, struct.pack("=Qi", rights, fd), 0))
        finally:
            os.close(fd)

    for directory in ["/usr", "/bin", "/lib", "/lib64", "/etc", "/proc", "/sys", HERE, ROOT / "pack"]:
        allow(directory, 0b1101)  # execute, read file and read directory
    for device in ["/dev/null", "/dev/urandom", "/dev/random", "/dev/zero"]:
        allow(device, 6)
    for directory in [WORK, "/tmp", "/dev/shm"]:
        allow(directory, access & ~1)
    checked(libc.prctl(38, 1, 0, 0, 0))  # no_new_privs
    checked(libc.syscall(446, rules, 0))
    os.close(rules)

    # The display and Wine use local Unix sockets. Deny network sockets and process inspection.
    sc = c.CDLL("libseccomp.so.2")
    sc.seccomp_init.restype = c.c_void_p
    ctx = c.c_void_p(sc.seccomp_init(0x7fff0000))
    if not ctx:
        raise RuntimeError("Cannot create export filter")
    for call in [b"ptrace", b"process_vm_readv", b"process_vm_writev", b"pidfd_getfd",
                 b"io_uring_setup", b"setns", b"unshare"]:
        checked(sc.seccomp_rule_add_array(ctx, 0x50000 | errno.EPERM, sc.seccomp_syscall_resolve_name(call), 0, None))
    other_family = struct.pack("IIQQ", 0, 1, socket.AF_UNIX, 0)  # SCMP_CMP_NE
    checked(sc.seccomp_rule_add_array(ctx, 0x50000 | errno.EAFNOSUPPORT,
                                      sc.seccomp_syscall_resolve_name(b"socket"), 1, other_family))
    checked(sc.seccomp_load(ctx))
    sc.seccomp_release(ctx)


if __name__ == "__main__":
    os.umask(0o077)
    WORK.mkdir(exist_ok=True)
    os.chdir(WORK)
    restrict()
    if "--test-isolation" in sys.argv:
        try:
            Path("/data/private").read_bytes()
            raise AssertionError("Unexpected library access")
        except PermissionError:
            pass
        try:
            socket.socket(socket.AF_INET)
            raise AssertionError("Unexpected network access")
        except OSError as exc:
            assert exc.errno == errno.EAFNOSUPPORT
        sys.exit(0)
    # Reclaim abandoned temporary prefixes after a container crash.
    for old in WORK.glob("session-*"):
        if old.stat().st_mtime < time.time() - 3600:
            shutil.rmtree(old, ignore_errors=True)
    home = Path(tempfile.mkdtemp(prefix="session-", dir=WORK))
    os.chdir(home)
    (home / "wine").mkdir()
    fonts = home / ".local/share/fonts"
    fonts.mkdir(parents=True, exist_ok=True)
    if not (fonts / "pack").is_symlink():
        (fonts / "pack").symlink_to(ROOT / "pack/Magic - Fonts")
    env = dict(HOME=str(home), PATH="/usr/bin:/bin", LANG="C.UTF-8", WINEPREFIX=str(home / "wine"),
               WINEDEBUG="-all", WINEDLLOVERRIDES="mscoree,mshtml=", PYTHONDONTWRITEBYTECODE="1")
    os.execve("/usr/bin/xvfb-run", ["xvfb-run", "-a", "-s", "-screen 0 1280x1024x24 -nolisten tcp",
              "python3", "-u", str(HERE / "render.py"), *sys.argv[1:]], env)
