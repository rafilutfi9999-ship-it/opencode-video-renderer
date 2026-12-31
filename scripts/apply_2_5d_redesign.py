#!/usr/bin/env python3
from pathlib import Path
import os, sys
skill=Path(os.environ.get("SKILL_DIR",Path.home()/".config/opencode/skills/faceless-shorts")).resolve()
# Find renderer by paired module layout; ZIP releases use different folder names.
matches=[]
for toon_candidate in skill.rglob("toon.js"):
    src_dir=toon_candidate.parent.parent
    candidate_shots=src_dir/"shots.js"
    if candidate_shots.is_file() and src_dir.name=="src":
        matches.append((src_dir.parent,toon_candidate,candidate_shots))
if not matches:
    found=[str(p.relative_to(skill)) for p in skill.rglob("toon.js")]
    sys.exit(f"2.5D patch failed: no src/core/toon.js with sibling src/shots.js under {skill}; candidates={found[:20]}")
base,toon_path,shots_path=matches[0]
if len(matches)>1:
    print(f"Multiple renderer candidates found; using {base}")
toon,shots=toon_path.read_text(),shots_path.read_text()
old="  leg(bx - 42, -1); leg(bx + 42, 1);"
new="  if (!S.riggedLayers) { leg(bx - 42, -1); leg(bx + 42, 1); }"
if old in toon: toon=toon.replace(old,new,1)
elif new not in toon: sys.exit("2.5D patch failed: leg draw anchor changed")
old="""    g.strokeStyle = INK; g.lineWidth = 14;
    g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(ex, ey, hx, hy); g.stroke();
    if (hold) { g.save(); hold(g, hx, hy, side * (a + e) * R2D, side); g.restore(); }
    g.fillStyle = INK; g.beginPath(); g.ellipse(hx, hy, 15, 17, 0, 0, Math.PI * 2); g.fill();"""
new="""    if (!S.riggedLayers) {
      g.strokeStyle = INK; g.lineWidth = 14;
      g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(ex, ey, hx, hy); g.stroke();
    }
    if (hold) { g.save(); hold(g, hx, hy, side * (a + e) * R2D, side); g.restore(); }
    if (!S.riggedLayers) { g.fillStyle = INK; g.beginPath(); g.ellipse(hx, hy, 15, 17, 0, 0, Math.PI * 2); g.fill(); }"""
