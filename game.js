(async function() {
  const canvas = document.getElementById("glcanvas");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" })
          || canvas.getContext("webgl", { antialias: true, alpha: false });
  if (!gl) {
    document.getElementById("loading-sub").textContent = "WebGL is not available in this browser.";
    return;
  }

  const isWebGL2 = (typeof WebGL2RenderingContext !== "undefined") && (gl instanceof WebGL2RenderingContext);
  const anisoExt = gl.getExtension("EXT_texture_filter_anisotropic")
                || gl.getExtension("MOZ_EXT_texture_filter_anisotropic")
                || gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
  const maxAniso = anisoExt ? Math.min(16, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;
  const texInternalFmt = isWebGL2 ? gl.SRGB8_ALPHA8 : gl.RGBA;

  // =========================================================================
  // 1. MATRIX MATH
  // =========================================================================
  function mat4Perspective(fovy, aspect, near, far) {
    const f = 1.0 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }
  function mat4LookAt(eye, center, up) {
    let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    let zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
    let xx = up[1]*zz - up[2]*zy, xy = up[2]*zx - up[0]*zz, xz = up[0]*zy - up[1]*zx;
    let xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
    let yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx*eye[0]+xy*eye[1]+xz*eye[2]),
      -(yx*eye[0]+yy*eye[1]+yz*eye[2]),
      -(zx*eye[0]+zy*eye[1]+zz*eye[2]),
      1
    ]);
  }
  function mat4TRS(tx, ty, tz, yaw, pitch, roll, sx, sy, sz) {
    const cy = Math.cos(yaw), syw = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const r00 = cy * cr + syw * sp * sr;
    const r01 = -cy * sr + syw * sp * cr;
    const r02 = syw * cp;
    const r10 = cp * sr;
    const r11 = cp * cr;
    const r12 = -sp;
    const r20 = -syw * cr + cy * sp * sr;
    const r21 = syw * sr + cy * sp * cr;
    const r22 = cy * cp;
    return new Float32Array([
      r00 * sx, r10 * sx, r20 * sx, 0,
      r01 * sy, r11 * sy, r21 * sy, 0,
      r02 * sz, r12 * sz, r22 * sz, 0,
      tx, ty, tz, 1
    ]);
  }
  function mat4Mul(a, b, out) {
    out = out || new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      const b0 = b[c*4], b1 = b[c*4+1], b2 = b[c*4+2], b3 = b[c*4+3];
      out[c*4]   = a[0]*b0 + a[4]*b1 + a[8]*b2  + a[12]*b3;
      out[c*4+1] = a[1]*b0 + a[5]*b1 + a[9]*b2  + a[13]*b3;
      out[c*4+2] = a[2]*b0 + a[6]*b1 + a[10]*b2 + a[14]*b3;
      out[c*4+3] = a[3]*b0 + a[7]*b1 + a[11]*b2 + a[15]*b3;
    }
    return out;
  }
  function mat4FromTRSQuat(t, q, s) {
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    const sx = s[0], sy = s[1], sz = s[2];
    return new Float32Array([
      (1 - (yy + zz)) * sx, (xy + wz) * sx,       (xz - wy) * sx,       0,
      (xy - wz) * sy,       (1 - (xx + zz)) * sy, (yz + wx) * sy,       0,
      (xz + wy) * sz,       (yz - wx) * sz,       (1 - (xx + yy)) * sz, 0,
      t[0],                 t[1],                 t[2],                 1
    ]);
  }

  // =========================================================================
  // 2. SHADERS: BIOME SKY DOME + 44-BONE CHIBI RENDERER + BIOME WORLD SHADER
  // =========================================================================
  function compileShader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function createProgram(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compileShader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  // --- A. Biome Sky Backdrop Shader ---
  const skyProg = createProgram(
    `attribute vec2 aPos;
     varying vec2 vUv;
     void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.9999, 1.0); }`,
    `precision highp float;
     varying vec2 vUv;
     uniform float uPitch;
     uniform float uYaw;
     uniform vec3 uSkyBot;
     uniform vec3 uSkyMid;
     uniform vec3 uSkyTop;
     uniform vec3 uSunCol;
     void main() {
       float h = clamp(vUv.y - uPitch * 0.42, 0.0, 1.0);
       vec3 col = mix(uSkyBot, uSkyMid, smoothstep(0.0, 0.45, h));
       col = mix(col, uSkyTop, smoothstep(0.35, 1.0, h));
       float sunX = fract((uYaw / 6.283185) + 0.14);
       float dx = abs(vUv.x - sunX);
       dx = min(dx, 1.0 - dx);
       float sunDist = length(vec2(dx * 1.6, h - 0.72));
       col += uSunCol * smoothstep(0.36, 0.0, sunDist) * 0.36;
       col += (uSunCol * 0.6 + vec3(0.4)) * smoothstep(0.055, 0.024, sunDist) * 0.85;
       col = mix(uSkyBot * 1.05, col, smoothstep(0.0, 0.14, vUv.y));
       gl_FragColor = vec4(col, 1.0);
     }`
  );
  const skyQuadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyQuadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

  // --- B. Chibi Character Shader (44-Bone GPU Skinning + Exact Unlit/Lit + Ink Outline) ---
  const chibiProg = createProgram(
    `attribute vec3 aPos;
     attribute vec3 aNrm;
     attribute vec2 aUv;
     attribute float aOw;
     attribute vec4 aBIdx;
     attribute vec4 aBWgt;
     uniform mat4 uProj;
     uniform mat4 uView;
     uniform mat4 uModel;
     uniform mat4 uBones[44];
     uniform float uOutline;
     varying vec3 vNrm;
     varying vec3 vWorldPos;
     varying vec2 vUv;
     void main() {
       mat4 skin = uBones[int(aBIdx.x)] * aBWgt.x
                 + uBones[int(aBIdx.y)] * aBWgt.y
                 + uBones[int(aBIdx.z)] * aBWgt.z
                 + uBones[int(aBIdx.w)] * aBWgt.w;
       vec4 sp = skin * vec4(aPos, 1.0);
       vec3 sn = normalize(mat3(skin) * aNrm);
       float off = uOutline > 0.0 ? (aOw > 0.5 ? uOutline : -0.005) : 0.0;
       vec4 wp = uModel * vec4(sp.xyz + sn * off, 1.0);
       vWorldPos = wp.xyz;
       vNrm = normalize(mat3(uModel) * sn);
       vUv = aUv;
       gl_Position = uProj * uView * wp;
     }`,
    `precision highp float;
     varying vec3 vNrm;
     varying vec3 vWorldPos;
     varying vec2 vUv;
     uniform sampler2D uTex;
     uniform int uShading; // 0=lit, 2=solid(outline), 4=unlit_albedo
     uniform int uTexLinear;
     uniform vec3 uSolidColor;
     uniform vec3 uCamPos;
     vec3 srgbToLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
     vec3 linearToSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }
     vec3 acesFilmic(vec3 x) {
       const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
       return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
     }
     void main() {
       if (uShading == 2) { gl_FragColor = vec4(uSolidColor, 1.0); return; }
       vec3 texRaw = texture2D(uTex, vUv).rgb;
       if (uShading == 4) {
         gl_FragColor = vec4((uTexLinear == 1) ? linearToSrgb(texRaw) : texRaw, 1.0);
         return;
       }
       vec3 albedo = (uTexLinear == 1) ? texRaw : srgbToLinear(texRaw);
       vec3 N = normalize(vNrm);
       vec3 V = normalize(uCamPos - vWorldPos);
       vec3 L1 = normalize(vec3(0.55, 0.72, 0.80));
       vec3 L2 = normalize(vec3(-0.75, 0.40, 0.55));
       vec3 L3 = normalize(vec3(0.0, 0.55, -0.90));
       float hemi = 0.5 + 0.5 * N.y;
       vec3 ambient = mix(vec3(0.28, 0.29, 0.32), vec3(0.42, 0.43, 0.45), hemi);
       float d1 = max(dot(N, L1), 0.0) * 0.44;
       float d2 = max(dot(N, L2), 0.0) * 0.19;
       float d3 = max(dot(N, L3), 0.0) * 0.16;
       vec3 H1 = normalize(L1 + V);
       float spec = pow(max(dot(N, H1), 0.0), 32.0) * 0.045;
       float fres = pow(1.0 - max(dot(N, V), 0.0), 3.5) * 0.03;
       vec3 linCol = albedo * (ambient + d1 + d2 + d3) + vec3(spec + fres);
       gl_FragColor = vec4(linearToSrgb(acesFilmic(linCol * 1.12)), 1.0);
     }`
  );
  const cLoc = {
    aPos: gl.getAttribLocation(chibiProg, "aPos"),
    aNrm: gl.getAttribLocation(chibiProg, "aNrm"),
    aUv: gl.getAttribLocation(chibiProg, "aUv"),
    aOw: gl.getAttribLocation(chibiProg, "aOw"),
    aBIdx: gl.getAttribLocation(chibiProg, "aBIdx"),
    aBWgt: gl.getAttribLocation(chibiProg, "aBWgt"),
    uProj: gl.getUniformLocation(chibiProg, "uProj"),
    uView: gl.getUniformLocation(chibiProg, "uView"),
    uModel: gl.getUniformLocation(chibiProg, "uModel"),
    uBones: gl.getUniformLocation(chibiProg, "uBones[0]"),
    uTex: gl.getUniformLocation(chibiProg, "uTex"),
    uShading: gl.getUniformLocation(chibiProg, "uShading"),
    uOutline: gl.getUniformLocation(chibiProg, "uOutline"),
    uTexLinear: gl.getUniformLocation(chibiProg, "uTexLinear"),
    uSolidColor: gl.getUniformLocation(chibiProg, "uSolidColor"),
    uCamPos: gl.getUniformLocation(chibiProg, "uCamPos"),
  };

  // --- C. Stylized Biome World Shader ---
  const worldProg = createProgram(
    `attribute vec3 aPos;
     attribute vec3 aNrm;
     attribute vec3 aCol;
     uniform mat4 uProj;
     uniform mat4 uView;
     uniform mat4 uModel;
     varying vec3 vNrm;
     varying vec3 vCol;
     varying vec3 vWorldPos;
     void main() {
       vec4 wp = uModel * vec4(aPos, 1.0);
       vWorldPos = wp.xyz;
       vNrm = normalize(mat3(uModel) * aNrm);
       vCol = aCol;
       gl_Position = uProj * uView * wp;
     }`,
    `precision highp float;
     varying vec3 vNrm;
     varying vec3 vCol;
     varying vec3 vWorldPos;
     uniform vec3 uCamPos;
     uniform vec3 uTint;
     uniform vec3 uFogCol;
     uniform float uAlpha;
     uniform float uUnlit;
     void main() {
       vec3 base = vCol * uTint;
       if (uUnlit > 0.5) {
         gl_FragColor = vec4(base, uAlpha);
         return;
       }
       vec3 N = normalize(vNrm);
       vec3 V = normalize(uCamPos - vWorldPos);
       vec3 L = normalize(vec3(0.45, 0.85, 0.35));
       float diff = smoothstep(-0.25, 0.85, dot(N, L)) * 0.44;
       float hemi = 0.5 + 0.5 * N.y;
       vec3 amb = mix(vec3(0.50, 0.54, 0.64), vec3(0.76, 0.80, 0.84), hemi);
       float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.14;
       vec3 col = base * (amb + diff) + vec3(0.95, 0.98, 1.0) * rim;
       float dist = length(uCamPos - vWorldPos);
       float fog = smoothstep(60.0, 170.0, dist);
       col = mix(col, uFogCol, fog * 0.85);
       gl_FragColor = vec4(col, uAlpha);
     }`
  );
  const wLoc = {
    aPos: gl.getAttribLocation(worldProg, "aPos"),
    aNrm: gl.getAttribLocation(worldProg, "aNrm"),
    aCol: gl.getAttribLocation(worldProg, "aCol"),
    uProj: gl.getUniformLocation(worldProg, "uProj"),
    uView: gl.getUniformLocation(worldProg, "uView"),
    uModel: gl.getUniformLocation(worldProg, "uModel"),
    uCamPos: gl.getUniformLocation(worldProg, "uCamPos"),
    uTint: gl.getUniformLocation(worldProg, "uTint"),
    uFogCol: gl.getUniformLocation(worldProg, "uFogCol"),
    uAlpha: gl.getUniformLocation(worldProg, "uAlpha"),
    uUnlit: gl.getUniformLocation(worldProg, "uUnlit"),
  };

  // =========================================================================
  // 3. UNPACK RIGGED & ANIMATED CHIBI CHARACTERS (2-BYTE ALIGNED)
  // =========================================================================
  async function fetchGunzip(url) {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error("Failed to load " + url + " (" + resp.status + ")");
    const ab = await new Response(resp.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    return new Uint8Array(ab);
  }

  async function loadChibiStatic(key, meta) {
    const [raw, animRaw] = await Promise.all([
      fetchGunzip(`assets/${key}.bin.gz`),
      fetchGunzip(`assets/${key}_anims.json.gz`),
    ]);
    const vCount = meta.vCount, iCount = meta.iCount;
    let off = 0;
    const posQ = new Uint16Array(raw.buffer, off, vCount * 3); off += vCount * 6;
    const uvQ  = new Uint16Array(raw.buffer, off, vCount * 2); off += vCount * 4;
    const idx  = new Uint16Array(raw.buffer, off, iCount);     off += iCount * 2;
    const nrmQ = new Int8Array(raw.buffer, off, vCount * 3);   off += vCount * 3;
    const jQ   = new Uint8Array(raw.buffer, off, vCount * 4);  off += vCount * 4;
    const wQ   = new Uint8Array(raw.buffer, off, vCount * 4);  off += vCount * 4;
    const owQ  = new Uint8Array(raw.buffer, off, vCount);      off += vCount;

    const pos  = new Float32Array(vCount * 3);
    const nrm  = new Float32Array(vCount * 3);
    const uv   = new Float32Array(vCount * 2);
    const bIdx = new Float32Array(vCount * 4);
    const bWgt = new Float32Array(vCount * 4);
    const ow   = new Float32Array(vCount);
    const [mx, my, mz] = meta.pMin;
    const [sx, sy, sz] = meta.pScale;
    const inv16 = 1.0 / 65535.0, inv7 = 1.0 / 127.0, inv8 = 1.0 / 255.0;
    for (let i = 0; i < vCount; i++) {
      const i3 = i * 3, i2 = i * 2, i4 = i * 4;
      pos[i3]     = mx + posQ[i3]   * inv16 * sx;
      pos[i3+1]   = my + posQ[i3+1] * inv16 * sy;
      pos[i3+2]   = mz + posQ[i3+2] * inv16 * sz;
      nrm[i3]     = nrmQ[i3]   * inv7;
      nrm[i3+1]   = nrmQ[i3+1] * inv7;
      nrm[i3+2]   = nrmQ[i3+2] * inv7;
      uv[i2]      = uvQ[i2]    * inv16;
      uv[i2+1]    = uvQ[i2+1]  * inv16;
      bIdx[i4]    = jQ[i4];   bIdx[i4+1] = jQ[i4+1];
      bIdx[i4+2]  = jQ[i4+2]; bIdx[i4+3] = jQ[i4+3];
      bWgt[i4]    = wQ[i4]   * inv8; bWgt[i4+1] = wQ[i4+1] * inv8;
      bWgt[i4+2]  = wQ[i4+2] * inv8; bWgt[i4+3] = wQ[i4+3] * inv8;
      ow[i]       = owQ[i];
    }

    const bPos  = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bPos);  gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    const bNrm  = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bNrm);  gl.bufferData(gl.ARRAY_BUFFER, nrm, gl.STATIC_DRAW);
    const bUv   = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bUv);   gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    const bBIdx = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bBIdx); gl.bufferData(gl.ARRAY_BUFFER, bIdx, gl.STATIC_DRAW);
    const bBWgt = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bBWgt); gl.bufferData(gl.ARRAY_BUFFER, bWgt, gl.STATIC_DRAW);
    const bOw   = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bOw);   gl.bufferData(gl.ARRAY_BUFFER, ow, gl.STATIC_DRAW);
    const bIdxE = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdxE); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

    const anims = JSON.parse(new TextDecoder().decode(animRaw));
    const skin = {
      parents: meta.skin.parents,
      restT: meta.skin.restT,
      restR: meta.skin.restR,
      restS: meta.skin.restS,
      ibm: meta.skin.ibm.map((m) => new Float32Array(m)),
    };

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, texInternalFmt, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([220, 210, 200, 255]));
    const img = new Image();
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, texInternalFmt, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (anisoExt && maxAniso > 1) gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
    };
    img.src = `assets/${key}.webp`;

    return { bPos, bNrm, bUv, bBIdx, bBWgt, bOw, bIdx: bIdxE, iCount, tex, skin, anims };
  }

  const metaResp = await fetch("assets/meta.json");
  if (!metaResp.ok) throw new Error("Failed to load assets/meta.json");
  const META = await metaResp.json();
  const [girlMesh, boyMesh] = await Promise.all([
    loadChibiStatic("girl", META.girl),
    loadChibiStatic("boy", META.boy),
  ]);
  const chibiMeshes = { girl: girlMesh, boy: boyMesh };

  // --- Skeletal Animation Evaluator (glTF 2.0 TRS + Quaternion + Cross-Fade) ---
  const NUM_BONES = 44;
  function sampleRigPose(mesh, clipName, timeSec) {
    const skin = mesh.skin;
    const T = skin.restT.map((v) => [v[0], v[1], v[2]]);
    const R = skin.restR.map((v) => [v[0], v[1], v[2], v[3]]);
    const S = skin.restS.map((v) => [v[0], v[1], v[2]]);
    const clip = mesh.anims[clipName] || mesh.anims.Idle;
    if (!clip) return { T, R, S };
    let u = timeSec / clip.dur;
    u = u - Math.floor(u);
    const f = u * clip.n;
    const f0 = Math.floor(f);
    const f1 = Math.min(clip.n, f0 + 1);
    const w = f - f0;
    for (const k in clip.T) {
      const a = clip.T[k], bi = +k;
      T[bi][0] = a[f0*3]   * (1 - w) + a[f1*3]   * w;
      T[bi][1] = a[f0*3+1] * (1 - w) + a[f1*3+1] * w;
      T[bi][2] = a[f0*3+2] * (1 - w) + a[f1*3+2] * w;
    }
    for (const k in clip.S) {
      const a = clip.S[k], bi = +k;
      S[bi][0] = a[f0*3]   * (1 - w) + a[f1*3]   * w;
      S[bi][1] = a[f0*3+1] * (1 - w) + a[f1*3+1] * w;
      S[bi][2] = a[f0*3+2] * (1 - w) + a[f1*3+2] * w;
    }
    for (const k in clip.R) {
      const a = clip.R[k], bi = +k;
      let ax = a[f0*4], ay = a[f0*4+1], az = a[f0*4+2], aw = a[f0*4+3];
      let bx = a[f1*4], by = a[f1*4+1], bz = a[f1*4+2], bw = a[f1*4+3];
      if (ax*bx + ay*by + az*bz + aw*bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
      let rx = ax*(1-w) + bx*w, ry = ay*(1-w) + by*w, rz = az*(1-w) + bz*w, rw = aw*(1-w) + bw*w;
      const rl = Math.hypot(rx, ry, rz, rw) || 1;
      R[bi][0] = rx/rl; R[bi][1] = ry/rl; R[bi][2] = rz/rl; R[bi][3] = rw/rl;
    }
    return { T, R, S };
  }
  function createAnimController(initialClip = "Idle") {
    return { clip: initialClip, prevClip: initialClip, time: 0, prevTime: 0, blend: 1.0, blendDur: 0.14 };
  }
  function updateAnimController(ctrl, desiredClip, dt, speedScale = 1.0) {
    if (desiredClip !== ctrl.clip) {
      ctrl.prevClip = ctrl.clip;
      ctrl.prevTime = ctrl.time;
      ctrl.clip = desiredClip;
      ctrl.time = 0;
      ctrl.blend = 0.0;
    }
    ctrl.time += dt * speedScale;
    ctrl.prevTime += dt;
    if (ctrl.blend < 1.0) ctrl.blend = Math.min(1.0, ctrl.blend + dt / ctrl.blendDur);
  }
  const skinTmpWorld = new Array(NUM_BONES);
  const skinTmpMat = new Float32Array(16);
  function computeSkinMatrices(mesh, ctrl) {
    const pose = sampleRigPose(mesh, ctrl.clip, ctrl.time);
    if (ctrl.blend < 1.0 && ctrl.prevClip !== ctrl.clip) {
      const prev = sampleRigPose(mesh, ctrl.prevClip, ctrl.prevTime);
      const sm = ctrl.blend * ctrl.blend * (3 - 2 * ctrl.blend);
      for (let i = 0; i < NUM_BONES; i++) {
        for (let k = 0; k < 3; k++) {
          pose.T[i][k] = prev.T[i][k] * (1 - sm) + pose.T[i][k] * sm;
          pose.S[i][k] = prev.S[i][k] * (1 - sm) + pose.S[i][k] * sm;
        }
        let ax = prev.R[i][0], ay = prev.R[i][1], az = prev.R[i][2], aw = prev.R[i][3];
        let bx = pose.R[i][0], by = pose.R[i][1], bz = pose.R[i][2], bw = pose.R[i][3];
        if (ax*bx + ay*by + az*bz + aw*bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
        let rx = ax*(1-sm) + bx*sm, ry = ay*(1-sm) + by*sm, rz = az*(1-sm) + bz*sm, rw = aw*(1-sm) + bw*sm;
        const rl = Math.hypot(rx, ry, rz, rw) || 1;
        pose.R[i][0] = rx/rl; pose.R[i][1] = ry/rl; pose.R[i][2] = rz/rl; pose.R[i][3] = rw/rl;
      }
    }
    const out = new Float32Array(NUM_BONES * 16);
    const parents = mesh.skin.parents;
    const ibms = mesh.skin.ibm;
    for (let i = 0; i < NUM_BONES; i++) {
      const local = mat4FromTRSQuat(pose.T[i], pose.R[i], pose.S[i]);
      const p = parents[i];
      skinTmpWorld[i] = (p >= 0) ? mat4Mul(skinTmpWorld[p], local) : local;
      mat4Mul(skinTmpWorld[i], ibms[i], skinTmpMat);
      out.set(skinTmpMat, i * 16);
    }
    return out;
  }

  // =========================================================================
  // 4. 20 DISTINCT 3D COURSE PREFABS (MODULAR MESH LIBRARY)
  // =========================================================================
  function createMeshBuilder() {
    const pos = [], nrm = [], col = [], idx = [];
    function pushTri(p0, p1, p2, c) {
      const ux = p1[0]-p0[0], uy = p1[1]-p0[1], uz = p1[2]-p0[2];
      const vx = p2[0]-p0[0], vy = p2[1]-p0[1], vz = p2[2]-p0[2];
      let nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const base = pos.length / 3;
      pos.push(...p0, ...p1, ...p2);
      nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
      col.push(...c, ...c, ...c);
      idx.push(base, base + 1, base + 2);
    }
    function addQuad(p0, p1, p2, p3, c) { pushTri(p0, p1, p2, c); pushTri(p0, p2, p3, c); }
    function addBox(cx, cy, cz, sx, sy, sz, cTop, cSide, cBot) {
      const x0 = cx - sx/2, x1 = cx + sx/2, y0 = cy - sy/2, y1 = cy + sy/2, z0 = cz - sz/2, z1 = cz + sz/2;
      cSide = cSide || cTop; cBot = cBot || cSide;
      addQuad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0], cTop);
      addQuad([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1], cBot);
      addQuad([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1], cSide);
      addQuad([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0], cSide);
      addQuad([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1], cSide);
      addQuad([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0], cSide);
    }
    function addTaperedBox(cx, cy, cz, sx, sy, sz, taper, cTop, cSide, cBot) {
      const x0 = cx - sx/2, x1 = cx + sx/2, z0 = cz - sz/2, z1 = cz + sz/2;
      const bx0 = cx - sx*taper/2, bx1 = cx + sx*taper/2, bz0 = cz - sz*taper/2, bz1 = cz + sz*taper/2;
      const y0 = cy - sy/2, y1 = cy + sy/2;
      addQuad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0], cTop);
      addQuad([bx0,y0,bz0],[bx1,y0,bz0],[bx1,y0,bz1],[bx0,y0,bz1], cBot);
      addQuad([bx0,y0,bz1],[bx1,y0,bz1],[x1,y1,z1],[x0,y1,z1], cSide);
      addQuad([bx1,y0,bz0],[bx0,y0,bz0],[x0,y1,z0],[x1,y1,z0], cSide);
      addQuad([bx1,y0,bz1],[bx1,y0,bz0],[x1,y1,z0],[x1,y1,z1], cSide);
      addQuad([bx0,y0,bz0],[bx0,y0,bz1],[x0,y1,z1],[x0,y1,z0], cSide);
    }
    function addCylinder(cx, cy, cz, rTop, rBot, h, segs, cTop, cSide, cBot) {
      const y0 = cy - h/2, y1 = cy + h/2;
      cSide = cSide || cTop; cBot = cBot || cSide;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const t0 = [cx + c0*rTop, y1, cz + s0*rTop], t1 = [cx + c1*rTop, y1, cz + s1*rTop];
        const b0 = [cx + c0*rBot, y0, cz + s0*rBot], b1 = [cx + c1*rBot, y0, cz + s1*rBot];
        if (rTop > 0.001) pushTri([cx, y1, cz], t1, t0, cTop);
        if (rBot > 0.001) pushTri([cx, y0, cz], b0, b1, cBot);
        addQuad(b0, b1, t1, t0, cSide);
      }
    }
    function addSphere(cx, cy, cz, rx, ry, rz, rings, segs, c) {
      for (let r = 0; r < rings; r++) {
        const p0 = (r / rings) * Math.PI, p1 = ((r + 1) / rings) * Math.PI;
        for (let s = 0; s < segs; s++) {
          const t0 = (s / segs) * Math.PI * 2, t1 = ((s + 1) / segs) * Math.PI * 2;
          const pt = (p, t) => [cx + Math.sin(p)*Math.cos(t)*rx, cy + Math.cos(p)*ry, cz + Math.sin(p)*Math.sin(t)*rz];
          const a = pt(p0, t0), b = pt(p0, t1), d = pt(p1, t0), e = pt(p1, t1);
          if (r > 0) pushTri(a, b, e, c);
          if (r < rings - 1) pushTri(a, e, d, c);
        }
      }
    }
    function build() {
      const bPos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
      const bNrm = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bNrm); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(nrm), gl.STATIC_DRAW);
      const bCol = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bCol); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(col), gl.STATIC_DRAW);
      const useU32 = (pos.length / 3) > 65535;
      const bIdx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, useU32 ? new Uint32Array(idx) : new Uint16Array(idx), gl.STATIC_DRAW);
      return { bPos, bNrm, bCol, bIdx, iCount: idx.length, idxType: useU32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
    }
    return { pushTri, addQuad, addBox, addTaperedBox, addCylinder, addSphere, build };
  }

  // Build all 20 named prefabs (+ star, cloud, shadow, particle helpers)
  const PREFABS = {
    // 1. Forest Grass Island
    grass_island: (() => {
      const m = createMeshBuilder();
      m.addBox(0, -0.11, 0, 1, 0.22, 1, [0.38, 0.80, 0.42], [0.30, 0.68, 0.35], [0.30, 0.68, 0.35]);
      m.addTaperedBox(0, -0.61, 0, 0.94, 0.78, 0.94, 0.62, [0.74, 0.52, 0.34], [0.66, 0.46, 0.30], [0.50, 0.34, 0.22]);
      return m.build();
    })(),
    // 2. Desert Sandstone Island
    sand_island: (() => {
      const m = createMeshBuilder();
      m.addBox(0, -0.12, 0, 1, 0.24, 1, [0.96, 0.82, 0.50], [0.88, 0.70, 0.40], [0.82, 0.62, 0.34]);
      m.addTaperedBox(0, -0.62, 0, 0.93, 0.76, 0.93, 0.65, [0.84, 0.56, 0.32], [0.76, 0.48, 0.26], [0.60, 0.36, 0.20]);
      return m.build();
    })(),
    // 3. Arctic Glacier Ice Island
    ice_island: (() => {
      const m = createMeshBuilder();
      m.addBox(0, -0.11, 0, 1, 0.22, 1, [0.88, 0.96, 1.0], [0.70, 0.88, 0.98], [0.58, 0.80, 0.95]);
      m.addTaperedBox(0, -0.61, 0, 0.94, 0.78, 0.94, 0.54, [0.56, 0.82, 0.96], [0.42, 0.72, 0.92], [0.30, 0.58, 0.84]);
      return m.build();
    })(),
    // 4. Ocean Coral Reef Island
    coral_island: (() => {
      const m = createMeshBuilder();
      m.addBox(0, -0.11, 0, 1, 0.22, 1, [0.98, 0.90, 0.68], [0.92, 0.80, 0.54], [0.82, 0.70, 0.46]);
      m.addTaperedBox(0, -0.61, 0, 0.94, 0.78, 0.94, 0.62, [0.24, 0.74, 0.78], [0.18, 0.62, 0.68], [0.14, 0.46, 0.56]);
      return m.build();
    })(),
    // 5. Timber Wood Bridge
    wood_bridge: (() => {
      const m = createMeshBuilder();
      m.addBox(0, -0.14, 0, 1, 0.28, 1, [0.84, 0.62, 0.38], [0.70, 0.48, 0.26], [0.56, 0.36, 0.18]);
      return m.build();
    })(),
    // 6. Retractable Co-op Drawbridge (tinted by owner color)
    drawbridge: (() => {
      const m = createMeshBuilder();
      m.addBox(0, -0.13, 0, 1, 0.26, 1, [0.96, 0.96, 0.98], [0.82, 0.84, 0.90], [0.68, 0.70, 0.78]);
      m.addBox(0, -0.29, 0, 0.84, 0.08, 0.88, [1.0, 0.88, 0.45], [0.95, 0.78, 0.30], [0.95, 0.78, 0.30]);
      return m.build();
    })(),
    // 7. Moving Hover Platform
    mover_platform: (() => {
      const m = createMeshBuilder();
      m.addBox(0, -0.14, 0, 1, 0.28, 1, [0.50, 0.82, 0.98], [0.34, 0.64, 0.88], [0.24, 0.46, 0.72]);
      m.addBox(0, -0.32, 0, 0.76, 0.10, 0.76, [0.99, 0.84, 0.36], [0.95, 0.72, 0.25], [0.95, 0.72, 0.25]);
      return m.build();
    })(),
    // 8. Co-op Powered Lift
    coop_lift: (() => {
      const m = createMeshBuilder();
      m.addBox(0, -0.14, 0, 1, 0.28, 1, [0.96, 0.95, 0.98], [0.84, 0.84, 0.90], [0.70, 0.72, 0.80]);
      m.addCylinder(0, -0.38, 0, 0.30, 0.22, 0.26, 12, [1.0, 0.84, 0.32], [0.94, 0.72, 0.22], [0.86, 0.60, 0.16]);
      return m.build();
    })(),
    // 9. Bounce Pad (Mushroom / Spring)
    bounce_pad: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.20, 0, 0.36, 0.44, 0.40, 14, [0.98, 0.95, 0.88], [0.94, 0.90, 0.82], [0.86, 0.80, 0.72]);
      m.addSphere(0, 0.46, 0, 0.86, 0.34, 0.86, 7, 16, [1, 1, 1]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        m.addSphere(Math.cos(a)*0.52, 0.60, Math.sin(a)*0.52, 0.13, 0.08, 0.13, 4, 8, [1.0, 0.98, 0.90]);
      }
      return m.build();
    })(),
    // 10. Co-op Pressure Plate
    pressure_plate: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.06, 0, 0.96, 1.05, 0.12, 16, [0.24, 0.28, 0.36], [0.18, 0.22, 0.30], [0.14, 0.18, 0.24]);
      m.addCylinder(0, 0.16, 0, 0.78, 0.82, 0.12, 16, [1, 1, 1], [0.85, 0.85, 0.90], [0.75, 0.75, 0.82]);
      return m.build();
    })(),
    // 11. Co-op Crystal Lever / Switch
    coop_lever: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.18, 0, 0.34, 0.42, 0.36, 10, [0.36, 0.40, 0.48], [0.28, 0.32, 0.40], [0.22, 0.25, 0.32]);
      m.addBox(0, 0.82, 0, 0.14, 1.0, 0.14, [0.92, 0.94, 0.98], [0.82, 0.86, 0.92], [0.72, 0.76, 0.82]);
      m.addSphere(0, 1.38, 0, 0.28, 0.28, 0.28, 6, 10, [1, 1, 1]);
      return m.build();
    })(),
    // 12. Co-op Energy Gate
    energy_gate: (() => {
      const m = createMeshBuilder();
      m.addBox(0, 1.4, 0, 1, 2.8, 0.36, [1, 1, 1], [0.92, 0.94, 1.0], [0.8, 0.84, 0.92]);
      m.addBox(-0.48, 1.45, 0, 0.14, 2.95, 0.46, [0.28, 0.32, 0.42], [0.22, 0.26, 0.34], [0.18, 0.20, 0.28]);
      m.addBox( 0.48, 1.45, 0, 0.14, 2.95, 0.46, [0.28, 0.32, 0.42], [0.22, 0.26, 0.34], [0.18, 0.20, 0.28]);
      return m.build();
    })(),
    // 13. Sweeping Obstacle Bumper (Log / Boulder / Ice Block / Buoy)
    hazard_bumper: (() => {
      const m = createMeshBuilder();
      m.addBox(0, 0.55, 0, 1.35, 1.05, 1.05, [1, 1, 1], [0.88, 0.88, 0.92], [0.76, 0.76, 0.82]);
      m.addSphere(-0.55, 0.55, 0, 0.28, 0.28, 0.28, 5, 8, [0.98, 0.84, 0.26]);
      m.addSphere( 0.55, 0.55, 0, 0.28, 0.28, 0.28, 5, 8, [0.98, 0.84, 0.26]);
      return m.build();
    })(),
    // 14. Forest Pine Tree
    pine_tree: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.55, 0, 0.14, 0.22, 1.1, 8, [0.56, 0.38, 0.24], [0.50, 0.34, 0.20], [0.42, 0.28, 0.16]);
      m.addCylinder(0, 1.25, 0, 0.10, 0.88, 0.95, 10, [0.26, 0.68, 0.36], [0.22, 0.62, 0.32], [0.18, 0.50, 0.26]);
      m.addCylinder(0, 1.88, 0, 0.06, 0.66, 0.82, 10, [0.34, 0.76, 0.42], [0.28, 0.70, 0.36], [0.22, 0.58, 0.30]);
      return m.build();
    })(),
    // 15. Forest Blossom Tree
    blossom_tree: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.55, 0, 0.13, 0.20, 1.1, 8, [0.54, 0.36, 0.26], [0.48, 0.32, 0.22], [0.42, 0.26, 0.18]);
      m.addSphere(0, 1.50, 0, 0.80, 0.64, 0.80, 6, 12, [0.99, 0.70, 0.80]);
      m.addSphere(0.32, 1.76, 0.18, 0.44, 0.38, 0.44, 5, 10, [1.0, 0.82, 0.90]);
      return m.build();
    })(),
    // 16. Desert Saguaro Cactus
    cactus_pillar: (() => {
      const m = createMeshBuilder();
      const g1 = [0.28, 0.70, 0.38], g2 = [0.22, 0.60, 0.32];
      m.addCylinder(0, 1.05, 0, 0.24, 0.28, 2.1, 10, g1, g2, g2);
      m.addSphere(0, 2.10, 0, 0.24, 0.22, 0.24, 5, 10, g1);
      m.addBox(0.38, 1.15, 0, 0.42, 0.22, 0.22, g1, g2, g2);
      m.addCylinder(0.52, 1.48, 0, 0.15, 0.16, 0.68, 8, g1, g2, g2);
      m.addBox(-0.36, 0.90, 0, 0.38, 0.20, 0.20, g1, g2, g2);
      m.addCylinder(-0.48, 1.24, 0, 0.14, 0.15, 0.62, 8, g1, g2, g2);
      return m.build();
    })(),
    // 17. Desert Pyramid Obelisk
    pyramid_obelisk: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, 1.0, 0, 0.95, 2.0, 0.95, 0.52, [0.94, 0.78, 0.48], [0.84, 0.64, 0.38], [0.70, 0.50, 0.28]);
      m.addTaperedBox(0, 2.25, 0, 0.50, 0.52, 0.50, 0.02, [1.0, 0.84, 0.30], [0.96, 0.76, 0.24], [0.88, 0.66, 0.20]);
      return m.build();
    })(),
    // 18. Arctic Ice Crystal Spire
    ice_crystal: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 1.05, 0, 0.04, 0.42, 2.1, 6, [0.86, 0.96, 1.0], [0.54, 0.84, 0.98], [0.38, 0.72, 0.94]);
      m.addCylinder(0.32, 0.62, 0.18, 0.03, 0.24, 1.24, 6, [0.90, 0.98, 1.0], [0.64, 0.88, 1.0], [0.46, 0.76, 0.96]);
      m.addCylinder(-0.28, 0.52, -0.14, 0.03, 0.22, 1.04, 6, [0.90, 0.98, 1.0], [0.60, 0.86, 0.98], [0.42, 0.74, 0.94]);
      return m.build();
    })(),
    // 19. Ocean Coral Reef Formation
    coral_arch: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.65, 0, 0.22, 0.34, 1.3, 8, [0.99, 0.48, 0.56], [0.94, 0.40, 0.48], [0.82, 0.32, 0.40]);
      m.addSphere(0.36, 1.25, 0.10, 0.32, 0.28, 0.30, 5, 10, [1.0, 0.60, 0.42]);
      m.addSphere(-0.34, 1.15, -0.10, 0.28, 0.26, 0.28, 5, 10, [0.99, 0.50, 0.68]);
      m.addSphere(0, 1.48, 0, 0.34, 0.30, 0.34, 5, 10, [1.0, 0.68, 0.48]);
      return m.build();
    })(),
    // 20. Dual Summit Goal Arch
    goal_pad_arch: (() => {
      const m = createMeshBuilder();
      const pillar = [0.98, 0.96, 0.92], gold = [1.0, 0.82, 0.28], pink = [0.99, 0.52, 0.66];
      m.addCylinder(-2.6, 1.75, 0, 0.22, 0.28, 3.5, 10, gold, pillar, gold);
      m.addCylinder( 2.6, 1.75, 0, 0.22, 0.28, 3.5, 10, gold, pillar, gold);
      m.addBox(0, 3.56, 0, 5.8, 0.36, 0.46, gold, pink, gold);
      m.addBox(0, 3.86, 0, 3.0, 0.24, 0.34, [1.0, 0.92, 0.44], gold, gold);
      m.addSphere(-2.6, 3.82, 0, 0.30, 0.30, 0.30, 6, 10, gold);
      m.addSphere( 2.6, 3.82, 0, 0.30, 0.30, 0.30, 6, 10, gold);
      return m.build();
    })(),
    // Auxiliary meshes (collectible star, clouds, drop shadow, particles, selection ring)
    star: (() => {
      const m = createMeshBuilder();
      const pts = 5, rOut = 0.46, rIn = 0.21, zMid = 0.14;
      for (let i = 0; i < pts * 2; i++) {
        const a0 = (i / (pts * 2)) * Math.PI * 2 + Math.PI / 2;
        const a1 = ((i + 1) / (pts * 2)) * Math.PI * 2 + Math.PI / 2;
        const r0 = i % 2 === 0 ? rOut : rIn, r1 = i % 2 === 0 ? rIn : rOut;
        const p0 = [Math.cos(a0)*r0, Math.sin(a0)*r0, 0], p1 = [Math.cos(a1)*r1, Math.sin(a1)*r1, 0];
        m.pushTri([0, 0, zMid], p0, p1, i % 2 === 0 ? [1.0, 0.94, 0.45] : [1.0, 0.84, 0.18]);
        m.pushTri([0, 0, -zMid], p1, p0, [1.0, 0.84, 0.18]);
      }
      return m.build();
    })(),
    cloud: (() => {
      const m = createMeshBuilder();
      const w = [0.99, 0.99, 1.0];
      m.addSphere(0, 0, 0, 1.4, 0.72, 0.95, 6, 12, w);
      m.addSphere(-1.0, -0.1, 0.1, 0.95, 0.58, 0.80, 5, 10, w);
      m.addSphere(1.05, -0.12, -0.05, 0.92, 0.56, 0.78, 5, 10, w);
      m.addSphere(0.25, 0.40, 0.1, 0.82, 0.55, 0.72, 5, 10, w);
      return m.build();
    })(),
    shadow: (() => {
      const m = createMeshBuilder();
      for (let i = 0; i < 24; i++) {
        const a0 = (i / 24) * Math.PI * 2, a1 = ((i + 1) / 24) * Math.PI * 2;
        m.pushTri([0,0,0], [Math.cos(a1),0,Math.sin(a1)], [Math.cos(a0),0,Math.sin(a0)], [0.06, 0.09, 0.15]);
      }
      return m.build();
    })(),
    ring: (() => {
      const m = createMeshBuilder();
      const rIn = 0.58, rOut = 0.74;
      for (let i = 0; i < 24; i++) {
        const a0 = (i / 24) * Math.PI * 2, a1 = ((i + 1) / 24) * Math.PI * 2;
        m.addQuad(
          [Math.cos(a0)*rIn, 0, Math.sin(a0)*rIn],
          [Math.cos(a0)*rOut, 0, Math.sin(a0)*rOut],
          [Math.cos(a1)*rOut, 0, Math.sin(a1)*rOut],
          [Math.cos(a1)*rIn, 0, Math.sin(a1)*rIn],
          [1, 1, 1]
        );
      }
      return m.build();
    })(),
    particle: (() => {
      const m = createMeshBuilder();
      m.addSphere(0, 0, 0, 0.22, 0.22, 0.22, 4, 6, [1, 1, 1]);
      return m.build();
    })(),
    tether_seg: (() => {
      const m = createMeshBuilder();
      const segs = 6, r = 0.0042;
      const c1 = [1.0, 1.0, 1.0], c2 = [0.88, 0.88, 0.90];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
        const x0 = Math.cos(a0) * r, y0 = Math.sin(a0) * r;
        const x1 = Math.cos(a1) * r, y1 = Math.sin(a1) * r;
        m.addQuad([x0, y0, -0.5], [x1, y1, -0.5], [x1, y1, 0.5], [x0, y0, 0.5], i % 2 === 0 ? c1 : c2);
      }
      return m.build();
    })(),
    red_knot: (() => {
      const m = createMeshBuilder();
      const red = [0.96, 0.08, 0.14], bright = [1.0, 0.22, 0.26];
      // Delicate crimson finger thread loop + tiny knot + fine trailing thread ends
      m.addCylinder(0, 0, 0, 0.036, 0.036, 0.012, 10, bright, red, red);
      m.addSphere(0, 0.004, 0.032, 0.013, 0.012, 0.012, 5, 8, bright);
      m.addBox(-0.016, -0.022, 0.036, 0.006, 0.048, 0.006, bright, red, red);
      m.addBox( 0.016, -0.022, 0.036, 0.006, 0.048, 0.006, bright, red, red);
      return m.build();
    })(),
    resonance_crystal: (() => {
      const m = createMeshBuilder();
      // Floating octahedron diamond crystal + horizontal energy halo
      m.addCylinder(0, 0.52, 0, 0.02, 0.56, 0.95, 6, [1.0, 0.98, 0.80], [0.98, 0.86, 0.42], [0.95, 0.78, 0.28]);
      m.addCylinder(0, -0.42, 0, 0.56, 0.02, 0.95, 6, [0.98, 0.86, 0.42], [0.90, 0.68, 0.22], [0.85, 0.58, 0.18]);
      const rIn = 0.86, rOut = 1.02;
      for (let i = 0; i < 16; i++) {
        const a0 = (i / 16) * Math.PI * 2, a1 = ((i + 1) / 16) * Math.PI * 2;
        m.addQuad(
          [Math.cos(a0)*rIn, 0.05, Math.sin(a0)*rIn],
          [Math.cos(a0)*rOut, 0.05, Math.sin(a0)*rOut],
          [Math.cos(a1)*rOut, 0.05, Math.sin(a1)*rOut],
          [Math.cos(a1)*rIn, 0.05, Math.sin(a1)*rIn],
          [1.0, 0.96, 0.72]
        );
      }
      return m.build();
    })(),
    anchor_rune: (() => {
      const m = createMeshBuilder();
      const rIn = 0.95, rOut = 1.22;
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * Math.PI * 2, a1 = ((i + 1) / 8) * Math.PI * 2;
        m.addQuad(
          [Math.cos(a0)*rIn, 0.06, Math.sin(a0)*rIn],
          [Math.cos(a0)*rOut, 0.06, Math.sin(a0)*rOut],
          [Math.cos(a1)*rOut, 0.06, Math.sin(a1)*rOut],
          [Math.cos(a1)*rIn, 0.06, Math.sin(a1)*rIn],
          [0.36, 0.88, 1.0]
        );
        // 4 anchor prongs
        if (i % 2 === 0) {
          m.addBox(Math.cos(a0)*1.08, 0.34, Math.sin(a0)*1.08, 0.16, 0.56, 0.16, [0.80, 0.96, 1.0], [0.28, 0.80, 1.0], [0.20, 0.62, 0.90]);
        }
      }
      return m.build();
    })(),
    // 21. Pushable Heavy Rune Crate (holds Pressure Plates & acts as step-stool!)
    rune_crate: (() => {
      const m = createMeshBuilder();
      const bodyTop = [0.76, 0.72, 0.66], bodySide = [0.58, 0.54, 0.50], bodyBot = [0.42, 0.38, 0.36];
      const trim = [0.98, 0.82, 0.34], trimSide = [0.84, 0.64, 0.22];
      m.addBox(0, 0.56, 0, 1.06, 1.06, 1.06, bodyTop, bodySide, bodyBot);
      // Corner frame rails
      m.addBox(0, 1.08, 0, 1.14, 0.12, 1.14, trim, trimSide, trimSide);
      m.addBox(0, 0.08, 0, 1.14, 0.12, 1.14, trim, trimSide, trimSide);
      // Glowing rune emblem on top & sides (tinted dynamically when on a plate!)
      m.addBox(0, 1.15, 0, 0.54, 0.04, 0.54, [1, 1, 1], [0.9, 0.9, 0.9], [0.8, 0.8, 0.8]);
      m.addBox(0, 0.56, 0, 1.14, 0.34, 0.34, [1, 1, 1], [0.92, 0.92, 0.96], [0.85, 0.85, 0.9]);
      m.addBox(0, 0.56, 0, 0.34, 0.34, 1.14, [1, 1, 1], [0.92, 0.92, 0.96], [0.85, 0.85, 0.9]);
      return m.build();
    })(),
    // 22. Timed Co-op Switch Pedestal
    timed_switch: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.10, 0, 0.96, 1.10, 0.20, 12, [0.22, 0.24, 0.32], [0.16, 0.18, 0.26], [0.12, 0.14, 0.20]);
      m.addCylinder(0, 0.26, 0, 0.72, 0.80, 0.18, 12, [1.0, 0.96, 0.84], [0.96, 0.84, 0.44], [0.88, 0.72, 0.26]);
      m.addSphere(0, 0.38, 0, 0.36, 0.14, 0.36, 5, 10, [1, 1, 1]);
      return m.build();
    })(),
    // 23. Directional Wind Fan Housing
    wind_fan: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.12, 0, 1.08, 1.18, 0.24, 16, [0.30, 0.36, 0.46], [0.22, 0.28, 0.38], [0.16, 0.20, 0.28]);
      m.addCylinder(0, 0.22, 0, 0.88, 0.88, 0.08, 16, [0.12, 0.18, 0.28], [0.10, 0.15, 0.24], [0.08, 0.12, 0.20]);
      // Rim accent posts
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        m.addBox(Math.cos(a) * 0.96, 0.26, Math.sin(a) * 0.96, 0.20, 0.22, 0.20, [1, 1, 1], [0.86, 0.90, 0.96], [0.70, 0.76, 0.84]);
      }
      return m.build();
    })(),
    // 24. Spinning Wind Fan Blades
    fan_blades: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.28, 0, 0.20, 0.22, 0.14, 8, [1.0, 0.88, 0.40], [0.92, 0.76, 0.28], [0.80, 0.64, 0.20]);
      m.addBox(0, 0.27, 0, 1.62, 0.05, 0.24, [0.94, 0.98, 1.0], [0.76, 0.90, 0.98], [0.64, 0.82, 0.94]);
      m.addBox(0, 0.27, 0, 0.24, 0.05, 1.62, [0.94, 0.98, 1.0], [0.76, 0.90, 0.98], [0.64, 0.82, 0.94]);
      return m.build();
    })(),
    // 25. Paired Co-op Warp Portal Ring Arch
    warp_portal: (() => {
      const m = createMeshBuilder();
      const base = [0.24, 0.28, 0.38];
      m.addBox(0, 0.10, 0, 2.2, 0.20, 0.78, [0.36, 0.42, 0.54], base, base);
      // 12-segment vertical luminous torus ring
      const segs = 12, R = 1.05, cy = 1.28;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const px = Math.cos(a) * R, py = cy + Math.sin(a) * R;
        m.addSphere(px, py, 0, 0.22, 0.22, 0.22, 5, 8, [1, 1, 1]);
      }
      // Subtle translucent inner core disc
      m.addSphere(0, cy, 0, 0.78, 0.78, 0.12, 6, 12, [0.92, 0.98, 1.0]);
      return m.build();
    })(),
    // 26. Cracked Crystal / Boulder Barrier (Shattered by Girl Dash F or Boy Anchor Slam F!)
    cracked_barrier: (() => {
      const m = createMeshBuilder();
      const rockT = [0.56, 0.58, 0.66], rockS = [0.40, 0.42, 0.50], rockB = [0.28, 0.30, 0.38];
      m.addTaperedBox(0, 1.15, 0, 1.0, 2.3, 0.82, 0.78, rockT, rockS, rockB);
      // Bright glowing fracture veins (tinted pink for Girl Dash or blue for Boy Anchor Slam!)
      m.addBox(-0.18, 1.25, 0, 0.14, 1.9, 0.92, [1, 1, 1], [1, 1, 1], [0.9, 0.9, 0.9]);
      m.addBox( 0.22, 0.95, 0, 0.12, 1.4, 0.92, [1, 1, 1], [1, 1, 1], [0.9, 0.9, 0.9]);
      m.addBox( 0.0,  1.45, 0, 0.68, 0.14, 0.92, [1, 1, 1], [1, 1, 1], [0.9, 0.9, 0.9]);
      return m.build();
    })(),
  };

  // =========================================================================
  // 5. PROCEDURAL WEB AUDIO SYNTHESIZER
  // =========================================================================
  let audioCtx = null;
  let soundEnabled = true;
  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }
  function playTone(freq, freqEnd, dur, type = "sine", vol = 0.12, delay = 0) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
  const SFX = {
    jump: () => playTone(330, 640, 0.13, "sine", 0.10),
    doubleJump: () => { playTone(520, 880, 0.12, "triangle", 0.10); playTone(780, 1180, 0.12, "sine", 0.07, 0.05); },
    dash: () => { playTone(460, 1080, 0.16, "triangle", 0.11); playTone(720, 1320, 0.12, "sine", 0.07, 0.03); },
    superDash: () => { playTone(520, 1420, 0.22, "triangle", 0.14); playTone(780, 1760, 0.18, "sine", 0.10, 0.04); playTone(1040, 2090, 0.14, "sine", 0.07, 0.08); },
    anchorOn: () => { playTone(260, 110, 0.16, "triangle", 0.13); playTone(520, 440, 0.12, "sine", 0.08, 0.03); },
    anchorOff: () => playTone(220, 380, 0.10, "sine", 0.08),
    rescue: () => { [392, 587, 784, 1175].forEach((f, i) => playTone(f, f * 1.15, 0.14, "triangle", 0.12, i * 0.045)); },
    crystalDone: () => { [659, 880, 1109, 1319, 1760].forEach((f, i) => playTone(f, f, 0.20, "sine", 0.11, i * 0.055)); },
    stun: () => { playTone(980, 320, 0.16, "sawtooth", 0.10); playTone(1480, 660, 0.14, "square", 0.06, 0.04); },
    shatter: () => { playTone(540, 110, 0.18, "sawtooth", 0.13); playTone(1120, 420, 0.15, "triangle", 0.10, 0.02); playTone(1680, 880, 0.14, "sine", 0.08, 0.05); },
    fan: () => { playTone(260, 840, 0.26, "sine", 0.11); playTone(420, 1240, 0.22, "triangle", 0.08, 0.04); },
    portal: () => { [523, 784, 1046, 1568].forEach((f, i) => playTone(f, f * 1.18, 0.16, "sine", 0.10, i * 0.04)); },
    timedOn: () => { playTone(587, 880, 0.14, "triangle", 0.11); playTone(880, 1175, 0.12, "sine", 0.09, 0.06); },
    timedExpire: () => { playTone(440, 220, 0.18, "triangle", 0.09); },
    crateSnap: () => { playTone(210, 340, 0.14, "triangle", 0.12); playTone(520, 680, 0.12, "sine", 0.08, 0.04); },
    hubCheck: () => { [440, 659, 880, 1318].forEach((f, i) => playTone(f, f, 0.16, "sine", 0.09, i * 0.05)); },
    windWarn: () => { playTone(240, 520, 0.45, "sine", 0.06); playTone(320, 680, 0.40, "triangle", 0.04, 0.10); },
    bounce: () => { playTone(220, 920, 0.24, "sine", 0.14); playTone(440, 1120, 0.16, "triangle", 0.08, 0.04); },
    star: (c = 0) => { const b = 660 * Math.pow(1.05, Math.min(c, 12)); playTone(b, b*1.25, 0.12, "triangle", 0.12); playTone(b*1.5, b*1.5, 0.15, "sine", 0.09, 0.06); },
    quotaReady: () => { [587, 740, 880, 1175].forEach((f, i) => playTone(f, f, 0.18, "triangle", 0.12, i * 0.06)); },
    unlock: () => { [440, 554, 659, 880].forEach((f, i) => playTone(f, f, 0.16, "triangle", 0.11, i * 0.06)); },
    plateOn: () => playTone(420, 620, 0.12, "sine", 0.10),
    bump: () => playTone(180, 90, 0.16, "sawtooth", 0.09),
    hurt: () => { playTone(240, 95, 0.20, "sawtooth", 0.13); playTone(160, 70, 0.22, "square", 0.08, 0.05); },
    crumble: () => { playTone(190, 115, 0.10, "triangle", 0.08); playTone(140, 85, 0.10, "sawtooth", 0.05, 0.05); },
    tick: () => playTone(880, 660, 0.06, "square", 0.05),
    swap: () => { playTone(480, 740, 0.09, "sine", 0.09); playTone(740, 980, 0.09, "triangle", 0.07, 0.05); },
    fall: () => playTone(300, 105, 0.28, "sawtooth", 0.09),
    lose: () => { [392, 349, 311, 233].forEach((f, i) => playTone(f, f * 0.94, 0.24, "sawtooth", 0.10, i * 0.12)); },
    win: () => { [523, 659, 784, 1046, 987, 1046, 1318].forEach((f, i) => playTone(f, f, 0.22, "triangle", 0.13, i * 0.09)); },
  };

  // =========================================================================
  // 6. 4 BIOME CO-OP LEVELS (FOREST, DESERT, ARCTIC, OCEAN)
  // =========================================================================
  // Color helpers for co-op links:
  //   pink = Girl triggers -> unlocks Boy's path
  //   blue = Boy triggers  -> unlocks Girl's path
  const LINK_COLORS = {
    pink: [1.0, 0.44, 0.64],
    blue: [0.32, 0.78, 1.0],
    gold: [1.0, 0.84, 0.24],
  };

  // =========================================================================
  // 6. 4 EPIC DUAL-BIOME CONVERGENCE CHAPTERS (20+ MIN EACH · 12 SECTORS)
  // =========================================================================
  // Girl (Left) & Boy (Right) start in TWO DIFFERENT BIOMES and gradually
  // converge across 12 escalating puzzle sectors (~1,060m) to unite in ONE
  // shared Convergence Biome at Sectors 9-12 & the Grand Summit!
  const BIOME_THEMES = {
    forest: {
      name: "Forest", icon: "🌲", plat: "grass_island", props: ["blossom_tree", "pine_tree"],
      friction: 40.0, bounceTint: [0.98, 0.38, 0.50], bumperTint: [0.58, 0.38, 0.22],
      sky: { bot: [0.84, 0.96, 0.99], mid: [0.46, 0.79, 0.97], top: [0.22, 0.56, 0.90], sun: [1.0, 0.95, 0.76], fog: [0.78, 0.92, 0.99] },
    },
    desert: {
      name: "Desert", icon: "🏜", plat: "sand_island", props: ["cactus_pillar", "pyramid_obelisk"],
      friction: 38.0, bounceTint: [0.98, 0.66, 0.22], bumperTint: [0.76, 0.48, 0.24],
      sky: { bot: [0.99, 0.84, 0.62], mid: [0.96, 0.64, 0.42], top: [0.46, 0.42, 0.72], sun: [1.0, 0.90, 0.56], fog: [0.96, 0.78, 0.58] },
    },
    arctic: {
      name: "Arctic", icon: "❄", plat: "ice_island", props: ["ice_crystal", "ice_crystal"],
      friction: 9.5, bounceTint: [0.42, 0.86, 1.0], bumperTint: [0.58, 0.86, 0.98],
      sky: { bot: [0.68, 0.92, 0.98], mid: [0.28, 0.64, 0.86], top: [0.12, 0.22, 0.48], sun: [0.82, 0.96, 1.0], fog: [0.66, 0.88, 0.96] },
    },
    ocean: {
      name: "Ocean", icon: "🌊", plat: "coral_island", props: ["coral_arch", "coral_arch"],
      friction: 40.0, bounceTint: [0.20, 0.88, 0.84], bumperTint: [0.98, 0.42, 0.36],
      sky: { bot: [0.76, 0.97, 0.96], mid: [0.22, 0.78, 0.92], top: [0.10, 0.46, 0.82], sun: [1.0, 0.96, 0.72], fog: [0.68, 0.93, 0.95] },
    },
  };

  function buildEpicChapter(cfg) {
    const platforms = [], levers = [], plates = [], timedSwitches = [], crates = [];
    const barriers = [], fans = [], portals = [], gates = [], bounces = [], bumpers = [];
    const stars = [], crystals = [], props = [], sharedZones = [], sectorMarks = [];
    const pfx = cfg.id;
    const speedMul = cfg.speedMul || 1.0;

    function bSide(side, secIdx) {
      if (secIdx >= 8) return cfg.endBiome; // Sectors 9-12: Both worlds have converged into the SAME biome!
      return side === "girl" ? cfg.girlBiome : cfg.boyBiome;
    }
    function platPref(b) { return BIOME_THEMES[b].plat; }
    function propPref(b, k = 0) { return BIOME_THEMES[b].props[k % 2]; }
    function P(p, biome) { platforms.push({ ...p, biome }); }
    function PR(biome, x, y, z, s = 0.95, k = 0) { props.push({ prefab: propPref(biome, k), x, y, z, s }); }
    function ST(x, y, z) { stars.push([+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)]); }
    function BP(x, y, z, ax, speed, phase = 0, biome = cfg.endBiome) {
      bumpers.push({ x, y, z, ax, az: 0, speed: +(speed * speedMul).toFixed(2), phase, biome });
    }

    // Starting Islands (Girl = girlBiome, Boy = boyBiome)
    P({ x: -6.0, y: 0, z: 0, sx: 5.4, sy: 1.0, sz: 5.8, prefab: platPref(cfg.girlBiome) }, cfg.girlBiome);
    P({ x:  6.0, y: 0, z: 0, sx: 5.4, sy: 1.0, sz: 5.8, prefab: platPref(cfg.boyBiome)  }, cfg.boyBiome);
    PR(cfg.girlBiome, -7.8, 0, 2.0, 1.05, 0);
    PR(cfg.boyBiome,   7.8, 0, 2.0, 1.05, 1);

    // Helper: Sector Exit Connector Islands (smoothly aligns both lanes at exact zEnd, yEnd)
    function addLandingPair(z, y, gB, bB) {
      P({ x: -6.0, y, z, sx: 5.4, sy: 1.0, sz: 5.8, prefab: platPref(gB) }, gB);
      P({ x:  6.0, y, z, sx: 5.4, sy: 1.0, sz: 5.8, prefab: platPref(bB) }, bB);
      PR(gB, -7.8, y, z - 1.8, 0.88, 0);
      PR(bB,  7.8, y, z - 1.8, 0.88, 1);
    }

    // -----------------------------------------------------------------------
    // 12 HANDCRAFTED, ESCALATING PUZZLE-PLATFORMING SECTORS (~1,050m TOTAL!)
    // -----------------------------------------------------------------------
    const SECTOR_TITLES = [
      "Awakening Split",          // S1  (0)
      "Pendulum Crossing",        // S2  (1)
      "Convergence Hub I",        // S3  (2) - Shared Hub + Twin Wind Fans
      "Mirror Toggles",           // S4  (3) - Alternating Toggle Bridges + Sky-Nest Portal
      "Vertical Spire Ascent",    // S5  (4) - Vertical Elevators + Timed Wind Fan
      "Convergence Hub II",       // S6  (5) - Shared Hub + Dual-Crate Lock
      "Portal Labyrinth",         // S7  (6) - Paired Warp Portals + Cracked Shortcuts
      "Crumbling Gauntlet",       // S8  (7) - Fast Crumble Chains + Timed Bridges
      "Convergence Hub III",      // S9  (8) - BIOMES UNITE into endBiome!
      "Converged Skyway",         // S10 (9) - Unified Biome Dual Crate & Wind Fan
      "The Skybound Trial",       // S11 (10)- All Mechanics Combined!
      "Grand Convergence Summit", // S12 (11)- Final Ascent & Dual Summit Arch!
    ];

    let z = 0.0, y = 0.0;

    for (let s = 0; s < 12; s++) {
      const id = `${pfx}_s${s}`;
      const gB = bSide("girl", s);
      const bB = bSide("boy",  s);
      const isHub = (s === 2 || s === 5 || s === 8);
      const isConverged = (s >= 8);
      sectorMarks.push({ sec: s + 1, z, name: SECTOR_TITLES[s], converged: isConverged, gB, bB });

      // Resonance Crystal suspended mid-chasm in every sector (+15s time & +300 score!)
      crystals.push({ x: 0, y: y + 1.5, z: z - 2.6, bonusTime: 15, label: `Sector ${s + 1} · ${SECTOR_TITLES[s]}` });

      if (s === 0 || s === 9) {
        // ===================================================================
        // ARCHETYPE A (Sectors 1 & 10): Crate-Gate + Cracked Alcoves + Co-op Lift
        // Length: 86m, Climb: +4.6m
        // ===================================================================
        // Girl Left: Crumble -> Lever Island (+ Pink Crystal Bonus Alcove) -> Bridge -> Gated Island -> Mover -> Crumble -> Lever 2 -> Drawbridge -> Landing
        P({ x: -6.0, y: y + 0.6, z: z - 7.0,  sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(gB), crumble: true }, gB);
        P({ x: -6.0, y: y + 1.2, z: z - 14.2, sx: 5.4, sy: 1.0,  sz: 5.6, prefab: platPref(gB) }, gB);
        P({ x: -10.8,y: y + 1.2, z: z - 14.2, sx: 4.4, sy: 0.85, sz: 3.6, prefab: platPref(gB) }, gB);
        barriers.push({ x: -8.4, y: y + 1.2, z: z - 14.2, sx: 0.9, sz: 2.8, role: "girl", color: "pink" });
        levers.push({ x: -6.0, y: y + 1.2, z: z - 15.8, linkId: `${id}_b1`, color: "pink", msg: `S${s+1}: Girl extended Boy's Drawbridge!` });
        P({ x: -6.0, y: y + 1.6, z: z - 21.2, sx: 2.0, sy: 0.30, sz: 6.6, prefab: "wood_bridge" }, gB);
        P({ x: -6.0, y: y + 2.0, z: z - 29.0, sx: 5.2, sy: 1.0,  sz: 6.2, prefab: platPref(gB) }, gB);
        gates.push({ x: -6.0, y: y + 2.0, z: z - 28.2, sx: 4.8, linkId: `${id}_g1`, color: "blue" });
        P({ x: -6.0, y: y + 2.4, z: z - 37.0, sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 1.85 } }, gB);
        P({ x: -6.0, y: y + 3.0, z: z - 44.5, sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(gB), crumble: true }, gB);
        P({ x: -6.0, y: y + 3.6, z: z - 52.5, sx: 5.4, sy: 1.0,  sz: 6.0, prefab: platPref(gB) }, gB);
        levers.push({ x: -6.0, y: y + 3.6, z: z - 54.4, linkId: `${id}_lift`, color: "pink", msg: `S${s+1}: Girl powered Boy's Co-op Lift!` });
        BP(-6.0, y + 3.6, z - 51.0, 2.0, 2.6, 0.5, gB);
        P({ x: -6.0, y: y + 4.0, z: z - 60.8, sx: 2.5, sy: 0.35, sz: 7.6, prefab: "drawbridge", linkId: `${id}_b2`, color: "blue" }, gB);
        P({ x: -6.0, y: y + 4.3, z: z - 69.5, sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 0, ay: 0, az: 1.8, speed: 1.9 } }, gB);
        P({ x: -6.0, y: y + 4.5, z: z - 77.5, sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(gB), crumble: true }, gB);

        // Boy Right: Drawbridge -> Mover -> Crate & Plate Island -> Crumble -> Sweeper -> Lift -> High Lever (+ Blue Boulder Alcove) -> Crumble -> Mover -> Landing
        P({ x:  6.0, y: y + 0.9, z: z - 8.2,  sx: 2.5, sy: 0.35, sz: 7.4, prefab: "drawbridge", linkId: `${id}_b1`, color: "pink" }, bB);
        P({ x:  6.0, y: y + 1.5, z: z - 16.2, sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 2.0, ay: 0, az: 0, speed: 1.9 } }, bB);
        P({ x:  6.0, y: y + 2.0, z: z - 25.0, sx: 5.8, sy: 1.0,  sz: 7.6, prefab: platPref(bB) }, bB);
        crates.push({ x: 7.4, y: y + 2.0, z: z - 25.2 });
        plates.push({ x: 6.0, y: y + 2.0, z: z - 27.4, linkId: `${id}_g1`, color: "blue", msg: `S${s+1}: Crate Plate held — Girl's Gate opened!` });
        BP(6.0, y + 2.0, z - 22.8, 2.2, 2.8, 0.0, bB);
        P({ x:  6.0, y: y + 2.2, z: z - 33.5, sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(bB), crumble: true }, bB);
        P({ x:  6.0, y: y + 2.4, z: z - 41.5, sx: 5.2, sy: 1.0,  sz: 6.2, prefab: platPref(bB) }, bB);
        BP(6.0, y + 2.4, z - 41.5, 2.0, 2.9, 1.4, bB);
        P({ x:  6.0, y: y + 2.5, z: z - 49.5, sx: 4.1, sy: 0.42, sz: 4.3, prefab: "coop_lift", linkId: `${id}_lift`, liftY: 2.0, color: "pink" }, bB);
        P({ x:  6.0, y: y + 4.5, z: z - 58.2, sx: 5.4, sy: 1.0,  sz: 6.2, prefab: platPref(bB) }, bB);
        P({ x: 10.8, y: y + 4.5, z: z - 58.2, sx: 4.4, sy: 0.85, sz: 3.6, prefab: platPref(bB) }, bB);
        barriers.push({ x: 8.4, y: y + 4.5, z: z - 58.2, sx: 0.9, sz: 2.8, role: "boy", color: "blue" });
        levers.push({ x:  6.0, y: y + 4.5, z: z - 60.0, linkId: `${id}_b2`, color: "blue", msg: `S${s+1}: Boy extended Girl's Upper Drawbridge!` });
        P({ x:  6.0, y: y + 4.5, z: z - 66.2, sx: 2.8, sy: 0.55, sz: 3.0, prefab: platPref(bB), crumble: true }, bB);
        P({ x:  6.0, y: y + 4.6, z: z - 73.5, sx: 3.3, sy: 0.38, sz: 3.3, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 1.95, phase: 1.5 } }, bB);
        P({ x:  6.0, y: y + 4.6, z: z - 80.2, sx: 2.8, sy: 0.55, sz: 3.0, prefab: platPref(bB), crumble: true }, bB);

        ST(-6.0, y + 2.1, z - 7.0);  ST(-11.4, y + 2.6, z - 14.2); ST(6.0, y + 2.4, z - 8.2);
        ST(6.0, y + 3.4, z - 25.0);  ST(-6.0, y + 3.9, z - 37.0);  ST(6.0, y + 5.9, z - 49.5);
        ST(11.4, y + 5.9, z - 58.2); ST(-6.0, y + 5.6, z - 60.8);  ST(6.0, y + 6.0, z - 73.5);

        z -= 86.0; y += 4.6;
        addLandingPair(z, y, gB, bB);

      } else if (s === 1 || s === 7) {
        // ===================================================================
        // ARCHETYPE B (Sectors 2 & 8): Pendulum Bounce Vault + Crumble Gauntlet + Timed Bridge
        // Length: 88m, Climb: +4.8m
        // ===================================================================
        // Boy leads first: Crumble -> Lever 1 -> Wood Bridge -> Bounce Pad (+4.0m!) -> High Crate Island -> Timed Switch -> Movers -> Landing
        P({ x:  6.0, y: y + 0.6, z: z - 7.2,  sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(bB), crumble: true }, bB);
        P({ x:  6.0, y: y + 1.0, z: z - 14.8, sx: 5.4, sy: 1.0,  sz: 5.8, prefab: platPref(bB) }, bB);
        levers.push({ x: 6.0, y: y + 1.0, z: z - 16.4, linkId: `${id}_gbridge`, color: "blue", msg: `S${s+1}: Boy extended Girl's Drawbridge!` });
        P({ x:  6.0, y: y + 1.2, z: z - 22.4, sx: 2.0, sy: 0.30, sz: 6.6, prefab: "wood_bridge" }, bB);
        P({ x:  6.0, y: y + 1.4, z: z - 30.2, sx: 5.2, sy: 1.0,  sz: 6.0, prefab: platPref(bB) }, bB);
        gates.push({ x: 6.0, y: y + 1.4, z: z - 29.0, sx: 4.8, linkId: `${id}_bgate`, color: "pink" });
        bounces.push({ x: 6.0, y: y + 1.4, z: z - 31.8 });
        P({ x:  6.0, y: y + 4.8, z: z - 40.5, sx: 5.8, sy: 1.0,  sz: 7.4, prefab: platPref(bB) }, bB);
        crates.push({ x: 7.4, y: y + 4.8, z: z - 39.8 });
        plates.push({ x: 6.0, y: y + 4.8, z: z - 42.6, linkId: `${id}_glift`, color: "blue", msg: `S${s+1}: Boy's Crate raised Girl's Lift!` });
        BP(6.0, y + 4.8, z - 38.2, 2.2, 2.9, 1.0, bB);
        P({ x:  6.0, y: y + 4.8, z: z - 49.0, sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(bB), crumble: true }, bB);
        P({ x:  6.0, y: y + 4.8, z: z - 56.5, sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(bB), crumble: true }, bB);
        P({ x:  6.0, y: y + 4.8, z: z - 64.5, sx: 5.4, sy: 1.0,  sz: 6.2, prefab: platPref(bB) }, bB);
        timedSwitches.push({ x: 6.0, y: y + 4.8, z: z - 65.4, linkId: `${id}_tbridge`, duration: 12.0, color: "gold", msg: `S${s+1}: Timed Bridge extended for Girl (12s)!` });
        BP(6.0, y + 4.8, z - 62.6, 2.1, 3.0, 2.1, bB);
        P({ x:  6.0, y: y + 4.8, z: z - 73.5, sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 1.9, ay: 0, az: 0, speed: 2.0, phase: 0 } }, bB);
        P({ x:  6.0, y: y + 4.8, z: z - 80.5, sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(bB), crumble: true }, bB);

        // Girl Left: Drawbridge -> Mover -> Sweeper Island (Pink Lever -> Boy Gate) -> Crumble -> Co-op Lift (+3.4m) -> High Island -> Mover -> Timed Drawbridge -> Landing
        P({ x: -6.0, y: y + 0.9, z: z - 8.2,  sx: 2.5, sy: 0.35, sz: 7.4, prefab: "drawbridge", linkId: `${id}_gbridge`, color: "blue" }, gB);
        P({ x: -6.0, y: y + 1.2, z: z - 16.5, sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 2.0, ay: 0, az: 0, speed: 1.95 } }, gB);
        P({ x: -6.0, y: y + 1.4, z: z - 25.0, sx: 5.4, sy: 1.0,  sz: 6.4, prefab: platPref(gB) }, gB);
        levers.push({ x: -6.0, y: y + 1.4, z: z - 26.8, linkId: `${id}_bgate`, color: "pink", msg: `S${s+1}: Girl opened Boy's Gate!` });
        BP(-6.0, y + 1.4, z - 23.2, 2.1, 2.8, 0.3, gB);
        P({ x: -6.0, y: y + 1.4, z: z - 33.2, sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(gB), crumble: true }, gB);
        P({ x: -6.0, y: y + 1.4, z: z - 41.2, sx: 4.1, sy: 0.42, sz: 4.3, prefab: "coop_lift", linkId: `${id}_glift`, liftY: 3.4, color: "blue" }, gB);
        P({ x: -6.0, y: y + 4.8, z: z - 50.0, sx: 5.4, sy: 1.0,  sz: 6.4, prefab: platPref(gB) }, gB);
        P({ x: -10.8,y: y + 4.8, z: z - 50.0, sx: 4.4, sy: 0.85, sz: 3.6, prefab: platPref(gB) }, gB);
        barriers.push({ x: -8.4, y: y + 4.8, z: z - 50.0, sx: 0.9, sz: 2.8, role: "girl", color: "pink" });
        P({ x: -6.0, y: y + 4.8, z: z - 58.5, sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 1.9, ay: 0, az: 0, speed: 2.0, phase: 3.14 } }, gB);
        P({ x: -6.0, y: y + 4.8, z: z - 66.8, sx: 5.0, sy: 1.0,  sz: 5.6, prefab: platPref(gB) }, gB);
        P({ x: -6.0, y: y + 4.8, z: z - 76.2, sx: 2.6, sy: 0.35, sz: 9.8, prefab: "drawbridge", linkId: `${id}_tbridge`, color: "gold" }, gB);

        ST(6.0, y + 2.0, z - 7.2);   ST(-6.0, y + 2.3, z - 8.2);  ST(6.0, y + 4.8, z - 35.8);
        ST(6.0, y + 6.2, z - 40.5);  ST(-6.0, y + 6.2, z - 41.2); ST(-11.4, y + 6.2, z - 50.0);
        ST(6.0, y + 6.2, z - 56.5);  ST(-6.0, y + 6.2, z - 75.5); ST(6.0, y + 6.2, z - 73.5);

        z -= 88.0; y += 4.8;
        addLandingPair(z, y, gB, bB);

      } else if (isHub) {
        // ===================================================================
        // ARCHETYPE C (Sectors 3, 6 & 9): SHARED CONVERGENCE SANCTUARY HUB!
        // Red String weaves together! Heart Refill + Checkpoint!
        // Hub 1 (S3): Boulder+Crate -> Twin Wind Fans
        // Hub 2 (S6): Dual Crates behind Pink Crystal & Blue Boulder -> Dual Bridges
        // Hub 3 (S9): BIOMES CONVERGE into endBiome! Crate -> Twin Warp Portals!
        // Length: 90m, Climb: +6.0m
        // ===================================================================
        const hubB = s === 8 ? cfg.endBiome : (s === 2 ? cfg.girlBiome : cfg.boyBiome);
        const hubZ = z - 14.0;
        const hubY = y + 0.6;
        // Approach bridges into Shared Hub Plaza
        P({ x: -4.8, y: y + 0.3, z: z - 6.6, sx: 2.6, sy: 0.35, sz: 6.4, prefab: "wood_bridge" }, gB);
        P({ x:  4.8, y: y + 0.3, z: z - 6.6, sx: 2.6, sy: 0.35, sz: 6.4, prefab: "wood_bridge" }, bB);
        // Shared Hub Plaza (split visual props on S3/S6; unified endBiome on S9!)
        P({ x:  0.0, y: hubY, z: hubZ, sx: 13.4, sy: 1.2, sz: 9.6, prefab: platPref(hubB) }, hubB);
        sharedZones.push([hubZ - 5.6, hubZ + 5.6]);
        PR(s === 8 ? cfg.endBiome : cfg.girlBiome, -5.6, hubY, hubZ + 3.4, 1.0, 0);
        PR(s === 8 ? cfg.endBiome : cfg.boyBiome,   5.6, hubY, hubZ + 3.4, 1.0, 1);
        BP(0.0, hubY, hubZ + 2.4, 4.2, 2.7, s, hubB);

        const upY = hubY + 4.6;
        const upZ = hubZ - 11.0;

        if (s === 2) {
          // HUB 1: Boy smashes Cracked Boulder -> Push Crate onto Center Gold Plate -> Twin Wind Fans!
          barriers.push({ x: 3.0, y: hubY, z: hubZ - 0.6, sx: 0.9, sz: 3.0, role: "boy", color: "blue" });
          crates.push({ x: 4.8, y: hubY, z: hubZ - 0.6 });
          plates.push({ x: 0.0, y: hubY, z: hubZ - 0.6, linkId: `${id}_fans`, color: "gold", msg: "Convergence Hub I Powered — Twin Wind Fans Active!" });
          fans.push({ x: -4.4, y: hubY, z: hubZ - 3.2, vx: -2.1, vy: 19.8, vz: -10.3, linkId: `${id}_fans`, color: "pink" });
          fans.push({ x:  4.4, y: hubY, z: hubZ - 3.2, vx:  2.1, vy: 19.8, vz: -10.3, linkId: `${id}_fans`, color: "blue" });
          P({ x: -6.0, y: upY, z: upZ, sx: 5.6, sy: 1.0, sz: 6.2, prefab: platPref(gB) }, gB);
          P({ x:  6.0, y: upY, z: upZ, sx: 5.6, sy: 1.0, sz: 6.2, prefab: platPref(bB) }, bB);
          ST(-5.2, upY + 0.5, hubZ - 7.0); ST(5.2, upY + 0.5, hubZ - 7.0);
        } else if (s === 5) {
          // HUB 2: Dual Crates (behind Pink Crystal + Blue Boulder) -> Dual Plates -> Twin Drawbridges + Lifts!
          barriers.push({ x: -3.1, y: hubY, z: hubZ - 0.5, sx: 0.9, sz: 3.0, role: "girl", color: "pink" });
          barriers.push({ x:  3.1, y: hubY, z: hubZ - 0.5, sx: 0.9, sz: 3.0, role: "boy",  color: "blue" });
          crates.push({ x: -4.8, y: hubY, z: hubZ - 0.5 });
          crates.push({ x:  4.8, y: hubY, z: hubZ - 0.5 });
          plates.push({ x: -2.0, y: hubY, z: hubZ - 2.8, linkId: `${id}_hl`, color: "pink", msg: "West Hub Lock Active — Girl's Bridge Extended!" });
          plates.push({ x:  2.0, y: hubY, z: hubZ - 2.8, linkId: `${id}_hr`, color: "blue", msg: "East Hub Lock Active — Boy's Bridge Extended!" });
          P({ x: -6.0, y: hubY + 0.4, z: hubZ - 8.8, sx: 2.6, sy: 0.35, sz: 7.8, prefab: "drawbridge", linkId: `${id}_hl`, color: "pink" }, gB);
          P({ x:  6.0, y: hubY + 0.4, z: hubZ - 8.8, sx: 2.6, sy: 0.35, sz: 7.8, prefab: "drawbridge", linkId: `${id}_hr`, color: "blue" }, bB);
          // Always-on Twin Wind Fans right after the bridges lift both up to upY!
          P({ x: -6.0, y: hubY + 0.6, z: hubZ - 16.0, sx: 5.2, sy: 1.0, sz: 5.4, prefab: platPref(gB) }, gB);
          P({ x:  6.0, y: hubY + 0.6, z: hubZ - 16.0, sx: 5.2, sy: 1.0, sz: 5.4, prefab: platPref(bB) }, bB);
          fans.push({ x: -6.0, y: hubY + 0.6, z: hubZ - 17.5, vx: 0, vy: 19.6, vz: -10.8, color: "pink" });
          fans.push({ x:  6.0, y: hubY + 0.6, z: hubZ - 17.5, vx: 0, vy: 19.6, vz: -10.8, color: "blue" });
          P({ x: -6.0, y: upY, z: hubZ - 26.0, sx: 5.6, sy: 1.0, sz: 6.4, prefab: platPref(gB) }, gB);
          P({ x:  6.0, y: upY, z: hubZ - 26.0, sx: 5.6, sy: 1.0, sz: 6.4, prefab: platPref(bB) }, bB);
          ST(-6.0, hubY + 2.0, hubZ - 8.8); ST(6.0, hubY + 2.0, hubZ - 8.8);
        } else {
          // HUB 3 (Sector 9): BIOMES UNITE into endBiome! Free Crate -> Core Plate -> Twin Warp Portals!
          barriers.push({ x: -3.1, y: hubY, z: hubZ - 0.4, sx: 0.9, sz: 3.0, role: "girl", color: "pink" });
          crates.push({ x: -4.8, y: hubY, z: hubZ - 0.4 });
          plates.push({ x: 0.0, y: hubY, z: hubZ - 0.6, linkId: `${id}_portals`, color: "gold", msg: `✨ Biomes Converged! Twin ${BIOME_THEMES[cfg.endBiome].name} Portals Lit!` });
          P({ x: -6.0, y: upY, z: upZ, sx: 5.6, sy: 1.0, sz: 6.4, prefab: platPref(cfg.endBiome) }, cfg.endBiome);
          P({ x:  6.0, y: upY, z: upZ, sx: 5.6, sy: 1.0, sz: 6.4, prefab: platPref(cfg.endBiome) }, cfg.endBiome);
          portals.push({ a: [-4.6, hubY, hubZ - 3.2], b: [-6.0, upY, upZ + 1.4], color: "pink", linkId: `${id}_portals`, msg: `Warped to Converged ${BIOME_THEMES[cfg.endBiome].name} Realm!` });
          portals.push({ a: [ 4.6, hubY, hubZ - 3.2], b: [ 6.0, upY, upZ + 1.4], color: "blue", linkId: `${id}_portals`, msg: `Warped to Converged ${BIOME_THEMES[cfg.endBiome].name} Realm!` });
          ST(-4.6, hubY + 1.8, hubZ - 0.4); ST(4.4, hubY + 1.6, hubZ - 0.4);
        }

        // Upper Sanctuary Continuation (from zA down to z - 90)
        const zA = (s === 5) ? (hubZ - 26.0) : upZ;
        // Toggle Bridge + Timed Bonus Sky-Nest Portal + Opposing Movers!
        P({ x: -6.0, y: upY + 0.3, z: zA - 7.8,  sx: 2.5, sy: 0.35, sz: 7.6, prefab: "drawbridge", linkId: `${id}_alt`, invertLink: true, color: "pink" }, gB);
        P({ x:  6.0, y: upY + 0.3, z: zA - 7.8,  sx: 2.5, sy: 0.35, sz: 7.6, prefab: "drawbridge", linkId: `${id}_alt`, color: "pink" }, bB);
        P({ x: -6.0, y: upY + 0.6, z: zA - 16.0, sx: 5.4, sy: 1.0,  sz: 6.4, prefab: platPref(gB) }, gB);
        P({ x:  6.0, y: upY + 0.6, z: zA - 16.0, sx: 5.4, sy: 1.0,  sz: 6.4, prefab: platPref(bB) }, bB);
        levers.push({ x: -6.0, y: upY + 0.6, z: zA - 17.6, linkId: `${id}_alt`, color: "pink", toggle: true, msg: `S${s+1}: Toggle Lever flipped — Boy's Bridge extended!` });
        timedSwitches.push({ x: 6.0, y: upY + 0.6, z: zA - 14.6, linkId: `${id}_nest`, duration: 12.0, color: "gold", msg: `S${s+1}: Bonus Sky-Nest Portal opened (12s)!` });
        levers.push({ x:  6.0, y: upY + 0.6, z: zA - 17.8, linkId: `${id}_exitg`, color: "blue", msg: `S${s+1}: Boy extended Girl's Skybridge!` });
        // Secret 2-Star Sky-Nest Island via Portal
        P({ x: -11.4, y: upY + 3.0, z: zA - 23.0, sx: 4.8, sy: 0.9, sz: 4.8, prefab: platPref(gB) }, gB);
        portals.push({ a: [-7.5, upY + 0.6, zA - 16.0], b: [-11.4, upY + 3.0, zA - 23.0], color: "gold", linkId: `${id}_nest`, msg: "Warped to the Bonus Sky-Nest!" });
        bounces.push({ x: -9.8, y: upY + 3.0, z: zA - 21.8 });
        ST(-12.2, upY + 4.4, zA - 23.6); ST(-10.6, upY + 4.4, zA - 23.6);

        // Final stretch into Sector Exit Pair (clean <= 4.3m jumps!)
        const zNext = z - 90.0;
        const yNext = upY + 1.2;
        P({ x: -6.0, y: upY + 0.8, z: zA - 24.4, sx: 2.6, sy: 0.35, sz: 8.2, prefab: "drawbridge", linkId: `${id}_exitg`, color: "blue" }, gB);
        P({ x:  6.0, y: upY + 0.8, z: zA - 24.4, sx: 2.4, sy: 0.30, sz: 7.8, prefab: "wood_bridge" }, bB);
        if (s !== 5) {
          // 4 rhythmic steps spanning z - 49.4 -> z - 90.0 (Hubs 1 & 3)
          P({ x: -6.0, y: upY + 0.9, z: z - 59.0, sx: 5.0, sy: 1.0,  sz: 5.4, prefab: platPref(gB) }, gB);
          P({ x:  6.0, y: upY + 0.9, z: z - 59.0, sx: 5.0, sy: 1.0,  sz: 5.4, prefab: platPref(bB) }, bB);
          BP(-6.0, upY + 0.9, z - 59.0, 2.0, 2.8, 0.4, gB);
          BP( 6.0, upY + 0.9, z - 59.0, 2.0, 2.8, 2.0, bB);
          P({ x: -6.0, y: upY + 1.0, z: z - 67.5, sx: 3.3, sy: 0.38, sz: 3.3, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 2.0, phase: 0 } }, gB);
          P({ x:  6.0, y: upY + 1.0, z: z - 67.5, sx: 3.3, sy: 0.38, sz: 3.3, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 2.0, phase: 3.14 } }, bB);
          P({ x: -6.0, y: upY + 1.1, z: z - 75.2, sx: 3.0, sy: 0.55, sz: 3.2, prefab: platPref(gB), crumble: true }, gB);
          P({ x:  6.0, y: upY + 1.1, z: z - 75.2, sx: 3.0, sy: 0.55, sz: 3.2, prefab: platPref(bB), crumble: true }, bB);
          P({ x: -6.0, y: upY + 1.2, z: z - 82.4, sx: 3.2, sy: 0.55, sz: 3.4, prefab: platPref(gB) }, gB);
          P({ x:  6.0, y: upY + 1.2, z: z - 82.4, sx: 3.2, sy: 0.55, sz: 3.4, prefab: platPref(bB) }, bB);
          ST(-6.0, upY + 2.4, z - 67.5); ST(6.0, upY + 2.4, z - 67.5);
        } else {
          // 2 rhythmic steps spanning z - 64.4 -> z - 90.0 (Hub 2)
          P({ x: -6.0, y: upY + 1.0, z: z - 74.2, sx: 3.3, sy: 0.38, sz: 3.3, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 2.0, phase: 0 } }, gB);
          P({ x:  6.0, y: upY + 1.0, z: z - 74.2, sx: 3.3, sy: 0.38, sz: 3.3, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 2.0, phase: 3.14 } }, bB);
          P({ x: -6.0, y: upY + 1.1, z: z - 81.8, sx: 3.0, sy: 0.55, sz: 3.2, prefab: platPref(gB), crumble: true }, gB);
          P({ x:  6.0, y: upY + 1.1, z: z - 81.8, sx: 3.0, sy: 0.55, sz: 3.2, prefab: platPref(bB), crumble: true }, bB);
          ST(-6.0, upY + 2.4, z - 74.2); ST(6.0, upY + 2.4, z - 74.2);
        }
        ST(-6.0, upY + 1.8, zA - 7.8); ST(6.0, upY + 1.8, zA - 7.8);
        ST(-6.0, upY + 2.0, zA - 16.0); ST(6.0, upY + 2.0, zA - 16.0);

        z = zNext; y = yNext;
        addLandingPair(z, y, gB, bB);

      } else if (s === 3 || s === 6 || s === 10) {
        // ===================================================================
        // ARCHETYPE D (Sectors 4, 7 & 11): Portal Labyrinth + Double-Lock Barriers + Timed Wind Fan!
        // Length: 88m, Climb: +5.2m
        // ===================================================================
        // Girl Left: Mover -> Island (Cracked Crystal hides Lever 1 -> Boy Portal!) -> Drawbridge -> High Portal Island -> Wind Fan -> Landing
        P({ x: -6.0, y: y + 0.4, z: z - 8.2,  sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 1.9 } }, gB);
        P({ x: -6.0, y: y + 0.8, z: z - 17.0, sx: 5.6, sy: 1.0,  sz: 6.8, prefab: platPref(gB) }, gB);
        barriers.push({ x: -6.0, y: y + 0.8, z: z - 17.0, sx: 3.6, sz: 0.9, role: "girl", color: "pink" });
        levers.push({ x: -6.0, y: y + 0.8, z: z - 19.0, linkId: `${id}_bport`, color: "pink", msg: `S${s+1}: Girl powered Boy's Warp Portal!` });
        P({ x: -6.0, y: y + 1.0, z: z - 26.2, sx: 2.5, sy: 0.35, sz: 7.8, prefab: "drawbridge", linkId: `${id}_gbridge`, color: "blue" }, gB);
        P({ x: -6.0, y: y + 1.2, z: z - 35.0, sx: 5.4, sy: 1.0,  sz: 6.6, prefab: platPref(gB) }, gB);
        // Girl takes Timed Wind Fan powered by Boy at z - 36.8 -> lands at z - 46.8, y + 4.4!
        fans.push({ x: -6.0, y: y + 1.2, z: z - 36.8, vx: 0, vy: 18.6, vz: -12.9, linkId: `${id}_gfan`, color: "gold" });
        P({ x: -6.0, y: y + 4.4, z: z - 46.8, sx: 5.6, sy: 1.0,  sz: 6.6, prefab: platPref(gB) }, gB);
        levers.push({ x: -6.0, y: y + 4.4, z: z - 48.6, linkId: `${id}_bbridge2`, color: "pink", msg: `S${s+1}: Girl extended Boy's Skybridge!` });
        BP(-6.0, y + 4.4, z - 45.2, 2.1, 3.0, 0.6, gB);
        P({ x: -6.0, y: y + 4.6, z: z - 55.2, sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(gB), crumble: true }, gB);
        P({ x: -6.0, y: y + 4.8, z: z - 63.5, sx: 5.4, sy: 1.0,  sz: 6.2, prefab: platPref(gB) }, gB);
        // Girl Warp Portal up to Exit Approach (powered by Boy's Crate-Plate at z - 64.0!)
        portals.push({ a: [-6.0, y + 4.8, z - 65.2], b: [-6.0, y + 5.2, z - 77.5], color: "blue", linkId: `${id}_gport2`, msg: `S${s+1}: Girl warped across the chasm!` });
        P({ x: -6.0, y: y + 5.2, z: z - 78.0, sx: 5.2, sy: 1.0,  sz: 5.6, prefab: platPref(gB) }, gB);

        // Boy Right: Crumble -> Portal Island -> Warps up to y+4.4, z-35 -> Timed Switch (Girl Fan) -> Drawbridge -> Crate & Plate Island -> Mover -> Landing
        P({ x:  6.0, y: y + 0.5, z: z - 7.5,  sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(bB), crumble: true }, bB);
        P({ x:  6.0, y: y + 0.8, z: z - 16.0, sx: 5.4, sy: 1.0,  sz: 6.4, prefab: platPref(bB) }, bB);
        portals.push({ a: [6.0, y + 0.8, z - 17.6], b: [6.0, y + 4.2, z - 33.5], color: "pink", linkId: `${id}_bport`, msg: `S${s+1}: Boy warped to the Upper Spire!` });
        P({ x:  6.0, y: y + 4.2, z: z - 35.5, sx: 5.6, sy: 1.0,  sz: 6.8, prefab: platPref(bB) }, bB);
        barriers.push({ x: 6.0, y: y + 4.2, z: z - 36.2, sx: 3.6, sz: 0.9, role: "boy", color: "blue" });
        levers.push({ x:  6.0, y: y + 4.2, z: z - 37.8, linkId: `${id}_gbridge`, color: "blue", msg: `S${s+1}: Boy extended Girl's Drawbridge!` });
        timedSwitches.push({ x: 6.0, y: y + 4.2, z: z - 34.4, linkId: `${id}_gfan`, duration: 12.0, color: "gold", msg: `S${s+1}: Boy powered Girl's Wind Fan (12s)!` });
        P({ x:  6.0, y: y + 4.4, z: z - 45.0, sx: 2.6, sy: 0.35, sz: 8.0, prefab: "drawbridge", linkId: `${id}_bbridge2`, color: "pink" }, bB);
        P({ x:  6.0, y: y + 4.8, z: z - 55.0, sx: 5.8, sy: 1.0,  sz: 7.8, prefab: platPref(bB) }, bB);
        crates.push({ x: 7.4, y: y + 4.8, z: z - 54.6 });
        plates.push({ x: 6.0, y: y + 4.8, z: z - 57.4, linkId: `${id}_gport2`, color: "blue", msg: `S${s+1}: Crate Plate held — Girl's Warp Portal active!` });
        BP(6.0, y + 4.8, z - 52.6, 2.2, 3.0, 1.5, bB);
        P({ x:  6.0, y: y + 5.0, z: z - 64.5, sx: 3.3, sy: 0.38, sz: 3.4, prefab: "mover_platform", move: { ax: 1.9, ay: 0, az: 0, speed: 2.05 } }, bB);
        P({ x:  6.0, y: y + 5.2, z: z - 76.0, sx: 2.6, sy: 0.30, sz: 10.4, prefab: "wood_bridge" }, bB);

        ST(-6.0, y + 1.8, z - 8.2);  ST(6.0, y + 1.9, z - 7.5);   ST(-6.0, y + 2.4, z - 26.2);
        ST(-6.0, y + 6.4, z - 41.8); ST(6.0, y + 5.6, z - 45.0);  ST(-6.0, y + 6.0, z - 55.2);
        ST(6.0, y + 6.2, z - 55.0);  ST(6.0, y + 6.4, z - 64.5);  ST(-6.0, y + 6.6, z - 78.0);

        z -= 88.0; y += 5.2;
        addLandingPair(z, y, gB, bB);

      } else if (s === 4) {
        // ===================================================================
        // ARCHETYPE E (Sector 5): Vertical Spire Ascent + Mirror Toggles + Wind Fan
        // Length: 88m, Climb: +5.4m
        // ===================================================================
        // Boy: Vertical Mover -> Spire Island -> Timed Switch (Girl Fan) -> Crumble -> Sweeper -> Toggle Bridge -> Landing
        P({ x:  6.0, y: y + 1.8, z: z - 8.8,  sx: 3.3, sy: 0.38, sz: 3.3, prefab: "mover_platform", move: { ax: 0, ay: 1.7, az: 0, speed: 1.75 } }, bB);
        P({ x:  6.0, y: y + 3.4, z: z - 17.5, sx: 5.4, sy: 1.0,  sz: 6.4, prefab: platPref(bB) }, bB);
        timedSwitches.push({ x: 6.0, y: y + 3.4, z: z - 16.8, linkId: `${id}_gfan1`, duration: 12.0, color: "gold", msg: "S5: Boy powered Girl's Spire Wind Fan (12s)!" });
        levers.push({ x: 6.0, y: y + 3.4, z: z - 19.2, linkId: `${id}_gbridge`, color: "blue", msg: "S5: Boy extended Girl's High Bridge!" });
        P({ x:  6.0, y: y + 3.8, z: z - 26.2, sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(bB), crumble: true }, bB);
        P({ x:  6.0, y: y + 4.2, z: z - 34.5, sx: 5.4, sy: 1.0,  sz: 6.4, prefab: platPref(bB) }, bB);
        BP(6.0, y + 4.2, z - 34.5, 2.2, 2.9, 0.7, bB);
        // Alternating Toggle Bridge Pair 1
        P({ x:  6.0, y: y + 4.4, z: z - 43.2, sx: 2.6, sy: 0.35, sz: 7.8, prefab: "drawbridge", linkId: `${id}_tog1`, color: "pink" }, bB);
        P({ x:  6.0, y: y + 4.8, z: z - 52.0, sx: 5.6, sy: 1.0,  sz: 6.6, prefab: platPref(bB) }, bB);
        P({ x: 10.8, y: y + 4.8, z: z - 52.0, sx: 4.4, sy: 0.85, sz: 3.6, prefab: platPref(bB) }, bB);
        barriers.push({ x: 8.4, y: y + 4.8, z: z - 52.0, sx: 0.9, sz: 2.8, role: "boy", color: "blue" });
        levers.push({ x: 6.0, y: y + 4.8, z: z - 53.8, linkId: `${id}_tog2`, color: "blue", toggle: true, msg: "S5: Boy toggled the Upper Spire Bridges!" });
        P({ x:  6.0, y: y + 5.0, z: z - 61.5, sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 1.9, ay: 0, az: 0, speed: 2.0, phase: 0 } }, bB);
        P({ x:  6.0, y: y + 5.2, z: z - 70.2, sx: 2.6, sy: 0.35, sz: 7.8, prefab: "drawbridge", linkId: `${id}_tog2`, invertLink: true, color: "blue" }, bB);
        P({ x:  6.0, y: y + 5.3, z: z - 79.0, sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(bB), crumble: true }, bB);

        // Girl: Wind Fan Island -> Lands at y+3.4, z-17.5 -> Drawbridge -> High Toggle Island -> Crumble -> Mover -> Toggle Bridge 2 -> Landing
        P({ x: -6.0, y: y + 0.2, z: z - 6.2,  sx: 5.2, sy: 1.0,  sz: 5.6, prefab: platPref(gB) }, gB);
        fans.push({ x: -6.0, y: y + 0.2, z: z - 7.8, vx: 0, vy: 18.8, vz: -12.6, linkId: `${id}_gfan1`, color: "gold" });
        P({ x: -6.0, y: y + 3.4, z: z - 17.5, sx: 5.6, sy: 1.0,  sz: 6.4, prefab: platPref(gB) }, gB);
        P({ x: -6.0, y: y + 3.8, z: z - 26.2, sx: 2.6, sy: 0.35, sz: 7.8, prefab: "drawbridge", linkId: `${id}_gbridge`, color: "blue" }, gB);
        P({ x: -6.0, y: y + 4.2, z: z - 34.8, sx: 5.4, sy: 1.0,  sz: 6.2, prefab: platPref(gB) }, gB);
        P({ x: -6.0, y: y + 4.4, z: z - 43.2, sx: 2.6, sy: 0.35, sz: 7.8, prefab: "drawbridge", linkId: `${id}_tog1`, invertLink: true, color: "pink" }, gB);
        P({ x: -6.0, y: y + 4.8, z: z - 52.0, sx: 5.4, sy: 1.0,  sz: 6.4, prefab: platPref(gB) }, gB);
        levers.push({ x: -6.0, y: y + 4.8, z: z - 53.6, linkId: `${id}_tog1`, color: "pink", toggle: true, msg: "S5: Girl toggled Boy's Spire Bridge!" });
        BP(-6.0, y + 4.8, z - 50.4, 2.0, 2.9, 1.4, gB);
        P({ x: -6.0, y: y + 5.0, z: z - 61.5, sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 1.9, ay: 0, az: 0, speed: 2.0, phase: 3.14 } }, gB);
        P({ x: -6.0, y: y + 5.2, z: z - 70.2, sx: 2.6, sy: 0.35, sz: 7.8, prefab: "drawbridge", linkId: `${id}_tog2`, color: "blue" }, gB);
        P({ x: -6.0, y: y + 5.3, z: z - 79.0, sx: 2.8, sy: 0.55, sz: 2.8, prefab: platPref(gB), crumble: true }, gB);

        ST(6.0, y + 3.6, z - 8.8);   ST(-6.0, y + 5.2, z - 12.6); ST(6.0, y + 5.2, z - 26.2);
        ST(-6.0, y + 5.6, z - 43.2); ST(11.4, y + 6.2, z - 52.0); ST(-6.0, y + 6.4, z - 61.5);
        ST(6.0, y + 6.4, z - 61.5);  ST(-6.0, y + 6.6, z - 70.2); ST(6.0, y + 6.7, z - 79.0);

        z -= 88.0; y += 5.4;
        addLandingPair(z, y, gB, bB);

      } else {
        // ===================================================================
        // ARCHETYPE F (Sector 12 — GRAND CONVERGENCE SUMMIT FINALE!):
        // Unified endBiome! Opposing Movers -> Double Toggle -> Twin Finale Wind Fans -> GRAND SUMMIT PLAZA!
        // Length: 96m, Climb: +6.8m
        // ===================================================================
        const eB = cfg.endBiome;
        // Approach 1: Opposing fast movers + crumbling steps
        P({ x: -6.0, y: y + 0.5, z: z - 8.2,  sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 1.9, ay: 0, az: 0, speed: 2.1, phase: 0 } }, eB);
        P({ x:  6.0, y: y + 0.5, z: z - 8.2,  sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 1.9, ay: 0, az: 0, speed: 2.1, phase: 3.14 } }, eB);
        P({ x: -6.0, y: y + 1.0, z: z - 16.5, sx: 5.4, sy: 1.0,  sz: 6.2, prefab: platPref(eB) }, eB);
        P({ x:  6.0, y: y + 1.0, z: z - 16.5, sx: 5.4, sy: 1.0,  sz: 6.2, prefab: platPref(eB) }, eB);
        // Girl & Boy Dual Cracked Barrier Gauntlet
        barriers.push({ x: -6.0, y: y + 1.0, z: z - 16.5, sx: 3.6, sz: 0.9, role: "girl", color: "pink" });
        barriers.push({ x:  6.0, y: y + 1.0, z: z - 16.5, sx: 3.6, sz: 0.9, role: "boy",  color: "blue" });
        levers.push({ x: -6.0, y: y + 1.0, z: z - 18.4, linkId: `${id}_fin_b`, color: "pink", msg: "Finale: Girl extended Boy's Summit Drawbridge!" });
        levers.push({ x:  6.0, y: y + 1.0, z: z - 18.4, linkId: `${id}_fin_g`, color: "blue", msg: "Finale: Boy extended Girl's Summit Drawbridge!" });
        P({ x: -6.0, y: y + 1.4, z: z - 25.5, sx: 2.6, sy: 0.35, sz: 7.8, prefab: "drawbridge", linkId: `${id}_fin_g`, color: "blue" }, eB);
        P({ x:  6.0, y: y + 1.4, z: z - 25.5, sx: 2.6, sy: 0.35, sz: 7.8, prefab: "drawbridge", linkId: `${id}_fin_b`, color: "pink" }, eB);
        // Pre-Summit Twin Launch Towers
        P({ x: -6.0, y: y + 1.8, z: z - 34.5, sx: 5.4, sy: 1.0,  sz: 6.4, prefab: platPref(eB) }, eB);
        P({ x:  6.0, y: y + 1.8, z: z - 34.5, sx: 5.4, sy: 1.0,  sz: 6.4, prefab: platPref(eB) }, eB);
        fans.push({ x: -6.0, y: y + 1.8, z: z - 36.2, vx: 0, vy: 19.6, vz: -11.4, color: "pink" });
        fans.push({ x:  6.0, y: y + 1.8, z: z - 36.2, vx: 0, vy: 19.6, vz: -11.4, color: "blue" });
        // Upper Sky-Bridge Terrace
        P({ x: -6.0, y: y + 5.8, z: z - 45.2, sx: 5.6, sy: 1.0,  sz: 6.6, prefab: platPref(eB) }, eB);
        P({ x:  6.0, y: y + 5.8, z: z - 45.2, sx: 5.6, sy: 1.0,  sz: 6.6, prefab: platPref(eB) }, eB);
        BP(-6.0, y + 5.8, z - 45.2, 2.2, 3.1, 0.0, eB);
        BP( 6.0, y + 5.8, z - 45.2, 2.2, 3.1, 1.5, eB);
        // Final Convergence Bridges & Movers
        P({ x: -5.4, y: y + 6.0, z: z - 54.0, sx: 2.2, sy: 0.30, sz: 7.4, prefab: "wood_bridge" }, eB);
        P({ x:  5.4, y: y + 6.0, z: z - 54.0, sx: 2.2, sy: 0.30, sz: 7.4, prefab: "wood_bridge" }, eB);
        P({ x: -4.8, y: y + 6.2, z: z - 63.0, sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 1.6, ay: 0, az: 0, speed: 2.15, phase: 0 } }, eB);
        P({ x:  4.8, y: y + 6.2, z: z - 63.0, sx: 3.2, sy: 0.38, sz: 3.2, prefab: "mover_platform", move: { ax: 1.6, ay: 0, az: 0, speed: 2.15, phase: 3.14 } }, eB);
        P({ x: -3.8, y: y + 6.5, z: z - 71.0, sx: 2.8, sy: 0.55, sz: 3.0, prefab: platPref(eB), crumble: true }, eB);
        P({ x:  3.8, y: y + 6.5, z: z - 71.0, sx: 2.8, sy: 0.55, sz: 3.0, prefab: platPref(eB), crumble: true }, eB);

        // GRAND CONVERGENCE SUMMIT PLAZA!
        const sumZ = z - 82.0;
        const sumY = y + 6.8;
        P({ x: 0.0, y: sumY, z: sumZ, sx: 14.0, sy: 1.6, sz: 11.4, prefab: platPref(eB) }, eB);
        BP(0.0, sumY, sumZ + 3.4, 5.2, 3.1, 0.0, eB);
        BP(0.0, sumY, sumZ + 1.6, 5.2, 3.1, 3.14, eB);
        // Celebratory props from BOTH starting biomes AND the Converged Biome framing the Summit Arch!
        PR(cfg.girlBiome, -5.6, sumY, sumZ - 3.6, 1.25, 0);
        PR(cfg.boyBiome,   5.6, sumY, sumZ - 3.6, 1.25, 1);
        PR(eB,            -5.8, sumY, sumZ + 3.8, 1.05, 0);
        PR(eB,             5.8, sumY, sumZ + 3.8, 1.05, 1);

        ST(-6.0, y + 1.9, z - 8.2);  ST(6.0, y + 1.9, z - 8.2);
        ST(-6.0, y + 2.8, z - 25.5); ST(6.0, y + 2.8, z - 25.5);
        ST(-6.0, y + 6.4, z - 40.5); ST(6.0, y + 6.4, z - 40.5);
        ST(-4.8, y + 7.6, z - 63.0); ST(4.8, y + 7.6, z - 63.0);
        ST(0.0, sumY + 1.6, sumZ + 3.4); ST(0.0, sumY + 1.6, sumZ + 1.6);

        z = sumZ; y = sumY;
      }
    }

    const gName = BIOME_THEMES[cfg.girlBiome].name;
    const bName = BIOME_THEMES[cfg.boyBiome].name;
    const eName = BIOME_THEMES[cfg.endBiome].name;
    return {
      name: cfg.name,
      shortName: cfg.shortName,
      biome: cfg.endBiome,
      girlBiome: cfg.girlBiome,
      boyBiome: cfg.boyBiome,
      endBiome: cfg.endBiome,
      hasDesert: cfg.girlBiome === "desert" || cfg.boyBiome === "desert" || cfg.endBiome === "desert",
      hasOcean:  cfg.girlBiome === "ocean"  || cfg.boyBiome === "ocean"  || cfg.endBiome === "ocean",
      friction: BIOME_THEMES[cfg.endBiome].friction,
      timeLimit: cfg.timeLimit,
      starQuota: Math.floor(stars.length * 0.62),
      crumbleTime: cfg.crumbleTime,
      sky: BIOME_THEMES[cfg.endBiome].sky,
      skyGirl: BIOME_THEMES[cfg.girlBiome].sky,
      skyBoy:  BIOME_THEMES[cfg.boyBiome].sky,
      skyEnd:  BIOME_THEMES[cfg.endBiome].sky,
      bounceTint: BIOME_THEMES[cfg.endBiome].bounceTint,
      bumperTint: BIOME_THEMES[cfg.endBiome].bumperTint,
      spawnGirl: [-6.0, 0.1, 0],
      spawnBoy:  [ 6.0, 0.1, 0],
      goal: [0, +y.toFixed(2), +z.toFixed(2)],
      sharedZones,
      sectorMarks,
      hint: `Girl starts in ${gName} · Boy starts in ${bName} → Converge across 12 Sectors into the ${eName} Summit!`,
      platforms, levers, plates, timedSwitches, crates, barriers, fans, portals, gates, bounces, bumpers, stars, crystals, props,
    };
  }

  const LEVELS = [
    buildEpicChapter({
      id: "ch1",
      name: "1. Forest ⇄ Desert → Oasis",
      shortName: "1. Forest⇄Desert",
      girlBiome: "forest",
      boyBiome: "desert",
      endBiome: "forest",
      timeLimit: 1800, // 30:00 clock for 20+ min 12-sector expedition
      crumbleTime: 0.62,
      speedMul: 0.96,
    }),
    buildEpicChapter({
      id: "ch2",
      name: "2. Arctic ⇄ Ocean → Reef",
      shortName: "2. Arctic⇄Ocean",
      girlBiome: "arctic",
      boyBiome: "ocean",
      endBiome: "ocean",
      timeLimit: 1800,
      crumbleTime: 0.56,
      speedMul: 1.0,
    }),
    buildEpicChapter({
      id: "ch3",
      name: "3. Desert ⇄ Arctic → Frost",
      shortName: "3. Desert⇄Arctic",
      girlBiome: "desert",
      boyBiome: "arctic",
      endBiome: "arctic",
      timeLimit: 1740,
      crumbleTime: 0.54,
      speedMul: 1.04,
    }),
    buildEpicChapter({
      id: "ch4",
      name: "4. Forest ⇄ Ocean → Sky",
      shortName: "4. Forest⇄Ocean",
      girlBiome: "forest",
      boyBiome: "ocean",
      endBiome: "desert",
      timeLimit: 1680,
      crumbleTime: 0.50,
      speedMul: 1.08,
    }),
  ];

  // Non-clipping drifting clouds (dynamically wrap around camera across the entire 1,060m climb!)
  const clouds = [];
  for (let i = 0; i < 28; i++) {
    if (i < 14) {
      clouds.push({ x: (Math.random() - 0.5) * 130, yOff: -12.5 + Math.random() * 4.5, z: 20 - Math.random() * 140, s: 2.2 + Math.random() * 2.4, speed: 0.35 + Math.random() * 0.65, band: "sea" });
    } else {
      const side = (i % 2 === 0) ? 1 : -1;
      clouds.push({ x: side * (32 + Math.random() * 34), yOff: 1.0 + Math.random() * 18, z: 20 - Math.random() * 140, s: 1.8 + Math.random() * 2.2, speed: 0.25 + Math.random() * 0.5, band: side > 0 ? "right" : "left" });
    }
  }

  // =========================================================================
  // 7. DUAL-CHARACTER CO-OP STATE (TETHERED ASYMMETRIC ROLES + GDD STAKES)
  // =========================================================================
  const MAX_HEARTS = 5;
  const RECORDS_KEY = "chibi_skybound_records_v2";
  let activeChar = "girl"; // "girl" | "boy"
  let coop2P = false;      // false = Solo-Swap (WASD + Tab), true = 2P Local (WASD=Girl, Arrows+Enter=Boy)
  let shadingMode = "unlit";
  let showOutline = true;
  let gameStarted = false;
  let courseWon = false;
  let courseLost = false;
  let loseTitle = "";
  let loseReason = "";
  let currentLevelIdx = 0;
  let timeLeft = LEVELS[0].timeLimit;
  let starQuota = LEVELS[0].starQuota;
  let quotaAnnounced = false;
  let hearts = MAX_HEARTS;
  let starsCollected = 0;
  let totalStars = 100;
  let crystalsActivated = 0;
  let camShake = 0;
  let lastTickSec = -1;
  let earlySummitToastCd = 0;
  let tautToastCd = 0;
  let flashTimeout = null;

  // Live Energy Tether & Biome Signature Event state
  let tetherDist = 12.0;
  let tetherCharged = false;
  let tetherTaut = false;
  let stringConnectBlend = 0.0;
  let rescueCooldown = 0;
  let windState = { phase: "calm", timer: 4.5, dir: 1 };
  let updraftState = { active: false, timer: 5.0 };

  let platforms = [];
  let levers = [];
  let plates = [];
  let timedSwitches = [];
  let crates = [];
  let barriers = [];
  let fans = [];
  let portals = [];
  let gates = [];
  let bounces = [];
  let bumpers = [];
  let stars = [];
  let crystals = [];
  let props = [];
  let particles = [];
  let linkState = {};
  let barrierHintCd = 0;
  let visitedHubs = new Set();
  let goalPos = [0, 66.0, -1060];
  let currentBiome = LEVELS[0];
  let curSky = {
    bot: [...LEVELS[0].skyGirl.bot],
    mid: [...LEVELS[0].skyGirl.mid],
    top: [...LEVELS[0].skyGirl.top],
    sun: [...LEVELS[0].skyGirl.sun],
    fog: [...LEVELS[0].skyGirl.fog],
  };

  function getCharBiome(ch) {
    if (ch.onPlatform && ch.onPlatform.biome) return ch.onPlatform.biome;
    const convZ = currentBiome.sectorMarks && currentBiome.sectorMarks[8] ? currentBiome.sectorMarks[8].z : -700;
    if (ch.z <= convZ) return currentBiome.endBiome;
    return ch.key === "girl" ? currentBiome.girlBiome : currentBiome.boyBiome;
  }

  function getCurrentSectorInfo() {
    const avgZ = (chars.girl.z + chars.boy.z) * 0.5;
    const marks = currentBiome.sectorMarks || [];
    let cur = marks[0] || { sec: 1, name: "Start", converged: false };
    for (const mk of marks) {
      if (avgZ <= mk.z + 6.0) cur = mk;
    }
    const totalZ = Math.max(1, Math.abs(goalPos[2]));
    const pct = Math.max(0, Math.min(100, Math.round((-avgZ / totalZ) * 100)));
    return { ...cur, total: marks.length || 12, pct };
  }

  function loadRecords() {
    try { return JSON.parse(localStorage.getItem(RECORDS_KEY) || "{}"); }
    catch (e) { return {}; }
  }
  function saveRecord(idx, score, rank) {
    const rec = loadRecords();
    const prev = rec[idx];
    const isNewBest = !prev || score > prev.score;
    if (isNewBest) {
      rec[idx] = { score, rank };
      try { localStorage.setItem(RECORDS_KEY, JSON.stringify(rec)); } catch (e) {}
    }
    refreshTitleBadges();
    return { isNewBest, bestScore: isNewBest ? score : prev.score, bestRank: isNewBest ? rank : prev.rank };
  }
  function refreshTitleBadges() {
    const rec = loadRecords();
    document.querySelectorAll("[data-rank-badge]").forEach((el) => {
      const idx = Number(el.dataset.rankBadge);
      const r = rec[idx];
      el.className = "rank-badge" + (r ? ` rank-${r.rank}` : "");
      el.textContent = r ? r.rank : "—";
      el.title = r ? `Best Score: ${r.score.toLocaleString()}` : "Not cleared yet";
    });
  }

  function createCharacter(key) {
    return {
      key,
      x: 0, y: 0.5, z: 0,
      vx: 0, vy: 0, vz: 0,
      yaw: Math.PI,
      grounded: false,
      coyoteTimer: 0,
      jumpBuffer: 0,
      jumpsLeft: 2,
      flipAngle: 0,
      squashY: 1,
      squashXZ: 1,
      shadowY: 0,
      onPlatform: null,
      spawn: [0, 0.1, 0],
      lastSafePos: [0, 0.1, 0],
      fingerPos: null,
      anim: createAnimController("Idle"),
      emoteTimer: 0,
      invulnTimer: 0,
      anchored: false,
      dashTimer: 0,
      dashCd: 0,
      fanLockTimer: 0,
      portalCd: 0,
      onGoalPad: false,
      dashing: false,
    };
  }
  const chars = {
    girl: createCharacter("girl"),
    boy:  createCharacter("boy"),
  };

  let camYaw = 0.0;
  let camPitch = 0.34;
  let camDist = 10.5;
  let camTargetX = -5.5, camTargetY = 1.6, camTargetZ = 0;

  let toastTimer = 0;
  function showToast(msg) {
    const el = document.getElementById("toast-banner");
    document.getElementById("toast-text").textContent = msg;
    el.style.opacity = "1";
    toastTimer = 2.6;
  }

  function triggerDamageFlash() {
    const fl = document.getElementById("damage-flash");
    if (!fl) return;
    fl.style.opacity = "1";
    if (flashTimeout) clearTimeout(flashTimeout);
    flashTimeout = setTimeout(() => { fl.style.opacity = "0"; }, 220);
  }

  function spawnParticles(x, y, z, count, color, speed = 3.5, up = 2.5) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * speed;
      particles.push({
        x, y, z,
        vx: Math.cos(a) * r, vy: up * (0.4 + Math.random() * 0.9), vz: Math.sin(a) * r,
        life: 0.45 + Math.random() * 0.45, maxLife: 0.9, scale: 0.45 + Math.random() * 0.65, col: color,
      });
    }
  }

  function respawnChar(ch, playSfx = true) {
    ch.x = ch.spawn[0]; ch.y = ch.spawn[1] + 0.6; ch.z = ch.spawn[2];
    ch.vx = 0; ch.vy = 0; ch.vz = 0;
    ch.grounded = false; ch.jumpsLeft = 2; ch.flipAngle = 0;
    ch.squashY = 1.15; ch.squashXZ = 0.9;
    if (playSfx) SFX.fall();
    spawnParticles(ch.x, ch.y + 0.8, ch.z, 10, ch.key === "girl" ? LINK_COLORS.pink : LINK_COLORS.blue, 2.5, 2.0);
  }

  function triggerLose(title, reason) {
    if (courseWon || courseLost) return;
    courseLost = true;
    loseTitle = title;
    loseReason = reason;
    camShake = 0.42;
    triggerDamageFlash();
    SFX.lose();
    document.getElementById("lose-title").textContent = title;
    document.getElementById("lose-reason").textContent = reason;
    document.getElementById("lose-stars").textContent = `${starsCollected} / ${totalStars}`;
    document.getElementById("lose-time").textContent = formatTime(Math.max(0, timeLeft));
    document.getElementById("lose-hearts").textContent = `${hearts} / ${MAX_HEARTS}`;
    const cpBtn = document.getElementById("btn-lose-checkpoint");
    if (cpBtn) {
      const canCp = timeLeft > 15;
      cpBtn.classList.toggle("hidden", !canCp);
      const sec = getCurrentSectorInfo();
      cpBtn.textContent = `Resume Sector ${sec.sec} (-45s)`;
    }
    document.getElementById("lose-overlay").classList.remove("hidden");
    updateHud();
  }

  function retryFromCheckpoint() {
    if (!courseLost || timeLeft <= 15) {
      loadLevel(currentLevelIdx, false);
      return;
    }
    courseLost = false;
    hearts = MAX_HEARTS;
    timeLeft = Math.max(30, timeLeft - 45);
    respawnChar(chars.girl, false);
    respawnChar(chars.boy, false);
    chars.girl.invulnTimer = 1.5;
    chars.boy.invulnTimer = 1.5;
    document.getElementById("lose-overlay").classList.add("hidden");
    SFX.hubCheck();
    const sec = getCurrentSectorInfo();
    showToast(`✨ Resumed at Sector ${sec.sec}/${sec.total} Checkpoint! Hearts Refilled (-45s)`);
    updateHud();
  }

  function damageTeam(ch, causeMsg, isFall = false) {
    if (!gameStarted || courseWon || courseLost) return;
    hearts = Math.max(0, hearts - 1);
    ch.invulnTimer = 1.35;
    camShake = 0.36;
    triggerDamageFlash();
    if (isFall) SFX.fall(); else SFX.hurt();
    spawnParticles(ch.x, ch.y + 1.0, ch.z, 16, [1.0, 0.28, 0.38], 4.2, 3.2);
    updateHud();
    if (hearts <= 0) {
      triggerLose("Out of Hearts!", `${causeMsg} Resume from your latest Sector Checkpoint or restart the chapter!`);
    } else {
      showToast(`♥ ${hearts} ${hearts === 1 ? "Heart" : "Hearts"} Left — ${causeMsg}`);
    }
  }

  function syncTitleModeButtons() {
    const solo = document.getElementById("title-mode-solo");
    const p2 = document.getElementById("title-mode-2p");
    const onl = document.getElementById("title-mode-online");
    if (!solo) return;
    solo.classList.toggle("active", !coop2P);
    p2.classList.toggle("active-emerald", coop2P);
    onl.classList.remove("active-sky");
  }

  function syncTitleBiomeCards(idx) {
    document.querySelectorAll("[data-title-level]").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.titleLevel) === idx);
    });
  }

  function showTitleScreen() {
    gameStarted = false;
    courseWon = false;
    courseLost = false;
    document.getElementById("win-overlay").classList.add("hidden");
    document.getElementById("lose-overlay").classList.add("hidden");
    document.getElementById("title-overlay").classList.remove("hidden");
    syncTitleModeButtons();
    syncTitleBiomeCards(currentLevelIdx);
    refreshTitleBadges();
  }

  function startGameRun(idx) {
    gameStarted = true;
    document.getElementById("title-overlay").classList.add("hidden");
    loadLevel(idx !== undefined ? idx : currentLevelIdx, false);
    SFX.unlock();
  }

  function triggerRoleAction(ch) {
    if (!gameStarted || courseWon || courseLost) return;
    if (ch.key === "girl") {
      if (ch.dashCd > 0) return;
      const superBoost = chars.boy.anchored;
      const updraftMul = (currentBiome.hasOcean && updraftState.active && getCharBiome(ch) === "ocean") ? 1.32 : 1.0;
      const speed = superBoost ? 16.5 : 12.6;
      const lift = (superBoost ? 5.6 : 3.2) * updraftMul;
      const fx = Math.sin(ch.yaw), fz = Math.cos(ch.yaw);
      ch.vx = fx * speed;
      ch.vz = fz * speed;
      ch.vy = Math.max(ch.vy, lift);
      ch.grounded = false;
      ch.dashTimer = superBoost ? 0.30 : 0.20;
      ch.dashCd = 1.55;
      ch.squashY = 0.82; ch.squashXZ = 1.24;
      ch.emoteTimer = 0.35;
      if (superBoost) {
        SFX.superDash();
        spawnParticles(ch.x, ch.y + 0.8, ch.z, 22, LINK_COLORS.gold, 4.6, 3.2);
        spawnParticles(ch.x, ch.y + 0.8, ch.z, 12, LINK_COLORS.pink, 3.8, 2.5);
        showToast("⚡ SUPER SLINGSHOT! (Boy Anchored)");
      } else {
        SFX.dash();
        spawnParticles(ch.x, ch.y + 0.7, ch.z, 14, LINK_COLORS.pink, 3.5, 2.2);
      }
    } else {
      // Boy: Toggle Heavy Anchor Stance
      if (!ch.anchored && !ch.grounded) {
        showToast("Land on solid ground to plant Anchor!");
        return;
      }
      ch.anchored = !ch.anchored;
      if (ch.anchored) {
        ch.vx = 0; ch.vz = 0;
        ch.squashY = 0.82; ch.squashXZ = 1.22;
        SFX.anchorOn();
        spawnParticles(ch.x, ch.y + 0.2, ch.z, 18, LINK_COLORS.blue, 4.0, 2.4);
        // Heavy Anchor Slam Shockwave: shatters nearby Cracked Boulders & stuns nearby Bumpers!
        let smashed = false;
        for (const br of barriers) {
          if (br.broken) continue;
          if (br.role !== "boy" && br.role !== "any") continue;
          const dx = Math.max(0, Math.abs(ch.x - br.x) - br.sx * 0.5);
          const dz = Math.max(0, Math.abs(ch.z - br.z) - br.sz * 0.5);
          if (Math.hypot(dx, dz) < 2.35 && Math.abs(ch.y - br.y) < 1.8) {
            br.broken = true;
            smashed = true;
            camShake = Math.max(camShake, 0.26);
            SFX.shatter();
            spawnParticles(br.x, br.y + 1.1, br.z, 28, LINK_COLORS[br.color] || LINK_COLORS.blue, 5.2, 4.4);
            showToast("💥 Boy's Anchor Slam shattered the Cracked Boulder!");
          }
        }
        for (const bp of bumpers) {
          if (bp.stunTimer > 0) continue;
          if (Math.hypot(ch.x - bp.x, ch.z - bp.z) < 2.75 && Math.abs(ch.y - bp.y) < 1.8) {
            bp.stunTimer = 3.8;
            SFX.stun();
            spawnParticles(bp.x, bp.y + 0.8, bp.z, 18, LINK_COLORS.blue, 4.2, 3.0);
          }
        }
        if (!smashed) {
          showToast("⚓ Boy Anchored! (Shield + Super Slingshot + Boulder Slam)");
        }
      } else {
        SFX.anchorOff();
        spawnParticles(ch.x, ch.y + 0.4, ch.z, 8, LINK_COLORS.blue, 2.4, 1.8);
        showToast("Boy Anchor Released");
      }
    }
    updateHud();
  }

  function isFallingDanger(ch, other) {
    return !ch.grounded && ch.vy < -1.5 && (ch.y < other.y - 1.4 || ch.y < -1.2);
  }

  function triggerTetherPull(initiator) {
    if (!gameStarted || courseWon || courseLost) return;
    if (rescueCooldown > 0) {
      showToast(`Tether Pull recharging (${rescueCooldown.toFixed(1)}s)...`);
      return;
    }
    const partner = initiator.key === "girl" ? chars.boy : chars.girl;
    // 1. Clutch Fall Rescue (saves either falling partner back to their last safe solid ledge!)
    let target = null, saver = null;
    if (isFallingDanger(partner, initiator) && initiator.grounded) {
      target = partner; saver = initiator;
    } else if (isFallingDanger(initiator, partner) && partner.grounded) {
      target = initiator; saver = partner;
    }
    if (target && saver) {
      if (tetherDist > 29.0) {
        showToast("Too far to Tether Rescue!");
        return;
      }
      const sp = target.lastSafePos || target.spawn;
      target.x = sp[0];
      target.y = sp[1] + 1.4;
      target.z = sp[2];
      target.vx = 0; target.vz = 0; target.vy = 5.4;
      target.grounded = false;
      target.jumpsLeft = 1;
      target.flipAngle = Math.PI * 2;
      target.invulnTimer = 0.9;
      rescueCooldown = 6.0;
      SFX.rescue();
      spawnParticles(target.x, target.y + 0.8, target.z, 24, LINK_COLORS.gold, 4.8, 3.8);
      spawnParticles(saver.x, saver.y + 1.0, saver.z, 14, LINK_COLORS.blue, 3.2, 2.5);
      showToast(`🔗 Clutch Tether Rescue! ${target.key === "girl" ? "Girl" : "Boy"} Saved!`);
      updateHud();
      return;
    }

    // 2. Ice-Grip / Tether Snap Boost (when Boy is Anchored, snaps Girl forward & kills ice slide!)
    if (chars.boy.anchored && initiator.key === "girl") {
      const dz = chars.boy.z - chars.girl.z;
      const dirZ = Math.abs(dz) > 0.5 ? Math.sign(dz) : -1;
      chars.girl.vx *= 0.15;
      chars.girl.vz = dirZ * 11.8;
      chars.girl.vy = Math.max(chars.girl.vy, 4.4);
      chars.girl.grounded = false;
      rescueCooldown = 2.8;
      SFX.rescue();
      spawnParticles(chars.girl.x, chars.girl.y + 0.9, chars.girl.z, 18, LINK_COLORS.gold, 3.8, 2.8);
      showToast("🔗 Tether Snap! Drift Cancelled & Boosted!");
      updateHud();
      return;
    }

    showToast("Use G when a partner is falling (Rescue) or while Boy is Anchored (Tether Snap)!");
  }

  function loadLevel(idx, keepTitle = false) {
    currentLevelIdx = idx;
    const lv = LEVELS[idx];
    currentBiome = lv;
    courseWon = false;
    courseLost = false;
    loseTitle = "";
    loseReason = "";
    hearts = MAX_HEARTS;
    timeLeft = lv.timeLimit;
    starQuota = lv.starQuota;
    quotaAnnounced = false;
    crystalsActivated = 0;
    rescueCooldown = 0;
    tetherDist = 12.0;
    tetherCharged = false;
    tetherTaut = false;
    stringConnectBlend = 0.0;
    tautToastCd = 0;
    barrierHintCd = 0;
    visitedHubs = new Set();
    curSky = {
      bot: [...lv.skyGirl.bot],
      mid: [...lv.skyGirl.mid],
      top: [...lv.skyGirl.top],
      sun: [...lv.skyGirl.sun],
      fog: [...lv.skyGirl.fog],
    };
    windState = { phase: "calm", timer: 5.5, dir: 1 };
    updraftState = { active: false, timer: 4.5 };
    lastTickSec = -1;
    earlySummitToastCd = 0;
    camShake = 0;
    starsCollected = 0;
    particles = [];
    linkState = {};
    goalPos = [...lv.goal];

    platforms = lv.platforms.map((p) => ({
      ...p,
      baseX: p.x, baseY: p.y, baseZ: p.z,
      dx: 0, dy: 0, dz: 0,
      ext: p.prefab === "drawbridge" ? (p.invertLink ? 1.0 : 0.0) : 1.0,
      liftT: 0.0,
      crumbleTimer: 0,
      respawnTimer: 0,
      fallen: false,
      shakeX: 0,
    }));
    levers = lv.levers.map((l) => ({ ...l, active: false, cd: 0, wasNear: false }));
    plates = lv.plates.map((pl) => ({ ...pl, pressed: false, wasPressed: false }));
    timedSwitches = (lv.timedSwitches || []).map((sw) => ({ ...sw, timer: 0, lastTick: -1, wasNear: false }));
    crates = (lv.crates || []).map((cr) => ({
      x: cr.x, y: cr.y, z: cr.z,
      baseX: cr.x, baseY: cr.y, baseZ: cr.z,
      vx: 0, vy: 0, vz: 0,
      half: 0.56, h: 1.14,
      onPlate: false,
      onPlatform: null,
    }));
    barriers = (lv.barriers || []).map((br) => ({ ...br, broken: false }));
    fans = (lv.fans || []).map((f) => ({ ...f, spin: 0, active: !f.linkId }));
    portals = (lv.portals || []).map((pt) => ({ ...pt, active: !pt.linkId }));
    gates  = (lv.gates || []).map((g) => ({ ...g, openT: 0.0 }));
    bounces = (lv.bounces || []).map((b) => ({ ...b, anim: 0 }));
    bumpers = (lv.bumpers || []).map((bp) => ({ ...bp, baseX: bp.x, baseZ: bp.z, stunTimer: 0, animT: 0 }));
    stars = lv.stars.map((s) => ({ x: s[0], y: s[1], z: s[2], collected: false, phase: Math.random() * 6.28 }));
    crystals = (lv.crystals || []).map((cr) => ({ ...cr, charge: 0, activated: false }));
    props = lv.props.map((pr) => ({ ...pr }));
    totalStars = stars.length;

    chars.girl.spawn = [...lv.spawnGirl];
    chars.boy.spawn  = [...lv.spawnBoy];
    chars.girl.lastSafePos = [...lv.spawnGirl];
    chars.boy.lastSafePos  = [...lv.spawnBoy];
    chars.girl.invulnTimer = 0; chars.boy.invulnTimer = 0;
    chars.girl.anchored = false; chars.boy.anchored = false;
    chars.girl.dashTimer = 0; chars.girl.dashCd = 0;
    chars.boy.dashTimer = 0; chars.boy.dashCd = 0;
    chars.girl.fanLockTimer = 0; chars.boy.fanLockTimer = 0;
    chars.girl.portalCd = 0; chars.boy.portalCd = 0;
    respawnChar(chars.girl, false);
    respawnChar(chars.boy, false);

    activeChar = "girl";
    syncCharButtons();
    camYaw = 0.0;
    camPitch = 0.34;
    camTargetX = keepTitle ? 0 : chars.girl.x;
    camTargetY = keepTitle ? 2.2 : chars.girl.y + 1.5;
    camTargetZ = keepTitle ? -4.0 : chars.girl.z;

    document.querySelectorAll("[data-level]").forEach((b) => b.classList.toggle("active", Number(b.dataset.level) === idx));
    syncTitleBiomeCards(idx);
    document.getElementById("coop-hint").textContent = lv.hint;
    document.getElementById("win-overlay").classList.add("hidden");
    document.getElementById("lose-overlay").classList.add("hidden");
    if (!keepTitle) {
      gameStarted = true;
      document.getElementById("title-overlay").classList.add("hidden");
    }
    updateHud();
  }

  function syncCharButtons() {
    document.getElementById("btn-char-girl").classList.toggle("active-pink", activeChar === "girl" || coop2P);
    document.getElementById("btn-char-boy").classList.toggle("active-sky", activeChar === "boy" || coop2P);
    const cb = document.getElementById("btn-coop");
    cb.textContent = coop2P ? "2P Co-op" : "Solo Swap";
    cb.classList.toggle("active-emerald", coop2P);
    syncTitleModeButtons();
    document.getElementById("controls-hint-text").innerHTML = coop2P
      ? `<span><b class="text-pink-300">Girl:</b> WASD Space <b>F</b>-Dash <b>G</b>-Rescue</span><span><b class="text-sky-300">Boy:</b> Arrows Enter <b>/</b>-Anchor <b>'</b>-Rescue</span><span><b class="text-amber-300">R</b> Restart</span>`
      : `<span><b class="text-amber-300">WASD</b> Move</span><span><b class="text-amber-300">Space</b> 2x Jump</span><span><b class="text-pink-300">Tab</b> Swap</span><span><b class="text-sky-300">F</b> Dash/Anchor</span><span><b class="text-emerald-300">G</b> Rescue/Snap</span><span><b class="text-amber-300">R</b> Restart</span>`;
  }

  function switchActiveChar(target) {
    activeChar = target || (activeChar === "girl" ? "boy" : "girl");
    syncCharButtons();
    SFX.swap();
    const ch = chars[activeChar];
    spawnParticles(ch.x, ch.y + 1.0, ch.z, 12, activeChar === "girl" ? LINK_COLORS.pink : LINK_COLORS.blue, 3.0, 2.5);
    showToast(activeChar === "girl" ? "Girl (Spark Mover) — F: Slingshot Dash" : "Boy (Heavy Anchor) — F: Anchor Stance");
  }

  function formatTime(sec) {
    const clamped = Math.max(0, sec);
    const m = Math.floor(clamped / 60);
    return `${m}:${(clamped % 60).toFixed(1).padStart(4, "0")}`;
  }
  function updateHud() {
    const heartsEl = document.getElementById("hud-hearts");
    if (heartsEl) {
      let html = "";
      for (let i = 0; i < MAX_HEARTS; i++) {
        html += i < hearts
          ? `<span class="text-rose-400">&#9829;</span>`
          : `<span class="text-slate-400" style="opacity:0.35;">&#9825;</span>`;
      }
      heartsEl.innerHTML = html;
      heartsEl.classList.toggle("danger-pulse", gameStarted && !courseWon && !courseLost && hearts === 1);
    }

    document.getElementById("hud-stars").textContent = `${starsCollected} / ${totalStars}`;
    const reqEl = document.getElementById("hud-star-req");
    if (reqEl) {
      if (starsCollected >= starQuota) {
        reqEl.textContent = "✓ Summit Open";
        reqEl.className = "text-[11px] font-bold text-emerald-300";
      } else {
        reqEl.textContent = `(${starQuota} req)`;
        reqEl.className = "text-[11px] font-bold text-slate-400";
      }
    }

    const timeEl = document.getElementById("hud-time");
    timeEl.textContent = formatTime(timeLeft);
    const lowTime = gameStarted && !courseWon && !courseLost && timeLeft <= 10.0;
    const warnTime = gameStarted && !courseWon && !courseLost && timeLeft <= 30.0 && timeLeft > 10.0;
    timeEl.className = "font-mono font-bold text-xs tabular-nums " +
      (lowTime ? "text-rose-400 danger-pulse" : warnTime ? "text-amber-300" : "text-slate-100");

    // Live Red String Pill
    const tetherEl = document.getElementById("hud-tether");
    if (tetherEl) {
      const stateLabel = tetherTaut ? "TAUT!" : (chars.boy.anchored ? "ANCHORED ⚡" : (tetherCharged ? "CHARGED ⚡" : "TIED"));
      tetherEl.textContent = `Red String ${tetherDist.toFixed(1)}m · ${stateLabel}`;
      tetherEl.className = "glass-pill rounded-full px-3 py-1 text-[11px] font-mono font-bold whitespace-nowrap " +
        (tetherTaut ? "text-rose-400 danger-pulse" : (tetherCharged ? "text-amber-300" : "text-rose-300"));
    }

    // Active Role Ability Pill
    const abEl = document.getElementById("hud-ability");
    if (abEl) {
      if (!coop2P && activeChar === "boy") {
        abEl.textContent = chars.boy.anchored ? "F: ⚓ ANCHORED (Active)" : "F: ⚓ Anchor Ready";
        abEl.className = "glass-pill rounded-full px-3 py-1 text-[11px] font-bold whitespace-nowrap " +
          (chars.boy.anchored ? "text-sky-300" : "text-slate-200");
      } else {
        const cd = chars.girl.dashCd;
        const sup = chars.boy.anchored;
        abEl.textContent = cd > 0
          ? `F: ⚡ Dash ${cd.toFixed(1)}s`
          : (sup ? "F: ⚡ SUPER SLINGSHOT!" : "F: ⚡ Dash Ready");
        abEl.className = "glass-pill rounded-full px-3 py-1 text-[11px] font-bold whitespace-nowrap " +
          (cd > 0 ? "text-slate-400" : (sup ? "text-amber-300" : "text-pink-300"));
      }
    }

    // Clutch Rescue / Snap Pill
    const resEl = document.getElementById("hud-rescue");
    if (resEl) {
      const partnerDanger = gameStarted && !courseWon && !courseLost &&
        ((isFallingDanger(chars.girl, chars.boy) && chars.boy.grounded) ||
         (isFallingDanger(chars.boy, chars.girl) && chars.girl.grounded));
      if (rescueCooldown > 0) {
        resEl.textContent = `G: 🔗 ${rescueCooldown.toFixed(1)}s`;
        resEl.className = "glass-pill rounded-full px-3 py-1 text-[11px] font-bold whitespace-nowrap text-slate-400";
      } else if (partnerDanger) {
        resEl.textContent = "G: 🔗 PRESS TO RESCUE!";
        resEl.className = "glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold whitespace-nowrap text-emerald-300 danger-pulse";
      } else {
        resEl.textContent = chars.boy.anchored ? "G: 🔗 Snap / Rescue" : "G: 🔗 Rescue Ready";
        resEl.className = "glass-pill rounded-full px-3 py-1 text-[11px] font-bold whitespace-nowrap text-emerald-300";
      }
    }

    // Live Sector & Dual-Biome Convergence Pill
    const secEl = document.getElementById("hud-sector");
    if (secEl) {
      const sec = getCurrentSectorInfo();
      const gT = BIOME_THEMES[currentBiome.girlBiome];
      const bT = BIOME_THEMES[currentBiome.boyBiome];
      const eT = BIOME_THEMES[currentBiome.endBiome];
      if (sec.converged) {
        secEl.textContent = `S${sec.sec}/${sec.total} · ✨ Converged: ${eT.icon} ${eT.name} (${sec.pct}%)`;
        secEl.className = "glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold text-amber-300 whitespace-nowrap";
      } else {
        secEl.textContent = `S${sec.sec}/${sec.total} · ${gT.icon}${gT.name} ⇄ ${bT.icon}${bT.name} → ${eT.icon}${eT.name} (${sec.pct}%)`;
        secEl.className = "glass-pill rounded-full px-3 py-1 text-[11px] font-bold text-slate-100 whitespace-nowrap";
      }
    }

    // Biome Event Pill (Desert Solar Wind / Ocean Tidal Updraft)
    const evEl = document.getElementById("hud-event");
    if (evEl) {
      if (gameStarted && !courseWon && !courseLost && currentBiome.hasDesert && windState.phase !== "calm") {
        evEl.classList.remove("hidden");
        const arrow = windState.dir > 0 ? "→" : "←";
        evEl.textContent = windState.phase === "warn"
          ? `🌪 DESERT WIND ${arrow} (Anchor F!)`
          : (chars.boy.anchored ? `🛡 ANCHOR SHIELDED ${arrow}` : `🌪 DESERT WIND ${arrow}`);
        evEl.className = "glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold whitespace-nowrap " +
          (chars.boy.anchored ? "text-sky-300" : "text-amber-300 danger-pulse");
      } else if (gameStarted && !courseWon && !courseLost && currentBiome.hasOcean && updraftState.active) {
        evEl.classList.remove("hidden");
        evEl.textContent = "🌊 OCEAN UPDRAFT (Low Gravity!)";
        evEl.className = "glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold whitespace-nowrap text-sky-300";
      } else {
        evEl.classList.add("hidden");
      }
    }
  }

  // =========================================================================
  // 8. INPUT HANDLING (SOLO-SWAP + 2P LOCAL CO-OP + MOUSE ORBIT + TOUCH)
  // =========================================================================
  const keys = {};
  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const k = e.code;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(k)) e.preventDefault();
    if (!keys[k]) {
      if (!gameStarted) {
        if (k === "Enter" || k === "Space") {
          const onlineOpen = !document.getElementById("online-overlay").classList.contains("hidden");
          if (!onlineOpen) startGameRun(currentLevelIdx);
        }
        keys[k] = true;
        return;
      }
      if (k === "KeyR") {
        loadLevel(currentLevelIdx, false);
        showToast(`Restarted ${currentBiome.name}`);
      } else if (courseWon || courseLost) {
        if (k === "Enter" || k === "Space") {
          if (courseLost) loadLevel(currentLevelIdx, false);
          else loadLevel((currentLevelIdx + 1) % LEVELS.length, false);
        }
      } else if (k === "Space") {
        const ch = coop2P ? chars.girl : chars[activeChar];
        if (ch.anchored) { ch.anchored = false; SFX.anchorOff(); }
        ch.jumpBuffer = 0.14;
      } else if (k === "Enter" || k === "Numpad0") {
        const ch = coop2P ? chars.boy : chars[activeChar];
        if (ch.anchored) { ch.anchored = false; SFX.anchorOff(); }
        ch.jumpBuffer = 0.14;
      } else if (k === "Tab" || k === "KeyC") {
        switchActiveChar();
      } else if (k === "KeyF") {
        triggerRoleAction(coop2P ? chars.girl : chars[activeChar]);
      } else if (k === "Slash" || k === "Period") {
        if (coop2P) triggerRoleAction(chars.boy);
      } else if (k === "KeyG") {
        triggerTetherPull(coop2P ? chars.girl : chars[activeChar]);
      } else if (k === "Quote" || k === "Semicolon") {
        if (coop2P) triggerTetherPull(chars.boy);
      } else if (k === "KeyL") {
        toggleShading();
      } else if (k === "KeyO") {
        toggleOutline();
      } else if (k === "KeyM") {
        toggleSound();
      }
    }
    keys[k] = true;
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });

  let dragging = false, lastX = 0, lastY = 0;
  canvas.addEventListener("pointerdown", (e) => {
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    camYaw -= (e.clientX - lastX) * 0.0065;
    camPitch = Math.max(0.08, Math.min(1.10, camPitch + (e.clientY - lastY) * 0.0055));
    lastX = e.clientX; lastY = e.clientY;
  });
  canvas.addEventListener("pointerup", () => { dragging = false; });
  canvas.addEventListener("pointercancel", () => { dragging = false; });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    camDist = Math.max(5.0, Math.min(20.0, camDist * (1 + e.deltaY * 0.001)));
  }, { passive: false });

  // Touch virtual joystick
  let joyX = 0, joyY = 0, touchDash = false;
  const joyBase = document.getElementById("joy-base");
  const joyKnob = document.getElementById("joy-knob");
  let joyPid = null;
  joyBase.addEventListener("pointerdown", (e) => { joyPid = e.pointerId; joyBase.setPointerCapture(e.pointerId); updateJoy(e); });
  joyBase.addEventListener("pointermove", (e) => { if (e.pointerId === joyPid) updateJoy(e); });
  joyBase.addEventListener("pointerup", () => { joyPid = null; joyX = 0; joyY = 0; joyKnob.style.transform = ""; });
  joyBase.addEventListener("pointercancel", () => { joyPid = null; joyX = 0; joyY = 0; joyKnob.style.transform = ""; });
  function updateJoy(e) {
    const r = joyBase.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width/2)) / (r.width * 0.38);
    let dy = (e.clientY - (r.top + r.height/2)) / (r.height * 0.38);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    joyX = dx; joyY = dy;
    joyKnob.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
  }
  document.getElementById("touch-jump").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (gameStarted && !courseWon && !courseLost) {
      const ch = chars[activeChar];
      if (ch.anchored) { ch.anchored = false; SFX.anchorOff(); }
      ch.jumpBuffer = 0.14;
    }
  });
  document.getElementById("touch-dash").addEventListener("pointerdown", (e) => { e.preventDefault(); touchDash = true; });
  document.getElementById("touch-dash").addEventListener("pointerup", () => { touchDash = false; });
  document.getElementById("touch-swap").addEventListener("pointerdown", (e) => { e.preventDefault(); if (gameStarted && !courseWon && !courseLost) switchActiveChar(); });
  document.getElementById("touch-action").addEventListener("pointerdown", (e) => { e.preventDefault(); triggerRoleAction(chars[activeChar]); });
  document.getElementById("touch-rescue").addEventListener("pointerdown", (e) => { e.preventDefault(); triggerTetherPull(chars[activeChar]); });

  function toggleShading() {
    shadingMode = shadingMode === "unlit" ? "lit" : "unlit";
    const b = document.getElementById("btn-shading");
    b.textContent = shadingMode === "unlit" ? "Unlit" : "Lit";
    b.classList.toggle("active-sky", shadingMode === "unlit");
  }
  function toggleOutline() {
    showOutline = !showOutline;
    document.getElementById("btn-outline").classList.toggle("active-sky", showOutline);
  }
  function toggleSound() {
    soundEnabled = !soundEnabled;
    document.getElementById("btn-sound").classList.toggle("active-sky", soundEnabled);
  }

  document.getElementById("btn-char-girl").addEventListener("click", () => switchActiveChar("girl"));
  document.getElementById("btn-char-boy").addEventListener("click", () => switchActiveChar("boy"));
  document.getElementById("btn-coop").addEventListener("click", () => { coop2P = !coop2P; syncCharButtons(); showToast(coop2P ? "2P Co-op: WASD=Girl, Arrows+Enter=Boy" : "Solo Swap: WASD + Tab to switch"); });
  document.getElementById("btn-shading").addEventListener("click", toggleShading);
  document.getElementById("btn-outline").addEventListener("click", toggleOutline);
  document.getElementById("btn-sound").addEventListener("click", toggleSound);
  document.getElementById("btn-reset").addEventListener("click", () => { loadLevel(currentLevelIdx, false); showToast(`Restarted ${currentBiome.name}`); });
  document.getElementById("btn-title").addEventListener("click", showTitleScreen);
  document.getElementById("btn-win-title").addEventListener("click", showTitleScreen);
  document.getElementById("btn-lose-title").addEventListener("click", showTitleScreen);
  document.getElementById("btn-lose-retry").addEventListener("click", () => loadLevel(currentLevelIdx, false));
  const cpBtnEl = document.getElementById("btn-lose-checkpoint");
  if (cpBtnEl) cpBtnEl.addEventListener("click", retryFromCheckpoint);
  document.getElementById("btn-replay").addEventListener("click", () => loadLevel(currentLevelIdx, false));
  document.getElementById("btn-next-course").addEventListener("click", () => loadLevel((currentLevelIdx + 1) % LEVELS.length, false));
  document.querySelectorAll("[data-level]").forEach((b) => b.addEventListener("click", () => loadLevel(Number(b.dataset.level), false)));

  // Title Screen controls
  document.getElementById("title-mode-solo").addEventListener("click", () => { coop2P = false; syncCharButtons(); });
  document.getElementById("title-mode-2p").addEventListener("click", () => { coop2P = true; syncCharButtons(); });
  document.getElementById("title-mode-online").addEventListener("click", () => {
    document.getElementById("online-overlay").classList.remove("hidden");
  });
  document.querySelectorAll("[data-title-level]").forEach((b) => {
    b.addEventListener("click", () => {
      const idx = Number(b.dataset.titleLevel);
      loadLevel(idx, true);
    });
  });
  document.getElementById("btn-start-game").addEventListener("click", () => startGameRun(currentLevelIdx));

  // =========================================================================
  // 9. CO-OP PHYSICS, MECHANISMS & ANTI-CLIPPING SOLVER
  // =========================================================================
  let simTime = 0;
  const PLAYER_R = 0.54;
  const PLAYER_H = 1.98;

  function pointSegDist3D(px, py, pz, ax, ay, az, bx, by, bz) {
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const apx = px - ax, apy = py - ay, apz = pz - az;
    const len2 = abx*abx + aby*aby + abz*abz;
    const t = len2 > 1e-6 ? Math.max(0, Math.min(1, (apx*abx + apy*aby + apz*abz) / len2)) : 0;
    const cx = ax + abx * t, cy = ay + aby * t, cz = az + abz * t;
    return Math.hypot(px - cx, py - cy, pz - cz);
  }

  function stepCharacter(ch, inX, inZ, dashing, dt) {
    if (ch.invulnTimer > 0) ch.invulnTimer = Math.max(0, ch.invulnTimer - dt);
    if (ch.dashCd > 0) ch.dashCd = Math.max(0, ch.dashCd - dt);
    if (ch.dashTimer > 0) ch.dashTimer = Math.max(0, ch.dashTimer - dt);
    if (ch.fanLockTimer > 0) ch.fanLockTimer = Math.max(0, ch.fanLockTimer - dt);
    if (ch.portalCd > 0) ch.portalCd = Math.max(0, ch.portalCd - dt);

    const inLen = Math.hypot(inX, inZ);
    if (inLen > 1) { inX /= inLen; inZ /= inLen; }
    const sinC = Math.sin(camYaw), cosC = Math.cos(camYaw);
    const moveX = inX * cosC + inZ * sinC;
    const moveZ = -inX * sinC + inZ * cosC;

    ch.dashing = dashing || ch.dashTimer > 0;
    const isGirl = ch.key === "girl";

    const charBiome = getCharBiome(ch);
    const platFriction = (BIOME_THEMES[charBiome] && BIOME_THEMES[charBiome].friction) || 38.0;

    if (ch.anchored) {
      // Heavy Anchor Stance: locked solidly in place against ice, wind, and knockback
      ch.vx = 0;
      ch.vz = 0;
    } else if (ch.dashTimer > 0) {
      // Preserve Slingshot Air-Dash burst momentum with subtle steering
      ch.vx += moveX * 6.0 * dt;
      ch.vz += moveZ * 6.0 * dt;
      if (Math.random() < 0.75) {
        spawnParticles(ch.x, ch.y + 0.65, ch.z, 1, chars.boy.anchored ? LINK_COLORS.gold : LINK_COLORS.pink, 1.4, 0.8);
      }
    } else if (ch.fanLockTimer > 0) {
      // Preserve Wind Fan vault arc with light mid-air steering
      ch.vx += moveX * 9.5 * dt;
      ch.vz += moveZ * 9.5 * dt;
      if (Math.random() < 0.55) {
        spawnParticles(ch.x, ch.y + 0.4, ch.z, 1, [0.70, 0.96, 1.0], 1.3, 1.2);
      }
    } else {
      const maxSpeed = isGirl ? (dashing ? 9.6 : 6.8) : (dashing ? 8.9 : 6.3);
      const airAccel = isGirl ? 22.0 : 17.5;
      const accel = ch.grounded ? platFriction : airAccel;
      const blend = Math.min(1, accel * dt);
      ch.vx += (moveX * maxSpeed - ch.vx) * blend;
      ch.vz += (moveZ * maxSpeed - ch.vz) * blend;
    }

    // Desert Regional Event: Solar Wind Gusts push unanchored characters on Desert terrain (Anchor shields BOTH!)
    if (gameStarted && !courseWon && !courseLost && currentBiome.hasDesert && charBiome === "desert" && windState.phase === "gust" && !ch.anchored) {
      const windForce = chars.boy.anchored ? 1.3 : 9.0;
      ch.vx += windState.dir * windForce * dt;
    }

    const hSpeed = Math.hypot(ch.vx, ch.vz);
    if (hSpeed > 0.35 && !ch.anchored) {
      const targetYaw = Math.atan2(ch.vx, ch.vz);
      let diff = targetYaw - ch.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ch.yaw += diff * Math.min(1, 14 * dt);
      if (ch.grounded && dashing && Math.random() < 0.3) {
        spawnParticles(ch.x, ch.y + 0.15, ch.z, 1, [0.95, 0.96, 1.0], 1.1, 0.8);
      }
    }

    if (ch.grounded && ch.onPlatform) {
      ch.x += ch.onPlatform.dx;
      ch.y += ch.onPlatform.dy;
      ch.z += ch.onPlatform.dz;
    }

    if (ch.grounded) { ch.coyoteTimer = 0.09; ch.jumpsLeft = 2; }
    else ch.coyoteTimer = Math.max(0, ch.coyoteTimer - dt);
    if (ch.jumpBuffer > 0) ch.jumpBuffer = Math.max(0, ch.jumpBuffer - dt);

    if (gameStarted && !courseWon && !courseLost && ch.jumpBuffer > 0) {
      if (ch.coyoteTimer > 0) {
        ch.vy = 10.8; ch.grounded = false; ch.coyoteTimer = 0; ch.jumpsLeft = 1; ch.jumpBuffer = 0;
        ch.squashY = 1.22; ch.squashXZ = 0.86;
        SFX.jump();
        spawnParticles(ch.x, ch.y + 0.08, ch.z, 6, [0.96, 0.96, 0.98], 2.0, 1.3);
      } else if (ch.jumpsLeft > 0) {
        ch.vy = 8.4; ch.jumpsLeft = 0; ch.jumpBuffer = 0; ch.flipAngle = Math.PI * 2;
        ch.squashY = 1.20; ch.squashXZ = 0.86;
        SFX.doubleJump();
        spawnParticles(ch.x, ch.y + 0.3, ch.z, 10, [1.0, 0.88, 0.40], 3.0, 1.8);
      }
    }

    const prevY = ch.y;
    // Ocean Regional Event: Tidal Updrafts reduce gravity on Ocean terrain for soaring jumps & slingshots!
    const grav = (gameStarted && currentBiome.hasOcean && charBiome === "ocean" && updraftState.active) ? 23.0 : 31.0;
    ch.vy = Math.max(-30.0, ch.vy - grav * dt);
    ch.x += ch.vx * dt;
    ch.y += ch.vy * dt;
    ch.z += ch.vz * dt;

    // 3-Axis Anti-Clipping Collision Solver
    const wasGrounded = ch.grounded;
    ch.grounded = false;
    ch.onPlatform = null;
    let bestShadowY = -999;

    function resolveBox(cx, topY, botY, cz, halfW, halfD, isPlat, platRef) {
      const nearX = Math.max(cx - halfW, Math.min(ch.x, cx + halfW));
      const nearZ = Math.max(cz - halfD, Math.min(ch.z, cz + halfD));
      const dx = ch.x - nearX, dz = ch.z - nearZ;
      const d2 = dx * dx + dz * dz;
      if (isPlat && Math.abs(ch.x - cx) <= halfW + 0.28 && Math.abs(ch.z - cz) <= halfD + 0.28) {
        if (topY <= ch.y + 0.15 && topY > bestShadowY) bestShadowY = topY;
      }
      if (d2 >= PLAYER_R * PLAYER_R) return false;

      if (ch.vy <= 0 && prevY >= topY - 0.24 && ch.y <= topY + 0.05) {
        if (Math.abs(ch.x - cx) <= halfW + 0.22 && Math.abs(ch.z - cz) <= halfD + 0.22) {
          ch.y = topY;
          if (!wasGrounded && ch.vy < -4.5) {
            ch.squashY = 0.80; ch.squashXZ = 1.14;
            spawnParticles(ch.x, ch.y + 0.05, ch.z, 5, [0.92, 0.94, 0.90], 1.8, 1.1);
          }
          ch.vy = 0; ch.grounded = true;
          if (isPlat) { ch.onPlatform = platRef; bestShadowY = topY; }
          return "top";
        }
      }
      if (ch.vy > 0 && prevY + PLAYER_H <= botY + 0.28 && ch.y + PLAYER_H >= botY) {
        ch.y = botY - PLAYER_H; ch.vy = 0; return "bot";
      }
      if (ch.y < topY - 0.06 && ch.y + PLAYER_H > botY + 0.04) {
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2), push = PLAYER_R - d, nx = dx / d, nz = dz / d;
          ch.x += nx * push; ch.z += nz * push;
          const vn = ch.vx * nx + ch.vz * nz;
          if (vn < 0) { ch.vx -= vn * nx; ch.vz -= vn * nz; }
        } else {
          const penX = halfW + PLAYER_R - Math.abs(ch.x - cx);
          const penZ = halfD + PLAYER_R - Math.abs(ch.z - cz);
          if (penX < penZ) { const s = ch.x >= cx ? 1 : -1; ch.x += s * penX; if (ch.vx * s < 0) ch.vx = 0; }
          else { const s = ch.z >= cz ? 1 : -1; ch.z += s * penZ; if (ch.vz * s < 0) ch.vz = 0; }
        }
        return "side";
      }
      return false;
    }

    function resolveCyl(cx, cz, baseY, topY, objR) {
      if (ch.y >= topY - 0.04 || ch.y + PLAYER_H <= baseY + 0.04) return false;
      const dx = ch.x - cx, dz = ch.z - cz, minD = PLAYER_R + objR, d2 = dx*dx + dz*dz;
      if (d2 < minD * minD) {
        const d = Math.sqrt(d2) || 0.0001, nx = dx / d, nz = dz / d, push = minD - d;
        ch.x += nx * push; ch.z += nz * push;
        const vn = ch.vx * nx + ch.vz * nz;
        if (vn < 0) { ch.vx -= vn * nx; ch.vz -= vn * nz; }
        return true;
      }
      return false;
    }

    for (let iter = 0; iter < 2; iter++) {
      for (const p of platforms) {
        if (p.fallen || Math.abs(p.z - ch.z) > 22) continue;
        if (p.prefab === "drawbridge" && p.ext < 0.25) continue;
        const curSz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
        resolveBox(p.x, p.y, p.y - p.sy, p.z, p.sx * 0.5, curSz * 0.5, true, p);
      }
      // Solid Energy Gates when closed (tall anti-cheese energy barrier)
      for (const g of gates) {
        if (g.openT < 0.85 && Math.abs(g.z - ch.z) < 8) {
          const topY = g.y + 4.2 * (1 - g.openT);
          resolveBox(g.x, topY, g.y, g.z, g.sx * 0.5, 0.28, false, null);
        }
      }
      // Cracked Crystal / Boulder Barriers (shattered by Girl Dash F or Boy Anchor Slam F!)
      for (const br of barriers) {
        if (br.broken || Math.abs(br.z - ch.z) > 8) continue;
        const dxB = Math.max(0, Math.abs(ch.x - br.x) - br.sx * 0.5);
        const dzB = Math.max(0, Math.abs(ch.z - br.z) - br.sz * 0.5);
        const nearB = (dxB * dxB + dzB * dzB) < (PLAYER_R + 0.25) * (PLAYER_R + 0.25) && ch.y < br.y + 2.4 && ch.y + PLAYER_H > br.y;
        if (nearB && ch.key === "girl" && ch.dashTimer > 0 && (br.role === "girl" || br.role === "any")) {
          br.broken = true;
          camShake = Math.max(camShake, 0.24);
          SFX.shatter();
          spawnParticles(br.x, br.y + 1.1, br.z, 28, LINK_COLORS[br.color] || LINK_COLORS.pink, 5.2, 4.4);
          showToast("💎 Girl's Slingshot Dash shattered the Crystal Barrier!");
          continue;
        }
        const hitB = resolveBox(br.x, br.y + 2.4, br.y, br.z, br.sx * 0.5, br.sz * 0.5, false, null);
        if (hitB === "side" && gameStarted && barrierHintCd <= 0) {
          barrierHintCd = 2.6;
          showToast(br.role === "girl"
            ? "💎 Cracked Crystal! Girl Slingshot-Dash (F) into it to shatter!"
            : "🪨 Cracked Boulder! Stand near & Boy Anchor-Slam (F) to smash!");
        }
      }
      // Pushable Heavy Rune Crates (climbable step-stool + smoothly pushed onto Pressure Plates!)
      for (const cr of crates) {
        if (Math.abs(cr.z - ch.z) > 8) continue;
        const hitC = resolveBox(cr.x, cr.y + cr.h, cr.y, cr.z, cr.half, cr.half, true, cr.onPlatform || null);
        if (hitC === "side" && !ch.anchored) {
          const dcx = cr.x - ch.x, dcz = cr.z - ch.z;
          const pushSpeed = ch.key === "boy" ? 5.4 : 3.8;
          if (Math.abs(dcx) > Math.abs(dcz)) {
            const dir = Math.sign(dcx) || 1;
            if (Math.sign(moveX) === dir || Math.abs(ch.vx) > 0.2) {
              cr.vx = dir * pushSpeed;
              cr.x += dir * 0.04;
            }
          } else {
            const dir = Math.sign(dcz) || 1;
            if (Math.sign(moveZ) === dir || Math.abs(ch.vz) > 0.2) {
              cr.vz = dir * pushSpeed;
              cr.z += dir * 0.04;
            }
          }
        }
      }
      // Solid Biome Props (trees, cacti, obelisks, ice crystals, coral)
      for (const pr of props) {
        if (Math.abs(pr.z - ch.z) > 8) continue;
        resolveCyl(pr.x, pr.z, pr.y, pr.y + 2.2 * pr.s, 0.44 * pr.s);
      }
      // Goal Arch Pillars + Overhead Beam
      resolveCyl(goalPos[0] - 2.6, goalPos[2], goalPos[1], goalPos[1] + 3.8, 0.30);
      resolveCyl(goalPos[0] + 2.6, goalPos[2], goalPos[1], goalPos[1] + 3.8, 0.30);
      resolveBox(goalPos[0], goalPos[1] + 4.0, goalPos[1] + 3.35, goalPos[2], 2.9, 0.26, false, null);

      // Sweeping Obstacle Bumpers (damaging hazard — stunned by Charged Tether or Anchored Boy!)
      for (const bp of bumpers) {
        const hit = resolveCyl(bp.x, bp.z, bp.y, bp.y + 1.2, 0.74);
        if (hit) {
          if (bp.stunTimer > 0) {
            continue;
          }
          if (ch.anchored) {
            bp.stunTimer = 3.8;
            SFX.stun();
            camShake = Math.max(camShake, 0.16);
            spawnParticles(bp.x, bp.y + 0.8, bp.z, 18, LINK_COLORS.blue, 4.2, 3.0);
            showToast("⚓ Anchor Shield deflected & stunned the bumper!");
            continue;
          }
          const dx = ch.x - bp.x, dz = ch.z - bp.z, d = Math.hypot(dx, dz) || 1;
          ch.vx = (dx / d) * 11.2;
          ch.vz = (dz / d) * 11.2;
          ch.vy = Math.max(ch.vy, 5.4);
          if (gameStarted && !courseWon && !courseLost && ch.invulnTimer <= 0) {
            damageTeam(ch, "Slammed by a bumper!", false);
          } else {
            SFX.bump();
          }
        }
      }

      // Bounce Pads
      for (const b of bounces) {
        const d = Math.hypot(ch.x - b.x, ch.z - b.z);
        if (d < 0.88 + PLAYER_R * 0.65 && ch.y >= b.y + 0.36 && ch.y <= b.y + 1.15 && ch.vy <= 2.0) {
          ch.y = Math.max(ch.y, b.y + 0.74);
          ch.vy = 19.6; ch.grounded = false; ch.jumpsLeft = 1; ch.flipAngle = Math.PI * 2;
          ch.squashY = 1.30; ch.squashXZ = 0.80; b.anim = 1.0;
          SFX.bounce();
          spawnParticles(b.x, b.y + 0.78, b.z, 14, currentBiome.bounceTint, 3.8, 4.2);
        } else {
          resolveCyl(b.x, b.z, b.y, b.y + 0.52, 0.74);
        }
      }

      // Directional Wind Fans / Geyser Vents
      for (const fan of fans) {
        if (!fan.active) continue;
        const d = Math.hypot(ch.x - fan.x, ch.z - fan.z);
        if (d < 1.18 && ch.y >= fan.y - 0.15 && ch.y <= fan.y + 1.65 && ch.fanLockTimer <= 0.08) {
          ch.y = Math.max(ch.y, fan.y + 0.45);
          ch.vx = fan.vx;
          ch.vy = fan.vy;
          ch.vz = fan.vz;
          ch.grounded = false;
          ch.anchored = false;
          ch.jumpsLeft = 1;
          ch.fanLockTimer = 0.72;
          ch.flipAngle = Math.PI * 2;
          ch.squashY = 1.32; ch.squashXZ = 0.78;
          SFX.fan();
          spawnParticles(fan.x, fan.y + 0.5, fan.z, 18, [0.72, 0.96, 1.0], 4.2, 5.4);
        }
      }

      // Paired Co-op Warp Portals
      if (gameStarted && !courseWon && !courseLost && ch.portalCd <= 0) {
        for (const pt of portals) {
          if (!pt.active) continue;
          const dA = Math.hypot(ch.x - pt.a[0], ch.z - pt.a[2]);
          const dB = Math.hypot(ch.x - pt.b[0], ch.z - pt.b[2]);
          let dest = null, src = null;
          if (dA < 1.18 && Math.abs(ch.y - pt.a[1]) < 1.8) { src = pt.a; dest = pt.b; }
          else if (!pt.oneWay && dB < 1.18 && Math.abs(ch.y - pt.b[1]) < 1.8) { src = pt.b; dest = pt.a; }
          if (dest) {
            ch.x = dest[0]; ch.y = dest[1] + 0.35; ch.z = dest[2];
            ch.vx = 0; ch.vz = 0; ch.vy = 2.6;
            ch.grounded = false; ch.anchored = false; ch.jumpsLeft = 2;
            ch.portalCd = 1.45;
            ch.squashY = 1.26; ch.squashXZ = 0.80;
            SFX.portal();
            const pCol = LINK_COLORS[pt.color] || LINK_COLORS.gold;
            spawnParticles(src[0], src[1] + 1.1, src[2], 18, pCol, 4.0, 3.2);
            spawnParticles(dest[0], dest[1] + 1.1, dest[2], 24, pCol, 4.6, 3.8);
            if (pt.msg) showToast(`🌀 ${pt.msg}`);
            break;
          }
        }
      }

      // Invisible Center Divider Wall (x = 0) — opens inside Shared Mid-Stage Hub Zones AND the Summit Plaza!
      let inSharedZone = ch.z <= goalPos[2] + 5.2;
      if (!inSharedZone && currentBiome.sharedZones) {
        for (const [zMin, zMax] of currentBiome.sharedZones) {
          if (ch.z >= zMin && ch.z <= zMax) { inSharedZone = true; break; }
        }
      }
      if (!inSharedZone) {
        if (ch.key === "girl" && ch.x > -PLAYER_R) {
          ch.x = -PLAYER_R;
          if (ch.vx > 0) {
            if (ch.vx > 2.2) spawnParticles(-0.08, ch.y + 1.0, ch.z, 3, LINK_COLORS.pink, 1.4, 1.2);
            ch.vx = 0;
          }
        } else if (ch.key === "boy" && ch.x < PLAYER_R) {
          ch.x = PLAYER_R;
          if (ch.vx < 0) {
            if (ch.vx < -2.2) spawnParticles(0.08, ch.y + 1.0, ch.z, 3, LINK_COLORS.blue, 1.4, 1.2);
            ch.vx = 0;
          }
        }
      }
    }
    ch.shadowY = bestShadowY;

    // Auto-save Hub Checkpoints + Heart Refill at ALL 3 Convergence Sanctuary Hubs!
    if (gameStarted && ch.grounded && currentBiome.sharedZones) {
      for (let hi = 0; hi < currentBiome.sharedZones.length; hi++) {
        const [zMin, zMax] = currentBiome.sharedZones[hi];
        if (ch.z >= zMin + 1.0 && ch.z <= zMax - 1.0) {
          const hk = `${ch.key}_${hi}`;
          if (!visitedHubs.has(hk)) {
            visitedHubs.add(hk);
            ch.spawn = [ch.key === "girl" ? -2.2 : 2.2, ch.y + 0.1, (zMin + zMax) * 0.5 + 1.6];
            const teamHubKey = `team_${hi}`;
            if (!visitedHubs.has(teamHubKey)) {
              visitedHubs.add(teamHubKey);
              if (hearts < MAX_HEARTS) hearts = Math.min(MAX_HEARTS, hearts + 1);
            }
            SFX.hubCheck();
            spawnParticles(ch.x, ch.y + 1.0, ch.z, 22, LINK_COLORS.gold, 4.0, 3.2);
            const hubTitle = hi === 2
              ? `✨ BIOMES CONVERGED! Welcome to the ${BIOME_THEMES[currentBiome.endBiome].name} Realm! (+♥ & Checkpoint)`
              : `✨ Convergence Hub ${hi + 1} Reached — Checkpoint Saved & +1 ♥!`;
            showToast(hubTitle);
          }
          break;
        }
      }
    }

    // Record last safe solid ledge for Clutch Tether Rescue (G)
    if (ch.grounded && ch.onPlatform && !ch.onPlatform.crumble && !ch.onPlatform.fallen) {
      ch.lastSafePos = [ch.x, ch.y, ch.z];
    }
    // If Anchored Boy's platform collapses underneath him, release Anchor cleanly
    if (ch.anchored && !ch.grounded) {
      ch.anchored = false;
    }

    // Collectible Stars (Z-culled for 60 FPS across 100+ stars)
    if (gameStarted && !courseWon && !courseLost) {
      for (const s of stars) {
        if (s.collected || Math.abs(ch.z - s.z) > 3.5) continue;
        const dx = ch.x - s.x, dy = (ch.y + 0.95) - s.y, dz = ch.z - s.z;
        if (dx*dx + dy*dy + dz*dz < 1.25 * 1.25) {
          s.collected = true; starsCollected++;
          SFX.star(starsCollected);
          spawnParticles(s.x, s.y, s.z, 14, [1.0, 0.88, 0.25], 3.5, 3.2);
          if (starsCollected >= starQuota && !quotaAnnounced) {
            quotaAnnounced = true;
            SFX.quotaReady();
            showToast(`★ Quota Reached (${starQuota}/${totalStars})! Summit Goal Pads Unlocked!`);
          }
        }
      }
    }

    // Relative Fall-Out Check (scales with 66m vertical ascent so high-tier falls respawn crisply!)
    const fallLimit = Math.min(ch.spawn[1], ch.lastSafePos ? ch.lastSafePos[1] : ch.spawn[1]) - 14.0;
    if (ch.y < fallLimit) {
      if (gameStarted && !courseWon && !courseLost) {
        damageTeam(ch, `${ch.key === "girl" ? "Girl" : "Boy"} fell into the sky!`, true);
        if (!courseLost) respawnChar(ch, false);
      } else {
        respawnChar(ch, false);
      }
    }

    ch.squashY += (1.0 - ch.squashY) * Math.min(1, 12 * dt);
    ch.squashXZ += (1.0 - ch.squashXZ) * Math.min(1, 12 * dt);
    if (ch.flipAngle > 0) ch.flipAngle = Math.max(0, ch.flipAngle - dt * 13.5);
    if (ch.emoteTimer > 0) ch.emoteTimer = Math.max(0, ch.emoteTimer - dt);
  }

  function updatePhysics(dt) {
    simTime += dt;
    if (camShake > 0) camShake = Math.max(0, camShake - dt * 1.9);
    if (earlySummitToastCd > 0) earlySummitToastCd = Math.max(0, earlySummitToastCd - dt);
    if (tautToastCd > 0) tautToastCd = Math.max(0, tautToastCd - dt);
    if (barrierHintCd > 0) barrierHintCd = Math.max(0, barrierHintCd - dt);
    if (rescueCooldown > 0) rescueCooldown = Math.max(0, rescueCooldown - dt);

    // Countdown timer & final 10-second urgency tick
    if (gameStarted && !courseWon && !courseLost) {
      timeLeft = Math.max(0, timeLeft - dt);
      if (timeLeft <= 10.0 && timeLeft > 0) {
        const secInt = Math.ceil(timeLeft);
        if (secInt !== lastTickSec) {
          lastTickSec = secInt;
          SFX.tick();
        }
      }
      if (timeLeft <= 0) {
        triggerLose("Time's Up!", "The sky clock ran out before both characters reached the Summit!");
      }

      // Desert Regional Event: Periodic Solar Wind Gusts (telegraphed 1.5s ahead!)
      if (currentBiome.hasDesert) {
        windState.timer -= dt;
        if (windState.timer <= 0) {
          if (windState.phase === "calm") {
            windState.phase = "warn";
            windState.timer = 1.5;
            windState.dir = -windState.dir;
            SFX.windWarn();
            if (getCharBiome(chars.girl) === "desert" || getCharBiome(chars.boy) === "desert") {
              showToast(chars.boy.anchored ? "🌪 Desert Wind incoming — Boy Anchor Shield ready!" : "🌪 Desert Wind incoming! Plant Boy's Anchor (F)!");
            }
          } else if (windState.phase === "warn") {
            windState.phase = "gust";
            windState.timer = 2.8;
          } else {
            windState.phase = "calm";
            windState.timer = 6.2;
          }
        }
        if (windState.phase === "gust" && Math.random() < 0.75) {
          const baseZ = (chars.girl.z + chars.boy.z) * 0.5 + (Math.random() - 0.5) * 18;
          const baseY = Math.max(chars.girl.y, chars.boy.y) + Math.random() * 4.5;
          particles.push({
            x: -windState.dir * 13.0, y: baseY, z: baseZ,
            vx: windState.dir * 24.0, vy: 0.4, vz: (Math.random() - 0.5) * 2.0,
            life: 0.65, maxLife: 0.65, scale: 0.55, col: [1.0, 0.80, 0.42],
          });
        }
      }

      // Ocean Regional Event: Periodic Tidal Updrafts (low gravity + soaring Slingshots!)
      if (currentBiome.hasOcean) {
        updraftState.timer -= dt;
        if (updraftState.timer <= 0) {
          updraftState.active = !updraftState.active;
          updraftState.timer = updraftState.active ? 3.8 : 5.6;
          if (updraftState.active && (getCharBiome(chars.girl) === "ocean" || getCharBiome(chars.boy) === "ocean")) {
            SFX.windWarn();
            showToast("🌊 Ocean Tidal Updraft! Low gravity & boosted Slingshots!");
          }
        }
        if (updraftState.active && Math.random() < 0.65) {
          const ch = getCharBiome(chars.girl) === "ocean" ? chars.girl : chars.boy;
          particles.push({
            x: ch.x + (Math.random() - 0.5) * 7.0, y: ch.y - 1.0, z: ch.z + (Math.random() - 0.5) * 7.0,
            vx: (Math.random() - 0.5) * 0.8, vy: 8.5, vz: (Math.random() - 0.5) * 0.8,
            life: 0.75, maxLife: 0.75, scale: 0.48, col: [0.35, 0.94, 0.96],
          });
        }
      }
    }

    // Drift & wrap clouds dynamically around the active camera Z band across the full 1,060m climb!
    for (const c of clouds) {
      if (c.band === "sea") {
        c.x += c.speed * dt;
        if (c.x > 68) c.x = -68;
      } else {
        c.z += c.speed * dt;
      }
      if (c.z > camTargetZ + 40) c.z -= 150;
      if (c.z < camTargetZ - 110) c.z += 150;
    }

    // Simulate Pushable Heavy Rune Crates (per-platform friction, Z-culled collisions, relative cliff respawn)
    for (const cr of crates) {
      if (Math.abs(cr.z - chars.girl.z) > 45 && Math.abs(cr.z - chars.boy.z) > 45 && cr.vx === 0 && cr.vz === 0 && cr.vy === 0) {
        cr.onPlate = false;
        continue;
      }
      if (cr.onPlatform) {
        cr.x += cr.onPlatform.dx;
        cr.y += cr.onPlatform.dy;
        cr.z += cr.onPlatform.dz;
      }
      const crateFric = (cr.onPlatform && cr.onPlatform.biome === "arctic") ? 3.8 : 13.5;
      const damp = Math.exp(-crateFric * dt);
      cr.vx *= damp;
      cr.vz *= damp;
      if (Math.abs(cr.vx) < 0.04) cr.vx = 0;
      if (Math.abs(cr.vz) < 0.04) cr.vz = 0;
      cr.vy = Math.max(-24.0, cr.vy - 28.0 * dt);
      const prevY = cr.y;
      cr.x += cr.vx * dt;
      cr.y += cr.vy * dt;
      cr.z += cr.vz * dt;
      cr.onPlatform = null;
      // Land on active nearby platforms
      for (const p of platforms) {
        if (p.fallen || Math.abs(p.z - cr.z) > 16) continue;
        if (p.prefab === "drawbridge" && p.ext < 0.25) continue;
        const curSz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
        if (Math.abs(cr.x - p.x) <= p.sx * 0.5 + cr.half * 0.65 && Math.abs(cr.z - p.z) <= curSz * 0.5 + cr.half * 0.65) {
          if (cr.vy <= 0 && prevY >= p.y - 0.35 && cr.y <= p.y + 0.06) {
            cr.y = p.y;
            cr.vy = 0;
            cr.onPlatform = p;
          }
        }
      }
      // Block crate against intact Cracked Barriers & closed Energy Gates
      for (const br of barriers) {
        if (br.broken || Math.abs(br.z - cr.z) > 6) continue;
        if (cr.y < br.y + 2.4 && cr.y + cr.h > br.y) {
          const penX = br.sx * 0.5 + cr.half - Math.abs(cr.x - br.x);
          const penZ = br.sz * 0.5 + cr.half - Math.abs(cr.z - br.z);
          if (penX > 0 && penZ > 0) {
            if (penX < penZ) { cr.x += (cr.x >= br.x ? 1 : -1) * penX; cr.vx = 0; }
            else { cr.z += (cr.z >= br.z ? 1 : -1) * penZ; cr.vz = 0; }
          }
        }
      }
      for (const g of gates) {
        if (g.openT < 0.85 && Math.abs(g.z - cr.z) < 6 && cr.y < g.y + 4.0 && cr.y + cr.h > g.y) {
          const penX = g.sx * 0.5 + cr.half - Math.abs(cr.x - g.x);
          const penZ = 0.28 + cr.half - Math.abs(cr.z - g.z);
          if (penX > 0 && penZ > 0) {
            if (penX < penZ) { cr.x += (cr.x >= g.x ? 1 : -1) * penX; cr.vx = 0; }
            else { cr.z += (cr.z >= g.z ? 1 : -1) * penZ; cr.vz = 0; }
          }
        }
      }
      // Solid separation between two Crates
      for (const other of crates) {
        if (other === cr || Math.abs(cr.y - other.y) > cr.h || Math.abs(cr.z - other.z) > 4) continue;
        const penX = cr.half + other.half - Math.abs(cr.x - other.x);
        const penZ = cr.half + other.half - Math.abs(cr.z - other.z);
        if (penX > 0 && penZ > 0) {
          if (penX < penZ) { const s = cr.x >= other.x ? 1 : -1; cr.x += s * penX * 0.5; other.x -= s * penX * 0.5; }
          else { const s = cr.z >= other.z ? 1 : -1; cr.z += s * penZ * 0.5; other.z -= s * penZ * 0.5; }
        }
      }
      // Respawn Crate cleanly if pushed off a cliff (relative height, zero softlocks!)
      if (cr.y < cr.baseY - 14.0) {
        cr.x = cr.baseX; cr.y = cr.baseY + 0.5; cr.z = cr.baseZ;
        cr.vx = 0; cr.vy = 0; cr.vz = 0;
        SFX.crateSnap();
        spawnParticles(cr.x, cr.y + 0.6, cr.z, 16, LINK_COLORS.gold, 3.4, 3.0);
        showToast("📦 Rune Crate respawned on its pedestal!");
      }
      cr.onPlate = false;
    }

    // Unified linkState calculation across Pressure Plates (chars + crates!), Levers/Toggle-Levers & Timed Switches
    const nextLinks = {};

    // 1. Evaluate Co-op Pressure Plates (held down by Girl, Boy, OR Pushable Rune Crates!)
    for (const pl of plates) {
      pl.wasPressed = pl.pressed;
      pl.pressed = false;
      for (const ch of [chars.girl, chars.boy]) {
        if (Math.hypot(ch.x - pl.x, ch.z - pl.z) < 1.18 && Math.abs(ch.y - pl.y) < 0.85) {
          pl.pressed = true;
        }
      }
      for (const cr of crates) {
        if (Math.hypot(cr.x - pl.x, cr.z - pl.z) < 1.28 && Math.abs(cr.y - pl.y) < 0.90) {
          pl.pressed = true;
          cr.onPlate = true;
          // Gentle magnetic centering onto the plate when nearly stopped
          if (Math.hypot(cr.vx, cr.vz) < 1.8) {
            cr.x += (pl.x - cr.x) * Math.min(1, 5.5 * dt);
            cr.z += (pl.z - cr.z) * Math.min(1, 5.5 * dt);
          }
        }
      }
      if (pl.pressed) nextLinks[pl.linkId] = true;
      if (pl.pressed && !pl.wasPressed) {
        SFX.plateOn();
        showToast(pl.msg);
        spawnParticles(pl.x, pl.y + 0.3, pl.z, 14, LINK_COLORS[pl.color] || LINK_COLORS.gold, 3.2, 2.8);
      }
    }

    // 2. Evaluate Co-op Levers (Permanent OR Alternating Toggle Levers!)
    for (const lv of levers) {
      if (lv.cd > 0) lv.cd = Math.max(0, lv.cd - dt);
      let nearChar = null;
      for (const ch of [chars.girl, chars.boy]) {
        if (Math.hypot(ch.x - lv.x, ch.z - lv.z) < 1.35 && Math.abs(ch.y - lv.y) < 1.6) {
          nearChar = ch;
          break;
        }
      }
      if (lv.toggle) {
        if (nearChar && !lv.wasNear && lv.cd <= 0) {
          lv.active = !lv.active;
          lv.cd = 0.85;
          SFX.unlock();
          showToast(lv.active ? lv.msg : "Toggle Lever flipped back — alternating bridge switched!");
          spawnParticles(lv.x, lv.y + 1.3, lv.z, 20, LINK_COLORS[lv.color] || LINK_COLORS.pink, 3.8, 3.6);
          nearChar.spawn = [lv.x, lv.y + 0.1, lv.z];
        }
      } else if (!lv.active && nearChar) {
        lv.active = true;
        SFX.unlock();
        showToast(lv.msg);
        spawnParticles(lv.x, lv.y + 1.3, lv.z, 20, LINK_COLORS[lv.color] || LINK_COLORS.pink, 3.8, 3.6);
        nearChar.spawn = [lv.x, lv.y + 0.1, lv.z];
      }
      lv.wasNear = !!nearChar;
      if (lv.active) nextLinks[lv.linkId] = true;
    }

    // 3. Evaluate Timed Co-op Switches (Countdown Ring Pedestals!)
    for (const sw of timedSwitches) {
      let near = false;
      for (const ch of [chars.girl, chars.boy]) {
        if (Math.hypot(ch.x - sw.x, ch.z - sw.z) < 1.25 && Math.abs(ch.y - sw.y) < 1.0) {
          near = true;
          break;
        }
      }
      if (near && (!sw.wasNear || sw.timer < sw.duration * 0.75)) {
        const wasOff = sw.timer <= 0;
        sw.timer = sw.duration;
        sw.lastTick = -1;
        if (wasOff) {
          SFX.timedOn();
          showToast(`⏱ ${sw.msg}`);
          spawnParticles(sw.x, sw.y + 0.4, sw.z, 18, LINK_COLORS[sw.color] || LINK_COLORS.gold, 3.8, 3.4);
        }
      }
      sw.wasNear = near;
      if (sw.timer > 0) {
        nextLinks[sw.linkId] = true;
        const prevT = sw.timer;
        sw.timer = Math.max(0, sw.timer - dt);
        if (sw.timer <= 2.5 && sw.timer > 0) {
          const ti = Math.ceil(sw.timer);
          if (ti !== sw.lastTick) { sw.lastTick = ti; SFX.tick(); }
        }
        if (prevT > 0 && sw.timer === 0) {
          SFX.timedExpire();
        }
      }
    }

    linkState = nextLinks;

    // Update Wind Fans & Warp Portals active states + ambient wind/portal particles
    for (const fan of fans) {
      fan.active = !fan.linkId || !!linkState[fan.linkId];
      if (fan.active) {
        fan.spin += dt * 13.5;
        if (Math.random() < 0.35) {
          particles.push({
            x: fan.x + (Math.random() - 0.5) * 1.4,
            y: fan.y + 0.25,
            z: fan.z + (Math.random() - 0.5) * 1.4,
            vx: fan.vx * 0.22 + (Math.random() - 0.5) * 0.6,
            vy: 6.8 + Math.random() * 2.5,
            vz: fan.vz * 0.22 + (Math.random() - 0.5) * 0.6,
            life: 0.45, maxLife: 0.45, scale: 0.36, col: [0.76, 0.96, 1.0],
          });
        }
      }
    }
    for (const pt of portals) {
      pt.active = !pt.linkId || !!linkState[pt.linkId];
      if (pt.active && Math.random() < 0.22) {
        const end = Math.random() < 0.5 ? pt.a : pt.b;
        const a = Math.random() * Math.PI * 2;
        particles.push({
          x: end[0] + Math.cos(a) * 0.85,
          y: end[1] + 1.25 + Math.sin(a) * 0.85,
          z: end[2] + (Math.random() - 0.5) * 0.3,
          vx: -Math.cos(a) * 0.8, vy: 0.6, vz: 0,
          life: 0.42, maxLife: 0.42, scale: 0.30, col: LINK_COLORS[pt.color] || LINK_COLORS.gold,
        });
      }
    }

    // Animate Platforms (Moving with phase, Drawbridges w/ invertLink, Co-op Lifts, Fast Crumbling Ledges)
    const crumbleDur = currentBiome.crumbleTime || 0.55;
    for (const p of platforms) {
      const prevX = p.x, prevY = p.y, prevZ = p.z;
      if (p.move) {
        const s = Math.sin(simTime * p.move.speed + (p.move.phase || 0));
        p.x = p.baseX + (p.move.ax || 0) * s;
        p.y = p.baseY + (p.move.ay || 0) * s;
        p.z = p.baseZ + (p.move.az || 0) * s;
      }
      if (p.prefab === "drawbridge") {
        const on = p.invertLink ? !linkState[p.linkId] : !!linkState[p.linkId];
        const target = on ? 1.0 : 0.0;
        p.ext += (target - p.ext) * Math.min(1, 5.0 * dt);
      }
      if (p.prefab === "coop_lift") {
        const on = p.invertLink ? !linkState[p.linkId] : !!linkState[p.linkId];
        const target = on ? 1.0 : 0.0;
        p.liftT += (target - p.liftT) * Math.min(1, 2.6 * dt);
        p.y = p.baseY + p.liftY * p.liftT;
      }
      if (p.crumble) {
        const stepped = (chars.girl.grounded && chars.girl.onPlatform === p)
                     || (chars.boy.grounded  && chars.boy.onPlatform  === p);
        if (!p.fallen) {
          if (stepped || p.crumbleTimer > 0) {
            if (p.crumbleTimer === 0 && stepped && gameStarted) SFX.crumble();
            p.crumbleTimer += dt;
            p.shakeX = Math.sin(simTime * 68.0) * 0.13;
            if (p.crumbleTimer >= crumbleDur) {
              p.fallen = true;
              p.crumbleTimer = 0;
              p.respawnTimer = 2.8;
              p.shakeX = 0;
              camShake = Math.max(camShake, 0.14);
              spawnParticles(p.x, p.y - 0.2, p.z, 14, [0.98, 0.45, 0.32], 3.2, 1.6);
            }
          }
        } else {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) {
            p.fallen = false;
            p.crumbleTimer = 0;
            spawnParticles(p.x, p.y, p.z, 8, [0.95, 0.98, 1.0], 2.2, 1.8);
          }
        }
      }
      p.dx = p.x - prevX; p.dy = p.y - prevY; p.dz = p.z - prevZ;
    }

    // Animate Energy Gates
    for (const g of gates) {
      const on = g.invertLink ? !linkState[g.linkId] : !!linkState[g.linkId];
      const target = on ? 1.0 : 0.0;
      g.openT += (target - g.openT) * Math.min(1, 6.0 * dt);
    }

    // Animate Sweeping Bumpers (frozen in place while stunned by Energy Tether!)
    for (const bp of bumpers) {
      if (bp.stunTimer > 0) {
        bp.stunTimer = Math.max(0, bp.stunTimer - dt);
      } else {
        bp.animT = (bp.animT || 0) + dt;
        const s = Math.sin(bp.animT * bp.speed + (bp.phase || 0));
        bp.x = bp.baseX + (bp.ax || 0) * s;
        bp.z = bp.baseZ + (bp.az || 0) * s;
      }
    }

    // Animate Bounce Pads & Particles
    for (const b of bounces) if (b.anim > 0) b.anim = Math.max(0, b.anim - dt * 3.5);
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      pt.vy -= 9.8 * dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    }
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) document.getElementById("toast-banner").style.opacity = "0";
    }

    // Camera orbit keys (or slow ambient orbit on Title Screen)
    if (!gameStarted) {
      camYaw += dt * 0.22;
    } else {
      if (keys["KeyQ"]) camYaw += dt * 2.1;
      if (keys["KeyE"]) camYaw -= dt * 2.1;
    }

    // Gather inputs for Girl & Boy
    let gX = 0, gZ = 0, gDash = false;
    let bX = 0, bZ = 0, bDash = false;
    if (gameStarted && !courseWon && !courseLost) {
      if (coop2P) {
        if (keys["KeyA"]) gX -= 1; if (keys["KeyD"]) gX += 1;
        if (keys["KeyW"]) gZ -= 1; if (keys["KeyS"]) gZ += 1;
        gDash = !!keys["ShiftLeft"];
        if (keys["ArrowLeft"]) bX -= 1; if (keys["ArrowRight"]) bX += 1;
        if (keys["ArrowUp"])   bZ -= 1; if (keys["ArrowDown"])  bZ += 1;
        bDash = !!keys["ShiftRight"];
      } else {
        let ax = 0, az = 0;
        if (keys["KeyA"] || keys["ArrowLeft"])  ax -= 1;
        if (keys["KeyD"] || keys["ArrowRight"]) ax += 1;
        if (keys["KeyW"] || keys["ArrowUp"])    az -= 1;
        if (keys["KeyS"] || keys["ArrowDown"])  az += 1;
        ax += joyX; az += joyY;
        const dsh = !!(keys["ShiftLeft"] || keys["ShiftRight"] || touchDash);
        if (activeChar === "girl") { gX = ax; gZ = az; gDash = dsh; }
        else { bX = ax; bZ = az; bDash = dsh; }
      }
    }

    stepCharacter(chars.girl, gX, gZ, gDash, dt);
    stepCharacter(chars.boy,  bX, bZ, bDash, dt);

    // Girl vs Boy solid separation (never clip into each other!)
    const dx = chars.girl.x - chars.boy.x, dz = chars.girl.z - chars.boy.z;
    const minSep = PLAYER_R * 2.0;
    const d2 = dx*dx + dz*dz;
    if (d2 < minSep * minSep && Math.abs(chars.girl.y - chars.boy.y) < PLAYER_H) {
      const d = Math.sqrt(d2) || 0.001, push = (minSep - d) * 0.5;
      const nx = dx / d, nz = dz / d;
      chars.girl.x += nx * push; chars.girl.z += nz * push;
      chars.boy.x  -= nx * push; chars.boy.z  -= nz * push;
    }

    // === LIVE RED STRING OF FATE: TENSION, SNAP-BACK, CRYSTAL SLICING & BUMPER STUN ===
    const gFP = chars.girl.fingerPos, bFP = chars.boy.fingerPos;
    const ax = gFP ? gFP[0] : chars.girl.x, ay = gFP ? gFP[1] : chars.girl.y + 0.45, az = gFP ? gFP[2] : chars.girl.z;
    const bx = bFP ? bFP[0] : chars.boy.x,  by = bFP ? bFP[1] : chars.boy.y  + 0.45, bz = bFP ? bFP[2] : chars.boy.z;
    const txVec = bx - ax, tyVec = by - ay, tzVec = bz - az;
    tetherDist = Math.hypot(txVec, tyVec, tzVec);
    tetherCharged = chars.boy.anchored || (tetherDist >= 17.0 && tetherDist < 24.5);
    tetherTaut = tetherDist >= 24.5;

    if (gameStarted && !courseWon && !courseLost) {
      // Soft Elastic Stretch Limit (27.5m): pulls leading partner gently back instead of instant death
      if (tetherDist > 27.5) {
        const excess = tetherDist - 27.5;
        const nx = txVec / tetherDist, ny = tyVec / tetherDist, nz = tzVec / tetherDist;
        const pull = Math.min(18.0, excess * 14.0) * dt;
        const lead = (!coop2P) ? chars[activeChar] : (chars.girl.z < chars.boy.z ? chars.girl : chars.boy);
        if (!lead.anchored) {
          const sign = lead.key === "girl" ? 1 : -1;
          lead.vx += nx * sign * pull * 8.0;
          lead.vz += nz * sign * pull * 8.0;
          lead.x  += nx * sign * Math.min(0.25, excess * 0.15);
          lead.z  += nz * sign * Math.min(0.25, excess * 0.15);
        }
        if (tautToastCd <= 0) {
          tautToastCd = 2.6;
          showToast("⚠ Tether Stretched! Advance your partner forward!");
        }
      }

      // Resonance Crystal Slicing (align across chasm so Energy Tether passes through Crystal!)
      for (const cr of crystals) {
        if (cr.activated) continue;
        const dCr = pointSegDist3D(cr.x, cr.y, cr.z, ax, ay, az, bx, by, bz);
        if (dCr < 1.75) {
          cr.charge = Math.min(1.0, cr.charge + dt * (tetherCharged ? 1.85 : 1.05));
          if (Math.random() < 0.65) {
            spawnParticles(cr.x, cr.y, cr.z, 1, LINK_COLORS.gold, 2.2, 2.4);
          }
          if (cr.charge >= 1.0) {
            cr.activated = true;
            crystalsActivated++;
            timeLeft += cr.bonusTime;
            SFX.crystalDone();
            spawnParticles(cr.x, cr.y, cr.z, 26, LINK_COLORS.gold, 5.0, 4.4);
            spawnParticles(cr.x, cr.y, cr.z, 14, LINK_COLORS.blue, 4.2, 3.6);
            showToast(`✦ ${cr.label}! +${cr.bonusTime}s Time & +300 Score!`);
          }
        } else if (cr.charge > 0) {
          cr.charge = Math.max(0, cr.charge - dt * 0.45);
        }
      }

      // Charged Energy Tether Bumper Stun!
      if (tetherCharged) {
        for (const bp of bumpers) {
          if (bp.stunTimer > 0) continue;
          const dBp = pointSegDist3D(bp.x, bp.y + 0.6, bp.z, ax, ay, az, bx, by, bz);
          if (dBp < 1.45) {
            bp.stunTimer = 3.8;
            SFX.stun();
            spawnParticles(bp.x, bp.y + 0.7, bp.z, 18, [0.38, 0.92, 1.0], 4.2, 3.2);
            showToast("⚡ Bumper Stunned by Charged Tether (3.8s)!");
          }
        }
      }
    }

    // Check Dual Summit Goal Pads (Girl Pad = goalPos.x - 1.5, Boy Pad = goalPos.x + 1.5)
    chars.girl.onGoalPad = Math.hypot(chars.girl.x - (goalPos[0] - 1.5), chars.girl.z - goalPos[2]) < 1.7 && Math.abs(chars.girl.y - goalPos[1]) < 1.8;
    chars.boy.onGoalPad  = Math.hypot(chars.boy.x  - (goalPos[0] + 1.5), chars.boy.z  - goalPos[2]) < 1.7 && Math.abs(chars.boy.y  - goalPos[1]) < 1.8;

    const quotaMet = starsCollected >= starQuota;
    if (gameStarted && !courseWon && !courseLost && (chars.girl.onGoalPad || chars.boy.onGoalPad) && !quotaMet && earlySummitToastCd <= 0) {
      earlySummitToastCd = 2.6;
      showToast(`Summit Locked! Collect ${starQuota - starsCollected} more ★ to unlock!`);
    }

    if (gameStarted && !courseWon && !courseLost && quotaMet && chars.girl.onGoalPad && chars.boy.onGoalPad) {
      courseWon = true;
      SFX.win();
      spawnParticles(goalPos[0], goalPos[1] + 2.6, goalPos[2], 42, LINK_COLORS.gold, 5.5, 6.2);
      spawnParticles(goalPos[0], goalPos[1] + 2.6, goalPos[2], 32, LINK_COLORS.pink, 5.0, 5.5);
      spawnParticles(goalPos[0], goalPos[1] + 2.6, goalPos[2], 32, LINK_COLORS.blue, 5.0, 5.5);

      const score = starsCollected * 150 + Math.round(timeLeft * 20) + hearts * 300 + crystalsActivated * 300;
      const rank = (hearts === MAX_HEARTS && starsCollected >= totalStars - 2 && timeLeft >= 20) || score >= 3600
        ? "S"
        : (hearts >= 2 && score >= 2600) ? "A"
        : (score >= 1800) ? "B" : "C";
      const rec = saveRecord(currentLevelIdx, score, rank);

      document.getElementById("win-title").textContent = `${currentBiome.name} Cleared!`;
      const rankEl = document.getElementById("win-rank");
      rankEl.textContent = rank;
      rankEl.className = `rank-badge rank-${rank}`;
      document.getElementById("win-score").textContent = score.toLocaleString();
      document.getElementById("win-best").textContent = rec.isNewBest
        ? "New Best Record!"
        : `Best: ${rec.bestScore.toLocaleString()} (Rank ${rec.bestRank})`;
      document.getElementById("win-stars").textContent = `${starsCollected} / ${totalStars}`;
      document.getElementById("win-time").textContent = formatTime(timeLeft);
      document.getElementById("win-hearts").textContent = `${hearts} / ${MAX_HEARTS}`;
      document.getElementById("win-overlay").classList.remove("hidden");
    }

    // Camera follow (orbits start islands on Title Screen, tracks active character or midpoint in gameplay)
    let tx, ty, tz;
    if (!gameStarted) {
      tx = 0; ty = 2.0; tz = -4.5;
    } else if (coop2P) {
      tx = (chars.girl.x + chars.boy.x) * 0.5;
      ty = (chars.girl.y + chars.boy.y) * 0.5 + 1.6;
      tz = (chars.girl.z + chars.boy.z) * 0.5;
    } else {
      const ch = chars[activeChar];
      tx = ch.x; ty = ch.y + 1.5; tz = ch.z;
    }
    const follow = Math.min(1, 8.5 * dt);
    camTargetX += (tx - camTargetX) * follow;
    camTargetY += (ty - camTargetY) * follow;
    camTargetZ += (tz - camTargetZ) * follow;

    updateHud();
  }

  // =========================================================================
  // 10. RENDERING PASSES
  // =========================================================================
  function drawWorldMesh(mesh, modelMat, tint = [1, 1, 1], alpha = 1.0, unlit = 0.0) {
    gl.uniformMatrix4fv(wLoc.uModel, false, modelMat);
    gl.uniform3fv(wLoc.uTint, tint);
    gl.uniform1f(wLoc.uAlpha, alpha);
    gl.uniform1f(wLoc.uUnlit, unlit);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bPos); gl.enableVertexAttribArray(wLoc.aPos); gl.vertexAttribPointer(wLoc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bNrm); gl.enableVertexAttribArray(wLoc.aNrm); gl.vertexAttribPointer(wLoc.aNrm, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bCol); gl.enableVertexAttribArray(wLoc.aCol); gl.vertexAttribPointer(wLoc.aCol, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.bIdx);
    gl.drawElements(gl.TRIANGLES, mesh.iCount, mesh.idxType, 0);
  }

  function drawChibi(mesh, modelMat, boneMats, hurtFlash = false) {
    gl.uniformMatrix4fv(cLoc.uModel, false, modelMat);
    gl.uniformMatrix4fv(cLoc.uBones, false, boneMats);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bPos);  gl.enableVertexAttribArray(cLoc.aPos);  gl.vertexAttribPointer(cLoc.aPos,  3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bNrm);  gl.enableVertexAttribArray(cLoc.aNrm);  gl.vertexAttribPointer(cLoc.aNrm,  3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bUv);   gl.enableVertexAttribArray(cLoc.aUv);   gl.vertexAttribPointer(cLoc.aUv,   2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bOw);   gl.enableVertexAttribArray(cLoc.aOw);   gl.vertexAttribPointer(cLoc.aOw,   1, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bBIdx); gl.enableVertexAttribArray(cLoc.aBIdx); gl.vertexAttribPointer(cLoc.aBIdx, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bBWgt); gl.enableVertexAttribArray(cLoc.aBWgt); gl.vertexAttribPointer(cLoc.aBWgt, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.bIdx);

    if (showOutline) {
      gl.cullFace(gl.FRONT);
      gl.uniform1f(cLoc.uOutline, 0.0075);
      gl.uniform1i(cLoc.uShading, 2);
      gl.uniform3fv(cLoc.uSolidColor, hurtFlash ? [1.0, 0.25, 0.35] : [0.07, 0.06, 0.055]);
      gl.drawElements(gl.TRIANGLES, mesh.iCount, gl.UNSIGNED_SHORT, 0);
      gl.cullFace(gl.BACK);
    }
    gl.uniform1f(cLoc.uOutline, 0.0);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.0, 1.0);
    if (hurtFlash) {
      gl.uniform1i(cLoc.uShading, 2);
      gl.uniform3fv(cLoc.uSolidColor, [1.0, 0.56, 0.62]);
    } else {
      gl.uniform1i(cLoc.uShading, shadingMode === "unlit" ? 4 : 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, mesh.tex);
      gl.uniform1i(cLoc.uTex, 0);
    }
    gl.drawElements(gl.TRIANGLES, mesh.iCount, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  let lastT = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    updatePhysics(dt);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.floor(canvas.clientWidth * dpr), ch = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // --- PASS 1: DYNAMIC DUAL-BIOME CONVERGENCE SKY DOME ---
    // Smoothly crossfades Girl's biome sky <-> Boy's biome sky, then converges into End Biome sky!
    const totalLen = Math.max(1, Math.abs(goalPos[2]));
    const prog = Math.max(0, Math.min(1, -camTargetZ / totalLen));
    const convU = Math.max(0, Math.min(1, (prog - 0.60) / 0.26));
    const conv = convU * convU * (3 - 2 * convU);
    const sideT = Math.max(0, Math.min(1, (camTargetX + 6.5) / 13.0));
    const sG = currentBiome.skyGirl || currentBiome.sky;
    const sB = currentBiome.skyBoy  || currentBiome.sky;
    const sE = currentBiome.skyEnd  || currentBiome.sky;
    const skyBlend = Math.min(1, dt * 3.6);
    for (const k of ["bot", "mid", "top", "sun", "fog"]) {
      for (let c = 0; c < 3; c++) {
        const dual = sG[k][c] + (sB[k][c] - sG[k][c]) * sideT;
        const target = dual + (sE[k][c] - dual) * conv;
        curSky[k][c] += (target - curSky[k][c]) * skyBlend;
      }
    }
    const sky = curSky;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyQuadBuf);
    const skyPosLoc = gl.getAttribLocation(skyProg, "aPos");
    gl.enableVertexAttribArray(skyPosLoc);
    gl.vertexAttribPointer(skyPosLoc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(gl.getUniformLocation(skyProg, "uPitch"), camPitch);
    gl.uniform1f(gl.getUniformLocation(skyProg, "uYaw"), camYaw);
    gl.uniform3fv(gl.getUniformLocation(skyProg, "uSkyBot"), sky.bot);
    gl.uniform3fv(gl.getUniformLocation(skyProg, "uSkyMid"), sky.mid);
    gl.uniform3fv(gl.getUniformLocation(skyProg, "uSkyTop"), sky.top);
    gl.uniform3fv(gl.getUniformLocation(skyProg, "uSunCol"), sky.sun);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Camera with anti-clipping raycast (Z-culled), dynamic 2P framing & hit shake
    const dirX = Math.sin(camYaw) * Math.cos(camPitch);
    const dirY = Math.sin(camPitch);
    const dirZ = Math.cos(camYaw) * Math.cos(camPitch);
    const dyn2PDist = Math.max(13.5, Math.min(26.0, 9.5 + tetherDist * 0.72));
    let effDist = !gameStarted ? 16.5 : (coop2P ? Math.max(camDist, dyn2PDist) : camDist);
    for (const p of platforms) {
      if (p.fallen || Math.abs(p.z - camTargetZ) > 36 || (p.prefab === "drawbridge" && p.ext < 0.25)) continue;
      const pad = 0.38;
      const minX = p.x - p.sx*0.5 - pad, maxX = p.x + p.sx*0.5 + pad;
      const minY = p.y - p.sy - pad,     maxY = p.y + pad*0.5;
      const minZ = p.z - p.sz*0.5 - pad, maxZ = p.z + p.sz*0.5 + pad;
      let tmin = 0.0, tmax = effDist, hit = true;
      for (const [o, d, b0, b1] of [[camTargetX, dirX, minX, maxX], [camTargetY, dirY, minY, maxY], [camTargetZ, dirZ, minZ, maxZ]]) {
        if (Math.abs(d) < 1e-6) { if (o < b0 || o > b1) { hit = false; break; } }
        else {
          let t1 = (b0 - o) / d, t2 = (b1 - o) / d;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
          if (tmin > tmax) { hit = false; break; }
        }
      }
      if (hit && tmin > 0.35 && tmin < effDist) effDist = Math.max(2.0, tmin - 0.15);
    }
    const shakeX = camShake > 0 ? Math.sin(simTime * 82.0) * camShake * 0.45 : 0;
    const shakeY = camShake > 0 ? Math.cos(simTime * 96.0) * camShake * 0.35 : 0;
    const lookX = camTargetX + shakeX;
    const lookY = camTargetY + shakeY;
    const lookZ = camTargetZ;
    const camX = lookX + effDist * dirX;
    const camY = lookY + effDist * dirY;
    const camZ = lookZ + effDist * dirZ;
    const proj = mat4Perspective(45 * Math.PI / 180, canvas.width / Math.max(1, canvas.height), 0.1, 280.0);
    const view = mat4LookAt([camX, camY, camZ], [lookX, lookY, lookZ], [0, 1, 0]);

    // --- PASS 2: 3D BIOME WORLD & 26 PREFABS (Z-CULLED FOR LOCKED 60 FPS!) ---
    const CULL_Z = 128.0;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.useProgram(worldProg);
    gl.uniformMatrix4fv(wLoc.uProj, false, proj);
    gl.uniformMatrix4fv(wLoc.uView, false, view);
    gl.uniform3fv(wLoc.uCamPos, [camX, camY, camZ]);
    gl.uniform3fv(wLoc.uFogCol, sky.fog);

    for (const p of platforms) {
      if (p.fallen || Math.abs(p.z - camTargetZ) > CULL_Z || (p.prefab === "drawbridge" && p.ext < 0.04)) continue;
      const m = PREFABS[p.prefab] || PREFABS.grass_island;
      const sz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
      let tint = p.color ? LINK_COLORS[p.color] : [1, 1, 1];
      if (p.crumble) {
        tint = p.crumbleTimer > 0 ? [1.0, 0.36, 0.28] : [0.96, 0.88, 0.72];
      }
      drawWorldMesh(m, mat4TRS(p.x + (p.shakeX || 0), p.y, p.z, 0, 0, 0, p.sx, p.sy, sz), tint);
    }
    for (const lv of levers) {
      if (Math.abs(lv.z - camTargetZ) > CULL_Z) continue;
      const tilt = lv.active ? 0.55 : -0.35;
      const col = lv.active ? [0.32, 0.96, 0.62] : LINK_COLORS[lv.color];
      drawWorldMesh(PREFABS.coop_lever, mat4TRS(lv.x, lv.y, lv.z, 0, 0, tilt, 1, 1, 1), col);
    }
    for (const pl of plates) {
      if (Math.abs(pl.z - camTargetZ) > CULL_Z) continue;
      const sy = pl.pressed ? 0.45 : 1.0;
      const col = pl.pressed ? [0.32, 0.96, 0.62] : LINK_COLORS[pl.color];
      drawWorldMesh(PREFABS.pressure_plate, mat4TRS(pl.x, pl.y, pl.z, 0, 0, 0, 1, sy, 1), col);
    }
    for (const g of gates) {
      if (g.openT >= 0.98 || Math.abs(g.z - camTargetZ) > CULL_Z) continue;
      const sy = (1.0 - g.openT) * 1.48;
      drawWorldMesh(PREFABS.energy_gate, mat4TRS(g.x, g.y, g.z, 0, 0, 0, g.sx, sy, 1), LINK_COLORS[g.color]);
    }
    for (const bp of bumpers) {
      if (Math.abs(bp.z - camTargetZ) > CULL_Z) continue;
      const stunned = bp.stunTimer > 0;
      const jx = stunned ? Math.sin(simTime * 75.0) * 0.06 : 0;
      const bTint = (bp.biome && BIOME_THEMES[bp.biome]) ? BIOME_THEMES[bp.biome].bumperTint : currentBiome.bumperTint;
      const col = stunned ? [0.32, 0.92, 1.0] : bTint;
      const spin = stunned ? 0 : (bp.animT || simTime) * 1.8;
      drawWorldMesh(PREFABS.hazard_bumper, mat4TRS(bp.x + jx, bp.y, bp.z, spin, 0, 0, 1, 1, 1), col, 1.0, stunned ? 0.35 : 0.0);
    }
    for (const b of bounces) {
      if (Math.abs(b.z - camTargetZ) > CULL_Z) continue;
      const sY = 1.0 + Math.sin(b.anim * Math.PI * 2) * 0.28 * b.anim;
      drawWorldMesh(PREFABS.bounce_pad, mat4TRS(b.x, b.y, b.z, 0, 0, 0, 1 / Math.sqrt(sY), sY, 1 / Math.sqrt(sY)), currentBiome.bounceTint);
    }
    // Pushable Heavy Rune Crates (glow emerald when holding down a Pressure Plate!)
    for (const cr of crates) {
      if (Math.abs(cr.z - camTargetZ) > CULL_Z) continue;
      const col = cr.onPlate ? [0.46, 0.98, 0.72] : [1.0, 0.96, 0.88];
      drawWorldMesh(PREFABS.rune_crate, mat4TRS(cr.x, cr.y, cr.z, 0, 0, 0, 1, 1, 1), col, 1.0, cr.onPlate ? 0.35 : 0.0);
    }
    // Timed Co-op Switches + Floating 3D Shrinking Countdown Ring
    for (const sw of timedSwitches) {
      if (Math.abs(sw.z - camTargetZ) > CULL_Z) continue;
      const active = sw.timer > 0;
      const frac = active ? Math.max(0.05, sw.timer / sw.duration) : 0;
      const urgent = active && sw.timer <= 2.5 && (Math.floor(simTime * 10) % 2 === 0);
      const col = urgent ? [1.0, 0.32, 0.36] : (active ? [0.36, 0.98, 0.68] : (LINK_COLORS[sw.color] || LINK_COLORS.gold));
      drawWorldMesh(PREFABS.timed_switch, mat4TRS(sw.x, sw.y, sw.z, 0, 0, 0, 1, active ? 0.65 : 1.0, 1), col, 1.0, active ? 0.55 : 0.15);
      if (active) {
        const ringSc = 0.85 + frac * 1.45;
        drawWorldMesh(PREFABS.ring, mat4TRS(sw.x, sw.y + 0.48 + (1 - frac) * 0.25, sw.z, simTime * 2.5, 0, 0, ringSc, 1, ringSc), col, 1.0, 0.95);
      }
    }
    // Cracked Crystal / Boulder Barriers (Pink = Girl Dash F, Blue = Boy Anchor Slam F)
    for (const br of barriers) {
      if (br.broken || Math.abs(br.z - camTargetZ) > CULL_Z) continue;
      const pulse = 0.5 + 0.5 * Math.sin(simTime * 5.0 + br.x);
      const baseCol = LINK_COLORS[br.color] || LINK_COLORS.pink;
      const col = [
        baseCol[0] * (0.78 + pulse * 0.22),
        baseCol[1] * (0.78 + pulse * 0.22),
        baseCol[2] * (0.78 + pulse * 0.22),
      ];
      drawWorldMesh(PREFABS.cracked_barrier, mat4TRS(br.x, br.y, br.z, 0, 0, 0, br.sx, 1.0, br.sz), col, 1.0, 0.25 + pulse * 0.30);
    }
    // Directional Wind Fans / Geyser Vents + Spinning Blades
    for (const fan of fans) {
      if (Math.abs(fan.z - camTargetZ) > CULL_Z) continue;
      const col = fan.active ? (LINK_COLORS[fan.color] || [0.46, 0.94, 1.0]) : [0.46, 0.50, 0.58];
      drawWorldMesh(PREFABS.wind_fan, mat4TRS(fan.x, fan.y, fan.z, 0, 0, 0, 1, 1, 1), col, 1.0, fan.active ? 0.35 : 0.0);
      drawWorldMesh(PREFABS.fan_blades, mat4TRS(fan.x, fan.y, fan.z, fan.spin, 0, 0, 1, 1, 1), fan.active ? [0.92, 0.99, 1.0] : [0.55, 0.58, 0.65], 1.0, fan.active ? 0.50 : 0.0);
    }
    // Paired Co-op Warp Portals (Shimmering twin rings!)
    for (const pt of portals) {
      const baseCol = LINK_COLORS[pt.color] || LINK_COLORS.gold;
      const pulse = pt.active ? (0.85 + 0.15 * Math.sin(simTime * 6.5)) : 0.45;
      const col = pt.active
        ? [baseCol[0] * pulse, baseCol[1] * pulse, baseCol[2] * pulse]
        : [0.42, 0.46, 0.54];
      const sc = pt.active ? (1.0 + Math.sin(simTime * 4.5) * 0.04) : 0.92;
      if (Math.abs(pt.a[2] - camTargetZ) <= CULL_Z) {
        drawWorldMesh(PREFABS.warp_portal, mat4TRS(pt.a[0], pt.a[1], pt.a[2], 0, 0, 0, sc, sc, 1), col, 1.0, pt.active ? 0.72 : 0.0);
      }
      if (Math.abs(pt.b[2] - camTargetZ) <= CULL_Z) {
        drawWorldMesh(PREFABS.warp_portal, mat4TRS(pt.b[0], pt.b[1], pt.b[2], 0, 0, 0, sc, sc, 1), col, 1.0, pt.active ? 0.72 : 0.0);
      }
    }
    // Dual Goal Arch + Paired Girl (Pink) & Boy (Blue) Goal Pads (dimmed until Star Quota met)
    if (Math.abs(goalPos[2] - camTargetZ) <= CULL_Z) {
      const quotaMet = starsCollected >= starQuota;
      drawWorldMesh(PREFABS.goal_pad_arch, mat4TRS(goalPos[0], goalPos[1], goalPos[2], 0, 0, 0, 1, 1, 1), quotaMet ? [1, 1, 1] : [0.74, 0.76, 0.82]);
      const gPadCol = !quotaMet ? [0.52, 0.54, 0.62] : (chars.girl.onGoalPad ? [0.32, 0.96, 0.62] : LINK_COLORS.pink);
      const bPadCol = !quotaMet ? [0.52, 0.54, 0.62] : (chars.boy.onGoalPad  ? [0.32, 0.96, 0.62] : LINK_COLORS.blue);
      drawWorldMesh(PREFABS.pressure_plate, mat4TRS(goalPos[0] - 1.5, goalPos[1], goalPos[2], 0, 0, 0, 1.15, chars.girl.onGoalPad ? 0.5 : 1.0, 1.15), gPadCol);
      drawWorldMesh(PREFABS.pressure_plate, mat4TRS(goalPos[0] + 1.5, goalPos[1], goalPos[2], 0, 0, 0, 1.15, chars.boy.onGoalPad  ? 0.5 : 1.0, 1.15), bPadCol);
    }

    // Floating Resonance Crystals at x = 0 (slice with Energy Tether!)
    for (const cr of crystals) {
      if (Math.abs(cr.z - camTargetZ) > CULL_Z) continue;
      const bob = Math.sin(simTime * 2.8 + cr.z) * 0.22;
      const spin = simTime * (cr.activated ? 1.2 : (2.2 + cr.charge * 9.0));
      const sc = cr.activated ? 0.55 : (1.0 + cr.charge * 0.35);
      const col = cr.activated
        ? [0.34, 0.96, 0.66]
        : (cr.charge > 0.05 ? [1.0, 0.95, 0.50] : [0.98, 0.82, 0.34]);
      drawWorldMesh(PREFABS.resonance_crystal, mat4TRS(cr.x, cr.y + bob, cr.z, spin, 0, 0, sc, sc, sc), col, 1.0, cr.charge > 0.05 ? 0.85 : 0.25);
    }

    // Boy's Heavy Anchor Rune
    if (chars.boy.anchored) {
      const aPulse = 1.0 + Math.sin(simTime * 8.0) * 0.06;
      drawWorldMesh(PREFABS.anchor_rune, mat4TRS(chars.boy.x, chars.boy.y + 0.03, chars.boy.z, simTime * 1.4, 0, 0, aPulse, 1.0, aPulse), [0.42, 0.90, 1.0], 1.0, 0.85);
    }

    for (const s of stars) {
      if (s.collected || Math.abs(s.z - camTargetZ) > CULL_Z) continue;
      drawWorldMesh(PREFABS.star, mat4TRS(s.x, s.y + Math.sin(simTime * 3.2 + s.phase) * 0.18, s.z, simTime * 2.2 + s.phase, 0, 0, 1, 1, 1));
    }
    for (const pr of props) {
      if (Math.abs(pr.z - camTargetZ) > CULL_Z) continue;
      const m = PREFABS[pr.prefab] || PREFABS.pine_tree;
      const sway = (pr.prefab === "pine_tree" || pr.prefab === "blossom_tree") ? Math.sin(simTime * 1.4 + pr.x) * 0.03 : 0;
      drawWorldMesh(m, mat4TRS(pr.x, pr.y, pr.z, 0, 0, sway, pr.s, pr.s, pr.s));
    }
    for (const cl of clouds) {
      drawWorldMesh(PREFABS.cloud, mat4TRS(cl.x, camTargetY + cl.yOff, cl.z, 0, 0, 0, cl.s, cl.s, cl.s));
    }
    for (const pt of particles) {
      const sc = pt.scale * Math.max(0.05, pt.life / pt.maxLife);
      drawWorldMesh(PREFABS.particle, mat4TRS(pt.x, pt.y, pt.z, 0, 0, 0, sc, sc, sc), pt.col, 1.0, 1.0);
    }

    // Drop Shadows + Active Selection Ring
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const ch of [chars.girl, chars.boy]) {
      if (ch.shadowY > -500) {
        const h = Math.max(0, ch.y - ch.shadowY);
        const rad = Math.max(0.18, 0.56 - h * 0.045);
        const alpha = Math.max(0.08, 0.36 - h * 0.03);
        drawWorldMesh(PREFABS.shadow, mat4TRS(ch.x, ch.shadowY + 0.015, ch.z, 0, 0, 0, rad, 1, rad), [1, 1, 1], alpha, 1.0);
      }
      if (gameStarted && !coop2P && ch.key === activeChar) {
        const pulse = 1.0 + Math.sin(simTime * 5.0) * 0.08;
        drawWorldMesh(PREFABS.ring, mat4TRS(ch.x, ch.y + 0.04, ch.z, 0, 0, 0, pulse, 1, pulse), ch.key === "girl" ? LINK_COLORS.pink : LINK_COLORS.blue, 0.85, 1.0);
      }
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // --- PASS 3: BOTH RIGGED & SKELETALLY ANIMATED CHIBI CHARACTERS ---
    gl.useProgram(chibiProg);
    gl.uniformMatrix4fv(cLoc.uProj, false, proj);
    gl.uniformMatrix4fv(cLoc.uView, false, view);
    gl.uniform3fv(cLoc.uCamPos, [camX, camY, camZ]);
    gl.uniform1i(cLoc.uTexLinear, isWebGL2 ? 1 : 0);

    for (const ch of [chars.girl, chars.boy]) {
      const speed = Math.hypot(ch.vx, ch.vz);
      let clip = "Idle", scale = 1.0;
      if (courseWon) { clip = "Action"; }
      else if (!ch.grounded) { clip = ch.vy > -4.5 ? "Jump" : "Fall"; scale = 1.15; }
      else if (speed > 0.25 && ch.dashing) { clip = "Run"; scale = Math.max(0.95, speed / 9.0); }
      else if (speed > 0.25) { clip = "Walk"; scale = Math.max(0.85, speed / 5.5); }
      else if (ch.emoteTimer > 0) { clip = "Action"; }
      updateAnimController(ch.anim, clip, dt, scale);

      const mesh = chibiMeshes[ch.key];
      const bones = computeSkinMatrices(mesh, ch.anim);
      const flipLift = ch.flipAngle > 0.001 ? 0.98 * (1.0 - Math.cos(ch.flipAngle)) : 0.0;
      const model = mat4TRS(ch.x, ch.y + flipLift, ch.z, ch.yaw, ch.flipAngle, 0, ch.squashXZ, ch.squashY, ch.squashXZ);

      // Extract exact animated fingertip world position from 44-bone skeleton!
      // Girl: Right Hand Fingers (bone 31, inner side facing Boy)
      // Boy:  Left Hand Fingers  (bone 24, inner side facing Girl)
      const fBoneIdx = ch.key === "girl" ? 31 : 24;
      const fw = skinTmpWorld[fBoneIdx];
      if (fw) {
        const lx = fw[12], ly = fw[13], lz = fw[14];
        ch.fingerPos = [
          model[0]*lx + model[4]*ly + model[8]*lz  + model[12],
          model[1]*lx + model[5]*ly + model[9]*lz  + model[13],
          model[2]*lx + model[6]*ly + model[10]*lz + model[14],
        ];
      }

      const hurtFlash = ch.invulnTimer > 0 && (Math.floor(ch.invulnTimer * 16) % 2 === 0);
      drawChibi(mesh, model, bones, hurtFlash);
    }

    // --- PASS 4: RED STRING OF FATE TIED TO GIRL'S & BOY'S FINGERS ---
    if (chars.girl.fingerPos && chars.boy.fingerPos) {
      gl.useProgram(worldProg);
      gl.uniformMatrix4fv(wLoc.uProj, false, proj);
      gl.uniformMatrix4fv(wLoc.uView, false, view);
      gl.uniform3fv(wLoc.uCamPos, [camX, camY, camZ]);
      gl.uniform3fv(wLoc.uFogCol, sky.fog);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      const [gx, gy, gz] = chars.girl.fingerPos;
      const [bx, by, bz] = chars.boy.fingerPos;

      // Crimson finger-tie loops & tiny ribbon knots right around both fingers
      const knotCol = tetherCharged ? [1.0, 0.24, 0.26] : [0.96, 0.08, 0.14];
      drawWorldMesh(PREFABS.red_knot, mat4TRS(gx, gy, gz, chars.girl.yaw, 0, 0, 1.0, 1.0, 1.0), knotCol, 1.0, 0.45);
      drawWorldMesh(PREFABS.red_knot, mat4TRS(bx, by, bz, chars.boy.yaw,  0, 0, 1.0, 1.0, 1.0), knotCol, 1.0, 0.45);

      // Silky 32-segment crimson Red String with full 3D anti-clipping (ground, platforms, gates, props, bumpers & bodies)
      const NSEG = 32;
      const STR_PAD = 0.032;
      const sag = tetherTaut ? 0.04 : (tetherCharged ? 0.14 : Math.min(1.10, tetherDist * 0.068));
      const thick = tetherTaut ? 1.25 : (tetherCharged ? 1.15 + Math.sin(simTime * 14.0) * 0.12 : 0.92);

      // Build initial natural catenary + subtle breeze sway
      const pts = new Array(NSEG + 1);
      pts[0] = [gx, gy, gz];
      pts[NSEG] = [bx, by, bz];
      for (let i = 1; i < NSEG; i++) {
        const t = i / NSEG;
        const arch = Math.sin(Math.PI * t);
        const breeze = tetherTaut
          ? Math.sin(simTime * 48.0 + t * 18.0) * 0.022 * arch
          : Math.sin(simTime * 3.0 + t * 5.0) * 0.050 * arch;
        pts[i] = [
          gx + (bx - gx) * t,
          gy + (by - gy) * t - arch * sag + breeze * 0.35,
          gz + (bz - gz) * t + breeze,
        ];
      }

      function pushOutBox(pt, cx, topY, botY, cz, halfW, halfD, preferTop) {
        const minX = cx - halfW, maxX = cx + halfW;
        const minZ = cz - halfD, maxZ = cz + halfD;
        if (pt[0] <= minX || pt[0] >= maxX || pt[1] <= botY || pt[1] >= topY || pt[2] <= minZ || pt[2] >= maxZ) return false;
        const toTop = topY - pt[1];
        if (preferTop && toTop <= 0.72) {
          pt[1] = topY;
          return true;
        }
        const toBot = pt[1] - botY;
        const toL = pt[0] - minX, toR = maxX - pt[0];
        const toBack = pt[2] - minZ, toFront = maxZ - pt[2];
        let best = toTop, axis = 0;
        if (toBot < best) { best = toBot; axis = 1; }
        if (toL < best) { best = toL; axis = 2; }
        if (toR < best) { best = toR; axis = 3; }
        if (toBack < best) { best = toBack; axis = 4; }
        if (toFront < best) { best = toFront; axis = 5; }
        if (axis === 0) pt[1] = topY;
        else if (axis === 1) pt[1] = botY;
        else if (axis === 2) pt[0] = minX;
        else if (axis === 3) pt[0] = maxX;
        else if (axis === 4) pt[2] = minZ;
        else pt[2] = maxZ;
        return true;
      }

      function pushOutCyl(pt, cx, cz, botY, topY, r) {
        if (pt[1] <= botY || pt[1] >= topY) return;
        const dx = pt[0] - cx, dz = pt[2] - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          const d = Math.sqrt(d2) || 0.0001;
          pt[0] = cx + (dx / d) * r;
          pt[2] = cz + (dz / d) * r;
        }
      }

      const strZMin = Math.min(gz, bz) - 18.0;
      const strZMax = Math.max(gz, bz) + 18.0;
      const nearPlats    = platforms.filter((p) => !p.fallen && p.z >= strZMin && p.z <= strZMax && (p.prefab !== "drawbridge" || p.ext >= 0.25));
      const nearGates    = gates.filter((g) => g.openT < 0.85 && g.z >= strZMin && g.z <= strZMax);
      const nearBarriers = barriers.filter((br) => !br.broken && br.z >= strZMin && br.z <= strZMax);
      const nearCrates   = crates.filter((cr) => cr.z >= strZMin && cr.z <= strZMax);
      const nearProps    = props.filter((pr) => pr.z >= strZMin && pr.z <= strZMax);
      const nearBounces  = bounces.filter((b) => b.z >= strZMin && b.z <= strZMax);
      const nearBumpers  = bumpers.filter((bp) => bp.z >= strZMin && bp.z <= strZMax);

      function resolveStringNode(pt, checkChars) {
        // 1. All active nearby ground/island/bridge/lift platforms (never clips the ground!)
        for (const p of nearPlats) {
          const curSz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
          pushOutBox(pt, p.x, p.y + STR_PAD, p.y - p.sy - STR_PAD, p.z, p.sx * 0.5 + STR_PAD, curSz * 0.5 + STR_PAD, true);
        }
        // 2. Closed Energy Gates, Cracked Barriers & Pushable Crates
        for (const g of nearGates) {
          pushOutBox(pt, g.x, g.y + 4.2 * (1 - g.openT) + STR_PAD, g.y - STR_PAD, g.z, g.sx * 0.5 + STR_PAD, 0.30, false);
        }
        for (const br of nearBarriers) {
          pushOutBox(pt, br.x, br.y + 2.4 + STR_PAD, br.y - STR_PAD, br.z, br.sx * 0.5 + STR_PAD, br.sz * 0.5 + STR_PAD, false);
        }
        for (const cr of nearCrates) {
          pushOutBox(pt, cr.x, cr.y + cr.h + STR_PAD, cr.y - STR_PAD, cr.z, cr.half + STR_PAD, cr.half + STR_PAD, true);
        }
        // 3. Solid Biome Props (trees, cacti, obelisks, ice crystals, coral)
        for (const pr of nearProps) {
          pushOutCyl(pt, pr.x, pr.z, pr.y, pr.y + 2.25 * pr.s, 0.46 * pr.s + STR_PAD);
        }
        // 4. Goal Arch Pillars & Overhead Beam
        if (goalPos[2] >= strZMin && goalPos[2] <= strZMax) {
          pushOutCyl(pt, goalPos[0] - 2.6, goalPos[2], goalPos[1], goalPos[1] + 3.85, 0.34);
          pushOutCyl(pt, goalPos[0] + 2.6, goalPos[2], goalPos[1], goalPos[1] + 3.85, 0.34);
          pushOutBox(pt, goalPos[0], goalPos[1] + 4.04, goalPos[1] + 3.32, goalPos[2], 2.94, 0.30, false);
        }
        // 5. Bounce Pads & Sweeping Bumpers
        for (const b of nearBounces) {
          pushOutCyl(pt, b.x, b.z, b.y, b.y + 0.84, 0.88);
        }
        for (const bp of nearBumpers) {
          pushOutCyl(pt, bp.x, bp.z, bp.y, bp.y + 1.24, 0.78);
        }
        // 6. Girl & Boy torso/head bodies (interior nodes wrap smoothly around instead of cutting through)
        if (checkChars) {
          pushOutCyl(pt, chars.girl.x, chars.girl.z, chars.girl.y + 0.05, chars.girl.y + 1.90, 0.36);
          pushOutCyl(pt, chars.boy.x,  chars.boy.z,  chars.boy.y  + 0.05, chars.boy.y  + 1.90, 0.36);
        }
      }

      // Multi-pass relaxation + collision projection + cliff-corner midpoint protection
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 1; i < NSEG; i++) {
          resolveStringNode(pts[i], i >= 2 && i <= NSEG - 2);
        }
        // Anti-corner-cutting midpoint check against nearby platforms (prevents chords slicing sharp cliff lips)
        for (let i = 0; i < NSEG; i++) {
          const a = pts[i], b = pts[i + 1];
          const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
          const ox = mid[0], oy = mid[1], oz = mid[2];
          for (const p of nearPlats) {
            const curSz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
            if (pushOutBox(mid, p.x, p.y + STR_PAD, p.y - p.sy - STR_PAD, p.z, p.sx * 0.5 + STR_PAD, curSz * 0.5 + STR_PAD, true)) {
              const dx = mid[0] - ox, dy = mid[1] - oy, dz = mid[2] - oz;
              if (i > 0) { a[0] += dx; a[1] += dy; a[2] += dz; }
              if (i + 1 < NSEG) { b[0] += dx; b[1] += dy; b[2] += dz; }
            }
          }
        }
        // Smooth bending between passes 0 and 1 (never after final collision pass!)
        if (pass < 2) {
          for (let i = 1; i < NSEG; i++) {
            const prev = pts[i - 1], cur = pts[i], next = pts[i + 1];
            cur[0] = cur[0] * 0.58 + (prev[0] + next[0]) * 0.21;
            cur[1] = cur[1] * 0.58 + (prev[1] + next[1]) * 0.21;
            cur[2] = cur[2] * 0.58 + (prev[2] + next[2]) * 0.21;
          }
        }
      }
      // Final strict ground & solid guarantee pass
      for (let i = 1; i < NSEG; i++) {
        resolveStringNode(pts[i], i >= 2 && i <= NSEG - 2);
      }

      // Determine each character's current/underlying platform so the string fades magically at platform edges
      // and only visibly connects unbroken when Girl & Boy share the SAME platform (e.g., Summit Plaza!)
      function findCharPlatform(ch) {
        if (ch.onPlatform && !ch.onPlatform.fallen) return ch.onPlatform;
        let best = null, bestY = -999;
        for (const p of platforms) {
          if (p.fallen) continue;
          if (p.prefab === "drawbridge" && p.ext < 0.25) continue;
          const curSz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
          if (Math.abs(ch.x - p.x) <= p.sx * 0.5 + 0.35 && Math.abs(ch.z - p.z) <= curSz * 0.5 + 0.35) {
            if (p.y <= ch.y + 0.35 && p.y >= ch.y - 4.8 && p.y > bestY) {
              bestY = p.y;
              best = p;
            }
          }
        }
        return best;
      }
      function smoothstep(e0, e1, x) {
        const u = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
        return u * u * (3 - 2 * u);
      }

      const girlPlat = findCharPlatform(chars.girl);
      const boyPlat  = findCharPlatform(chars.boy);
      const samePlatform = !!(girlPlat && boyPlat && girlPlat === boyPlat);
      stringConnectBlend += ((samePlatform ? 1.0 : 0.0) - stringConnectBlend) * Math.min(1, dt * 4.2);

      // Enable alpha blending for smooth magical edge fading (depth test stays ON, depthMask OFF for soft fade)
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);

      for (let i = 1; i <= NSEG; i++) {
        const t = i / NSEG;
        const tMid = (i - 0.5) / NSEG;
        const p0 = pts[i - 1], p1 = pts[i];
        const mx = (p0[0] + p1[0]) * 0.5, my = (p0[1] + p1[1]) * 0.5, mz = (p0[2] + p1[2]) * 0.5;

        let segAlpha = 1.0;
        if (stringConnectBlend < 0.995) {
          let girlA = 0.0, boyA = 0.0;
          if (tMid < 0.48) {
            const distG = Math.hypot(mx - gx, my - gy, mz - gz);
            if (girlPlat) {
              const curSz = girlPlat.prefab === "drawbridge" ? girlPlat.sz * girlPlat.ext : girlPlat.sz;
              const edgeClear = Math.min(
                girlPlat.sx * 0.5 - Math.abs(mx - girlPlat.x),
                curSz * 0.5 - Math.abs(mz - girlPlat.z)
              );
              const platFade = smoothstep(-0.18, 1.15, edgeClear);
              const fingerTip = smoothstep(0.48, 0.06, distG) * 0.9;
              girlA = Math.max(platFade, fingerTip) * smoothstep(0.48, 0.36, tMid);
            } else {
              // Mid-air over chasm: short magical wispy thread trailing from finger
              girlA = smoothstep(1.35, 0.08, distG);
            }
          }
          if (tMid > 0.52) {
            const distB = Math.hypot(mx - bx, my - by, mz - bz);
            if (boyPlat) {
              const curSz = boyPlat.prefab === "drawbridge" ? boyPlat.sz * boyPlat.ext : boyPlat.sz;
              const edgeClear = Math.min(
                boyPlat.sx * 0.5 - Math.abs(mx - boyPlat.x),
                curSz * 0.5 - Math.abs(mz - boyPlat.z)
              );
              const platFade = smoothstep(-0.18, 1.15, edgeClear);
              const fingerTip = smoothstep(0.48, 0.06, distB) * 0.9;
              boyA = Math.max(platFade, fingerTip) * smoothstep(0.52, 0.64, tMid);
            } else {
              boyA = smoothstep(1.35, 0.08, distB);
            }
          }
          const sepAlpha = Math.max(girlA, boyA);
          segAlpha = sepAlpha + (1.0 - sepAlpha) * stringConnectBlend;
        }

        if (segAlpha < 0.015) continue;

        // Subtle magical stardust shimmer where the string dissolves near platform edges
        if (!samePlatform && segAlpha > 0.14 && segAlpha < 0.34 && Math.random() < 0.035) {
          particles.push({
            x: mx, y: my, z: mz,
            vx: (Math.random() - 0.5) * 0.6, vy: 0.7 + Math.random() * 0.7, vz: (Math.random() - 0.5) * 0.6,
            life: 0.35 + Math.random() * 0.25, maxLife: 0.6, scale: 0.22, col: [1.0, 0.32, 0.42],
          });
        }

        const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
        const slen = Math.hypot(dx, dy, dz) || 0.001;
        const horiz = Math.hypot(dx, dz) || 0.0001;
        const yaw = Math.atan2(dx, dz);
        const pitch = -Math.atan2(dy, horiz);

        let col, unlitAmt;
        const fadeGlow = 1.0 - segAlpha;
        if (tetherTaut) {
          const fl = 0.5 + 0.5 * Math.sin(simTime * 26.0 + i);
          col = [1.0, 0.06 + fl * 0.22 + fadeGlow * 0.22, 0.10 + fl * 0.12 + fadeGlow * 0.25];
          unlitAmt = 0.92;
        } else if (tetherCharged) {
          const fl = 0.5 + 0.5 * Math.sin(simTime * 12.0 - i * 0.65);
          col = [1.0, 0.14 + fl * 0.36 + fadeGlow * 0.20, 0.16 + fl * 0.18 + fadeGlow * 0.24];
          unlitAmt = 0.88;
        } else {
          const sheen = 0.5 + 0.5 * Math.sin(t * Math.PI * 3.0 - simTime * 2.5);
          col = [0.92 + sheen * 0.08, 0.07 + sheen * 0.07 + fadeGlow * 0.25, 0.12 + sheen * 0.06 + fadeGlow * 0.28];
          unlitAmt = 0.55 + fadeGlow * 0.45;
        }
        drawWorldMesh(
          PREFABS.tether_seg,
          mat4TRS(mx, my, mz, yaw, pitch, 0, thick, thick, slen * 1.08),
          col,
          segAlpha,
          unlitAmt
        );
      }

      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    requestAnimationFrame(frame);
  }


  // =========================================================================
  // 11. ONLINE 2-PLAYER WEBRTC CO-OP (PeerJS Room Codes & Shareable Links)
  // =========================================================================
  let netRole = null; // null | "host" (Girl) | "guest" (Boy)
  let netPeer = null;
  let netConn = null;
  let netRoomCode = "";
  let netSendAccum = 0;
  let remoteTarget = null;

  function loadPeerJS() {
    if (window.Peer) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js";
      s.onload = resolve;
      s.onerror = () => reject(new Error("Could not load PeerJS signaling library."));
      document.head.appendChild(s);
    });
  }

  function setOnlineStatus(txt) {
    document.getElementById("online-status").textContent = txt;
  }

  function disconnectOnline() {
    if (netConn) { try { netConn.close(); } catch (e) {} netConn = null; }
    if (netPeer) { try { netPeer.destroy(); } catch (e) {} netPeer = null; }
    netRole = null;
    remoteTarget = null;
    document.getElementById("btn-online").textContent = "Online 2P";
    document.getElementById("btn-online").classList.remove("active-emerald");
    document.getElementById("online-room-box").classList.add("hidden");
    document.getElementById("online-actions").classList.remove("hidden");
    document.getElementById("btn-leave-room").classList.add("hidden");
    setOnlineStatus("Host a room as Girl (Left) or join a friend's room as Boy (Right).");
  }

  function wireConnection(conn, role) {
    netConn = conn;
    netRole = role;
    activeChar = role === "host" ? "girl" : "boy";
    coop2P = false;
    gameStarted = true;
    document.getElementById("title-overlay").classList.add("hidden");
    loadLevel(currentLevelIdx, false);
    syncCharButtons();
    const btn = document.getElementById("btn-online");
    btn.textContent = role === "host" ? `Live: ${netRoomCode} (Girl)` : `Live: ${netRoomCode} (Boy)`;
    btn.classList.add("active-emerald");
    document.getElementById("btn-leave-room").classList.remove("hidden");
    document.getElementById("online-overlay").classList.add("hidden");
    showToast(role === "host" ? "Partner joined as Boy! Play together!" : "Connected as Boy! Help Girl reach the summit!");
    SFX.unlock();

    conn.on("data", (msg) => {
      if (!msg || typeof msg !== "object") return;
      if (msg.t === "state") {
        if (msg.lv !== undefined && msg.lv !== currentLevelIdx) {
          loadLevel(msg.lv, false);
        }
        remoteTarget = msg.p;
        if (typeof msg.h === "number" && msg.h < hearts && !courseLost && !courseWon) {
          hearts = msg.h;
          triggerDamageFlash();
          if (hearts <= 0) triggerLose("Out of Hearts!", "Your co-op team ran out of shared hearts!");
        }
        if (netRole === "guest" && typeof msg.tm === "number") {
          timeLeft = msg.tm;
        }
        if (msg.lost && !courseLost && !courseWon) {
          triggerLose(msg.lt || "Run Failed", msg.lr || "Your co-op run ended!");
        }
        if (msg.levers) {
          msg.levers.forEach((act, i) => {
            if (levers[i] && act !== levers[i].active) {
              if (levers[i].toggle || act) {
                levers[i].active = !!act;
                SFX.unlock();
                if (act) showToast(levers[i].msg);
              }
            }
          });
        }
        if (msg.barriers) {
          msg.barriers.forEach((brk, i) => {
            if (brk && barriers[i] && !barriers[i].broken) {
              barriers[i].broken = true;
              SFX.shatter();
              spawnParticles(barriers[i].x, barriers[i].y + 1.1, barriers[i].z, 22, LINK_COLORS[barriers[i].color] || LINK_COLORS.pink, 4.5, 4.0);
            }
          });
        }
        if (msg.timers) {
          msg.timers.forEach((tmr, i) => {
            if (timedSwitches[i] && tmr > timedSwitches[i].timer + 0.4) {
              timedSwitches[i].timer = tmr;
            }
          });
        }
        if (msg.crates && netRole === "guest") {
          msg.crates.forEach((cpos, i) => {
            if (crates[i] && cpos) {
              crates[i].x += (cpos[0] - crates[i].x) * 0.45;
              crates[i].y += (cpos[1] - crates[i].y) * 0.45;
              crates[i].z += (cpos[2] - crates[i].z) * 0.45;
            }
          });
        }
        if (msg.stars) {
          msg.stars.forEach((col, i) => {
            if (col && stars[i] && !stars[i].collected) {
              stars[i].collected = true;
              starsCollected++;
              if (starsCollected >= starQuota && !quotaAnnounced) {
                quotaAnnounced = true;
                SFX.quotaReady();
                showToast(`★ Quota Reached (${starQuota}/${totalStars})! Summit Goal Pads Unlocked!`);
              }
            }
          });
        }
        if (msg.crystals) {
          msg.crystals.forEach((act, i) => {
            if (act && crystals[i] && !crystals[i].activated) {
              crystals[i].activated = true;
              crystals[i].charge = 1.0;
              crystalsActivated++;
              SFX.crystalDone();
            }
          });
        }
      }
    });
    conn.on("close", () => {
      showToast("Partner disconnected.");
      disconnectOnline();
    });
  }

  async function hostOnlineRoom() {
    try {
      setOnlineStatus("Connecting to WebRTC lobby...");
      await loadPeerJS();
      disconnectOnline();
      const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      netRoomCode = Array.from({ length: 4 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
      netPeer = new Peer("chibi-skybound-" + netRoomCode);
      netPeer.on("open", () => {
        document.getElementById("online-code-display").textContent = netRoomCode;
        document.getElementById("online-room-box").classList.remove("hidden");
        document.getElementById("online-actions").classList.add("hidden");
        document.getElementById("btn-leave-room").classList.remove("hidden");
        setOnlineStatus("Waiting for Partner (Boy) to join with code " + netRoomCode + "...");
      });
      netPeer.on("connection", (conn) => {
        conn.on("open", () => wireConnection(conn, "host"));
      });
      netPeer.on("error", (err) => setOnlineStatus("Connection error: " + err.message));
    } catch (e) {
      setOnlineStatus("Error: " + e.message);
    }
  }

  async function joinOnlineRoom(code) {
    code = (code || "").trim().toUpperCase();
    if (code.length < 4) { setOnlineStatus("Enter a 4-character room code."); return; }
    try {
      setOnlineStatus("Joining room " + code + "...");
      await loadPeerJS();
      disconnectOnline();
      netRoomCode = code;
      netPeer = new Peer();
      netPeer.on("open", () => {
        const conn = netPeer.connect("chibi-skybound-" + code, { reliable: false });
        conn.on("open", () => wireConnection(conn, "guest"));
        conn.on("error", (err) => setOnlineStatus("Could not connect: " + err.message));
      });
      netPeer.on("error", (err) => setOnlineStatus("Room not found or error: " + err.message));
    } catch (e) {
      setOnlineStatus("Error: " + e.message);
    }
  }

  // Hook online sync into the render/physics cadence
  const _origUpdatePhysics = updatePhysics;
  updatePhysics = function(dt) {
    if (netRole) {
      activeChar = netRole === "host" ? "girl" : "boy";
      coop2P = false;
    }
    _origUpdatePhysics(dt);
    if (netConn && netConn.open && netRole) {
      const localKey = netRole === "host" ? "girl" : "boy";
      const remoteKey = netRole === "host" ? "boy" : "girl";
      if (remoteTarget) {
        const rc = chars[remoteKey];
        const k = Math.min(1, 18 * dt);
        rc.x += (remoteTarget.x - rc.x) * k;
        rc.y += (remoteTarget.y - rc.y) * k;
        rc.z += (remoteTarget.z - rc.z) * k;
        rc.vx = remoteTarget.vx; rc.vy = remoteTarget.vy; rc.vz = remoteTarget.vz;
        rc.yaw = remoteTarget.yaw;
        rc.grounded = remoteTarget.g;
        rc.dashing = remoteTarget.d;
        rc.flipAngle = remoteTarget.f;
        rc.emoteTimer = remoteTarget.e;
        rc.anchored = !!remoteTarget.a;
      }
      netSendAccum += dt;
      if (netSendAccum >= 0.04) {
        netSendAccum = 0;
        const lc = chars[localKey];
        netConn.send({
          t: "state",
          lv: currentLevelIdx,
          h: hearts,
          tm: +timeLeft.toFixed(2),
          lost: courseLost,
          lt: loseTitle,
          lr: loseReason,
          p: {
            x: +lc.x.toFixed(3), y: +lc.y.toFixed(3), z: +lc.z.toFixed(3),
            vx: +lc.vx.toFixed(2), vy: +lc.vy.toFixed(2), vz: +lc.vz.toFixed(2),
            yaw: +lc.yaw.toFixed(3), g: lc.grounded, d: lc.dashing, f: +lc.flipAngle.toFixed(2), e: +lc.emoteTimer.toFixed(2), a: lc.anchored,
          },
          levers: levers.map((l) => l.active),
          barriers: barriers.map((b) => b.broken),
          timers: timedSwitches.map((s) => +s.timer.toFixed(1)),
          crates: crates.map((c) => [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2)]),
          stars: stars.map((s) => s.collected),
          crystals: crystals.map((c) => c.activated),
        });
      }
    }
  };

  document.getElementById("btn-online").addEventListener("click", () => {
    document.getElementById("online-overlay").classList.remove("hidden");
  });
  document.getElementById("btn-close-online").addEventListener("click", () => {
    document.getElementById("online-overlay").classList.add("hidden");
  });
  document.getElementById("btn-host-room").addEventListener("click", hostOnlineRoom);
  document.getElementById("btn-join-room").addEventListener("click", () => {
    joinOnlineRoom(document.getElementById("join-code-input").value);
  });
  document.getElementById("btn-leave-room").addEventListener("click", disconnectOnline);
  document.getElementById("btn-copy-link").addEventListener("click", () => {
    const url = `${location.origin}${location.pathname}?room=${netRoomCode}`;
    navigator.clipboard?.writeText(url);
    showToast("Invite link copied! Send it to your partner.");
  });

  // Auto-join if opened with ?room=XXXX
  const urlRoom = new URLSearchParams(location.search).get("room");
  loadLevel(0, true);
  refreshTitleBadges();
  if (urlRoom) {
    document.getElementById("online-overlay").classList.remove("hidden");
    document.getElementById("join-code-input").value = urlRoom.toUpperCase();
    joinOnlineRoom(urlRoom);
  }
  const loadingEl = document.getElementById("loading-overlay");
  loadingEl.style.opacity = "0";
  loadingEl.style.pointerEvents = "none";
  setTimeout(() => loadingEl.classList.add("hidden"), 300);
  requestAnimationFrame(frame);
})().catch((err) => {
  console.error("Chibi Skybound Co-op startup error:", err);
  const sub = document.getElementById("loading-sub");
  if (sub) sub.textContent = "Error: " + (err && err.message ? err.message : String(err));
});
