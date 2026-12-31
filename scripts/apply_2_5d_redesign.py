#!/usr/bin/env python3
from pathlib import Path
import os, sys

skill = Path(os.environ.get("SKILL_DIR", Path.home() / ".config/opencode/skills/faceless-shorts"))
example = skill / "styles/tall-tale/example"
toon_path, shots_path = example / "src/core/toon.js", example / "src/shots.js"
rig_source = Path("renderer-2_5d/rig.js")
if not all(p.is_file() for p in (toon_path, shots_path, rig_source)):
    sys.exit("2.5D patch failed: expected Tall Tale renderer files are missing")
toon, shots, rig = toon_path.read_text(encoding="utf-8"), shots_path.read_text(encoding="utf-8"), rig_source.read_text(encoding="utf-8")

if "export class RiggedToon extends Toon" not in toon:
    anchor = "import * as THREE from 'three';"
    if anchor not in toon:
        sys.exit("2.5D patch failed: Toon import anchor changed")
    toon = toon.replace(anchor, anchor + "\\nimport { solveTwoBoneIK, interpolatePose, walkPose } from './rig.js';", 1)
    toon += "\\n\\n// Pose-rig facade: deterministic keyframes, two-bone arm IK and grounded gait.\\n"
    toon += "export class RiggedToon extends Toon {\\n"
    toon += "  poseAt(frames, time) { this.set(interpolatePose(frames, time)); return this; }\\n"
    toon += "  walkAt(time, options = {}) { this.set({ ...(this.st || {}), ...walkPose(time, options) }); return this; }\\n"
    toon += "  reach(side, target, { upper = 118, lower = 112 } = {}) {\\n"
    toon += "    const isLeft = side === 'L' || side === -1, sign = isLeft ? -1 : 1;\\n"
    toon += "    const by = (this.st?.legs === 'sit' ? 210 : 0) + (this.look?.kid ? 190 : 0) + (this.st?.bob || 0);\\n"
    toon += "    const root = { x: 256 + sign * 66, y: 330 + by + 46 };\\n"
    toon += "    const ik = solveTwoBoneIK(root, target, upper, lower, sign);\\n"
    toon += "    this.set({ ...(this.st || {}), [isLeft ? 'armL' : 'armR']: [ik.shoulder, ik.elbow] });\\n"
    toon += "    return { ...ik, hand: { x: target.x, y: target.y } };\\n  }\\n}\\n"
if "import { RiggedToon } from './core/toon.js';" not in shots:
    shots = shots.replace("import { Toon } from './core/toon.js';", "import { RiggedToon } from './core/toon.js';", 1)
shots = shots.replace(
    "const person = (k, opts) => new Toon({ ...LOOK[k], extra: [...(LOOK[k].extra || [])] }, opts);",
    "const person = (k, opts) => new RiggedToon({ ...LOOK[k], extra: [...(LOOK[k].extra || [])] }, opts);", 1)
if "new RiggedToon(" not in shots:
    sys.exit("2.5D patch failed: person factory anchor changed")
toon_path.write_text(toon, encoding="utf-8")
shots_path.write_text(shots, encoding="utf-8")
(example / "src/core/rig.js").write_text(rig, encoding="utf-8")
print("2.5D Hybrid pose-rig layer installed.")