if old in toon: toon=toon.replace(old,new,1)
elif new not in toon: sys.exit("2.5D patch failed: arm draw anchor changed")
if "// 2.5D hybrid character: 2D identity artwork" not in toon:
 marker="// A pose-rig facade over the existing 2D cut-out."
 if marker in toon: toon=toon[:toon.index(marker)].rstrip()+"\n"
 cls=r'''
// 2.5D hybrid: original 2D face/torso + articulated 3D limbs with real depth and shadows.
export class RiggedToon extends Toon {
  constructor(look = {}, opts = {}) {
    super(look, opts);
    this.rigGroup = new THREE.Group(); this.rigGroup.position.z = 0.035; this.pivot.add(this.rigGroup);
    const ink = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.92, metalness: 0 });
    const limbGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
    const jointGeo = new THREE.SphereGeometry(1, 14, 10);
    const limb = (r) => { const m=new THREE.Mesh(limbGeo,ink); m.scale.set(r,1,r); m.castShadow=true; m.receiveShadow=true; this.rigGroup.add(m); return m; };
    const joint = (r) => { const m=new THREE.Mesh(jointGeo,ink); m.scale.setScalar(r); m.castShadow=true; m.receiveShadow=true; this.rigGroup.add(m); return m; };
    this.rig={arms:[-1,1].map(()=>({upper:limb(.0125),lower:limb(.0115),shoulder:joint(.014),elbow:joint(.012),hand:joint(.014)})),
      legs:[-1,1].map(()=>({upper:limb(.014),lower:limb(.012),hip:joint(.014),knee:joint(.013),shoe:joint(.022)}))};
    this.set({});
  }
  _point(x,y,z=.045){const s=this.H/1024;return new THREE.Vector3((x-256)*s,(1000-y)*s,z);}
  _segment(mesh,a,b){const d=b.clone().sub(a),len=Math.max(.001,d.length());mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());mesh.scale.y=len;}
  _updateRig(st){
    const sit=st.legs==="sit",jump=st.legs==="jump",walking=st.legs==="walk"||st.legs==="run";
    const by=(sit?210:0)+(this.look.kid?190:0)+(st.bob||0)+(jump?-60:0),top=330+by,hipY=600+by*.98-26,phase=st.phase||0;
    [-1,1].forEach((side,i)=>{
      const a=side<0?(st.armL||[8,6]):(st.armR||[8,6]),sx=256+side*66,sy=top+46,u=118,lo=112;
      const a1=a[0]*Math.PI/180,a2=(a[0]+a[1])*Math.PI/180;
      const shoulder=this._point(sx,sy),ex=sx+side*Math.sin(a1)*u,ey=sy+Math.cos(a1)*u;
      const elbow=this._point(ex,ey),hand=this._point(ex+side*Math.sin(a2)*lo,ey+Math.cos(a2)*lo),arm=this.rig.arms[i];
      this._segment(arm.upper,shoulder,elbow);this._segment(arm.lower,elbow,hand);
      arm.shoulder.position.copy(shoulder);arm.elbow.position.copy(elbow);arm.hand.position.copy(hand);
    });
    [-1,1].forEach((side,i)=>{
      const leg=this.rig.legs[i],sx=256+side*42;let kx,ky,fx,fy;
      if(sit){kx=sx+side*30;ky=hipY+44;fx=sx+side*34;fy=1000;}
      else if(walking){const a=Math.sin(phase+(side>0?Math.PI:0))*(st.legs==="run"?1:.55),lift=Math.max(0,-Math.cos(phase+(side>0?Math.PI:0)))*(st.legs==="run"?70:34);kx=sx+a*22+side*6;ky=hipY+200-lift*.6;fx=sx+a*34+side*8;fy=1000-lift;}
      else if(jump){kx=sx+side*40;ky=hipY+170;fx=sx+side*18;fy=940;}
      else{kx=sx+side*4;ky=hipY+210;fx=sx+side*10;fy=1000;}
      const hip=this._point(sx,hipY),knee=this._point(kx,ky),foot=this._point(fx,fy),shoe=this._point(fx+side*10,fy-4,.055);
      this._segment(leg.upper,hip,knee);this._segment(leg.lower,knee,foot);
      leg.hip.position.copy(hip);leg.knee.position.copy(knee);leg.shoe.position.copy(shoe);leg.shoe.scale.set(.035,.018,.022);
    });
  }
  set(st={}){
    const pose={...st};
    if((pose.legs==="walk"||pose.legs==="run")&&!Array.isArray(pose.armL)&&!Array.isArray(pose.armR)){
      const swing=Math.sin(pose.phase||0)*(pose.legs==="run"?30:22);pose.armL=[8-swing*.55,6];pose.armR=[8+swing*.55,6];
    }
    if(pose.legs==="walk"||pose.legs==="run")pose.bob=0;
    super.set({...pose,riggedLayers:true});if(this.rig)this._updateRig(pose);this.st=pose;return this;
  }
  poseAt(frames,time){return this.set(interpolatePose(frames,time));}
  walkAt(time,options={}){return this.set({...this.st,...walkPose(time,options)});}
  reach(side,target,{upper=118,lower=112}={}){
    const left=side==="L"||side===-1,sign=left?-1:1,by=(this.st?.legs==="sit"?210:0)+(this.look?.kid?190:0)+(this.st?.bob||0);
    const ik=solveTwoBoneIK({x:256+sign*66,y:330+by+46},target,upper,lower,sign);
    this.set({...this.st,[left?"armL":"armR"]:[ik.shoulder,ik.elbow]});return {...ik,hand:{x:target.x,y:target.y}};
  }
}
'''
 toon=toon.rstrip()+"\n\n"+cls
shots=shots.replace("import { Toon, PROPS } from './core/toon.js';","import { RiggedToon, PROPS } from './core/toon.js';")
shots=shots.replace("import { RiggedToon } from './core/toon.js';","import { RiggedToon, PROPS } from './core/toon.js';")
shots=shots.replace("import { Toon } from './core/toon.js';","import { RiggedToon } from './core/toon.js';")
shots=shots.replace("const person = (k, opts) => new Toon(","const person = (k, opts) => new RiggedToon(")
if "const person = (k, opts) => new RiggedToon(" not in shots: sys.exit("2.5D patch failed: cast factory anchor changed")
if "import { RiggedToon, PROPS }" not in shots and "PROPS" in shots: sys.exit("2.5D patch failed: PROPS import missing")
toon_path.write_text(toon);shots_path.write_text(shots)
import subprocess
subprocess.run(["node", "--check", str(toon_path)], check=True)
subprocess.run(["node", "--check", str(shots_path)], check=True)
print(f"2.5D articulated limb rig installed: {base}")
