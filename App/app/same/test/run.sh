#!/bin/sh
set -eu
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
flags="-std=c11 -O2 -Wall -Wextra -Werror -fsanitize=address,undefined -no-pie -IApp"
cc $flags -DENABLE_FEAT_F4HWN -DENABLE_CHINESE -DENABLE_FMRADIO \
  -DENABLE_WIDE_RX -DENABLE_BK4829_RX_760 App/app/doppler/test/test_adapter.c \
  App/app/same/*.c App/external/printf/printf.c App/frequencies.c -o "$dir/adapter"
"$dir/adapter"
cc $flags App/app/doppler/test/test_core.c -lm -o "$dir/core"
"$dir/core"
cc $flags App/app/same/*.c App/app/same/test/test.c -o "$dir/same"
"$dir/same"
python3 - <<'PY'
from pathlib import Path
import re,struct
source = Path("App/app/same/events.c").read_text() + Path("App/app/doppler/doppler_app.c").read_text()
chars = set(re.findall('[一-鿿]', source))
for p in Path('docs').glob('font*/cn_font.bin'):
    index = {chr(n >> 16) for n, in struct.iter_unpack('<I',p.read_bytes()[162384:189448])}
    assert not chars - index, chars - index
    print(p, len(chars), 'glyphs present')
PY
cc $flags App/app/same/modem.c App/app/same/same.c App/app/same/test/audio.c -o "$dir/audio"
python3 App/app/same/test/audio.py "$dir/audio"
