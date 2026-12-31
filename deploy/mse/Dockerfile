FROM debian:trixie-slim
RUN dpkg --add-architecture i386 && apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pil wine wine32:i386 wine64 xvfb xauth fonts-liberation fontconfig \
    && rm -rf /var/lib/apt/lists/* && useradd -u 1000 -m renderer \
    && install -d -o renderer -g renderer /queue
ENV HOME=/tmp/home WINEPREFIX=/tmp/wine WINEDEBUG=-all WINEDLLOVERRIDES="mscoree,mshtml=" LANG=C.UTF-8
WORKDIR /app
COPY render.py entry.sh ./
USER 1000:1000
ENTRYPOINT ["xvfb-run","-a","-s","-screen 0 1280x1024x24 -nolisten tcp","sh","/app/entry.sh"]
