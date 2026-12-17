#!/usr/bin/env python3
"""Assemble ui/ into a single HTML page with the bundled card back embedded.

Usage: python3 tools/assemble.py [output.html]
Default output: build/toplabel.html
"""
import base64, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UI = os.path.join(ROOT, 'ui')

def read(name):
    with open(os.path.join(UI, name), encoding='utf-8') as f:
        return f.read()

def assemble():
    names = [l.strip() for l in read('manifest.txt').splitlines() if l.strip() and not l.strip().startswith('#')]
    js = '\n'.join(read(n) for n in names if n not in ('vendor/manifold.js', 'vendor/three.min.js', 'vendor/clipper.js')) + '\n'
    media_types = {
        '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
        '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif',
        '.bmp': 'image/bmp', '.ico': 'image/x-icon',
    }
    folder = os.path.join(ROOT, 'assets', 'Cardbacks')
    catalog = []
    for filename in sorted(os.listdir(folder)):
        media = media_types.get(os.path.splitext(filename)[1].lower())
        asset = os.path.join(folder, filename)
        if not media or not os.path.isfile(asset):
            continue
        with open(asset, 'rb') as f:
            image = base64.b64encode(f.read()).decode('ascii')
        catalog.append({'file': filename, 'url': f'data:{media};base64,{image}'})
    marker = '/*CARD_BACK_FILES*/ []'
    if marker not in js:
        raise ValueError('The bundled card-back catalog marker is missing.')
    js = js.replace(marker, json.dumps(catalog), 1)
    js = js.replace('</script', '<\\/script').replace('<script', '<\\x73cript')
    three = read('vendor/three.min.js').replace('</script', '<\\/script').replace('<script', '<\\x73cript')
    manifold = read('vendor/manifold.js').replace('</script', '<\\/script').replace('<script', '<\\x73cript')
    clipper = read('vendor/clipper.js').replace('</script', '<\\/script').replace('<script', '<\\x73cript')
    return read('index.html').replace('/*CSS*/', read('style.css'), 1).replace('/*THREE*/', three, 1).replace('/*MANIFOLD*/', manifold, 1).replace('/*CLIPPER*/', clipper, 1).replace('/*JS*/', js, 1)

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'build', 'toplabel.html')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        f.write(assemble())
    print(out)
