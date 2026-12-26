#!/bin/sh
# Run inside a fresh HeyGen Computer media sandbox with render-dial.py.
set -eu
cd "$(dirname "$0")"
if [ ! -x .dial-env/bin/python ]; then
  uv venv --python 3.11 .dial-env
fi
uv pip install --python .dial-env/bin/python bpy==4.5.18 pillow==13.0.0
DIAL_DIR=. SAVE_BLEND=1 .dial-env/bin/python render-dial.py
.dial-env/bin/python - <<'PY'
from PIL import Image
for theme in ['light', 'dark']:
    im = Image.open('dial-' + theme + '.png')
    for px in [480, 760]:
        im.resize((px, px), Image.Resampling.LANCZOS).save(f'search-{theme}-{px}.webp', quality=87)
PY
