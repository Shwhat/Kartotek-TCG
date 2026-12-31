#!/bin/sh
set -eu
umask 077
test -r /pack/mse.exe && test -d /pack/data/magic.mse-game || { echo 'Mount a complete Magic Set Editor installation at /pack.'; exit 1; }
mkdir -p "$WINEPREFIX" "$HOME/.local/share/fonts"
if test -d "/pack/Magic - Fonts"; then
  ln -sfn "/pack/Magic - Fonts" "$HOME/.local/share/fonts/pack"
fi
fc-cache -f "$HOME/.local/share/fonts"
wineserver -p120
wine wineboot.exe -i
exec python3 -u /app/render.py "$@"
