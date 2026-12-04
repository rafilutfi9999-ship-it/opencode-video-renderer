import json
import os
import re
import shutil
import subprocess
import sys


STYLE_OVERRIDE_NOTE = """# TALL-TALE VISUAL STYLE: 2D CHIBI FLAT-VECTOR CARTOON + TORN PAPER SUBTITLE

You MUST render every scene in `src/shots.js` using the global 2D cartoon drawing functions already loaded on `window` via `src/core/cartoon_kit.js`:
```js
const {
  drawCartoonBackdrop,
  drawChibiCharacter,
  drawRubberStamp,
  drawNameplate,
  drawIdeaBulb,
  drawQuestionMarks,
  drawSpotlightStat,
  drawPadlock,
  drawSparkle,
  drawTornPaperSubtitle,
} = window;
