#!/bin/sh
# Builds NexusTV.wgt (unsigned: TizenBrew Installer signs it with your Samsung certificate).
set -e
cd "$(dirname "$0")/.."
VERSION=$(python3 -c "import json;print(json.load(open('app/version.json'))['version'])")
rm -rf build/wgt && mkdir -p build/wgt
cp app/app.js app/style.css app/nxverify.js tizen/loader.js tizen/icon.png build/wgt/
sed "s/__VERSION__/$VERSION/" tizen/config.xml > build/wgt/config.xml
python3 - "$VERSION" <<'PY'
import sys, re
v = sys.argv[1]
html = open('app/index.html').read()
html = html.replace('<link rel="stylesheet" href="style.css">', '')
html = html.replace('<script src="app.js"></script>', '<script>window.NX_BUNDLED="%s";</script>\n<script src="loader.js"></script>' % v)
open('build/wgt/index.html', 'w').write(html)
PY
(cd build/wgt && rm -f ../NexusTV.wgt && zip -qr ../NexusTV.wgt .)
echo "Built build/NexusTV.wgt ($VERSION)"
