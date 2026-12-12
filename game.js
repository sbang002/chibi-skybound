async function __bootChibiSkybound() {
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
  // 1. MATRIX MATH (ZERO-GC SCRATCH-BUFFER FRIENDLY)
  // =========================================================================
  function mat4Perspective(fovy, aspect, near, far, out) {
    const o = out || new Float32Array(16);
    const f = 1.0 / Math.tan(fovy / 2), nf = 1 / (near - far);
    o[0] = f / aspect; o[1] = 0; o[2] = 0; o[3] = 0;
    o[4] = 0; o[5] = f; o[6] = 0; o[7] = 0;
    o[8] = 0; o[9] = 0; o[10] = (far + near) * nf; o[11] = -1;
    o[12] = 0; o[13] = 0; o[14] = 2 * far * near * nf; o[15] = 0;
    return o;
  }
  function mat4LookAt(eye, center, up, out) {
    const o = out || new Float32Array(16);
    let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    let zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
    let xx = up[1]*zz - up[2]*zy, xy = up[2]*zx - up[0]*zz, xz = up[0]*zy - up[1]*zx;
    let xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
    let yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx;
    o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0;
    o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0;
    o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
    o[12] = -(xx*eye[0]+xy*eye[1]+xz*eye[2]);
    o[13] = -(yx*eye[0]+yy*eye[1]+yz*eye[2]);
    o[14] = -(zx*eye[0]+zy*eye[1]+zz*eye[2]);
    o[15] = 1;
    return o;
  }
  function mat4TRS(tx, ty, tz, yaw, pitch, roll, sx, sy, sz, out) {
    const o = out || new Float32Array(16);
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
    o[0] = r00 * sx; o[1] = r10 * sx; o[2] = r20 * sx; o[3] = 0;
    o[4] = r01 * sy; o[5] = r11 * sy; o[6] = r21 * sy; o[7] = 0;
    o[8] = r02 * sz; o[9] = r12 * sz; o[10] = r22 * sz; o[11] = 0;
    o[12] = tx;      o[13] = ty;      o[14] = tz;      o[15] = 1;
    return o;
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
  function mat4FromTRSQuat(t, q, s, out) {
    const o = out || new Float32Array(16);
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    const sx = s[0], sy = s[1], sz = s[2];
    o[0] = (1 - (yy + zz)) * sx; o[1] = (xy + wz) * sx;       o[2] = (xz - wy) * sx;       o[3] = 0;
    o[4] = (xy - wz) * sy;       o[5] = (1 - (xx + zz)) * sy; o[6] = (yz + wx) * sy;       o[7] = 0;
    o[8] = (xz + wy) * sz;       o[9] = (yz - wx) * sz;       o[10] = (1 - (xx + yy)) * sz; o[11] = 0;
    o[12] = t[0];                o[13] = t[1];                o[14] = t[2];                o[15] = 1;
    return o;
  }
  // Pre-allocated frame scratch buffers (0 per-frame TypedArray churn!)
  const _mProj = new Float32Array(16);
  const _mView = new Float32Array(16);
  const _mVP = new Float32Array(16);
  const _projOut = new Float32Array(3);
  const _mTRS = new Float32Array(16);
  const _mSkinLocal = new Float32Array(16);
  const _bonesBufGirl = new Float32Array(44 * 16);
  const _bonesBufBoy  = new Float32Array(44 * 16);
  const _modelBufGirl = new Float32Array(16);
  const _modelBufBoy  = new Float32Array(16);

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

  // --- A. Genshin Teyvat Sky Dome Shader (3-Octave FBM Cumulus, Solar Mie Halo, Aurora & Horizon Glow) ---
  const skyProg = createProgram(
    `attribute vec2 aPos;
     varying vec2 vUv;
     void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 1.0, 1.0); }`,
    `precision highp float;
     varying vec2 vUv;
     uniform float uPitch;
     uniform float uYaw;
     uniform float uTime;
     uniform float uAurora;
     uniform vec3 uSkyBot;
     uniform vec3 uSkyMid;
     uniform vec3 uSkyTop;
     uniform vec3 uSunCol;
     uniform vec3 uHorizonGlow;
     float hash21(vec2 p) {
       p = fract(p * vec2(123.34, 456.21));
       p += dot(p, p + 45.32);
       return fract(p.x * p.y);
     }
     float vNoise(vec2 p) {
       vec2 i = floor(p), f = fract(p);
       f = f * f * (3.0 - 2.0 * f);
       float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
       float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
       return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
     }
     float cloudFbm(vec2 p) {
       return 0.65 * vNoise(p) + 0.35 * vNoise(p * 2.05 + vec2(1.7, 3.2));
     }
     void main() {
       float h = clamp(vUv.y - uPitch * 0.38, 0.0, 1.0);
       float az = vUv.x + uYaw / 6.2831853;

       // 1. Rich Teyvat Cerulean Zenith -> Azure Mid -> Sunlit Cream Horizon
       vec3 col = mix(uSkyBot, uSkyMid, smoothstep(0.0, 0.40, h));
       col = mix(col, uSkyTop, smoothstep(0.32, 0.96, h));

       // 2. Solar Disk, Radiant Mie Halo & Soft Volumetric Sunbeams
       float sunX = fract((uYaw / 6.2831853) + 0.16);
       float sunY = 0.68;
       float dxRaw = vUv.x - sunX;
       if (dxRaw > 0.5) dxRaw -= 1.0;
       if (dxRaw < -0.5) dxRaw += 1.0;
       float sunDist = length(vec2(dxRaw * 1.55, h - sunY));

       float mh1 = clamp(1.0 - sunDist * 1.25, 0.0, 1.0);
       float mieHalo = mh1 * mh1 * mh1;
       col += uSunCol * mieHalo * 0.38;
       float rayAng = atan(h - sunY, abs(dxRaw) < 0.0001 ? 0.0001 : dxRaw);
       float sb1 = max(0.5 + 0.5 * sin(rayAng * 9.0 + uTime * 0.18), 0.0);
       float sb2 = sb1 * sb1;
       float sunbeams = (sb2 * sb2) * smoothstep(0.68, 0.05, sunDist) * smoothstep(0.04, 0.28, h);
       col += uSunCol * sunbeams * 0.12;
       col += mix(uSunCol, vec3(1.0), 0.55) * smoothstep(0.052, 0.018, sunDist) * 0.95;

       // 3. Subtle Dragonspine Arctic Aurora Ribbons (uAurora = 1.0 in Arctic)
       if (uAurora > 0.01) {
         float aWave = sin(az * 10.0 + sin(az * 4.5 + uTime * 0.28) * 1.8 + uTime * 0.20);
         float aFine = 0.5 + 0.5 * sin(az * 28.0 - h * 9.0 + uTime * 0.45);
         float ribbon = smoothstep(0.20, 0.92, aWave) * (0.65 + 0.35 * aFine)
                      * smoothstep(0.38, 0.62, h) * (1.0 - smoothstep(0.76, 0.96, h));
         vec3 auroraCol = mix(vec3(0.24, 0.96, 0.76), vec3(0.56, 0.50, 1.00), smoothstep(0.46, 0.84, h));
         col += auroraCol * ribbon * 0.36 * uAurora;
       }

       // 4. Multi-Layered Puffy Painterly Cumulus Clouds (Warm Sunlit Tops + Lavender-Sky Shadows!)
       float cumBand = smoothstep(0.14, 0.28, h) * (1.0 - smoothstep(0.66, 0.92, h));
       if (cumBand > 0.005) {
         vec2 cUv = vec2(az * 3.4 + uTime * 0.013, (h - 0.14) * 4.6);
         float cBase = cloudFbm(cUv);
         float cTop  = cloudFbm(cUv + vec2(dxRaw * -0.09, 0.14));
         float cShape = smoothstep(0.44, 0.72, cBase) * cumBand;
         float shade = clamp((cTop - cBase) * 2.2 + 0.54 + (h - 0.28) * 0.72, 0.0, 1.0);
         vec3 cloudShadow = mix(uSkyMid * 0.76 + vec3(0.19, 0.17, 0.27), uHorizonGlow * 0.88, 0.24);
         vec3 cloudLit = mix(vec3(1.0, 0.995, 0.97), uSunCol, 0.20);
         vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.22, 0.78, shade));
         float goldRim = smoothstep(0.55, 0.0, sunDist) * (1.0 - smoothstep(0.48, 0.82, cBase)) * 0.48;
         cloudCol += uSunCol * goldRim;
         col = mix(col, cloudCol, cShape * 0.82);
       }

       // 5. Distant Atmospheric Teyvat Peak Haze & Warm Sunlit Cream Horizon Band
       float peakH = 0.055 + 0.042 * sin(az * 12.566) + 0.024 * sin(az * 25.132 + 1.4) + 0.012 * cos(az * 50.265);
       float peakMask = 1.0 - smoothstep(peakH - 0.015, peakH + 0.015, h);
       vec3 peakCol = mix(uSkyMid * 0.86 + vec3(0.10, 0.10, 0.16), uHorizonGlow, 0.55);
       col = mix(col, peakCol, peakMask * 0.42);

       float horiz = 1.0 - smoothstep(0.0, 0.24, h);
       col = mix(col, uHorizonGlow, horiz * 0.44);
       gl_FragColor = vec4(col, 1.0);
     }`
  );
  const skyLoc = {
    aPos: gl.getAttribLocation(skyProg, "aPos"),
    uPitch: gl.getUniformLocation(skyProg, "uPitch"),
    uYaw: gl.getUniformLocation(skyProg, "uYaw"),
    uTime: gl.getUniformLocation(skyProg, "uTime"),
    uAurora: gl.getUniformLocation(skyProg, "uAurora"),
    uSkyBot: gl.getUniformLocation(skyProg, "uSkyBot"),
    uSkyMid: gl.getUniformLocation(skyProg, "uSkyMid"),
    uSkyTop: gl.getUniformLocation(skyProg, "uSkyTop"),
    uSunCol: gl.getUniformLocation(skyProg, "uSunCol"),
    uHorizonGlow: gl.getUniformLocation(skyProg, "uHorizonGlow"),
  };
  const skyQuadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyQuadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

  // --- B. Genshin Cel-Shaded Chibi Character Shader (44-Bone GPU Skinning + Angel-Ring Hair + Face Softening + Exact Unlit Toggle) ---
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
     uniform vec3 uCamPos;
     varying vec3 vNrm;
     varying vec3 vWorldPos;
     varying vec2 vUv;
     varying vec3 vLocalPos;
     varying vec3 vLocalNrm;
     varying vec3 vFaceSoftNrm;
     varying vec3 vHairUp;
     void main() {
       mat4 skin = uBones[int(aBIdx.x)] * aBWgt.x
                 + uBones[int(aBIdx.y)] * aBWgt.y
                 + uBones[int(aBIdx.z)] * aBWgt.z
                 + uBones[int(aBIdx.w)] * aBWgt.w;
       vec4 sp = skin * vec4(aPos, 1.0);
       vec3 sn = normalize(mat3(skin) * aNrm);
       vec4 wp0 = uModel * sp;
       // Subtle camera-distance outline stabilization (keeps silhouettes crisp up close and at 2P distance)
       float camDist = length(uCamPos - wp0.xyz);
       float distMul = clamp(camDist * 0.095, 0.82, 1.28);
       // Preserve chibi-3d-character-style forehead outline mask (aOw > 0.5)
       float off = uOutline > 0.0 ? (aOw > 0.5 ? uOutline * distMul : -0.005) : 0.0;
       vec4 wp = uModel * vec4(sp.xyz + sn * off, 1.0);
       mat3 m3 = mat3(uModel);
       vWorldPos = wp.xyz;
       vNrm = normalize(m3 * sn);
       vUv = aUv;
       vLocalPos = sp.xyz;
       vLocalNrm = sn;
       // Softened spherical face normal eliminates harsh nose/chin cel-shadow bands
       vec3 softLocal = normalize(vec3(sn.x * 0.42, max(sn.y * 0.55 + 0.35, 0.22), max(sn.z, 0.72)));
       vFaceSoftNrm = normalize(m3 * softLocal);
       vHairUp = normalize(m3 * vec3(0.0, 1.0, 0.0));
       gl_Position = uProj * uView * wp;
     }`,
    `precision highp float;
     varying vec3 vNrm;
     varying vec3 vWorldPos;
     varying vec2 vUv;
     varying vec3 vLocalPos;
     varying vec3 vLocalNrm;
     varying vec3 vFaceSoftNrm;
     varying vec3 vHairUp;
     uniform sampler2D uTex;
     uniform int uShading; // 0=Genshin Cel-Lit (default), 2=solid(outline/hurtFlash), 4=unlit_albedo
     uniform int uTexLinear;
     uniform vec3 uSolidColor;
     uniform vec3 uCamPos;
     uniform vec3 uSunDir;
     uniform vec3 uSunCol;
     uniform vec3 uHemiSky;
     uniform vec3 uHemiGnd;
     uniform vec3 uFogCol;
     uniform vec3 uFogHorizonCol;
     uniform vec4 uFogParams;
     vec3 srgbToLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
     vec3 linearToSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }
     vec3 acesFilmic(vec3 x) {
       const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
       return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
     }
     void main() {
       float dist = length(uCamPos - vWorldPos);
       float fog = smoothstep(uFogParams.x, uFogParams.y, dist) * uFogParams.z;
       float elevBlend = clamp((vWorldPos.y - uCamPos.y + 8.0) / 36.0, 0.0, 1.0);
       vec3 fogCol = mix(uFogCol, uFogHorizonCol, elevBlend * 0.55);

       if (uShading == 2) {
         // Warm espresso-plum outline (or hurtFlash) softly blended with atmospheric depth
         gl_FragColor = vec4(mix(uSolidColor, fogCol, fog * 0.50), 1.0);
         return;
       }

       vec3 texRaw = texture2D(uTex, vUv).rgb;
       if (uShading == 4) {
         // Exact Unlit Albedo preserved bit-for-bit per chibi-3d-character-style
         gl_FragColor = vec4((uTexLinear == 1) ? linearToSrgb(texRaw) : texRaw, 1.0);
         return;
       }

       vec3 albedo = (uTexLinear == 1) ? texRaw : srgbToLinear(texRaw);
       float luma = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
       vec3 N = normalize(vNrm);
       vec3 V = normalize(uCamPos - vWorldPos);
       vec3 L = normalize(uSunDir);
       vec3 ln = normalize(vLocalNrm);

       // 1. Anatomical Region Masks (Face + Hair Crown Angel-Ring)
       float faceY = smoothstep(0.94, 1.08, vLocalPos.y) * (1.0 - smoothstep(1.50, 1.66, vLocalPos.y));
       float faceZ = smoothstep(0.06, 0.24, vLocalPos.z) * smoothstep(0.05, 0.42, ln.z);
       float faceMask = faceY * faceZ;

       float darkHair = 1.0 - smoothstep(0.14, 0.28, luma);
       float crownZone = smoothstep(1.36, 1.56, vLocalPos.y);
       float backHairZone = smoothstep(0.60, 0.88, vLocalPos.y) * smoothstep(0.04, -0.14, vLocalPos.z);
       float hairMask = clamp(max(crownZone, backHairZone * 0.75) * darkHair, 0.0, 1.0);
       float angelZone = smoothstep(1.42, 1.60, vLocalPos.y) * (1.0 - smoothstep(1.86, 1.97, vLocalPos.y)) * darkHair;

       // 2. Face-Area Normal Softening (prevents dark nose/chin bands)
       vec3 Nshade = normalize(mix(N, normalize(vFaceSoftNrm), faceMask * 0.82));
       float ndl = dot(Nshade, L);

       // 3. Soft 2-Tone Genshin Cel Shadow Ramp with Warm-Lilac / Peach Shadow Tint
       float celBody = smoothstep(-0.08, 0.16, ndl);
       float celFace = smoothstep(-0.55, 0.25, ndl) * 0.35 + 0.65;
       float cel = mix(celBody, celFace, faceMask);

       vec3 shadowPeach = vec3(0.76, 0.61, 0.64);
       vec3 shadowLilac = mix(vec3(0.62, 0.57, 0.69), uHemiSky * 0.92 + vec3(0.24, 0.18, 0.24), 0.38);
       vec3 shadowTint = mix(shadowLilac, shadowPeach, faceMask * 0.85);
       vec3 litKey = mix(vec3(1.00, 0.99, 0.97), uSunCol, 0.38) * 1.12;

       // Subtle Genshin terminator subsurface blush band along shadow boundary
       float sssBand = smoothstep(-0.14, 0.04, ndl) * (1.0 - smoothstep(0.04, 0.24, ndl)) * (1.0 - faceMask * 0.5);
       vec3 sssCol = vec3(0.16, 0.06, 0.05) * sssBand * (1.0 - hairMask * 0.7);

       float hemi = 0.5 + 0.5 * Nshade.y;
       vec3 bounce = mix(uHemiGnd * 0.35, uHemiSky * 0.42, hemi);
       vec3 diffLight = mix(shadowTint + bounce * 0.35, litKey + bounce * 0.18, cel) + sssCol;

       // 4. Silky Warm Chestnut-Gold "Angel-Ring" Hair Sheen (subtle, smooth, zero sawtooth!)
       vec3 H = normalize(L + V);
       float safeZ = abs(vLocalPos.z) < 0.0001 ? 0.0001 : vLocalPos.z;
       float strandShift = sin(atan(vLocalPos.x, safeZ) * 14.0 + vLocalPos.y * 5.0) * 0.028;
       vec3 tRaw = vHairUp - N * dot(vHairUp, N);
       vec3 T = (dot(tRaw, tRaw) > 0.0001) ? normalize(tRaw) : normalize(cross(N, vec3(1.0, 0.0, 0.0)));
       vec3 Tshift = normalize(T + N * (strandShift - 0.14));
       float tdoth = dot(Tshift, H);
       float sinTH = sqrt(max(0.0, 1.0 - tdoth * tdoth));
       float ringPrimary = smoothstep(0.84, 0.985, sinTH) * smoothstep(-0.10, 0.35, dot(N, V));
       float ringSoft = pow(max(sinTH, 0.0001), 10.0) * 0.20;
       vec3 hairSpec = mix(vec3(0.92, 0.74, 0.58), uSunCol, 0.35) * (ringPrimary * 0.14 + ringSoft * 0.10) * angelZone * (0.45 + 0.55 * cel);

       // Subtle fabric specular on outfit (excluded from skin & hair)
       float clothSpec = pow(max(dot(N, H), 0.0001), 28.0) * 0.055 * (1.0 - faceMask) * (1.0 - hairMask) * cel;

       // 5. Biome-Tinted Backlit Fresnel Rim Glow (crisp anime silhouette pop)
       float ndv = max(dot(N, V), 0.0);
       float rimFactor = smoothstep(0.52, 0.86, 1.0 - ndv);
       float rimBias = clamp(0.45 + 0.55 * (dot(N, L) * 0.5 + 0.5), 0.0, 1.0) * (0.65 + 0.35 * hemi);
       vec3 rimTint = mix(uSunCol, uHemiSky * 1.45 + vec3(0.18), 0.35);
       vec3 rimGlow = rimTint * rimFactor * rimBias * mix(0.24, 0.11, faceMask);

       vec3 linCol = albedo * diffLight + hairSpec + vec3(clothSpec) + rimGlow;
       vec3 col = linearToSrgb(acesFilmic(linCol * 1.04));
       // Gentle 45% atmospheric perspective keeps heroes crisp at gameplay distance
       col = mix(col, fogCol, fog * 0.45);
       gl_FragColor = vec4(col, 1.0);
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
    uSunDir: gl.getUniformLocation(chibiProg, "uSunDir"),
    uSunCol: gl.getUniformLocation(chibiProg, "uSunCol"),
    uHemiSky: gl.getUniformLocation(chibiProg, "uHemiSky"),
    uHemiGnd: gl.getUniformLocation(chibiProg, "uHemiGnd"),
    uFogCol: gl.getUniformLocation(chibiProg, "uFogCol"),
    uFogHorizonCol: gl.getUniformLocation(chibiProg, "uFogHorizonCol"),
    uFogParams: gl.getUniformLocation(chibiProg, "uFogParams"),
  };

  // --- C. Genshin Painterly Biome World Shader (Biome-Aware Detail, Edge AO, ACES Rolloff & Mie Fog!) ---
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
     varying vec3 vLocalPos;
     void main() {
       vec4 wp = uModel * vec4(aPos, 1.0);
       vWorldPos = wp.xyz;
       vLocalPos = aPos;
       vNrm = normalize(mat3(uModel) * aNrm);
       vCol = aCol;
       gl_Position = uProj * uView * wp;
     }`,
    `precision highp float;
     varying vec3 vNrm;
     varying vec3 vCol;
     varying vec3 vWorldPos;
     varying vec3 vLocalPos;
     uniform vec3 uCamPos;
     uniform vec3 uTint;
     uniform vec3 uFogCol;
     uniform vec3 uFogHorizonCol;
     uniform vec4 uFogParams;
     uniform vec3 uHemiSky;
     uniform vec3 uHemiGnd;
     uniform vec3 uSunDir;
     uniform vec3 uSunCol;
     uniform float uAlpha;
     uniform float uUnlit;
     uniform float uTime;
     uniform float uBiomeId; // 0=forest, 1=desert, 2=arctic, 3=ocean
     vec3 srgbToLinear(vec3 c) { return c * c; }
     vec3 linearToSrgb(vec3 c) { return sqrt(max(c, vec3(0.0))); }
     vec3 acesFilmic(vec3 x) {
       const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
       return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
     }
     float triWave(float x) { float f = fract(x); return abs(f * 2.0 - 1.0); }
     void main() {
       vec3 base = clamp(vCol * uTint, 0.0, 1.0);
       // Fast unlit path for pure VFX (shadows, particles, selection rings, ping beacons)
       if (uUnlit >= 0.99) {
         gl_FragColor = vec4(base, uAlpha);
         return;
       }

       vec3 N = normalize(vNrm);
       vec3 V = normalize(uCamPos - vWorldPos);
       vec3 L = normalize(uSunDir);
       float topMask = smoothstep(0.62, 0.90, N.y);
       float sideMask = 1.0 - abs(N.y);

       // Fast macro painterly noise + drifting Genshin cumulus cloud shadows (2 trig ops total!)
       float nMacro = triWave(vWorldPos.x * 0.045 + triWave(vWorldPos.z * 0.038) * 0.42) * 0.55
                    + triWave(vWorldPos.z * 0.042 - vWorldPos.x * 0.029) * 0.45;
       vec2 cPos = vWorldPos.xz * 0.058 + vec2(-uTime * 0.042, uTime * 0.026);
       float cW1 = sin(cPos.x * 1.9 + cPos.y * 0.7) * cos(cPos.y * 1.7 - cPos.x * 0.6);
       float cW2 = triWave(cPos.x * 0.54 - cPos.y * 0.33 + 0.19);
       float cloudRaw = 0.65 * (0.5 + 0.5 * cW1) + 0.35 * cW2;
       // Soft dappled cloud shadow mask: 0.60 in passing cloud shade, 1.0 in open Teyvat sunlight
       float cloudSun = mix(0.60, 1.0, smoothstep(0.32, 0.68, cloudRaw));

       // Water basin detection (triggers automatically on Cider Lake, Glacial Fjord & Fontaine Lagoon)
       float waterMask = topMask * smoothstep(0.10, 0.24, base.b - base.r)
                                 * smoothstep(0.06, 0.20, base.g - base.r * 0.72);
       float waterSpec = 0.0;

       if (waterMask > 0.05) {
         // Crisp animated Genshin water caustics + flowing ripples + dancing sun-glint crests (zero trig!)
         float w1 = triWave(vWorldPos.x * 0.215 + uTime * 0.23 + triWave(vWorldPos.z * 0.18 - uTime * 0.15) * 0.32);
         float w2 = triWave(vWorldPos.z * 0.245 - uTime * 0.20 + triWave(vWorldPos.x * 0.17 + uTime * 0.14) * 0.32);
         float wc = w1 * w2;
         float caustic = wc * wc;
         vec3 shallowCol = mix(base, vec3(0.34, 0.80, 0.86), 0.36 * nMacro);
         vec3 waterCol = clamp(shallowCol + vec3(0.18, 0.34, 0.34) * caustic, 0.0, 1.0);
         float foam = smoothstep(0.76, 0.94, w1 * 0.6 + w2 * 0.4) * 0.24;
         waterCol = mix(waterCol, vec3(0.90, 0.98, 1.00), foam);
         base = mix(base, waterCol, waterMask);
         vec3 wN = normalize(vec3((w1 - 0.5) * 0.22, 1.0, (w2 - 0.5) * 0.22));
         vec3 wH = normalize(L + V);
         float nh = max(dot(wN, wH), 0.0);
         float nh2 = nh * nh;
         float nh4 = nh2 * nh2;
         float nh16 = (nh4 * nh4) * (nh4 * nh4);
         waterSpec = nh16 * 0.72 * waterMask * cloudSun;
       }

       // Per-Biome Genshin Painterly Surface Detail (fast triangle-wave harmonics, 0 pow!)
       if (uBiomeId < 0.5) {
         // BIOME 0: MONDSTADT WINDRISE — Painterly grass brushstrokes, golden clover & carved diagonal travertine strata
         float greenness = smoothstep(0.04, 0.16, base.g - max(base.r, base.b) * 0.90) * (1.0 - waterMask);
         float windWave = 0.5 + 0.5 * sin((vWorldPos.x - uTime * 0.95) * 0.42 + (vWorldPos.z - uTime * 0.52) * 0.30);
         float brush = triWave(vWorldPos.x * 0.44 + vWorldPos.z * 0.14 + triWave(vWorldPos.z * 0.33) * 0.22);
         vec3 grassShade = vec3(0.76, 0.92, 0.88);
         vec3 grassLit   = vec3(1.12, 1.08, 0.74);
         vec3 meadowTint = mix(grassShade, grassLit, clamp(windWave * 0.52 + nMacro * 0.30 + brush * 0.18, 0.0, 1.0));
         base = mix(base, clamp(base * meadowTint, 0.0, 1.0), topMask * greenness);
         // Fine golden clover & Windwheel Aster micro-flecks
         float clover = triWave(vWorldPos.x * 0.76 + triWave(vWorldPos.z * 0.62) * 0.35)
                      * triWave(vWorldPos.z * 0.72 - triWave(vWorldPos.x * 0.59) * 0.35);
         float cloverMask = smoothstep(0.84, 0.96, clover) * topMask * greenness;
         vec3 cloverCol = (fract(vWorldPos.x * 0.21 - vWorldPos.z * 0.17) > 0.45) ? vec3(0.96, 0.88, 0.48) : vec3(0.98, 0.72, 0.78);
         base = mix(base, cloverCol, cloverMask * 0.36);
         // Diagonal carved limestone strata + subtle warm sunlit rock bevel
         float strata = triWave(vWorldPos.y * 0.40 + (vWorldPos.x + vWorldPos.z) * 0.075 + nMacro * 0.38) * 2.0 - 1.0;
         float crag   = (triWave(vWorldPos.y * 0.98 - vWorldPos.x * 0.18) - 0.5) * 0.08;
         base = clamp(base * (1.0 + sideMask * (strata * 0.11 + crag - 0.02)), 0.0, 1.0);
         float mossCap = sideMask * smoothstep(0.68, 0.94, vLocalPos.y) * (1.0 - greenness);
         base = mix(base, vec3(0.32, 0.54, 0.24), mossCap * 0.28);
       } else if (uBiomeId < 1.5) {
         // BIOME 1: SUMERU DESERT — Sweeping diagonal wind-carved sand ripples + sandstone canyon strata
         float ripple = triWave(vWorldPos.x * 0.35 + vWorldPos.z * 0.20 + triWave(vWorldPos.z * 0.072) * 0.35);
         vec3 sandTone = mix(vec3(0.90, 0.82, 0.72), vec3(1.09, 1.03, 0.86), ripple * 0.68 + nMacro * 0.32);
         base = mix(base, clamp(base * sandTone, 0.0, 1.0), topMask * (1.0 - waterMask));
         float strata = triWave(vWorldPos.y * 0.49 + (vWorldPos.x - vWorldPos.z) * 0.056 + nMacro * 0.35) * 2.0 - 1.0;
         base = clamp(base * (1.0 + sideMask * (strata * 0.12 - 0.03)), 0.0, 1.0);
       } else if (uBiomeId < 2.5) {
         // BIOME 2: DRAGONSPINE ARCTIC — Luminous periwinkle snowdrifts + carved slate-blue glacier strata
         float drift = triWave(vWorldPos.x * 0.18 + vWorldPos.z * 0.11 + nMacro * 0.41);
         vec3 snowTone = mix(vec3(0.84, 0.90, 1.00), vec3(1.04, 1.04, 1.02), drift * 0.6 + nMacro * 0.4);
         base = mix(base, clamp(base * snowTone, 0.0, 1.0), topMask * (1.0 - waterMask));
         float iceFacet = triWave(vWorldPos.y * 0.46 + (vWorldPos.x + vWorldPos.z) * 0.088 + nMacro * 0.32) * 2.0 - 1.0;
         base = clamp(base * (1.0 + sideMask * (iceFacet * 0.11 - 0.02)), 0.0, 1.0);
       } else {
         // BIOME 3: FONTAINE OCEAN — Sunlit alabaster cliff strata + turquoise coastal sheen
         float sandRip = triWave(vWorldPos.x * 0.30 - vWorldPos.z * 0.21 + nMacro * 0.38);
         base = mix(base, clamp(base * mix(vec3(0.92, 0.95, 0.96), vec3(1.06, 1.04, 0.92), sandRip), 0.0, 1.0), topMask * (1.0 - waterMask));
         float strata = triWave(vWorldPos.y * 0.44 + (vWorldPos.x + vWorldPos.z) * 0.064 + nMacro * 0.35) * 2.0 - 1.0;
         base = clamp(base * (1.0 + sideMask * (strata * 0.10 - 0.02)), 0.0, 1.0);
       }

       // Crisp undercut contact AO + warm sunlit bevel along platform/cliff top rims
       float edgeDist = max(abs(vLocalPos.x), abs(vLocalPos.z));
       float edgeLip = topMask * smoothstep(0.42, 0.50, edgeDist) * (1.0 - waterMask);
       float underAo = mix(0.78, 1.0, smoothstep(-0.85, -0.08, N.y));
       float seamDark = sideMask * (1.0 - smoothstep(0.0, 0.14, abs(vLocalPos.y + 0.18))) * 0.10;

       // Linear-space Genshin 2-band cel-painterly diffuse + cool periwinkle-teal shadow tint + drifting cloud shadow
       vec3 albedo = srgbToLinear(base);
       float ndl = dot(N, L);
       float cel = mix(smoothstep(-0.18, 0.72, ndl), smoothstep(-0.04, 0.18, ndl), 0.40) * cloudSun;
       float hemi = 0.5 + 0.5 * N.y;
       vec3 coolShadowTint = mix(uHemiGnd * 0.78 + vec3(0.04, 0.07, 0.13), uHemiSky * 0.84 + vec3(0.02, 0.05, 0.10), hemi);
       float r1 = 1.0 - max(dot(N, V), 0.0);
       float r3 = r1 * r1 * r1;
       // Enhanced Fresnel sky reflection on Cider Lake / Lagoon water surfaces
       vec3 waterFresnel = mix(uFogCol, uHemiSky * 1.35, 0.5) * r3 * 0.55 * waterMask;
       float rim = r3 * (0.060 + topMask * 0.032) * (1.0 - waterMask);

       vec3 linCol = albedo * (coolShadowTint + uSunCol * (cel * 0.68)) * (underAo - seamDark)
                   + uSunCol * (rim + edgeLip * 0.065 + waterSpec) + waterFresnel;
       vec3 col = linearToSrgb(acesFilmic(linCol * 1.06));

       // Smooth emissive blend for glowing lanterns, crystals, puzzle runes & Red String (0 < uUnlit < 0.99)
       if (uUnlit > 0.001) {
         col = mix(col, clamp(base * 1.08, 0.0, 1.0), clamp(uUnlit, 0.0, 1.0));
       }

       // Unified Cerulean-Teal Atmospheric Perspective with warm sun-aligned Mie forward scatter
       float dist = length(uCamPos - vWorldPos);
       float fog = smoothstep(uFogParams.x, uFogParams.y, dist) * uFogParams.z;
       float elevBlend = clamp((vWorldPos.y - uCamPos.y + 8.0) / 36.0, 0.0, 1.0);
       float sa1 = max(dot(-V, L), 0.0);
       float sa2 = sa1 * sa1;
       float sunAlign = sa2 * sa2;
       vec3 fogCol = mix(uFogCol, uFogHorizonCol, elevBlend * 0.58) + uSunCol * sunAlign * 0.15;
       col = mix(col, fogCol, fog * (1.0 - clamp(uUnlit, 0.0, 1.0) * 0.55));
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
    uFogHorizonCol: gl.getUniformLocation(worldProg, "uFogHorizonCol"),
    uFogParams: gl.getUniformLocation(worldProg, "uFogParams"),
    uHemiSky: gl.getUniformLocation(worldProg, "uHemiSky"),
    uHemiGnd: gl.getUniformLocation(worldProg, "uHemiGnd"),
    uSunDir: gl.getUniformLocation(worldProg, "uSunDir"),
    uSunCol: gl.getUniformLocation(worldProg, "uSunCol"),
    uAlpha: gl.getUniformLocation(worldProg, "uAlpha"),
    uUnlit: gl.getUniformLocation(worldProg, "uUnlit"),
    uTime: gl.getUniformLocation(worldProg, "uTime"),
    uBiomeId: gl.getUniformLocation(worldProg, "uBiomeId"),
  };

  // --- D. Genshin Chibi 3D Prop Shader (Colored Distance-Faded Hairlines + Translucent Sakura Canopy SSS Glow!) ---
  const propProg = createProgram(
    `attribute vec3 aPos;
     attribute vec3 aNrm;
     attribute vec3 aCol;
     uniform mat4 uProj;
     uniform mat4 uView;
     uniform mat4 uModel;
     uniform float uOutline;
     uniform vec3 uCamPos;
     uniform float uIsFoliage;
     varying vec3 vNrm;
     varying vec3 vCol;
     varying vec3 vWorldPos;
     varying float vLocalY;
     varying float vIsOutline;
     void main() {
       vec4 wp0 = uModel * vec4(aPos, 1.0);
       float dist = length(uCamPos - wp0.xyz);
       // Smoothly fade prop outlines to 0 by 28m & keep foliage canopy tops airy (zero black blotches!)
       float distFade = 1.0 - smoothstep(14.0, 28.0, dist);
       float canopyAtten = 1.0 - uIsFoliage * smoothstep(0.40, 0.74, aPos.y) * 0.55;
       float effOutline = uOutline * distFade * canopyAtten;
       vec4 wp = uModel * vec4(aPos + aNrm * effOutline, 1.0);
       vWorldPos = wp.xyz;
       vNrm = normalize(mat3(uModel) * aNrm);
       vCol = aCol;
       vLocalY = aPos.y;
       vIsOutline = uOutline > 0.0 ? 1.0 : 0.0;
       gl_Position = uProj * uView * wp;
     }`,
    `precision highp float;
     varying vec3 vNrm;
     varying vec3 vCol;
     varying vec3 vWorldPos;
     varying float vLocalY;
     varying float vIsOutline;
     uniform vec3 uCamPos;
     uniform vec3 uTint;
     uniform vec3 uFogCol;
     uniform vec3 uFogHorizonCol;
     uniform vec4 uFogParams;
     uniform vec3 uHemiSky;
     uniform vec3 uHemiGnd;
     uniform vec3 uSunDir;
     uniform vec3 uSunCol;
     uniform vec3 uSolidColor;
     uniform int uShading;     // 0=Genshin Cel + Canopy SSS, 2=colored ink outline/flash, 4=unlit chibi albedo
     uniform float uIsFoliage; // 1.0 for trees/pines/corals, 0.0 for ruins/critters/bumpers
     vec3 srgbToLinear(vec3 c) { return c * c; }
     vec3 linearToSrgb(vec3 c) { return sqrt(max(c, vec3(0.0))); }
     vec3 acesFilmic(vec3 x) {
       const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
       return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
     }
     void main() {
       vec3 V = normalize(uCamPos - vWorldPos);
       vec3 L1 = normalize(uSunDir);
       float dist = length(uCamPos - vWorldPos);
       float fog = smoothstep(uFogParams.x, uFogParams.y, dist) * uFogParams.z;
       float elevBlend = clamp((vWorldPos.y - uCamPos.y + 8.0) / 36.0, 0.0, 1.0);
       float sa1 = max(dot(-V, L1), 0.0);
       float sa2 = sa1 * sa1;
       float sunAlign = sa2 * sa2;
       vec3 fogCol = mix(uFogCol, uFogHorizonCol, elevBlend * 0.60) + uSunCol * sunAlign * 0.14;

       if (uShading == 2) {
         // Colored Genshin ink outlines (warm plum-rose on sakura, umber on bark) vs pure flashCol when vIsOutline == 0
         vec3 inkCol = vIsOutline > 0.5
           ? mix(uSolidColor, vCol * 0.48, uIsFoliage > 0.5 ? 0.62 : 0.35)
           : uSolidColor;
         gl_FragColor = vec4(mix(inkCol, fogCol, fog), 1.0);
         return;
       }

       vec3 base = vCol * uTint;
       vec3 N = normalize(vNrm);
       if (uIsFoliage > 0.5 && vLocalY > 0.42) {
         float fluma = dot(base, vec3(0.299, 0.587, 0.114));
         float darkBlotch = (1.0 - smoothstep(0.14, 0.34, fluma)) * smoothstep(0.42, 0.62, vLocalY);
         vec3 sakuraLift = mix(vec3(0.76, 0.58, 0.68), vec3(0.94, 0.75, 0.83), smoothstep(0.0, 0.5, N.y));
         base = mix(base, sakuraLift, darkBlotch * 0.84);
       }
       if (uShading == 4) {
         float bounce = (0.5 + 0.5 * N.y) * 0.08;
         vec3 styled = mix(base, base * (0.94 + uHemiSky * 0.22), bounce);
         gl_FragColor = vec4(mix(styled, fogCol, fog), 1.0);
         return;
       }

       vec3 albedo = srgbToLinear(base);
       float ndl = dot(N, L1);
       float hemi = 0.5 + 0.5 * N.y;

       // 1. Soft 2-Tone Genshin Cel Ramp with Chromatic Lavender-Sky Shadow Tint
       float cel = smoothstep(-0.14, 0.24, ndl);
       vec3 shadowCol = mix(uHemiGnd * 0.76 + vec3(0.08, 0.06, 0.12), uHemiSky * 0.88, hemi);
       vec3 litKey = mix(vec3(1.0, 0.99, 0.96), uSunCol, 0.42) * 1.10;
       vec3 diffLight = mix(shadowCol, litKey + uHemiSky * 0.18, cel);

       // 2. Warm Sunlit Canopy Subsurface Translucency Glow (fast zero-pow math!)
       float canopyMask = uIsFoliage * smoothstep(0.35, 0.65, vLocalY);
       float bt1 = max(dot(V, -L1), 0.0);
       float backTrans = (bt1 * bt1) * 0.62 + smoothstep(-0.25, 0.65, ndl) * 0.38;
       float rim1 = 1.0 - max(dot(N, V), 0.0);
       float rim2 = rim1 * rim1;
       vec3 sssTint = mix(albedo * vec3(1.42, 1.14, 1.20), uSunCol * albedo * 1.55, 0.45);
       vec3 canopyGlow = sssTint * (backTrans * 0.36 + rim2 * 0.22) * canopyMask;

       // 3. Soft Sunlit Specular & Biome Rim (fast multiply chain)
       vec3 H1 = normalize(L1 + V);
       float nh2 = max(dot(N, H1), 0.0); nh2 *= nh2;
       float nh4 = nh2 * nh2;
       float nh16 = (nh4 * nh4) * (nh4 * nh4);
       float spec = nh16 * 0.045 * (1.0 - canopyMask * 0.8) * cel;
       float fres = (rim2 * rim1) * (0.085 + canopyMask * 0.04);

       vec3 linCol = albedo * diffLight + canopyGlow + uSunCol * (spec + fres);
       vec3 col = linearToSrgb(acesFilmic(linCol * 1.05));
       gl_FragColor = vec4(mix(col, fogCol, fog), 1.0);
     }`
  );
  const pLoc = {
    aPos: gl.getAttribLocation(propProg, "aPos"),
    aNrm: gl.getAttribLocation(propProg, "aNrm"),
    aCol: gl.getAttribLocation(propProg, "aCol"),
    uProj: gl.getUniformLocation(propProg, "uProj"),
    uView: gl.getUniformLocation(propProg, "uView"),
    uModel: gl.getUniformLocation(propProg, "uModel"),
    uOutline: gl.getUniformLocation(propProg, "uOutline"),
    uCamPos: gl.getUniformLocation(propProg, "uCamPos"),
    uTint: gl.getUniformLocation(propProg, "uTint"),
    uFogCol: gl.getUniformLocation(propProg, "uFogCol"),
    uFogHorizonCol: gl.getUniformLocation(propProg, "uFogHorizonCol"),
    uFogParams: gl.getUniformLocation(propProg, "uFogParams"),
    uHemiSky: gl.getUniformLocation(propProg, "uHemiSky"),
    uHemiGnd: gl.getUniformLocation(propProg, "uHemiGnd"),
    uSunDir: gl.getUniformLocation(propProg, "uSunDir"),
    uSunCol: gl.getUniformLocation(propProg, "uSunCol"),
    uSolidColor: gl.getUniformLocation(propProg, "uSolidColor"),
    uShading: gl.getUniformLocation(propProg, "uShading"),
    uIsFoliage: gl.getUniformLocation(propProg, "uIsFoliage"),
  };

  // Unified Teyvat Biome Atmospheric Perspective Presets (Mondstadt, Sumeru, Dragonspine, Fontaine)
  const BIOME_ATMO_EXT = {
    forest: {
      fogHorizonCol: new Float32Array([0.80, 0.93, 0.96]),
      horizonGlow:   new Float32Array([1.00, 0.96, 0.84]),
      fogParams:     new Float32Array([48.0, 158.0, 0.88, 0.55]),
      hemiSky:       new Float32Array([0.46, 0.64, 0.82]),
      hemiGnd:       new Float32Array([0.22, 0.30, 0.32]),
      sunDir:        new Float32Array([0.42, 0.84, 0.36]),
    },
    desert: {
      fogHorizonCol: new Float32Array([0.98, 0.88, 0.70]),
      horizonGlow:   new Float32Array([1.00, 0.90, 0.70]),
      fogParams:     new Float32Array([54.0, 166.0, 0.84, 0.55]),
      hemiSky:       new Float32Array([0.60, 0.56, 0.52]),
      hemiGnd:       new Float32Array([0.36, 0.27, 0.21]),
      sunDir:        new Float32Array([0.55, 0.78, 0.30]),
    },
    arctic: {
      fogHorizonCol: new Float32Array([0.84, 0.92, 1.00]),
      horizonGlow:   new Float32Array([0.88, 0.95, 1.00]),
      fogParams:     new Float32Array([52.0, 164.0, 0.86, 0.55]),
      hemiSky:       new Float32Array([0.52, 0.60, 0.76]),
      hemiGnd:       new Float32Array([0.28, 0.34, 0.48]),
      sunDir:        new Float32Array([0.36, 0.72, 0.58]),
    },
    ocean: {
      fogHorizonCol: new Float32Array([0.82, 0.96, 0.97]),
      horizonGlow:   new Float32Array([0.92, 0.98, 0.94]),
      fogParams:     new Float32Array([56.0, 170.0, 0.85, 0.55]),
      hemiSky:       new Float32Array([0.50, 0.66, 0.74]),
      hemiGnd:       new Float32Array([0.22, 0.34, 0.44]),
      sunDir:        new Float32Array([0.44, 0.84, 0.34]),
    },
  };

  // =========================================================================
  // 3. UNPACK RIGGED & ANIMATED CHIBI CHARACTERS (2-BYTE ALIGNED)
  // =========================================================================
  function decodeEmbeddedBase64(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function fetchGunzip(url) {
    const emb = typeof window !== "undefined" && window.__EMBEDDED_ASSETS__ && window.__EMBEDDED_ASSETS__[url];
    if (emb) {
      const gzBytes = decodeEmbeddedBase64(emb);
      const ab = await new Response(new Response(gzBytes).body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      return new Uint8Array(ab);
    }
    const resp = await fetch(url);
    if (!resp.ok) throw new Error("Failed to load " + url + " (" + resp.status + ")");
    const ab = await new Response(resp.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    return new Uint8Array(ab);
  }
  async function fetchJsonAsset(url) {
    const emb = typeof window !== "undefined" && window.__EMBEDDED_ASSETS__ && window.__EMBEDDED_ASSETS__[url];
    if (emb) return typeof emb === "string" ? JSON.parse(emb) : emb;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error("Failed to load " + url + " (" + resp.status + ")");
    return await resp.json();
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
    // Await WebP decode before resolving so characters never flash untextured beige (BUG-010)
    await new Promise((resolve) => {
      let settled = false;
      const done = () => { if (!settled) { settled = true; resolve(); } };
      const timer = setTimeout(done, 6000);
      const img = new Image();
      img.onload = async () => {
        try { if (img.decode) await img.decode(); } catch (e) {}
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, texInternalFmt, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (anisoExt && maxAniso > 1) gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
        clearTimeout(timer);
        done();
      };
      img.onerror = () => { clearTimeout(timer); done(); };
      const webpKey = `assets/${key}.webp`;
      const embWebp = typeof window !== "undefined" && window.__EMBEDDED_ASSETS__ && window.__EMBEDDED_ASSETS__[webpKey];
      img.src = embWebp ? ("data:image/webp;base64," + embWebp) : webpKey;
    });

    return { bPos, bNrm, bUv, bBIdx, bBWgt, bOw, bIdx: bIdxE, iCount, tex, skin, anims };
  }

  const META = await fetchJsonAsset("assets/meta.json");
  const [girlMesh, boyMesh] = await Promise.all([
    loadChibiStatic("girl", META.girl),
    loadChibiStatic("boy", META.boy),
  ]);
  const chibiMeshes = { girl: girlMesh, boy: boyMesh };

  // Load generated Chibi-style 3D Environments, Cute Animals & Biome Obstacles (assets/world/)
  const WORLD_MESHES = {};
  async function loadWorldAsset(key, meta) {
    const raw = await fetchGunzip(`assets/world/${key}.bin.gz`);
    const vCount = meta.vCount, iCount = meta.iCount;
    let off = 0;
    const posQ = new Uint16Array(raw.buffer, off, vCount * 3); off += vCount * 6;
    const idx  = new Uint16Array(raw.buffer, off, iCount);     off += iCount * 2;
    const nrmQ = new Int8Array(raw.buffer, off, vCount * 3);   off += vCount * 3;
    const colQ = new Uint8Array(raw.buffer, off, vCount * 3);  off += vCount * 3;

    const pos = new Float32Array(vCount * 3);
    const nrm = new Float32Array(vCount * 3);
    const col = new Float32Array(vCount * 3);
    const [mx, my, mz] = meta.pMin;
    const [sx, sy, sz] = meta.pScale;
    const inv16 = 1.0 / 65535.0, inv7 = 1.0 / 127.0, inv8 = 1.0 / 255.0;
    for (let i = 0; i < vCount; i++) {
      const i3 = i * 3;
      pos[i3]     = mx + posQ[i3]   * inv16 * sx;
      pos[i3 + 1] = my + posQ[i3+1] * inv16 * sy;
      pos[i3 + 2] = mz + posQ[i3+2] * inv16 * sz;
      nrm[i3]     = nrmQ[i3]   * inv7;
      nrm[i3 + 1] = nrmQ[i3+1] * inv7;
      nrm[i3 + 2] = nrmQ[i3+2] * inv7;
      col[i3]     = colQ[i3]   * inv8;
      col[i3 + 1] = colQ[i3+1] * inv8;
      col[i3 + 2] = colQ[i3+2] * inv8;
    }
    const bPos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    const bNrm = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bNrm); gl.bufferData(gl.ARRAY_BUFFER, nrm, gl.STATIC_DRAW);
    const bCol = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bCol); gl.bufferData(gl.ARRAY_BUFFER, col, gl.STATIC_DRAW);
    const bIdx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    return { bPos, bNrm, bCol, bIdx, iCount, worldH: meta.worldH || 1.5, radius: meta.radius || 0.7 };
  }
  try {
    const wm = await fetchJsonAsset("assets/world/world_meta.json");
    if (wm) {
      await Promise.all(Object.keys(wm).map(async (k) => {
        try { WORLD_MESHES[k] = await loadWorldAsset(k, wm[k]); } catch (e) { console.warn("World mesh skip:", k, e); }
      }));
    }
  } catch (e) { console.warn("World asset manifest unavailable:", e); }

  // --- Skeletal Animation Evaluator (glTF 2.0 TRS + Quaternion + Zero-GC Cross-Fade) ---
  const NUM_BONES = 44;
  function createPoseScratch() {
    return {
      T: Array.from({ length: NUM_BONES }, () => [0, 0, 0]),
      R: Array.from({ length: NUM_BONES }, () => [0, 0, 0, 1]),
      S: Array.from({ length: NUM_BONES }, () => [1, 1, 1]),
    };
  }
  const _poseA = createPoseScratch();
  const _poseB = createPoseScratch();
  function sampleRigPose(mesh, clipName, timeSec, dst) {
    const skin = mesh.skin;
    const T = dst.T, R = dst.R, S = dst.S;
    for (let i = 0; i < NUM_BONES; i++) {
      const rt = skin.restT[i], rr = skin.restR[i], rs = skin.restS[i];
      T[i][0] = rt[0]; T[i][1] = rt[1]; T[i][2] = rt[2];
      R[i][0] = rr[0]; R[i][1] = rr[1]; R[i][2] = rr[2]; R[i][3] = rr[3];
      S[i][0] = rs[0]; S[i][1] = rs[1]; S[i][2] = rs[2];
    }
    const clip = mesh.anims[clipName] || mesh.anims.Idle;
    if (!clip) return dst;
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
    return dst;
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
  const skinTmpWorld = Array.from({ length: NUM_BONES }, () => new Float32Array(16));
  const skinTmpMat = new Float32Array(16);
  function computeSkinMatrices(mesh, ctrl, outBuf) {
    const pose = sampleRigPose(mesh, ctrl.clip, ctrl.time, _poseA);
    if (ctrl.blend < 1.0 && ctrl.prevClip !== ctrl.clip) {
      const prev = sampleRigPose(mesh, ctrl.prevClip, ctrl.prevTime, _poseB);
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
    const out = outBuf || new Float32Array(NUM_BONES * 16);
    const parents = mesh.skin.parents;
    const ibms = mesh.skin.ibm;
    for (let i = 0; i < NUM_BONES; i++) {
      const p = parents[i];
      if (p >= 0) {
        mat4FromTRSQuat(pose.T[i], pose.R[i], pose.S[i], _mSkinLocal);
        mat4Mul(skinTmpWorld[p], _mSkinLocal, skinTmpWorld[i]);
      } else {
        mat4FromTRSQuat(pose.T[i], pose.R[i], pose.S[i], skinTmpWorld[i]);
      }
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
    // 1. Forest Grass Island (Authentic Mondstadt sage-olive meadow + overhanging mossy turf eaves + beveled travertine cliff)
    grass_island: (() => {
      const m = createMeshBuilder();
      const gSun = [0.39, 0.58, 0.24], gMid = [0.29, 0.48, 0.21], gLip = [0.23, 0.41, 0.20];
      const rockTop = [0.74, 0.68, 0.56], rockMid = [0.59, 0.54, 0.46], rockShade = [0.43, 0.44, 0.49];
      // Primary beveled turf crown (tapers slightly outward at bottom for sculpted overhanging eave)
      m.addTaperedBox(0, -0.075, 0, 1.01, 0.15, 1.01, 1.03, gSun, gMid, gLip);
      // Organic staggered mossy overhang tufts wrapping ALL 4 edges (kills razor-box silhouette!)
      m.addTaperedBox(-0.14, -0.19,  0.485, 0.56, 0.10, 0.09, 0.82, gMid, gLip, gLip);
      m.addTaperedBox( 0.26, -0.17,  0.485, 0.34, 0.07, 0.08, 0.80, gMid, gLip, gLip);
      m.addTaperedBox( 0.14, -0.19, -0.485, 0.56, 0.10, 0.09, 0.82, gMid, gLip, gLip);
      m.addTaperedBox(-0.26, -0.17, -0.485, 0.34, 0.07, 0.08, 0.80, gMid, gLip, gLip);
      m.addTaperedBox( 0.485, -0.18, -0.10, 0.09, 0.09, 0.54, 0.82, gMid, gLip, gLip);
      m.addTaperedBox(-0.485, -0.18,  0.10, 0.09, 0.09, 0.54, 0.82, gMid, gLip, gLip);
      // 2-tier weathered warm Mondstadt travertine terraced cliff skirt (stepped bevel + tapered stone base)
      m.addTaperedBox(0, -0.34, 0, 0.96, 0.38, 0.96, 0.90, rockTop, rockTop, rockMid);
      m.addTaperedBox(0, -0.76, 0, 0.88, 0.48, 0.88, 0.72, rockMid, rockMid, rockShade);
      return m.build();
    })(),
    // 2. Desert Sandstone Island (Sumeru sculpted golden-ochre dune bevel + carved turquoise-gold frieze + layered terracotta strata)
    sand_island: (() => {
      const m = createMeshBuilder();
      const sSun = [0.86, 0.73, 0.48], sSide = [0.76, 0.59, 0.36], sBot = [0.64, 0.47, 0.29];
      const ruTurq = [0.24, 0.64, 0.66], ruTurqS = [0.18, 0.50, 0.56];
      const tRock = [0.78, 0.56, 0.36], tMid = [0.66, 0.44, 0.28], tShade = [0.50, 0.34, 0.26];
      m.addTaperedBox(0, -0.085, 0, 1.01, 0.17, 1.01, 1.02, sSun, sSide, sBot);
      // Carved Sumeru desert-ruin turquoise trim collar
      m.addBox(0, -0.21, 0, 0.97, 0.075, 0.97, ruTurq, ruTurqS, ruTurqS);
      // Stepped red-ochre sandstone cliff strata
      m.addTaperedBox(0, -0.44, 0, 0.94, 0.38, 0.94, 0.88, tRock, tMid, tShade);
      m.addTaperedBox(0, -0.80, 0, 0.84, 0.40, 0.84, 0.72, tMid, tShade, tShade);
      return m.build();
    })(),
    // 3. Arctic Glacier Ice Island (Dragonspine snowdrift eave + slate-indigo alpine granite + sculpted glacial icicles)
    ice_island: (() => {
      const m = createMeshBuilder();
      const snowT = [0.89, 0.94, 0.99], snowS = [0.74, 0.85, 0.96], snowB = [0.58, 0.74, 0.90];
      const slateT = [0.44, 0.54, 0.68], slateM = [0.34, 0.44, 0.58], slateB = [0.24, 0.33, 0.48];
      m.addTaperedBox(0, -0.08, 0, 1.02, 0.16, 1.02, 1.03, snowT, snowS, snowB);
      // Sculpted Dragonspine frost icicles tucked under snowdrifts
      for (const sx of [-0.32, 0.04, 0.34]) {
        m.addTaperedBox(sx, -0.28,  0.47, 0.07, 0.28, 0.06, 0.10, snowT, [0.58, 0.84, 0.98], [0.38, 0.68, 0.90]);
        m.addTaperedBox(sx, -0.28, -0.47, 0.07, 0.28, 0.06, 0.10, snowT, [0.58, 0.84, 0.98], [0.38, 0.68, 0.90]);
      }
      // Steep faceted Dragonspine alpine slate-ice rock base
      m.addTaperedBox(0, -0.42, 0, 0.94, 0.42, 0.94, 0.86, slateT, slateM, slateB);
      m.addTaperedBox(0, -0.80, 0, 0.82, 0.40, 0.82, 0.66, slateM, slateB, [0.18, 0.26, 0.40]);
      return m.build();
    })(),
    // 4. Ocean Coral Reef Island (Fontaine warm sunlit coastal sand + pale alabaster limestone + turquoise reef skirt)
    coral_island: (() => {
      const m = createMeshBuilder();
      const sandT = [0.92, 0.86, 0.68], sandS = [0.84, 0.76, 0.56], sandB = [0.74, 0.66, 0.48];
      const limeT = [0.78, 0.82, 0.78], limeS = [0.64, 0.72, 0.72];
      const reefT = [0.20, 0.64, 0.72], reefM = [0.14, 0.52, 0.62], reefB = [0.10, 0.38, 0.50];
      m.addTaperedBox(0, -0.08, 0, 1.01, 0.16, 1.01, 1.02, sandT, sandS, sandB);
      m.addBox(0, -0.20, 0, 0.97, 0.08, 0.97, limeT, limeS, limeS);
      m.addTaperedBox(0, -0.44, 0, 0.93, 0.38, 0.93, 0.86, reefT, reefM, reefB);
      m.addTaperedBox(0, -0.80, 0, 0.82, 0.40, 0.82, 0.68, reefM, reefB, [0.08, 0.30, 0.42]);
      return m.build();
    })(),
    // 5. Timber Wood Bridge (individual wooden slats + side timber rails!)
    wood_bridge: (() => {
      const m = createMeshBuilder();
      m.addBox(0, -0.14, 0, 0.96, 0.24, 1.0, [0.72, 0.50, 0.28], [0.58, 0.38, 0.20], [0.46, 0.30, 0.16]);
      for (let i = -3; i <= 3; i++) {
        m.addBox(0, -0.01, i * 0.135, 1.0, 0.06, 0.10, [0.88, 0.66, 0.42], [0.74, 0.52, 0.30], [0.60, 0.40, 0.22]);
      }
      m.addBox(-0.46, 0.10, 0, 0.08, 0.24, 1.0, [0.64, 0.42, 0.22], [0.54, 0.34, 0.18], [0.44, 0.28, 0.14]);
      m.addBox( 0.46, 0.10, 0, 0.08, 0.24, 1.0, [0.64, 0.42, 0.22], [0.54, 0.34, 0.18], [0.44, 0.28, 0.14]);
      return m.build();
    })(),
    // 6. Retractable Co-op Drawbridge (ornate stone-and-gold rune bridge with glowing side curbs!)
    drawbridge: (() => {
      const m = createMeshBuilder();
      m.addBox(0, -0.13, 0, 1.0, 0.24, 1.0, [0.96, 0.96, 0.98], [0.82, 0.84, 0.90], [0.68, 0.70, 0.78]);
      m.addBox(-0.44, 0.05, 0, 0.10, 0.14, 1.0, [1.0, 0.90, 0.50], [0.94, 0.78, 0.32], [0.82, 0.66, 0.24]);
      m.addBox( 0.44, 0.05, 0, 0.10, 0.14, 1.0, [1.0, 0.90, 0.50], [0.94, 0.78, 0.32], [0.82, 0.66, 0.24]);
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
        m.pushTri([0,0,0], [Math.cos(a1),0,Math.sin(a1)], [Math.cos(a0),0,Math.sin(a0)], [0.07, 0.08, 0.16]);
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
      // Delicate 4-point Genshin elemental diamond-star octahedron (apices at ±0.15, 0.13 waist at y=0)
      m.addTaperedBox(0,  0.075, 0, 0.01, 0.15, 0.01, 13.0, [1.0, 1.0, 1.0], [1.0, 0.99, 0.96], [0.95, 0.96, 1.0]);
      m.addTaperedBox(0, -0.075, 0, 0.13, 0.15, 0.13, 0.05, [1.0, 0.99, 0.96], [0.95, 0.96, 1.0], [0.90, 0.92, 1.0]);
      return m.build();
    })(),
    petal_mote: (() => {
      const m = createMeshBuilder();
      // Gently curved sakura petal / dandelion seed / snow flake silhouette
      m.pushTri([0, 0.02, 0.11], [-0.075, 0.0, 0.0], [0.075, 0.0, 0.0], [1.0, 1.0, 1.0]);
      m.pushTri([0, -0.01, -0.10], [0.075, 0.0, 0.0], [-0.075, 0.0, 0.0], [0.96, 0.94, 0.98]);
      m.pushTri([0, 0.02, 0.11], [0.075, 0.0, 0.0], [-0.075, 0.0, 0.0], [1.0, 1.0, 1.0]);
      m.pushTri([0, -0.01, -0.10], [-0.075, 0.0, 0.0], [0.075, 0.0, 0.0], [0.96, 0.94, 0.98]);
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
    // 27. Partner-Lock Energy Curtain (Impassable forcefield on locked gates, drawbridges, lifts, fans & portals!)
    lock_curtain: (() => {
      const m = createMeshBuilder();
      m.addBox(0, 0.5, 0, 1.0, 1.0, 0.14, [1, 1, 1], [1, 1, 1], [1, 1, 1]);
      return m.build();
    })(),
    // 28. Protective Crystal/Boulder Seal Cage (Seals levers & crates guarded behind unbroken Cracked Barriers!)
    lock_cage: (() => {
      const m = createMeshBuilder();
      m.addBox(0, 0.5, 0, 1.0, 1.0, 1.0, [1, 1, 1], [1, 1, 1], [1, 1, 1]);
      return m.build();
    })(),
    // 29-32. Grounded Biome Terraced Cliff Foundations (2-tier weathered strata ledges — ZERO flat boxes!)
    cliff_forest: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, -0.26, 0, 1.00, 0.52, 1.00, 1.12, [0.74, 0.68, 0.56], [0.60, 0.55, 0.46], [0.44, 0.45, 0.50]);
      m.addTaperedBox(0, -0.74, 0, 1.10, 0.52, 1.10, 1.16, [0.64, 0.58, 0.49], [0.52, 0.48, 0.44], [0.38, 0.40, 0.46]);
      m.addBox(0, -0.05, 0, 1.04, 0.10, 1.04, [0.32, 0.51, 0.22], [0.24, 0.42, 0.20], [0.18, 0.34, 0.18]);
      return m.build();
    })(),
    cliff_desert: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, -0.28, 0, 1.00, 0.56, 1.00, 1.14, [0.80, 0.58, 0.38], [0.68, 0.46, 0.30], [0.52, 0.35, 0.26]);
      m.addTaperedBox(0, -0.76, 0, 1.12, 0.48, 1.12, 1.16, [0.72, 0.50, 0.32], [0.60, 0.40, 0.26], [0.46, 0.30, 0.22]);
      m.addBox(0, -0.32, 0, 1.09, 0.10, 1.09, [0.88, 0.74, 0.48], [0.76, 0.58, 0.36], [0.62, 0.44, 0.28]);
      return m.build();
    })(),
    cliff_arctic: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, -0.26, 0, 1.00, 0.52, 1.00, 1.10, [0.44, 0.54, 0.68], [0.34, 0.44, 0.58], [0.24, 0.34, 0.48]);
      m.addTaperedBox(0, -0.74, 0, 1.08, 0.52, 1.08, 1.14, [0.36, 0.48, 0.64], [0.26, 0.38, 0.54], [0.18, 0.28, 0.44]);
      m.addBox(0, -0.04, 0, 1.04, 0.08, 1.04, [0.86, 0.94, 0.99], [0.70, 0.84, 0.96], [0.54, 0.72, 0.90]);
      return m.build();
    })(),
    cliff_ocean: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, -0.28, 0, 1.00, 0.56, 1.00, 1.12, [0.72, 0.78, 0.76], [0.44, 0.64, 0.68], [0.16, 0.48, 0.58]);
      m.addTaperedBox(0, -0.76, 0, 1.10, 0.48, 1.10, 1.16, [0.20, 0.60, 0.68], [0.14, 0.46, 0.56], [0.08, 0.32, 0.44]);
      m.addBox(0, -0.24, 0, 1.06, 0.09, 1.06, [0.82, 0.84, 0.80], [0.68, 0.74, 0.74], [0.54, 0.64, 0.66]);
      return m.build();
    })(),
    // 33. Rooftop Architectural Support Column (grounds overlapping 2nd-story decks cleanly!)
    rooftop_pillar: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, -0.5, 0, 0.42, 0.50, 1.0, 10, [1, 1, 1], [0.86, 0.86, 0.90], [0.70, 0.72, 0.78]);
      m.addBox(0, -0.05, 0, 1.15, 0.10, 1.15, [1, 1, 1], [0.90, 0.90, 0.94], [0.76, 0.78, 0.84]);
      m.addBox(0, -0.95, 0, 1.22, 0.10, 1.22, [0.94, 0.94, 0.98], [0.82, 0.82, 0.88], [0.68, 0.70, 0.76]);
      return m.build();
    })(),
    // 34-37. Sculpted Natural Biome Rolling Foothills (Mondstadt, Sumeru, Dragonspine, Fontaine)
    ridge_forest: (() => {
      const m = createMeshBuilder();
      const rT = [0.72, 0.66, 0.56], rM = [0.58, 0.54, 0.46], rB = [0.44, 0.46, 0.52];
      const g1 = [0.36, 0.56, 0.24], g2 = [0.28, 0.46, 0.21], g3 = [0.42, 0.61, 0.26];
      // Asymmetric weathered travertine foothill base + sloping terraced meadow shoulders (zero squashed spheres!)
      m.addTaperedBox(0, 0.34, 0, 1.02, 0.68, 1.02, 1.14, rT, rM, rB);
      m.addTaperedBox(-0.12, 0.72, -0.06, 0.88, 0.24, 0.90, 1.12, g1, g2, rM);
      m.addTaperedBox( 0.16, 0.86,  0.10, 0.56, 0.22, 0.62, 1.24, g3, g1, g2);
      m.addTaperedBox(-0.22, 0.84, -0.18, 0.46, 0.18, 0.52, 1.26, g1, g2, g2);
      return m.build();
    })(),
    ridge_desert: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, 0.34, 0, 1.04, 0.68, 1.04, 1.18, [0.84, 0.66, 0.42], [0.72, 0.52, 0.32], [0.56, 0.38, 0.26]);
      m.addTaperedBox(0.10, 0.74, -0.06, 0.76, 0.28, 0.84, 1.22, [0.92, 0.78, 0.50], [0.82, 0.62, 0.38], [0.68, 0.48, 0.30]);
      m.addTaperedBox(-0.18, 0.88, 0.12, 0.44, 0.22, 0.54, 1.35, [0.96, 0.84, 0.56], [0.86, 0.68, 0.44], [0.74, 0.54, 0.34]);
      return m.build();
    })(),
    ridge_arctic: (() => {
      const m = createMeshBuilder();
      const sT = [0.42, 0.52, 0.68], sM = [0.30, 0.40, 0.56], sB = [0.22, 0.30, 0.46];
      const sn = [0.90, 0.95, 1.00], snS = [0.74, 0.86, 0.98];
      m.addTaperedBox(0, 0.36, 0, 1.02, 0.72, 1.02, 1.16, sT, sM, sB);
      m.addTaperedBox(-0.16, 0.84,  0.10, 0.50, 0.38, 0.52, 1.45, sn, snS, sT);
      m.addTaperedBox( 0.18, 0.80, -0.14, 0.44, 0.32, 0.48, 1.42, sn, snS, sM);
      return m.build();
    })(),
    ridge_ocean: (() => {
      const m = createMeshBuilder();
      const lT = [0.76, 0.82, 0.78], lM = [0.56, 0.68, 0.70], lB = [0.20, 0.56, 0.66];
      const gT = [0.38, 0.62, 0.36], gS = [0.26, 0.50, 0.34];
      m.addTaperedBox(0, 0.38, 0, 1.02, 0.76, 1.02, 1.15, lT, lM, lB);
      m.addTaperedBox(0.06, 0.80, -0.04, 0.74, 0.22, 0.80, 1.16, gT, gS, lM);
      m.addTaperedBox(-0.20, 0.90, 0.14, 0.36, 0.16, 0.40, 1.25, [0.94, 0.70, 0.74], [0.80, 0.54, 0.62], lM);
      return m.build();
    })(),
    // 37b-e. Distant Panoramic Teyvat Horizon Silhouettes (Liyue Karst, Sumeru Dunes, Dragonspine Peaks, Fontaine Bluffs)
    vista_forest: (() => {
      const m = createMeshBuilder();
      const kT = [0.42, 0.60, 0.38], kR = [0.60, 0.64, 0.64], kB = [0.46, 0.56, 0.66];
      m.addTaperedBox(-0.18, 0.48, -0.08, 0.48, 0.96, 0.56, 1.48, kT, kR, kB);
      m.addTaperedBox( 0.24, 0.36,  0.14, 0.54, 0.72, 0.62, 1.38, [0.48, 0.66, 0.42], kR, kB);
      m.addTaperedBox(-0.02, 0.22,  0.04, 0.96, 0.44, 0.92, 1.22, kR, kB, kB);
      return m.build();
    })(),
    vista_desert: (() => {
      const m = createMeshBuilder();
      const dT = [0.92, 0.78, 0.52], dM = [0.80, 0.60, 0.40], dB = [0.68, 0.50, 0.38];
      m.addTaperedBox(-0.20, 0.44, -0.06, 0.56, 0.88, 0.56, 1.75, [0.96, 0.84, 0.58], dM, dB);
      m.addTaperedBox( 0.22, 0.30,  0.14, 0.68, 0.60, 0.76, 1.35, dT, dM, dB);
      return m.build();
    })(),
    vista_arctic: (() => {
      const m = createMeshBuilder();
      const sn = [0.92, 0.96, 1.00], sl = [0.44, 0.56, 0.74], sb = [0.34, 0.46, 0.66];
      m.addTaperedBox(-0.16, 0.52, -0.08, 0.46, 1.04, 0.52, 1.65, sn, sl, sb);
      m.addTaperedBox( 0.24, 0.38,  0.12, 0.44, 0.76, 0.54, 1.55, sn, sl, sb);
      m.addTaperedBox( 0.00, 0.22,  0.00, 0.96, 0.44, 0.92, 1.24, sl, sb, sb);
      return m.build();
    })(),
    vista_ocean: (() => {
      const m = createMeshBuilder();
      const lT = [0.76, 0.84, 0.82], lM = [0.54, 0.70, 0.76], lB = [0.36, 0.62, 0.74];
      m.addTaperedBox(-0.20, 0.46, -0.06, 0.46, 0.92, 0.52, 1.32, [0.46, 0.68, 0.48], lT, lM);
      m.addTaperedBox( 0.26, 0.34,  0.14, 0.42, 0.68, 0.48, 1.38, lT, lM, lB);
      m.addTaperedBox( 0.00, 0.18,  0.02, 0.96, 0.36, 0.92, 1.22, lM, lB, lB);
      return m.build();
    })(),
    // 38-41. Carved Genshin Ruin Elemental Seal Archways (sleek temple pillars + rune finials — ZERO ugly 7.8m fences!)
    nat_barrier_forest: (() => {
      const m = createMeshBuilder();
      const stL = [0.84, 0.80, 0.72], stM = [0.68, 0.64, 0.58], stD = [0.50, 0.50, 0.52];
      const gold = [0.92, 0.78, 0.44], goldD = [0.76, 0.62, 0.30], moss = [0.32, 0.52, 0.24];
      for (const sx of [-0.46, 0.46]) {
        m.addTaperedBox(sx, 0.08, 0, 0.16, 0.16, 0.48, 1.15, stL, stM, stD);
        m.addTaperedBox(sx, 0.48, 0, 0.11, 0.66, 0.34, 1.12, stL, stM, stD);
        m.addBox(sx, 0.84, 0, 0.15, 0.09, 0.42, gold, goldD, stM);
        m.addTaperedBox(sx, 0.94, 0, 0.09, 0.14, 0.22, 0.15, [0.82, 0.98, 0.92], [0.46, 0.88, 0.80], gold);
      }
      m.addBox(0, 0.85, 0, 0.86, 0.075, 0.24, stL, stM, stD);
      m.addBox(0, 0.90, 0, 0.26, 0.055, 0.28, moss, [0.24, 0.42, 0.20], stM);
      m.addTaperedBox(0, 0.48, 0, 0.10, 0.20, 0.12, 0.12, [1.0, 0.94, 0.66], gold, goldD);
      return m.build();
    })(),
    nat_barrier_desert: (() => {
      const m = createMeshBuilder();
      const sL = [0.90, 0.76, 0.52], sM = [0.78, 0.60, 0.38], sD = [0.60, 0.44, 0.28];
      const turq = [0.26, 0.78, 0.80], gold = [0.96, 0.82, 0.40];
      for (const sx of [-0.46, 0.46]) {
        m.addTaperedBox(sx, 0.08, 0, 0.16, 0.16, 0.48, 1.16, sL, sM, sD);
        m.addTaperedBox(sx, 0.48, 0, 0.11, 0.66, 0.34, 1.14, sL, sM, sD);
        m.addBox(sx, 0.84, 0, 0.15, 0.09, 0.42, turq, [0.18, 0.58, 0.64], sM);
        m.addTaperedBox(sx, 0.95, 0, 0.09, 0.15, 0.22, 0.08, [1.0, 0.92, 0.58], gold, sM);
      }
      m.addBox(0, 0.85, 0, 0.86, 0.075, 0.24, sL, sM, sD);
      m.addTaperedBox(0, 0.48, 0, 0.10, 0.20, 0.12, 0.12, [1.0, 0.92, 0.54], gold, sM);
      return m.build();
    })(),
    nat_barrier_arctic: (() => {
      const m = createMeshBuilder();
      const rL = [0.68, 0.76, 0.86], rM = [0.46, 0.56, 0.70], rD = [0.30, 0.40, 0.56];
      const ice = [0.76, 0.94, 1.00], iceD = [0.46, 0.78, 0.96];
      for (const sx of [-0.46, 0.46]) {
        m.addTaperedBox(sx, 0.08, 0, 0.16, 0.16, 0.48, 1.14, rL, rM, rD);
        m.addTaperedBox(sx, 0.48, 0, 0.11, 0.66, 0.34, 1.12, rL, rM, rD);
        m.addBox(sx, 0.84, 0, 0.15, 0.09, 0.42, ice, iceD, rM);
        m.addTaperedBox(sx, 0.95, 0, 0.09, 0.16, 0.22, 0.08, [0.94, 0.99, 1.0], ice, iceD);
      }
      m.addBox(0, 0.85, 0, 0.86, 0.075, 0.24, rL, rM, rD);
      m.addTaperedBox(0, 0.48, 0, 0.10, 0.20, 0.12, 0.12, [0.90, 0.98, 1.0], ice, iceD);
      return m.build();
    })(),
    nat_barrier_ocean: (() => {
      const m = createMeshBuilder();
      const mL = [0.90, 0.92, 0.90], mM = [0.74, 0.80, 0.82], mD = [0.54, 0.66, 0.72];
      const aqua = [0.38, 0.88, 0.94], gold = [0.94, 0.80, 0.44];
      for (const sx of [-0.46, 0.46]) {
        m.addTaperedBox(sx, 0.08, 0, 0.16, 0.16, 0.48, 1.14, mL, mM, mD);
        m.addTaperedBox(sx, 0.48, 0, 0.11, 0.66, 0.34, 1.12, mL, mM, mD);
        m.addBox(sx, 0.84, 0, 0.15, 0.09, 0.42, gold, [0.76, 0.64, 0.32], mM);
        m.addTaperedBox(sx, 0.95, 0, 0.09, 0.15, 0.22, 0.10, [0.84, 0.99, 1.0], aqua, mM);
      }
      m.addBox(0, 0.85, 0, 0.86, 0.075, 0.24, mL, mM, mD);
      m.addTaperedBox(0, 0.48, 0, 0.10, 0.20, 0.12, 0.12, [0.84, 0.99, 1.0], aqua, mM);
      return m.build();
    })(),
    // 41a. 1:1 WYSIWYG 3.2m Sculpted Genshin Ruin Seal Arch (exact [-0.5,0.5] x [0,1] x [-0.34,0.34] matching resolveBox!)
    ruin_seal_gate: (() => {
      const m = createMeshBuilder();
      const stL = [0.90, 0.88, 0.84], stM = [0.78, 0.76, 0.72], stD = [0.60, 0.60, 0.62];
      const gold = [0.98, 0.88, 0.56], goldD = [0.86, 0.74, 0.40];
      const rune = [1.0, 0.98, 0.96], runeS = [0.94, 0.92, 0.96];
      // Left & right carved Genshin limestone-gold ruin pillars (x = +-0.46, w = 0.08, h = 1.0, d = 0.68)
      for (const sx of [-0.46, 0.46]) {
        m.addBox(sx, 0.50, 0, 0.08, 1.0, 0.68, stL, stM, stD);
        m.addBox(sx, 0.88, 0, 0.08, 0.08, 0.68, gold, goldD, stM);
      }
      // Sculpted top architrave lintel (y = 0.94, w = 1.0, h = 0.12, d = 0.68) + celestial diamond keystone
      m.addBox(0, 0.94, 0, 1.0, 0.12, 0.68, stL, stM, stD);
      m.addBox(0, 0.94, 0, 0.12, 0.12, 0.68, gold, goldD, stM);
      // Inner illuminated rune lattice filigree bars (3 vertical + 2 horizontal spanning [-0.42,0.42] x [0.06,0.88] x [-0.14,0.14])
      for (const bx of [-0.24, 0.0, 0.24]) {
        m.addBox(bx, 0.47, 0, 0.042, 0.82, 0.24, rune, runeS, runeS);
      }
      for (const by of [0.30, 0.62]) {
        m.addBox(0, by, 0, 0.84, 0.045, 0.24, rune, runeS, runeS);
      }
      // Central glowing celestial diamond seal
      m.addTaperedBox(0, 0.54, 0, 0.11, 0.16, 0.28, 0.12, rune, gold, goldD);
      m.addTaperedBox(0, 0.38, 0, 0.02, 0.16, 0.04, 5.2, rune, gold, goldD);
      return m.build();
    })(),
    // 41b. Sleek 1.25m Non-Colliding Genshin Ruin Seal Bollard Pair (flanks dormant switches/bridges/lifts/fans/portals!)
    ruin_seal_bollard: (() => {
      const m = createMeshBuilder();
      const stL = [0.84, 0.80, 0.74], stM = [0.66, 0.63, 0.58], gold = [0.94, 0.80, 0.44];
      for (const sx of [-0.45, 0.45]) {
        m.addTaperedBox(sx, 0.18, 0, 0.12, 0.36, 0.36, 1.16, stL, stM, [0.48, 0.48, 0.52]);
        m.addTaperedBox(sx, 0.56, 0, 0.08, 0.44, 0.26, 1.12, stL, stM, stM);
        m.addBox(sx, 0.82, 0, 0.11, 0.08, 0.30, gold, [0.76, 0.62, 0.30], stM);
        m.addTaperedBox(sx, 0.94, 0, 0.07, 0.16, 0.18, 0.10, [1.0, 0.95, 0.72], gold, stM);
      }
      return m.build();
    })(),
    // 42-45. Glistening Genshin Valley Basins (Cider Lake, Sumeru Quicksand, Dragonspine Fjord, Fontaine Lagoon)
    trap_forest: (() => {
      // Glistening Mondstadt Cider Lake / Valley River Water Basin + Smooth Mossy Stepping Stones & Lily Pads
      const m = createMeshBuilder();
      m.addBox(0, -0.35, 0, 1.0, 0.70, 1.0, [0.16, 0.60, 0.76], [0.10, 0.44, 0.60], [0.06, 0.30, 0.46]);
      m.addBox(0, 0.006, 0, 0.78, 0.014, 0.86, [0.22, 0.70, 0.82], [0.16, 0.58, 0.74], [0.12, 0.46, 0.64]);
      for (let ix = -2; ix <= 2; ix++) {
        const px = ix * 0.19;
        const pz = (ix % 2) * 0.24;
        m.addTaperedBox(px, 0.025, pz, 0.048, 0.05, 0.11, 1.25, [0.56, 0.56, 0.52], [0.44, 0.46, 0.46], [0.32, 0.36, 0.40]);
        m.addCylinder(px + 0.06, 0.018, pz - 0.14, 0.024, 0.026, 0.012, 8, [0.26, 0.56, 0.28], [0.20, 0.46, 0.24], [0.16, 0.36, 0.20]);
      }
      return m.build();
    })(),
    trap_desert: (() => {
      // Sunlit Sumeru Golden Quicksand Basin + Buried Sandstone Ripple Rings
      const m = createMeshBuilder();
      m.addBox(0, -0.35, 0, 1.0, 0.70, 1.0, [0.84, 0.64, 0.36], [0.72, 0.52, 0.28], [0.58, 0.40, 0.22]);
      for (let ix = -2; ix <= 2; ix++) {
        const px = ix * 0.20;
        const pz = (ix % 2) * 0.20;
        m.addCylinder(px, 0.014, pz, 0.065, 0.078, 0.024, 12, [0.74, 0.52, 0.26], [0.64, 0.44, 0.22], [0.54, 0.36, 0.18]);
        m.addCylinder(px, 0.020, pz, 0.032, 0.038, 0.020, 10, [0.58, 0.38, 0.18], [0.50, 0.32, 0.16], [0.42, 0.26, 0.14]);
      }
      return m.build();
    })(),
    trap_arctic: (() => {
      // Dragonspine Freezing Glacial Fjord + Drifting Snow-Capped Ice Floes
      const m = createMeshBuilder();
      m.addBox(0, -0.35, 0, 1.0, 0.70, 1.0, [0.12, 0.38, 0.64], [0.08, 0.26, 0.50], [0.05, 0.18, 0.38]);
      for (let ix = -2; ix <= 2; ix++) {
        for (let iz = -1; iz <= 1; iz += 2) {
          const px = ix * 0.19 + (iz > 0 ? 0.04 : -0.04);
          const pz = iz * 0.24;
          m.addTaperedBox(px, 0.026, pz, 0.068, 0.048, 0.14, 1.18, [0.88, 0.96, 1.00], [0.64, 0.86, 0.98], [0.42, 0.70, 0.90]);
        }
      }
      return m.build();
    })(),
    trap_ocean: (() => {
      // Fontaine Crystal Aquamarine Lagoon + Seafoam Crests (ZERO purple urchin blobs!)
      const m = createMeshBuilder();
      m.addBox(0, -0.35, 0, 1.0, 0.70, 1.0, [0.10, 0.54, 0.74], [0.06, 0.38, 0.58], [0.04, 0.26, 0.44]);
      m.addBox(0, 0.008, 0, 0.82, 0.014, 0.88, [0.18, 0.68, 0.82], [0.12, 0.56, 0.72], [0.08, 0.44, 0.60]);
      for (let ix = -2; ix <= 2; ix++) {
        const px = ix * 0.19;
        const pz = (ix % 2) * 0.22;
        m.addCylinder(px, 0.018, pz, 0.046, 0.056, 0.022, 10, [0.76, 0.96, 0.98], [0.40, 0.82, 0.92], [0.20, 0.64, 0.80]);
      }
      return m.build();
    })(),
    // 46-57. Rich Biome Micro-Detail Props (Mondstadt Windwheel Asters, Sweet Flowers, carved stone street lanterns, urns, braziers!)
    det_flower_tuft: (() => {
      // Swaying painterly emerald grass blades + crimson-coral Windwheel Aster + golden Sweet Flower
      const m = createMeshBuilder();
      const b1 = [0.38, 0.64, 0.24], b2 = [0.28, 0.50, 0.20], b3 = [0.20, 0.40, 0.18];
      m.addTaperedBox(-0.14, 0.16,  0.08, 0.09, 0.34, 0.04, 0.10, b1, b2, b3);
      m.addTaperedBox( 0.15, 0.18, -0.06, 0.09, 0.38, 0.04, 0.10, [0.44, 0.68, 0.26], b1, b2);
      m.addTaperedBox(-0.04, 0.15, -0.14, 0.04, 0.30, 0.09, 0.10, b1, b2, b3);
      m.addTaperedBox( 0.06, 0.14,  0.14, 0.04, 0.28, 0.09, 0.10, b1, b2, b3);
      // Windwheel Aster crimson-coral star blossom
      m.addTaperedBox(-0.14, 0.34,  0.08, 0.14, 0.05, 0.05, 0.5, [0.98, 0.44, 0.48], [0.92, 0.34, 0.40], b2);
      m.addTaperedBox(-0.14, 0.34,  0.08, 0.05, 0.05, 0.14, 0.5, [0.98, 0.44, 0.48], [0.92, 0.34, 0.40], b2);
      // Sweet Flower sunlit golden petals
      m.addTaperedBox( 0.15, 0.38, -0.06, 0.12, 0.06, 0.12, 0.4, [1.0, 0.90, 0.38], [0.96, 0.78, 0.24], b2);
      m.addTaperedBox( 0.02, 0.30, -0.14, 0.10, 0.05, 0.10, 0.4, [0.98, 0.96, 0.88], [0.90, 0.88, 0.78], b2);
      return m.build();
    })(),
    det_mushroom_cluster: (() => {
      const m = createMeshBuilder();
      m.addCylinder(-0.10, 0.14, 0.04, 0.08, 0.10, 0.28, 8, [0.98, 0.94, 0.84], [0.92, 0.86, 0.74], [0.84, 0.78, 0.66]);
      m.addSphere(-0.10, 0.30, 0.04, 0.22, 0.14, 0.22, 6, 10, [0.96, 0.32, 0.36]);
      m.addSphere(-0.16, 0.38, 0.12, 0.05, 0.04, 0.05, 4, 6, [1.0, 0.98, 0.92]);
      m.addCylinder(0.16, 0.10, -0.08, 0.06, 0.07, 0.20, 8, [0.98, 0.94, 0.84], [0.90, 0.84, 0.72], [0.82, 0.76, 0.64]);
      m.addSphere(0.16, 0.22, -0.08, 0.15, 0.10, 0.15, 5, 8, [0.98, 0.48, 0.30]);
      return m.build();
    })(),
    det_forest_lantern: (() => {
      // Authentic Mondstadt carved ivory-stone & wrought-gold street lantern
      const m = createMeshBuilder();
      const stL = [0.86, 0.82, 0.74], stM = [0.68, 0.64, 0.58], stD = [0.48, 0.48, 0.52];
      const gold = [0.90, 0.76, 0.42], goldD = [0.72, 0.58, 0.28];
      m.addTaperedBox(0, 0.12, 0, 0.30, 0.24, 0.30, 1.24, stL, stM, stD);
      m.addCylinder(0, 0.64, 0, 0.06, 0.09, 0.84, 8, stL, stM, stD);
      m.addBox(0, 1.06, 0, 0.22, 0.06, 0.22, gold, goldD, stM);
      m.addBox(0.14, 1.12, 0, 0.34, 0.06, 0.07, gold, goldD, stD);
      m.addBox(0.28, 0.92, 0, 0.20, 0.28, 0.20, [1.0, 0.95, 0.64], [1.0, 0.84, 0.36], [0.96, 0.72, 0.22]);
      m.addTaperedBox(0.28, 1.10, 0, 0.28, 0.14, 0.28, 0.18, [0.34, 0.46, 0.44], [0.24, 0.36, 0.38], [0.18, 0.28, 0.32]);
      return m.build();
    })(),
    det_desert_urn: (() => {
      const m = createMeshBuilder();
      m.addSphere(0, 0.26, 0, 0.26, 0.28, 0.26, 6, 10, [0.88, 0.52, 0.32]);
      m.addCylinder(0, 0.52, 0, 0.15, 0.12, 0.14, 10, [0.34, 0.78, 0.80], [0.26, 0.66, 0.70], [0.20, 0.54, 0.60]);
      m.addCylinder(0, 0.30, 0, 0.27, 0.27, 0.08, 10, [0.98, 0.84, 0.40], [0.92, 0.76, 0.30], [0.84, 0.68, 0.24]);
      return m.build();
    })(),
    det_desert_agave: (() => {
      const m = createMeshBuilder();
      const g1 = [0.32, 0.72, 0.54], g2 = [0.24, 0.58, 0.44];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        m.addTaperedBox(Math.cos(a) * 0.18, 0.18, Math.sin(a) * 0.18, 0.14, 0.36, 0.14, 0.10, g1, g2, g2);
      }
      m.addSphere(0, 0.34, 0, 0.10, 0.10, 0.10, 5, 8, [1.0, 0.52, 0.62]);
      return m.build();
    })(),
    det_desert_brazier: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, 0.36, 0, 0.40, 0.72, 0.40, 0.65, [0.86, 0.66, 0.40], [0.76, 0.54, 0.30], [0.62, 0.42, 0.22]);
      m.addCylinder(0, 0.78, 0, 0.32, 0.22, 0.16, 10, [0.46, 0.36, 0.28], [0.36, 0.28, 0.22], [0.28, 0.20, 0.16]);
      m.addSphere(0, 0.96, 0, 0.20, 0.26, 0.20, 6, 8, [1.0, 0.72, 0.20]);
      m.addSphere(0, 1.08, 0, 0.12, 0.16, 0.12, 5, 8, [1.0, 0.95, 0.58]);
      return m.build();
    })(),
    det_ice_cluster: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, 0.36, 0, 0.22, 0.72, 0.22, 0.08, [0.88, 0.98, 1.0], [0.54, 0.86, 1.0], [0.36, 0.70, 0.94]);
      m.addTaperedBox(-0.18, 0.24, 0.10, 0.16, 0.48, 0.16, 0.08, [0.92, 0.98, 1.0], [0.64, 0.90, 1.0], [0.44, 0.76, 0.96]);
      m.addTaperedBox( 0.18, 0.20, -0.08, 0.15, 0.40, 0.15, 0.08, [0.82, 0.96, 1.0], [0.48, 0.82, 0.98], [0.32, 0.66, 0.90]);
      return m.build();
    })(),
    det_mini_snowman: (() => {
      const m = createMeshBuilder();
      m.addSphere(0, 0.22, 0, 0.24, 0.22, 0.24, 6, 10, [0.96, 0.98, 1.0]);
      m.addSphere(0, 0.50, 0, 0.16, 0.16, 0.16, 6, 10, [0.98, 0.99, 1.0]);
      m.addCylinder(0, 0.38, 0, 0.17, 0.18, 0.06, 10, [0.96, 0.34, 0.42], [0.88, 0.26, 0.34], [0.76, 0.20, 0.28]);
      m.addSphere(0, 0.50, 0.17, 0.04, 0.04, 0.08, 4, 6, [1.0, 0.56, 0.18]);
      m.addCylinder(0, 0.68, 0, 0.12, 0.14, 0.12, 8, [0.32, 0.62, 0.92], [0.24, 0.50, 0.82], [0.18, 0.40, 0.70]);
      return m.build();
    })(),
    det_snow_lantern: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.50, 0, 0.08, 0.11, 1.0, 8, [0.46, 0.54, 0.66], [0.36, 0.44, 0.56], [0.28, 0.34, 0.46]);
      m.addBox(0, 1.04, 0, 0.28, 0.30, 0.28, [1.0, 0.94, 0.62], [1.0, 0.84, 0.38], [0.94, 0.72, 0.26]);
      m.addTaperedBox(0, 1.24, 0, 0.40, 0.16, 0.40, 0.22, [0.94, 0.98, 1.0], [0.76, 0.90, 0.98], [0.62, 0.80, 0.94]);
      return m.build();
    })(),
    det_starfish: (() => {
      const m = createMeshBuilder();
      const c1 = [1.0, 0.54, 0.38], c2 = [0.94, 0.42, 0.30];
      m.addSphere(0, 0.05, 0, 0.14, 0.06, 0.14, 4, 8, c1);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        m.addBox(Math.cos(a) * 0.16, 0.04, Math.sin(a) * 0.16, 0.14, 0.05, 0.14, c1, c2, c2);
      }
      return m.build();
    })(),
    det_pearl_clam: (() => {
      const m = createMeshBuilder();
      m.addSphere(0, 0.08, 0, 0.28, 0.10, 0.24, 5, 10, [0.94, 0.76, 0.92]);
      m.addSphere(0, 0.24, -0.14, 0.26, 0.20, 0.10, 5, 10, [0.98, 0.84, 0.96]);
      m.addSphere(0, 0.18, 0.02, 0.11, 0.11, 0.11, 6, 10, [1.0, 0.98, 0.92]);
      return m.build();
    })(),
    det_coral_lamp: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, 0.36, 0, 0.20, 0.72, 0.20, 0.55, [0.96, 0.48, 0.62], [0.84, 0.36, 0.52], [0.68, 0.26, 0.42]);
      m.addSphere(0, 0.82, 0, 0.22, 0.22, 0.22, 6, 10, [0.58, 0.98, 0.94]);
      return m.build();
    })(),
    // 58. Floating Cute 3D Heart Badge (appears above interactive animals when ready to pet or newly befriended!)
    critter_heart: (() => {
      const m = createMeshBuilder();
      m.addSphere(-0.14, 0.16, 0, 0.16, 0.16, 0.12, 6, 10, [1, 1, 1]);
      m.addSphere( 0.14, 0.16, 0, 0.16, 0.16, 0.12, 6, 10, [1, 1, 1]);
      m.addTaperedBox(0, 0.0, 0, 0.42, 0.30, 0.18, 0.08, [1, 1, 1], [1, 1, 1], [0.92, 0.92, 0.95]);
      return m.build();
    })(),
    // 59. Ordered Rune Sequence Pillar (1 -> 2 -> 3 glowing totem!)
    rune_pillar: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0, 0.42, 0, 0.68, 0.84, 0.68, 0.72, [0.34, 0.38, 0.48], [0.26, 0.30, 0.40], [0.20, 0.24, 0.32]);
      m.addTaperedBox(0, 1.06, 0, 0.38, 0.42, 0.38, 0.10, [1, 1, 1], [0.94, 0.96, 1.0], [0.84, 0.88, 0.96]);
      m.addTaperedBox(0, 0.85, 0, 0.10, 0.30, 0.10, 3.6, [1, 1, 1], [0.94, 0.96, 1.0], [0.84, 0.88, 0.96]);
      return m.build();
    })(),
    // 60. Synchronized Dual-Realm Stomp Pad (charge both within 4.5s!)
    sync_pad: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.08, 0, 1.12, 1.24, 0.16, 16, [0.22, 0.26, 0.36], [0.16, 0.20, 0.28], [0.12, 0.16, 0.22]);
      m.addCylinder(0, 0.18, 0, 0.88, 0.92, 0.10, 16, [1, 1, 1], [0.92, 0.96, 1.0], [0.80, 0.86, 0.94]);
      m.addCylinder(0, 0.24, 0, 0.44, 0.48, 0.08, 12, [1.0, 0.92, 0.44], [0.94, 0.80, 0.30], [0.84, 0.68, 0.22]);
      return m.build();
    })(),
    // 61. Rotatable Mirror Light-Beam Pedestal (turns 90 deg on touch/T to align light beam!)
    mirror_pedestal: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.28, 0, 0.56, 0.68, 0.56, 12, [0.34, 0.38, 0.48], [0.24, 0.28, 0.38], [0.18, 0.22, 0.30]);
      // Mirror frame + glossy reflective prism face pointing along +Z
      m.addBox(0, 0.98, -0.06, 0.92, 0.88, 0.16, [0.96, 0.84, 0.40], [0.86, 0.72, 0.30], [0.72, 0.58, 0.22]);
      m.addBox(0, 0.98,  0.04, 0.74, 0.72, 0.08, [0.86, 0.99, 1.0], [0.64, 0.94, 1.0], [0.48, 0.86, 0.98]);
      // Forward emitter nozzle pointing along +Z
      m.addCylinder(0, 0.98, 0.22, 0.12, 0.18, 0.28, 8, [1, 1, 1], [0.92, 0.98, 1.0], [0.80, 0.92, 0.98]);
      return m.build();
    })(),
    // 62. Crystal Light-Beam Receiver Prism
    beam_receiver: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.30, 0, 0.46, 0.58, 0.60, 10, [0.30, 0.34, 0.44], [0.22, 0.26, 0.36], [0.16, 0.20, 0.28]);
      m.addSphere(0, 1.00, 0, 0.40, 0.46, 0.40, 7, 12, [1, 1, 1]);
      return m.build();
    })(),
    // 63. Aerial Dash-Target Bell Ring (jump/dash through floating rings!)
    dash_ring: (() => {
      const m = createMeshBuilder();
      const segs = 12, R = 1.05;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        m.addSphere(Math.cos(a) * R, Math.sin(a) * R, 0, 0.16, 0.16, 0.16, 5, 8, [1, 1, 1]);
      }
      return m.build();
    })(),
    // 64. Interactive Animal Paw-Print Totem Pedestal (lead a befriended animal here!)
    paw_totem: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.10, 0, 1.08, 1.18, 0.20, 14, [0.92, 0.88, 0.82], [0.82, 0.78, 0.72], [0.70, 0.66, 0.60]);
      // Cute 3D paw pad + 3 toe beans!
      m.addSphere(0.0,  0.22,  0.14, 0.34, 0.08, 0.28, 5, 10, [1, 1, 1]);
      m.addSphere(-0.34, 0.22, -0.22, 0.15, 0.08, 0.16, 5, 8, [1, 1, 1]);
      m.addSphere( 0.0,  0.22, -0.34, 0.16, 0.08, 0.18, 5, 8, [1, 1, 1]);
      m.addSphere( 0.34, 0.22, -0.22, 0.15, 0.08, 0.16, 5, 8, [1, 1, 1]);
      return m.build();
    })(),
    // 65. Musical Crystal Wind-Chime Bell (Simon-Says melody puzzle!)
    chime_bell: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.14, 0, 0.44, 0.56, 0.28, 10, [0.28, 0.32, 0.42], [0.22, 0.26, 0.36], [0.16, 0.20, 0.28]);
      m.addCylinder(0, 0.88, 0, 0.08, 0.08, 1.25, 8, [0.94, 0.82, 0.38], [0.82, 0.70, 0.28], [0.68, 0.56, 0.22]);
      // Hanging crystal bell dome + clapper
      m.addCylinder(0, 1.38, 0, 0.22, 0.42, 0.50, 12, [1, 1, 1], [0.92, 0.96, 1.0], [0.80, 0.88, 0.96]);
      m.addSphere(0, 1.06, 0, 0.14, 0.14, 0.14, 6, 8, [1.0, 0.92, 0.40]);
      return m.build();
    })(),
    // 66. Spirit Lantern Brazier (Eternal Flame source & Unlit Spirit Lantern target!)
    flame_brazier: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.42, 0, 0.34, 0.46, 0.84, 10, [0.34, 0.36, 0.44], [0.26, 0.28, 0.36], [0.18, 0.20, 0.28]);
      m.addCylinder(0, 0.92, 0, 0.58, 0.36, 0.28, 12, [0.88, 0.74, 0.38], [0.76, 0.62, 0.28], [0.62, 0.48, 0.20]);
      // Inner flame crystal core (tinted orange/emerald when lit, cool slate when unlit!)
      m.addTaperedBox(0, 1.28, 0, 0.36, 0.56, 0.36, 0.08, [1, 1, 1], [0.98, 0.94, 0.88], [0.92, 0.86, 0.78]);
      return m.build();
    })(),
    // 67. Lights-Out Glow Floor Tile (2x2 stepping logic grid!)
    flip_tile: (() => {
      const m = createMeshBuilder();
      m.addBox(0, 0.06, 0, 1.62, 0.12, 1.62, [0.24, 0.28, 0.38], [0.18, 0.22, 0.30], [0.14, 0.18, 0.24]);
      m.addBox(0, 0.14, 0, 1.34, 0.08, 1.34, [1, 1, 1], [0.92, 0.96, 1.0], [0.82, 0.88, 0.96]);
      return m.build();
    })(),
    // 68. Magnetic Energy Orb (trails behind player until delivered to Orb Socket!)
    energy_orb: (() => {
      const m = createMeshBuilder();
      m.addSphere(0, 0, 0, 0.44, 0.44, 0.44, 8, 14, [1, 1, 1]);
      m.addCylinder(0, 0, 0, 0.62, 0.62, 0.07, 14, [1.0, 0.94, 0.56], [0.94, 0.82, 0.36], [0.84, 0.70, 0.26]);
      return m.build();
    })(),
    // 69. Magnetic Orb Pedestal Socket
    orb_socket: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.34, 0, 0.62, 0.78, 0.68, 12, [0.30, 0.34, 0.46], [0.22, 0.26, 0.36], [0.16, 0.20, 0.28]);
      m.addCylinder(0, 0.72, 0, 0.54, 0.44, 0.18, 12, [1, 1, 1], [0.92, 0.96, 1.0], [0.80, 0.88, 0.96]);
      return m.build();
    })(),
    // 70. Resonance Target Crystal (shattered by Dash F, Anchor Slam F, or Jump Strike!)
    target_crystal: (() => {
      const m = createMeshBuilder();
      m.addTaperedBox(0,  0.46, 0, 0.46, 0.92, 0.46, 0.06, [1, 1, 1], [0.94, 0.96, 1.0], [0.82, 0.88, 0.96]);
      m.addTaperedBox(0, -0.34, 0, 0.08, 0.68, 0.08, 5.6,  [1, 1, 1], [0.92, 0.96, 1.0], [0.80, 0.86, 0.94]);
      return m.build();
    })(),
    // 71. Channeling Shrine Altar (hold inside ring for 2.4s while dodging/shielding!)
    charge_shrine: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.10, 0, 1.48, 1.62, 0.20, 16, [0.26, 0.30, 0.40], [0.20, 0.24, 0.32], [0.14, 0.18, 0.24]);
      m.addCylinder(0, 0.22, 0, 1.18, 1.24, 0.08, 16, [1, 1, 1], [0.92, 0.96, 1.0], [0.82, 0.88, 0.96]);
      m.addTaperedBox(0, 0.68, 0, 0.42, 0.84, 0.42, 0.14, [1, 1, 1], [0.94, 0.96, 1.0], [0.82, 0.88, 0.96]);
      return m.build();
    })(),
    // 72. Jump-Stomp Floor Gem (cracks & lights up when stomped from above!)
    gem_pad: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.09, 0, 0.94, 1.06, 0.18, 8, [0.24, 0.28, 0.38], [0.18, 0.22, 0.30], [0.14, 0.18, 0.24]);
      m.addTaperedBox(0, 0.32, 0, 0.72, 0.32, 0.72, 0.32, [1, 1, 1], [0.92, 0.96, 1.0], [0.80, 0.88, 0.96]);
      return m.build();
    })(),
    // 73. Chromatic Prism Dial Pedestal
    color_dial: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.32, 0, 0.56, 0.68, 0.64, 12, [0.28, 0.32, 0.42], [0.22, 0.26, 0.36], [0.16, 0.20, 0.28]);
      m.addSphere(0, 1.04, 0, 0.46, 0.56, 0.46, 8, 12, [1, 1, 1]);
      return m.build();
    })(),
    // 74. Speed-Gate Archway (pass 3 gates within 4.5s!)
    sprint_gate: (() => {
      const m = createMeshBuilder();
      m.addBox(-0.88, 1.05, 0, 0.22, 2.1, 0.22, [1, 1, 1], [0.92, 0.96, 1.0], [0.80, 0.88, 0.96]);
      m.addBox( 0.88, 1.05, 0, 0.22, 2.1, 0.22, [1, 1, 1], [0.92, 0.96, 1.0], [0.80, 0.88, 0.96]);
      m.addBox( 0.0,  2.14, 0, 2.02, 0.26, 0.26, [1, 1, 1], [0.94, 0.96, 1.0], [0.84, 0.88, 0.96]);
      return m.build();
    })(),
    // 75. Wind-Vane Turbine Spinner
    wind_vane: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.55, 0, 0.16, 0.24, 1.10, 10, [0.36, 0.40, 0.50], [0.26, 0.30, 0.40], [0.20, 0.24, 0.32]);
      m.addBox(0, 1.18, 0, 1.95, 0.16, 0.32, [1, 1, 1], [0.92, 0.96, 1.0], [0.82, 0.88, 0.96]);
      m.addBox(0, 1.18, 0, 0.32, 0.16, 1.95, [1, 1, 1], [0.92, 0.96, 1.0], [0.82, 0.88, 0.96]);
      m.addSphere(0, 1.24, 0, 0.26, 0.26, 0.26, 6, 10, [1.0, 0.90, 0.36]);
      return m.build();
    })(),
    // 76. Rollable Crystal Marble Ball
    roll_ball: (() => {
      const m = createMeshBuilder();
      m.addSphere(0, 0.52, 0, 0.52, 0.52, 0.52, 9, 14, [1, 1, 1]);
      m.addCylinder(0, 0.52, 0, 0.56, 0.56, 0.10, 14, [1.0, 0.90, 0.40], [0.92, 0.78, 0.28], [0.80, 0.66, 0.20]);
      return m.build();
    })(),
    // 77. Golden High-Apex Sky Crown
    sky_crown: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0, 0, 0.58, 0.48, 0.32, 12, [1, 1, 1], [0.94, 0.86, 0.42], [0.82, 0.72, 0.28]);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        m.addTaperedBox(Math.cos(a) * 0.42, 0.28, Math.sin(a) * 0.42, 0.20, 0.34, 0.20, 0.06, [1, 1, 1], [0.96, 0.90, 0.50], [0.86, 0.76, 0.32]);
      }
      return m.build();
    })(),
    // 78. Watchful Sentinel Idol Eye (rotates +Z vision beam!)
    sentinel_eye: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.52, 0, 0.46, 0.58, 1.04, 10, [0.32, 0.34, 0.44], [0.24, 0.26, 0.36], [0.18, 0.20, 0.28]);
      m.addSphere(0, 1.24, 0, 0.42, 0.36, 0.42, 8, 12, [1.0, 0.94, 0.86]);
      m.addSphere(0, 1.24, 0.34, 0.18, 0.22, 0.14, 6, 10, [1.0, 0.26, 0.34]);
      return m.build();
    })(),
    // 79. Companion Dance Stage Pad
    dance_stage: (() => {
      const m = createMeshBuilder();
      m.addCylinder(0, 0.10, 0, 1.44, 1.56, 0.20, 16, [0.96, 0.88, 0.76], [0.86, 0.76, 0.64], [0.74, 0.64, 0.52]);
      m.addCylinder(0, 0.22, 0, 1.18, 1.22, 0.07, 16, [1, 1, 1], [0.94, 0.96, 1.0], [0.84, 0.88, 0.96]);
      return m.build();
    })(),
    // 80. Teammate-Help Marking: Girl (Pink Heart-Bolt Crest + Halo Ring)
    partner_mark_girl: (() => {
      const m = createMeshBuilder();
      // Outer glowing gold-white frame ring
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        m.addBox(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0, 0.14, 0.14, 0.12, [1.0, 0.96, 0.98], [1.0, 0.86, 0.92], [0.95, 0.72, 0.84]);
      }
      // Bright Pink Heart / Ribbon Crest inside
      m.addSphere(-0.18, 0.12, 0, 0.24, 0.24, 0.18, 6, 10, [1.0, 0.32, 0.58]);
      m.addSphere( 0.18, 0.12, 0, 0.24, 0.24, 0.18, 6, 10, [1.0, 0.32, 0.58]);
      m.addTaperedBox(0, -0.16, 0, 0.44, 0.42, 0.22, 0.04, [1.0, 0.38, 0.62], [0.96, 0.24, 0.50], [0.86, 0.16, 0.40]);
      // Downward pointer chevron toward the locked gate/wall
      m.addTaperedBox(0, -0.96, 0, 0.34, 0.28, 0.16, 0.03, [1.0, 0.92, 0.36], [1.0, 0.82, 0.24], [0.92, 0.70, 0.18]);
      return m.build();
    })(),
    // 81. Teammate-Help Marking: Boy (Sky-Blue Anchor-Shield Crest + Halo Ring)
    partner_mark_boy: (() => {
      const m = createMeshBuilder();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        m.addBox(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0, 0.14, 0.14, 0.12, [0.94, 0.98, 1.0], [0.80, 0.92, 1.0], [0.64, 0.84, 0.98]);
      }
      // Sky-Blue Anchor / Shield Emblem inside
      m.addBox(0, 0.04, 0, 0.16, 0.66, 0.18, [0.24, 0.78, 1.0], [0.18, 0.66, 0.96], [0.14, 0.54, 0.88]);
      m.addBox(0, 0.22, 0, 0.50, 0.14, 0.18, [0.24, 0.78, 1.0], [0.18, 0.66, 0.96], [0.14, 0.54, 0.88]);
      m.addBox(-0.24, -0.18, 0, 0.22, 0.14, 0.18, [0.24, 0.78, 1.0], [0.18, 0.66, 0.96], [0.14, 0.54, 0.88]);
      m.addBox( 0.24, -0.18, 0, 0.22, 0.14, 0.18, [0.24, 0.78, 1.0], [0.18, 0.66, 0.96], [0.14, 0.54, 0.88]);
      m.addTaperedBox(0, -0.96, 0, 0.34, 0.28, 0.16, 0.03, [1.0, 0.92, 0.36], [1.0, 0.82, 0.24], [0.92, 0.70, 0.18]);
      return m.build();
    })(),
    // 82. Teammate-Help Marking: Both Sync (Gold Twin-Link Star Crest)
    partner_mark_both: (() => {
      const m = createMeshBuilder();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        m.addBox(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0, 0.14, 0.14, 0.12, [1.0, 0.96, 0.78], [1.0, 0.86, 0.36], [0.92, 0.72, 0.20]);
      }
      m.addSphere(-0.22, 0.0, 0, 0.22, 0.22, 0.20, 6, 10, [1.0, 0.42, 0.64]);
      m.addSphere( 0.22, 0.0, 0, 0.22, 0.22, 0.20, 6, 10, [0.28, 0.78, 1.0]);
      m.addBox(0, 0, 0, 0.44, 0.12, 0.14, [1.0, 0.88, 0.30], [1.0, 0.82, 0.22], [0.92, 0.70, 0.16]);
      m.addTaperedBox(0, -0.96, 0, 0.34, 0.28, 0.16, 0.03, [1.0, 0.92, 0.36], [1.0, 0.82, 0.24], [0.92, 0.70, 0.18]);
      return m.build();
    })(),
    // 83. Fractured Crumble Ledge (fixes missing PREFABS.crumble_ledge!)
    crumble_ledge: (() => {
      const m = createMeshBuilder();
      // Main cracked stone slab spanning [-0.5, 0.5] x [-1.0, 0.0] x [-0.5, 0.5]
      m.addBox(-0.24, -0.22, -0.18, 0.48, 0.44, 0.58, [0.84, 0.72, 0.58], [0.66, 0.54, 0.44], [0.48, 0.38, 0.30]);
      m.addBox( 0.25, -0.24,  0.14, 0.46, 0.46, 0.64, [0.80, 0.68, 0.54], [0.62, 0.50, 0.40], [0.46, 0.36, 0.28]);
      m.addBox(-0.24, -0.26,  0.30, 0.46, 0.44, 0.36, [0.86, 0.74, 0.60], [0.64, 0.52, 0.42], [0.46, 0.36, 0.28]);
      m.addBox( 0.25, -0.24, -0.32, 0.46, 0.42, 0.32, [0.82, 0.70, 0.56], [0.62, 0.50, 0.40], [0.46, 0.36, 0.28]);
      // Underside tapered rubble core
      m.addTaperedBox(0, -0.72, 0, 0.86, 0.54, 0.86, 0.52, [0.58, 0.46, 0.36], [0.48, 0.38, 0.30], [0.36, 0.28, 0.22]);
      // Glowing amber fissure seams telegraphing fragile footing
      m.addBox( 0.0,  -0.01,  0.0,  0.07, 0.04, 0.94, [1.0, 0.72, 0.34], [0.95, 0.58, 0.24], [0.82, 0.44, 0.18]);
      m.addBox( 0.0,  -0.01,  0.06, 0.94, 0.04, 0.06, [1.0, 0.72, 0.34], [0.95, 0.58, 0.24], [0.82, 0.44, 0.18]);
      return m.build();
    })(),
    // 84. 3D Co-op Ping Beacon (skyward light pillar + floating diamond chevron)
    ping_beacon: (() => {
      const m = createMeshBuilder();
      // Vertical translucent beacon beam
      m.addBox(0, 2.2, 0, 0.20, 4.4, 0.20, [1.0, 1.0, 1.0], [0.96, 0.98, 1.0], [0.90, 0.94, 1.0]);
      // Floating marker diamond & downward pointer tip
      m.addTaperedBox(0, 2.55, 0, 0.76, 0.56, 0.76, 0.06, [1.0, 1.0, 1.0], [0.96, 0.98, 1.0], [0.88, 0.92, 0.98]);
      m.addTaperedBox(0, 3.10, 0, 0.08, 0.54, 0.08, 9.5, [1.0, 1.0, 1.0], [0.96, 0.98, 1.0], [0.90, 0.94, 0.98]);
      return m.build();
    })(),
    // 85. Iconic Mondstadt Windmill Tower (whitewashed plaster + timber frame + terracotta shingled roof)
    genshin_windmill_tower: (() => {
      const m = createMeshBuilder();
      const base = [0.68, 0.64, 0.58], wall = [0.94, 0.91, 0.84], wallS = [0.82, 0.78, 0.72];
      const roof = [0.76, 0.34, 0.26], roofS = [0.62, 0.26, 0.20], wood = [0.44, 0.30, 0.20];
      m.addCylinder(0, 0.90, 0, 0.92, 1.18, 1.80, 10, base, base, [0.48, 0.46, 0.46]);
      m.addCylinder(0, 3.00, 0, 0.70, 0.92, 2.40, 10, wall, wallS, base);
      m.addCylinder(0, 4.70, 0, 0.08, 1.02, 1.25, 10, roof, roofS, wood);
      m.addCylinder(0, 4.12, 0, 0.80, 0.80, 0.14, 10, wood, wood, wood);
      m.addCylinder(0, 3.85, 0.76, 0.20, 0.20, 0.38, 8, wood, wood, wood);
      return m.build();
    })(),
    // 86. Rotating Mondstadt Windmill Sails (4 cream-canvas timber blades rotating around local Z at hub y=3.85!)
    genshin_windmill_sails: (() => {
      const m = createMeshBuilder();
      const wood = [0.48, 0.32, 0.20], sail = [0.97, 0.94, 0.84], sailS = [0.88, 0.84, 0.72];
      m.addBox(0, 0, 0, 0.18, 5.20, 0.10, wood, wood, wood);
      m.addBox(0, 0, 0, 5.20, 0.18, 0.10, wood, wood, wood);
      m.addBox( 0.32,  1.52, 0.03, 0.56, 2.00, 0.05, sail, sailS, sailS);
      m.addBox(-0.32, -1.52, 0.03, 0.56, 2.00, 0.05, sail, sailS, sailS);
      m.addBox( 1.52, -0.32, 0.03, 2.00, 0.56, 0.05, sail, sailS, sailS);
      m.addBox(-1.52,  0.32, 0.03, 2.00, 0.56, 0.05, sail, sailS, sailS);
      return m.build();
    })(),
    // 87. Iconic Genshin Teleport Waypoint Spire (stepped carved plinth + fluted ivory-gold spire + floating diamond core)
    genshin_waypoint: (() => {
      const m = createMeshBuilder();
      const stL = [0.88, 0.86, 0.82], stM = [0.70, 0.70, 0.72], gold = [0.94, 0.80, 0.44];
      m.addCylinder(0, 0.12, 0, 0.76, 0.94, 0.24, 8, stL, stM, [0.50, 0.52, 0.58]);
      m.addTaperedBox(0, 1.08, 0, 0.28, 1.72, 0.28, 1.65, stL, stM, [0.52, 0.54, 0.60]);
      m.addBox(0, 1.98, 0, 0.42, 0.12, 0.42, gold, [0.78, 0.64, 0.30], stM);
      m.addTaperedBox(-0.34, 1.48, 0, 0.10, 0.82, 0.14, 0.45, gold, stL, stM);
      m.addTaperedBox( 0.34, 1.48, 0, 0.10, 0.82, 0.14, 0.45, gold, stL, stM);
      m.addTaperedBox(0, 2.52, 0, 0.28, 0.42, 0.28, 0.08, [1.0, 1.0, 1.0], [0.92, 0.98, 1.0], [0.80, 0.92, 1.0]);
      m.addTaperedBox(0, 2.18, 0, 0.06, 0.28, 0.06, 4.4, [1.0, 1.0, 1.0], [0.92, 0.98, 1.0], [0.80, 0.92, 1.0]);
      return m.build();
    })(),
    // 88. Ancient Mondstadt Carved Travertine Ruin Archway (scenic framing on sector courtyards & vista ridges)
    genshin_ruin_arch: (() => {
      const m = createMeshBuilder();
      const stL = [0.84, 0.80, 0.72], stM = [0.68, 0.64, 0.58], stD = [0.50, 0.50, 0.54];
      const gold = [0.90, 0.76, 0.44], moss = [0.34, 0.54, 0.24];
      m.addTaperedBox(-1.65, 1.35, 0, 0.52, 2.70, 0.56, 1.18, stL, stM, stD);
      m.addTaperedBox( 1.65, 1.35, 0, 0.52, 2.70, 0.56, 1.18, stL, stM, stD);
      m.addBox(0, 2.86, 0, 4.10, 0.44, 0.66, stL, stM, stD);
      m.addBox(0, 3.16, 0, 2.80, 0.22, 0.54, moss, [0.24, 0.44, 0.20], stM);
      m.addBox(0, 2.66, 0, 3.60, 0.10, 0.70, gold, [0.76, 0.62, 0.30], stM);
      return m.build();
    })(),
  };

  // Stream Local 3D Forge v13 sculpted 3D meshes (generated from the 2D Nano Banana art) into PREFABS!
  const FORGED_MESHES = {};
  async function loadForgedPrefabAsset(key, meta) {
    const raw = await fetchGunzip(`assets/forged/${key}.bin.gz`);
    const vCount = meta.vCount, iCount = meta.iCount;
    let off = 0;
    const posQ = new Uint16Array(raw.buffer, off, vCount * 3); off += vCount * 6;
    const idx  = new Uint16Array(raw.buffer, off, iCount);     off += iCount * 2;
    const nrmQ = new Int8Array(raw.buffer, off, vCount * 3);   off += vCount * 3;
    const colQ = new Uint8Array(raw.buffer, off, vCount * 3);  off += vCount * 3;

    const pos = new Float32Array(vCount * 3);
    const nrm = new Float32Array(vCount * 3);
    const col = new Float32Array(vCount * 3);
    const [mx, my, mz] = meta.pMin;
    const [sx, sy, sz] = meta.pScale;
    const inv16 = 1.0 / 65535.0, inv7 = 1.0 / 127.0, inv8 = 1.0 / 255.0;
    for (let i = 0; i < vCount; i++) {
      const i3 = i * 3;
      pos[i3]     = mx + posQ[i3]   * inv16 * sx;
      pos[i3 + 1] = my + posQ[i3+1] * inv16 * sy;
      pos[i3 + 2] = mz + posQ[i3+2] * inv16 * sz;
      nrm[i3]     = nrmQ[i3]   * inv7;
      nrm[i3 + 1] = nrmQ[i3+1] * inv7;
      nrm[i3 + 2] = nrmQ[i3+2] * inv7;
      col[i3]     = colQ[i3]   * inv8;
      col[i3 + 1] = colQ[i3+1] * inv8;
      col[i3 + 2] = colQ[i3+2] * inv8;
    }
    const bPos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    const bNrm = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bNrm); gl.bufferData(gl.ARRAY_BUFFER, nrm, gl.STATIC_DRAW);
    const bCol = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bCol); gl.bufferData(gl.ARRAY_BUFFER, col, gl.STATIC_DRAW);
    const bIdx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    return { bPos, bNrm, bCol, bIdx, iCount, idxType: gl.UNSIGNED_SHORT, isForged: true };
  }
  fetchJsonAsset("assets/forged/forged_meta.json").then((fm) => {
    if (!fm) return;
    Object.keys(fm).forEach((k) => {
      if (!fm[k].overridePrefab) return;
      loadForgedPrefabAsset(k, fm[k]).then((mesh) => {
        FORGED_MESHES[k] = mesh;
        PREFABS[k] = mesh;
      }).catch((e) => console.warn("Forged prefab skip:", k, e));
    });
  }).catch(() => {});

  // =========================================================================
  // 5. PROCEDURAL WEB AUDIO SYNTHESIZER (WITH MASTER COMPRESSOR & CLEANUP)
  // =========================================================================
  let audioCtx = null;
  let audioMaster = null;
  let soundEnabled = true;
  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        audioCtx = new AC();
        const comp = audioCtx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-16, audioCtx.currentTime);
        comp.knee.setValueAtTime(18, audioCtx.currentTime);
        comp.ratio.setValueAtTime(6, audioCtx.currentTime);
        comp.attack.setValueAtTime(0.004, audioCtx.currentTime);
        comp.release.setValueAtTime(0.14, audioCtx.currentTime);
        const master = audioCtx.createGain();
        master.gain.setValueAtTime(0.9, audioCtx.currentTime);
        master.connect(comp);
        comp.connect(audioCtx.destination);
        audioMaster = master;
      }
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
    osc.connect(gain).connect(audioMaster || ctx.destination);
    osc.onended = () => {
      try { osc.disconnect(); gain.disconnect(); } catch (e) {}
    };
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
    staminaEmpty: () => { playTone(210, 145, 0.09, "triangle", 0.08); playTone(165, 115, 0.10, "sine", 0.07, 0.06); },
    shockWarn: () => { playTone(280, 560, 0.30, "triangle", 0.08); playTone(420, 760, 0.26, "sine", 0.05, 0.08); },
    shockPulse: () => { playTone(440, 105, 0.26, "sawtooth", 0.11); playTone(720, 210, 0.22, "triangle", 0.08, 0.02); },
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
    trapForest: () => { playTone(260, 90, 0.26, "sawtooth", 0.11); playTone(420, 180, 0.20, "triangle", 0.08, 0.06); },
    trapDesert: () => { playTone(180, 68, 0.34, "triangle", 0.12); playTone(120, 55, 0.30, "sine", 0.10, 0.08); },
    trapArctic: () => { playTone(980, 320, 0.18, "sine", 0.11); playTone(1320, 540, 0.22, "triangle", 0.09, 0.05); },
    trapOcean:  () => { playTone(360, 120, 0.28, "sine", 0.12); playTone(540, 200, 0.22, "triangle", 0.09, 0.05); },
    critter: () => { playTone(660, 880, 0.08, "sine", 0.09); playTone(880, 1175, 0.11, "triangle", 0.08, 0.06); },
    critterFriend: () => { [587, 740, 880, 1175, 1480].forEach((f, i) => playTone(f, f * 1.06, 0.14, "sine", 0.11, i * 0.055)); },
    runeStep: (n = 0) => { const f = [523, 659, 784, 1046][n % 4]; playTone(f, f * 1.12, 0.16, "triangle", 0.12); },
    runeFail: () => { playTone(220, 140, 0.20, "sawtooth", 0.10); playTone(180, 110, 0.22, "square", 0.06, 0.06); },
    mirrorTurn: () => { playTone(740, 988, 0.11, "sine", 0.10); playTone(1175, 1319, 0.09, "triangle", 0.07, 0.04); },
    syncCharge: () => { playTone(440, 880, 0.18, "sine", 0.11); playTone(659, 1319, 0.16, "triangle", 0.08, 0.05); },
    chimeNote: (n = 0) => { const f = [523.25, 587.33, 659.25, 783.99][n % 4]; playTone(f, f * 1.01, 0.26, "sine", 0.12); playTone(f * 2, f * 2, 0.18, "triangle", 0.05, 0.02); },
    flamePick: () => { playTone(320, 680, 0.18, "triangle", 0.11); playTone(480, 960, 0.16, "sine", 0.08, 0.04); },
    flameLight: () => { playTone(520, 1040, 0.20, "triangle", 0.12); playTone(780, 1320, 0.18, "sine", 0.09, 0.05); },
    tileFlip: () => { playTone(460, 640, 0.09, "triangle", 0.10); },
    orbAttach: () => { playTone(420, 840, 0.14, "sine", 0.10); playTone(630, 1060, 0.12, "triangle", 0.07, 0.03); },
    shrinePulse: (p = 0) => { const f = 380 + p * 520; playTone(f, f * 1.08, 0.12, "sine", 0.08); },
    stompGem: () => { playTone(260, 740, 0.16, "triangle", 0.13); playTone(520, 1040, 0.14, "sine", 0.09, 0.03); },
    dialTurn: () => { playTone(580, 820, 0.10, "sine", 0.10); },
    gatePass: (n = 0) => { const f = [587, 740, 988][n % 3]; playTone(f, f * 1.2, 0.13, "triangle", 0.12); },
    vaneSpin: (p = 0) => { const f = 320 + p * 640; playTone(f, f * 1.12, 0.11, "sine", 0.08); },
    memoryMatch: () => { [587, 784, 1175].forEach((f, i) => playTone(f, f, 0.14, "sine", 0.11, i * 0.05)); },
    crownGet: () => { [659, 880, 1175, 1568].forEach((f, i) => playTone(f, f * 1.04, 0.16, "triangle", 0.12, i * 0.05)); },
    sentinelWarn: () => { playTone(320, 160, 0.16, "sawtooth", 0.11); },
    pingLook: () => { playTone(880, 1175, 0.11, "sine", 0.10); playTone(1319, 1319, 0.14, "triangle", 0.07, 0.06); },
    pingAnchor: () => { playTone(330, 220, 0.14, "triangle", 0.12); playTone(659, 880, 0.14, "sine", 0.09, 0.06); },
    pingSync: (step = 3) => {
      if (step === 0) { [587, 880, 1175].forEach((f, i) => playTone(f, f * 1.06, 0.15, "triangle", 0.12, i * 0.03)); }
      else { const f = step === 3 ? 523 : (step === 2 ? 587 : 659); playTone(f, f * 1.02, 0.12, "sine", 0.11); }
    },
    pingHelp: () => { playTone(740, 988, 0.11, "triangle", 0.12); playTone(988, 740, 0.12, "triangle", 0.11, 0.12); },
    surge: () => { [523, 659, 784, 1046, 1319].forEach((f, i) => playTone(f, f * 1.05, 0.18, "triangle", 0.12, i * 0.045)); },
    storyBeat: () => { playTone(523, 659, 0.14, "sine", 0.05); playTone(784, 784, 0.18, "triangle", 0.04, 0.07); },
    step: (biome) => {
      const f = biome === "arctic" ? 520 : (biome === "desert" ? 185 : (biome === "ocean" ? 310 : 240));
      playTone(f * (0.92 + Math.random() * 0.16), f * 0.62, 0.045, "triangle", 0.032);
    },
    lose: () => { [392, 349, 311, 233].forEach((f, i) => playTone(f, f * 0.94, 0.24, "sawtooth", 0.10, i * 0.12)); },
    win: () => { [523, 659, 784, 1046, 987, 1046, 1318].forEach((f, i) => playTone(f, f, 0.22, "triangle", 0.13, i * 0.09)); },
  };

  // Gentle Procedural Pentatonic Biome Music Bed (crossfades & harmonizes when Girl & Boy reunite!)
  let musicTimer = 1.2, musicStep = 0;
  const BIOME_SCALES = {
    forest: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25], // Warm C-major pentatonic harp
    desert: [220.00, 261.63, 293.66, 329.63, 392.00, 440.00], // Airy A-minor / Dorian fifths
    arctic: [523.25, 587.33, 659.25, 783.99, 880.00, 1046.5], // Crystalline celesta
    ocean:  [293.66, 329.63, 392.00, 440.00, 523.25, 587.33], // Flowing marimba waves
  };
  function updateBiomeMusic(dt, biome, reunited) {
    if (!soundEnabled || !audioCtx || audioCtx.state !== "running" || !gameStarted || courseWon || courseLost) return;
    musicTimer -= dt;
    if (musicTimer > 0) return;
    const sc = BIOME_SCALES[biome] || BIOME_SCALES.forest;
    const idx = (musicStep * 2 + (musicStep % 3)) % sc.length;
    const note = sc[idx];
    const wave = biome === "arctic" ? "sine" : (biome === "desert" ? "triangle" : "sine");
    playTone(note, note * 1.003, 0.65, wave, 0.022);
    if (reunited) {
      // Harmonize a warm fifth/octave when Girl & Boy are finally reunited in the same world!
      playTone(note * 1.5, note * 1.503, 0.75, "triangle", 0.018, 0.08);
    }
    musicStep++;
    musicTimer = reunited ? (0.58 + (musicStep % 2) * 0.22) : (0.78 + (musicStep % 3) * 0.28);
  }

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
  // converge across 12 escalating puzzle sectors (~1,071m) to unite in ONE
  // shared Convergence Biome at Sector 12 & the Grand Summit!
  const BIOME_THEMES = {
    forest: {
      name: "Forest", icon: "🌲", plat: "grass_island", props: ["blossom_tree", "pine_tree"],
      envModel: "forest_tree", critter: "forest_fox", obstacle: "forest_obstacle",
      details: ["det_flower_tuft", "det_mushroom_cluster", "det_forest_lantern"],
      atmoCol: [1.0, 0.76, 0.86],
      animalName: "Forest Fox", animalIcon: "🦊", animalPower: "Nimble Speed +10s Time",
      animalChats: ["🦊 Forest Fox yips happily and dances around your feet!", "🦊 Forest Fox points toward the cherry blossoms ahead!", "🦊 Forest Fox wags its fluffy tail — Speed Blessing refreshed!"],
      cliff: "cliff_forest", ridge: "ridge_forest", vista: "vista_forest", natBarrier: "nat_barrier_forest", trap: "trap_forest",
      pillarTint: [0.62, 0.46, 0.30],
      barrierName: "✦ Ancient Anemo Seal", barrierVerb: "release the rune seal",
      trapName: "Cider Lake Rapids", trapIcon: "🌊", trapSfx: "trapForest",
      trapCol: [0.22, 0.72, 0.84], trapCol2: [0.78, 0.96, 0.98],
      friction: 40.0, bounceTint: [0.98, 0.38, 0.50], bumperTint: [0.58, 0.38, 0.22],
      sky: { bot: [0.86, 0.95, 0.95], mid: [0.38, 0.74, 0.98], top: [0.14, 0.44, 0.88], sun: [1.00, 0.95, 0.78], fog: [0.76, 0.91, 0.98] },
    },
    desert: {
      name: "Desert", icon: "🏜", plat: "sand_island", props: ["cactus_pillar", "pyramid_obelisk"],
      envModel: "desert_ruin", critter: "desert_fennec", obstacle: "desert_obstacle",
      details: ["det_desert_urn", "det_desert_agave", "det_desert_brazier"],
      atmoCol: [1.0, 0.88, 0.54],
      animalName: "Desert Fennec", animalIcon: "🦊", animalPower: "Bonus Star ★ + Wind Shield",
      animalChats: ["🦊 Desert Fennec twitches its giant ears happily!", "🦊 Desert Fennec shields you from the desert gusts!", "🦊 Desert Fennec does a joyful sand-hop beside you!"],
      cliff: "cliff_desert", ridge: "ridge_desert", vista: "vista_desert", natBarrier: "nat_barrier_desert", trap: "trap_desert",
      pillarTint: [0.92, 0.74, 0.46],
      barrierName: "🪨 Ancient Sandstone Monolith", barrierVerb: "lower the stone wall",
      trapName: "Desert Quicksand Pit", trapIcon: "🏜", trapSfx: "trapDesert",
      trapCol: [0.94, 0.76, 0.42], trapCol2: [0.82, 0.56, 0.28],
      friction: 38.0, bounceTint: [0.98, 0.66, 0.22], bumperTint: [0.76, 0.48, 0.24],
      sky: { bot: [1.00, 0.88, 0.68], mid: [0.68, 0.78, 0.90], top: [0.24, 0.46, 0.82], sun: [1.00, 0.92, 0.64], fog: [0.96, 0.84, 0.66] },
    },
    arctic: {
      name: "Arctic", icon: "❄", plat: "ice_island", props: ["ice_crystal", "ice_crystal"],
      envModel: "arctic_pine", critter: "arctic_penguin", obstacle: "arctic_obstacle",
      details: ["det_ice_cluster", "det_mini_snowman", "det_snow_lantern"],
      atmoCol: [0.94, 0.98, 1.0],
      animalName: "Scarf Penguin", animalIcon: "🐧", animalPower: "Anti-Slip Ice Grip",
      animalChats: ["🐧 Scarf Penguin flaps its flippers and chirps cheerfully!", "🐧 Scarf Penguin shares warm glacier traction — Ice Grip refreshed!", "🐧 Scarf Penguin waddles happily right next to you!"],
      cliff: "cliff_arctic", ridge: "ridge_arctic", vista: "vista_arctic", natBarrier: "nat_barrier_arctic", trap: "trap_arctic",
      pillarTint: [0.76, 0.92, 1.0],
      barrierName: "🧊 Sheer Glacier Wall", barrierVerb: "shatter the ice wall",
      trapName: "Freezing Glacial Crevasse", trapIcon: "❄", trapSfx: "trapArctic",
      trapCol: [0.58, 0.90, 1.0], trapCol2: [0.22, 0.56, 0.88],
      friction: 5.0, bounceTint: [0.42, 0.86, 1.0], bumperTint: [0.58, 0.86, 0.98],
      sky: { bot: [0.80, 0.92, 0.99], mid: [0.32, 0.62, 0.88], top: [0.10, 0.24, 0.56], sun: [0.92, 0.97, 1.00], fog: [0.74, 0.88, 0.98] },
    },
    ocean: {
      name: "Ocean", icon: "🌊", plat: "coral_island", props: ["coral_arch", "coral_arch"],
      envModel: "ocean_coral", critter: "ocean_otter", obstacle: "ocean_obstacle",
      details: ["det_starfish", "det_pearl_clam", "det_coral_lamp"],
      atmoCol: [0.76, 0.98, 1.0],
      animalName: "Pearl Otter", animalIcon: "🦦", animalPower: "Pearl Heal ♥ + Buoyant Jump",
      animalChats: ["🦦 Pearl Otter claps its paws and shows you its shiny pearl!", "🦦 Pearl Otter shares buoyant sea-breeze magic — Jump Boost refreshed!", "🦦 Pearl Otter splashes happily beside you!"],
      cliff: "cliff_ocean", ridge: "ridge_ocean", vista: "vista_ocean", natBarrier: "nat_barrier_ocean", trap: "trap_ocean",
      pillarTint: [0.36, 0.78, 0.82],
      barrierName: "🌊 Reef & Giant Kelp Wall", barrierVerb: "part the reef barrier",
      trapName: "Fontaine Lagoon Undertow", trapIcon: "🌊", trapSfx: "trapOcean",
      trapCol: [0.18, 0.78, 0.88], trapCol2: [0.80, 0.98, 1.00],
      friction: 40.0, bounceTint: [0.20, 0.88, 0.84], bumperTint: [0.98, 0.42, 0.36],
      sky: { bot: [0.82, 0.97, 0.96], mid: [0.26, 0.76, 0.96], top: [0.08, 0.42, 0.86], sun: [1.00, 0.97, 0.82], fog: [0.72, 0.93, 0.97] },
    },
  };

  // =========================================================================
  // 6B. 360-TYPE INTERACTIVE CO-OP PUZZLE CODEX (12 TERRAINS × 30 MECHANICS)
  // =========================================================================
  // 12 distinct multi-elevation terrain topologies × 30 distinct interactive
  // co-op mechanics = 360 unique interactive puzzles (#001-#360).
  // Across Chapters 1-4 (48 stages), every chapter uses all 30 mechanics!
  const TERRAIN_SPECS = [
    { key: "terraced_valley",        name: "Terraced Valley",        short: "Valley",       len: 86, dy:  2.0 },
    { key: "two_story_fortress",     name: "Two-Story Fortress",     short: "Fortress",     len: 88, dy:  2.5 },
    { key: "deep_basin_sanctuary",   name: "Deep Basin Sanctuary",   short: "Basin",        len: 88, dy:  2.5 },
    { key: "descending_vault_spire", name: "Descending Vault Spire", short: "Vault Spire",  len: 88, dy: -2.0 },
    { key: "switchback_mountain",    name: "Switchback Mountain",    short: "Mountain",     len: 88, dy:  2.0 },
    { key: "twin_arch_grotto",       name: "Twin Arch Grotto",       short: "Grotto",       len: 88, dy:  1.5 },
    { key: "spiral_canyon_well",     name: "Spiral Canyon Well",     short: "Spiral Well",  len: 88, dy:  2.0 },
    { key: "hanging_bridge_gorge",   name: "Hanging Bridge Gorge",   short: "Bridge Gorge", len: 86, dy:  1.5 },
    { key: "tiered_amphitheater",    name: "Tiered Amphitheater",    short: "Amphitheater", len: 88, dy: -1.5 },
    { key: "sky_catwalk_shaft",      name: "Sky Catwalk Shaft",      short: "Catwalk",      len: 88, dy: -1.0 },
    { key: "canyon_rapids_ferry",    name: "Canyon Rapids Ferry",    short: "Rapids Ferry", len: 88, dy:  2.0 },
    { key: "convergence_temple",     name: "Convergence Temple",     short: "Temple",       len: 96, dy:  8.5 },
  ];

  const MECHANIC_SPECS = [
    { key: "crystal_lever",        name: "Crystal Seal Lever",      icon: "💎", hint: "Shatter the Cracked Seal (F) & flip the Lever" },
    { key: "crate_plate",          name: "Sealed Rune Crate",       icon: "📦", hint: "Break the Seal (F) & push the Rune Crate onto the Plate" },
    { key: "ordered_runes",        name: "3-Rune Pillar Order",     icon: "🔮", hint: "Activate the 3 Rune Pillars in glowing 1→2→3 order" },
    { key: "sync_stomp",           name: "Dual-Realm Sync Stomp",   icon: "⚡", hint: "Charge BOTH Girl & Boy Sync Pads within 5.5s (Tab to swap!)" },
    { key: "mirror_beam",          name: "Mirror Light-Beam",       icon: "🔦", hint: "Rotate the Crystal Mirror (touch or T) to fire the beam into the Prism" },
    { key: "dash_rings",           name: "Aerial Dash-Bell Rings",  icon: "🔔", hint: "Bounce & soar through all 3 floating Aerial Bell Rings" },
    { key: "animal_totem",         name: "Animal Paw-Totem",        icon: "🐾", hint: "Pet the cute biome animal (T) & lead it onto the Paw Totem" },
    { key: "dual_crates",          name: "Twin Counterweight",      icon: "⚖", hint: "Push BOTH Heavy Rune Crates onto the Twin Pressure Plates" },
    { key: "timed_relay",          name: "Timed Switch Relay",      icon: "⏱", hint: "Hit the 15s Countdown Switch & swap to cross before it expires" },
    { key: "music_chimes",         name: "Musical Chime Melody",    icon: "🎵", hint: "Ring the 3 glowing Crystal Wind-Chimes in melodic order!" },
    { key: "lantern_braziers",     name: "Spirit Torch Relay",      icon: "🔥", hint: "Touch the Eternal Flame & carry Spirit Fire to light both Cold Braziers!" },
    { key: "flip_tiles",           name: "Lights-Out Glow Grid",    icon: "💠", hint: "Step on the 2×2 Glow Tiles (flips self + clockwise neighbor) until all 4 shine!" },
    { key: "magnet_orb",           name: "Magnetic Orb Escort",     icon: "🧲", hint: "Touch the floating Energy Orb so it trails behind you & dock it in the Socket!" },
    { key: "target_crystals",      name: "Resonance Targets",       icon: "🎯", hint: "Shatter all 3 floating Resonance Crystals (Dash F, Anchor Slam F, or Jump-Strike)!" },
    { key: "charge_shrine",        name: "Channeling Shrine Hold",  icon: "🛡", hint: "Stand inside the glowing Shrine for 2.4s while dodging or Anchor-Shielding (F)!" },
    { key: "ground_stomp_gems",    name: "Jump-Stomp Gem Trio",     icon: "💥", hint: "Jump & stomp from above onto all 3 glowing Floor Gems!" },
    { key: "color_prism_dial",     name: "Chromatic Prism Dial",    icon: "🌈", hint: "Cycle the Color Prism Dial (touch or T) to match the Target Color Beacon!" },
    { key: "sprint_checkpoints",   name: "Speed-Gate Relay",        icon: "🏃", hint: "Sprint through all 3 Speed-Gate Arches within 4.5s!" },
    { key: "wind_vane_spinner",    name: "Wind-Vane Turbine",       icon: "🌀", hint: "Dash (F) or sprint circles around the Wind-Vane Turbine to spin it to 100%!" },
    { key: "echo_bell_duo",        name: "Twin Echo Bells",         icon: "🛎", hint: "Strike Bell A then sprint to strike Bell B within 4.0s while the echo rings!" },
    { key: "rolling_boulder_bowl", name: "Crystal Marble Basin",    icon: "🎱", hint: "Bump & dribble the rolling Crystal Marble right into the Pedestal Cup!" },
    { key: "memory_pair_tiles",    name: "Rune Memory Match",       icon: "🃏", hint: "Step on the 4 Mystery Tiles to uncover & match both glowing Color Pairs!" },
    { key: "double_jump_crown",    name: "High-Apex Sky Crown",     icon: "👑", hint: "Double-Jump (Space×2) or Slingshot-Dash (F) to snatch the floating Sky Crown!" },
    { key: "tether_anchor_pad",    name: "Role Power-Pad",          icon: "⚓", hint: "Girl: Slingshot-Dash (F) across the Pad · Boy: Anchor-Hold (F) on it for 1.2s!" },
    { key: "stealth_lantern_eye",  name: "Watchful Sentinel Idol",  icon: "👁", hint: "Sneak behind the rotating Sentinel Eye's beam to hit the Calm Switch!" },
    { key: "falling_star_catcher", name: "Falling Star Catcher",    icon: "🌠", hint: "Chase & catch 3 glowing Falling Sky-Stars around the Star Beacon!" },
    { key: "crate_bridge_gap",     name: "Counter-Switch Balance",  icon: "🌉", hint: "Push the Rune Crate onto Plate A, then step on Plate B to latch the Balance!" },
    { key: "laser_mirror_duo",     name: "Twin-Mirror Beam Relay",  icon: "✴", hint: "Align BOTH Crystal Mirrors (touch or T) to bounce the laser into the Prism!" },
    { key: "harmonic_pillar_circle",name:"Orbiting Halo Trail",     icon: "⭕", hint: "Run a lap around the Crystal Spire to absorb all 4 orbiting Halo Sparks!" },
    { key: "critter_cheer_stage",  name: "Companion Dance Stage",   icon: "🎉", hint: "Stand on the Festival Stage & press T (or jump 3×) to cheer with the animal!" },
  ];

  const PUZZLE_CATALOG = [];
  for (let tIdx = 0; tIdx < TERRAIN_SPECS.length; tIdx++) {
    for (let mIdx = 0; mIdx < MECHANIC_SPECS.length; mIdx++) {
      const num = PUZZLE_CATALOG.length + 1;
      const tSpec = TERRAIN_SPECS[tIdx];
      const mSpec = MECHANIC_SPECS[mIdx];
      PUZZLE_CATALOG.push({
        num,
        id: `#${String(num).padStart(3, "0")}`,
        terrainIdx: tIdx,
        mechIdx: mIdx,
        terrainKey: tSpec.key,
        mechKey: mSpec.key,
        icon: mSpec.icon,
        name: `${tSpec.short} · ${mSpec.name}`,
        fullTitle: `#${String(num).padStart(3, "0")} ${mSpec.icon} ${tSpec.short} ${mSpec.name}`,
        hint: mSpec.hint,
      });
    }
  }

  function buildEpicChapter(cfg) {
    const platforms = [], levers = [], plates = [], timedSwitches = [], crates = [];
    const barriers = [], fans = [], portals = [], gates = [], bounces = [], bumpers = [];
    const stars = [], crystals = [], props = [], critters = [], milestoneZones = [], sectorMarks = [];
    const runePillars = [], syncPads = [], beamRelays = [], dashRings = [], animalTotems = [], comboLinks = [];
    const chimeBells = [], flameBraziers = [], flipTiles = [], magnetOrbs = [], targetCrystals = [], chargeShrines = [];
    const extraPuzzles = [], bonusLinks = [], landmarks = [];
    const pfx = cfg.id;
    const chIdx = cfg.chIdx || 0;
    const pSeed = cfg.puzzleSeed || 0;
    const speedMul = cfg.speedMul || 1.0;
    let curSecIdx = 0;

    // Completely separate realms for Sectors 1-11 so Girl & Boy CANNOT see each other on the map!
    // At the end of Sector 11, Grand Convergence Portals bring both to x = 0 (Sector 12, endBiome)!
    const BASE_GX = -140.0;
    const BASE_BX =  140.0;
    let GX = BASE_GX;
    let BX = BASE_BX;

    function platPref(b) { return BIOME_THEMES[b].plat; }
    function propPref(b, k = 0) { return BIOME_THEMES[b].props[k % 2]; }
    function P(p, biome) { platforms.push({ ...p, biome }); }
    function PR(biome, x, y, z, s = 0.95, k = 0, yaw = null, noCollide = false) {
      const autoYaw = yaw !== null ? yaw : ((Math.abs(x * 13 + z * 7) % 628) / 100.0);
      props.push({ prefab: propPref(biome, k), meshKey: BIOME_THEMES[biome].envModel, biome, x, y, z, s, yaw: autoYaw, noCollide });
    }
    function CR(biome, x, y, z, yaw = 0.0, s = 1.0) {
      critters.push({ meshKey: BIOME_THEMES[biome].critter, biome, x, y, z, yaw, s });
    }
    function ST(x, y, z) { stars.push([+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)]); }
    function BP(x, y, z, ax, speed, phase = 0, biome = cfg.endBiome) {
      const secScale = 1.0 + curSecIdx * 0.022;
      bumpers.push({ x, y, z, ax, az: 0, speed: +(speed * speedMul * secScale).toFixed(2), phase, biome, meshKey: BIOME_THEMES[biome].obstacle });
    }
    function addStairs(cx, y0, z0, steps, dyStep, dzStep, sx, sz, biome) {
      for (let i = 1; i <= steps; i++) {
        P({ x: cx, y: +(y0 + dyStep * i).toFixed(2), z: +(z0 + dzStep * i).toFixed(2), sx, sy: 1.0, sz, prefab: platPref(biome) }, biome);
      }
    }

    // Unified Interactive Co-op Puzzle Placer (instantiates ANY of the 30 interactive mechanics cleanly on an arena!)
    function placeInteractivePuzzle(mechIdx, opts) {
      const { cx, y, z, role, color, linkId, grants, syncId, biome, secNum, actionMsg, compact, tagSuffix } = opts;
      const sgn = role === "girl" ? -1 : 1;
      const sc = compact ? 0.64 : 1.0;
      const pTag = `${pfx}_s${secNum}_${role}${tagSuffix || ""}`;
      const who = role === "girl" ? "Girl" : "Boy";

      if (mechIdx === 0) {
        barriers.push({ x: +(cx + sgn * 1.4 * sc).toFixed(2), y, z, sx: 0.9, sz: compact ? 2.4 : 3.2, role, color });
        levers.push({ x: +(cx + sgn * 3.0 * sc).toFixed(2), y, z, linkId, color, msg: `S${secNum}: ${who} shattered the Seal & ${actionMsg}` });
      } else if (mechIdx === 1) {
        barriers.push({ x: +(cx + sgn * 1.4 * sc).toFixed(2), y, z: +(z + 0.4).toFixed(2), sx: 0.9, sz: compact ? 2.4 : 3.2, role, color });
        crates.push({ x: +(cx + sgn * 3.0 * sc).toFixed(2), y, z: +(z + 0.4).toFixed(2) });
        plates.push({ x: +(cx - sgn * 2.0 * sc).toFixed(2), y, z: +(z - 1.3 * sc).toFixed(2), linkId, color, msg: `S${secNum}: ${who} weighted the Rune Plate & ${actionMsg}` });
      } else if (mechIdx === 2) {
        const seqId = `${pTag}_seq`;
        [[cx - 2.6 * sc, z + 1.8 * sc], [cx + 2.6 * sc, z + 1.8 * sc], [cx, z - 2.0 * sc]].forEach((pt, idx) => {
          runePillars.push({ x: +pt[0].toFixed(2), y, z: +pt[1].toFixed(2), seqId, orderIdx: idx, totalSteps: 3, linkId, color, msg: `S${secNum}: ${who} completed the 3-Rune Sequence & ${actionMsg}` });
        });
      } else if (mechIdx === 3) {
        syncPads.push({ x: +cx.toFixed(2), y, z: +(z - 0.5).toFixed(2), syncId, role, color, duration: 5.5, grants: grants || [linkId], msg: `S${secNum}: ⚡ Dual-Realm Sync Stomp Locked — Both Paths Unlocked!` });
      } else if (mechIdx === 4) {
        const mx = +(cx - sgn * 2.1 * sc).toFixed(2), rx = +(cx + sgn * 2.2 * sc).toFixed(2), mz = +(z + 0.2).toFixed(2);
        const targetStep = sgn > 0 ? 1 : 3;
        beamRelays.push({ x: mx, y, z: mz, rx, rz: mz, curStep: (targetStep + 1 + ((secNum + chIdx) % 3)) % 4, targetStep, linkId, color, msg: `S${secNum}: 🔦 ${who} aligned the Crystal Mirror Beam & ${actionMsg}` });
      } else if (mechIdx === 5) {
        const ringSetId = `${pTag}_rings`;
        bounces.push({ x: +(cx - sgn * 2.6 * sc).toFixed(2), y, z: +(z + 1.9 * sc).toFixed(2) });
        [[cx - sgn * 1.3 * sc, y + 2.5, z + 0.5 * sc], [cx, y + 3.4, z - 0.7 * sc], [cx + sgn * 1.6 * sc, y + 2.5, z - 1.7 * sc]].forEach((rp, idx) => {
          dashRings.push({ x: +rp[0].toFixed(2), y: +rp[1].toFixed(2), z: +rp[2].toFixed(2), ringSetId, idx, total: 3, linkId, color, msg: `S${secNum}: 🔔 ${who} rang all 3 Aerial Bell Rings & ${actionMsg}` });
        });
      } else if (mechIdx === 6) {
        CR(biome, +(cx - sgn * 2.6 * sc).toFixed(2), y, +(z + 1.8 * sc).toFixed(2), sgn * 0.45, 1.0);
        animalTotems.push({ x: +(cx + sgn * 2.1 * sc).toFixed(2), y, z: +(z - 1.6 * sc).toFixed(2), linkId, color, biome, msg: `S${secNum}: 🐾 ${who}'s Animal Companion blessed the Paw Totem & ${actionMsg}` });
      } else if (mechIdx === 7) {
        const w1 = `${pTag}_cw1`, w2 = `${pTag}_cw2`;
        crates.push({ x: +(cx - 2.7 * sc).toFixed(2), y, z: +(z + 1.5 * sc).toFixed(2) });
        crates.push({ x: +(cx + 2.7 * sc).toFixed(2), y, z: +(z + 1.5 * sc).toFixed(2) });
        plates.push({ x: +(cx - 2.0 * sc).toFixed(2), y, z: +(z - 1.7 * sc).toFixed(2), linkId: w1, color, msg: `S${secNum}: Counterweight 1/2 locked — push the second Rune Crate!` });
        plates.push({ x: +(cx + 2.0 * sc).toFixed(2), y, z: +(z - 1.7 * sc).toFixed(2), linkId: w2, color, msg: `S${secNum}: Counterweight 2/2 locked!` });
        comboLinks.push({ requires: [w1, w2], grants: linkId, msg: `S${secNum}: ⚖ ${who} balanced BOTH Counterweight Plates & ${actionMsg}` });
      } else if (mechIdx === 8) {
        timedSwitches.push({ x: +(cx - sgn * 1.9 * sc).toFixed(2), y, z: +(z + 0.5).toFixed(2), linkId, duration: 15.0, color: "gold", msg: `S${secNum}: ${who} triggered the 15s Relay Switch & ${actionMsg}` });
        if (!compact) BP(cx, y, +(z - 1.6 * sc).toFixed(2), 3.0, 2.5, role === "girl" ? 0.0 : 1.8, biome);
      } else if (mechIdx === 9) {
        const chimeId = `${pTag}_chime`;
        const melPatterns = [[0, 2, 3], [1, 3, 0], [2, 0, 1], [3, 1, 2]];
        const melody = melPatterns[(secNum + chIdx) % melPatterns.length];
        [[cx - 2.8 * sc, z + 1.3 * sc], [cx - 1.0 * sc, z - 1.6 * sc], [cx + 1.0 * sc, z - 1.6 * sc], [cx + 2.8 * sc, z + 1.3 * sc]].forEach((pt, idx) => {
          chimeBells.push({ x: +pt[0].toFixed(2), y, z: +pt[1].toFixed(2), chimeId, noteIdx: idx, melody, linkId, color, msg: `S${secNum}: 🎵 ${who} harmonized the Crystal Chime Melody & ${actionMsg}` });
        });
      } else if (mechIdx === 10) {
        const brazierSetId = `${pTag}_flame`;
        flameBraziers.push({ x: +cx.toFixed(2), y, z: +(z + 2.0 * sc).toFixed(2), setId: brazierSetId, isSource: true, linkId, color });
        flameBraziers.push({ x: +(cx - 2.7 * sc).toFixed(2), y, z: +(z - 1.8 * sc).toFixed(2), setId: brazierSetId, isSource: false, linkId, color, msg: `S${secNum}: 🔥 ${who} ignited BOTH Spirit Lanterns & ${actionMsg}` });
        flameBraziers.push({ x: +(cx + 2.7 * sc).toFixed(2), y, z: +(z - 1.8 * sc).toFixed(2), setId: brazierSetId, isSource: false, linkId, color, msg: `S${secNum}: 🔥 ${who} ignited BOTH Spirit Lanterns & ${actionMsg}` });
      } else if (mechIdx === 11) {
        const gridId = `${pTag}_grid`;
        const step = compact ? 1.02 : 1.42;
        const initStates = (secNum % 2 === 0) ? [false, true, false, true] : [true, false, true, false];
        [[cx - step, z - step], [cx + step, z - step], [cx + step, z + step], [cx - step, z + step]].forEach((pt, idx) => {
          flipTiles.push({ x: +pt[0].toFixed(2), y, z: +pt[1].toFixed(2), gridId, tileIdx: idx, lit: initStates[idx], linkId, color, msg: `S${secNum}: 💠 ${who} illuminated the entire Glow Grid & ${actionMsg}` });
        });
      } else if (mechIdx === 12) {
        magnetOrbs.push({ x: +(cx - sgn * 2.6 * sc).toFixed(2), y: +(y + 1.15).toFixed(2), z: +(z + 1.9 * sc).toFixed(2), sx: +(cx + sgn * 2.5 * sc).toFixed(2), sy: y, sz: +(z - 1.8 * sc).toFixed(2), linkId, color, msg: `S${secNum}: 🧲 ${who} docked the Magnetic Energy Orb & ${actionMsg}` });
        if (!compact) BP(cx, y, z, 2.6, 2.3, role === "girl" ? 0.5 : 2.2, biome);
      } else if (mechIdx === 13) {
        const tSetId = `${pTag}_tgt`;
        [[cx - 2.7 * sc, y + 1.55, z + 1.4 * sc], [cx, y + 2.25, z - 1.8 * sc], [cx + 2.7 * sc, y + 1.55, z + 1.4 * sc]].forEach((pt, idx) => {
          targetCrystals.push({ x: +pt[0].toFixed(2), y: +pt[1].toFixed(2), z: +pt[2].toFixed(2), tSetId, idx, role, linkId, color, msg: `S${secNum}: 🎯 ${who} shattered all 3 Resonance Targets & ${actionMsg}` });
        });
      } else if (mechIdx === 14) {
        chargeShrines.push({ x: +cx.toFixed(2), y, z: +(z + 0.3).toFixed(2), duration: 2.4, linkId, color, msg: `S${secNum}: 🛡 ${who} fully charged the Channeling Shrine & ${actionMsg}` });
        if (!compact) BP(cx, y, +(z + 0.3).toFixed(2), 3.0, 2.2, role === "girl" ? 0.0 : 1.7, biome);
      } else if (mechIdx === 15) {
        // 15. Jump-Stomp Gem Trio
        extraPuzzles.push({
          kind: "gem_stomp", x: +cx.toFixed(2), y, z: +z.toFixed(2), linkId, color,
          gems: [
            { x: +(cx - 2.6 * sc).toFixed(2), z: +(z + 1.6 * sc).toFixed(2), lit: false },
            { x: +(cx + 2.6 * sc).toFixed(2), z: +(z + 1.6 * sc).toFixed(2), lit: false },
            { x: +cx.toFixed(2),              z: +(z - 1.9 * sc).toFixed(2), lit: false },
          ],
          msg: `S${secNum}: 💥 ${who} stomped all 3 Floor Gems & ${actionMsg}`,
        });
      } else if (mechIdx === 16) {
        // 16. Chromatic Prism Dial
        const targetCol = (secNum + chIdx + (role === "boy" ? 1 : 0)) % 4;
        extraPuzzles.push({
          kind: "color_dial", x: +(cx - sgn * 1.9 * sc).toFixed(2), y, z: +z.toFixed(2),
          bx: +(cx + sgn * 2.1 * sc).toFixed(2), bz: +z.toFixed(2),
          curCol: (targetCol + 2) % 4, targetCol, linkId, color,
          msg: `S${secNum}: 🌈 ${who} matched the Chromatic Prism Dial & ${actionMsg}`,
        });
      } else if (mechIdx === 17) {
        // 17. Speed-Gate Relay (3.5-4.5s chain through 3 arches)
        extraPuzzles.push({
          kind: "sprint_gates", x: +cx.toFixed(2), y, z: +z.toFixed(2), linkId, color, duration: 4.8,
          gates: [
            { x: +(cx - 2.6 * sc).toFixed(2), z: +(z + 1.7 * sc).toFixed(2), yaw: 0.4, passed: false },
            { x: +cx.toFixed(2),              z: +(z - 1.9 * sc).toFixed(2), yaw: 0.0, passed: false },
            { x: +(cx + 2.6 * sc).toFixed(2), z: +(z + 1.7 * sc).toFixed(2), yaw: -0.4, passed: false },
          ],
          msg: `S${secNum}: 🏃 ${who} blazed through all 3 Speed-Gates & ${actionMsg}`,
        });
      } else if (mechIdx === 18) {
        // 18. Wind-Vane Turbine Spinner
        extraPuzzles.push({
          kind: "wind_vane", x: +cx.toFixed(2), y, z: +z.toFixed(2), linkId, color,
          msg: `S${secNum}: 🌀 ${who} spun the Wind-Vane Turbine to 100% & ${actionMsg}`,
        });
      } else if (mechIdx === 19) {
        // 19. Twin Echo Resonance Bells (4.0s window!)
        extraPuzzles.push({
          kind: "echo_bells", x: +cx.toFixed(2), y, z: +z.toFixed(2), linkId, color, duration: 4.2,
          ax: +(cx - 2.7 * sc).toFixed(2), az: +(z + 1.5 * sc).toFixed(2),
          bx: +(cx + 2.7 * sc).toFixed(2), bz: +(z - 1.5 * sc).toFixed(2),
          msg: `S${secNum}: 🛎 ${who} rang BOTH Twin Echo Bells in harmony & ${actionMsg}`,
        });
      } else if (mechIdx === 20) {
        // 20. Crystal Marble Rolling Basin
        extraPuzzles.push({
          kind: "roll_ball", x: +(cx - sgn * 2.5 * sc).toFixed(2), y, z: +(z + 1.7 * sc).toFixed(2),
          gx: +(cx + sgn * 2.4 * sc).toFixed(2), gz: +(z - 1.7 * sc).toFixed(2),
          minX: +(cx - 4.4 * sc).toFixed(2), maxX: +(cx + 4.4 * sc).toFixed(2),
          minZ: +(z - 3.8 * sc).toFixed(2), maxZ: +(z + 3.8 * sc).toFixed(2),
          linkId, color,
          msg: `S${secNum}: 🎱 ${who} sank the Crystal Marble into the Cup & ${actionMsg}`,
        });
      } else if (mechIdx === 21) {
        // 21. Rune Memory Match (2 pairs on 4 tiles!)
        const step = compact ? 1.02 : 1.42;
        const pairLayout = (secNum % 2 === 0) ? [0, 1, 0, 1] : [0, 1, 1, 0];
        extraPuzzles.push({
          kind: "memory_pairs", x: +cx.toFixed(2), y, z: +z.toFixed(2), linkId, color,
          tiles: [
            { x: +(cx - step).toFixed(2), z: +(z - step).toFixed(2), pair: pairLayout[0] },
            { x: +(cx + step).toFixed(2), z: +(z - step).toFixed(2), pair: pairLayout[1] },
            { x: +(cx + step).toFixed(2), z: +(z + step).toFixed(2), pair: pairLayout[2] },
            { x: +(cx - step).toFixed(2), z: +(z + step).toFixed(2), pair: pairLayout[3] },
          ],
          msg: `S${secNum}: 🃏 ${who} matched both Rune Memory Pairs & ${actionMsg}`,
        });
      } else if (mechIdx === 22) {
        // 22. High-Apex Double-Jump Sky Crown
        extraPuzzles.push({
          kind: "sky_crown", x: +cx.toFixed(2), y: +(y + 3.55).toFixed(2), z: +z.toFixed(2), baseY: y, linkId, color,
          msg: `S${secNum}: 👑 ${who} snatched the High-Apex Sky Crown & ${actionMsg}`,
        });
      } else if (mechIdx === 23) {
        // 23. Role Power-Pad (Girl Dash-Through F / Boy Anchor-Hold F)
        extraPuzzles.push({
          kind: "role_pad", x: +cx.toFixed(2), y, z: +z.toFixed(2), role, linkId, color,
          msg: `S${secNum}: ⚓ ${who} energized the Role Power-Pad & ${actionMsg}`,
        });
      } else if (mechIdx === 24) {
        // 24. Watchful Sentinel Idol (sneak behind beam to hit Calm Switch)
        extraPuzzles.push({
          kind: "sentinel_idol", x: +cx.toFixed(2), y, z: +(z + 0.3).toFixed(2),
          swX: +(cx + sgn * 2.5 * sc).toFixed(2), swZ: +(z - 1.9 * sc).toFixed(2),
          linkId, color,
          msg: `S${secNum}: 👁 ${who} outsmarted the Sentinel Idol & ${actionMsg}`,
        });
      } else if (mechIdx === 25) {
        // 25. Falling Star Catcher (catch 3 glowing sky-stars around the beacon)
        extraPuzzles.push({
          kind: "star_catcher", x: +cx.toFixed(2), y, z: +z.toFixed(2), sc, linkId, color,
          spots: [
            [+(cx - 2.5 * sc).toFixed(2), +(z + 1.5 * sc).toFixed(2)],
            [+(cx + 2.5 * sc).toFixed(2), +(z + 1.5 * sc).toFixed(2)],
            [+cx.toFixed(2),              +(z - 1.9 * sc).toFixed(2)],
          ],
          msg: `S${secNum}: 🌠 ${who} caught all 3 Falling Sky-Stars & ${actionMsg}`,
        });
      } else if (mechIdx === 26) {
        // 26. Counter-Switch Balance (1 Rune Crate on Plate A + Player on Plate B -> permanent latch!)
        const pA = `${pTag}_balA`, pB = `${pTag}_balB`;
        crates.push({ x: +(cx - 2.6 * sc).toFixed(2), y, z: +(z + 1.6 * sc).toFixed(2) });
        plates.push({ x: +(cx - 1.9 * sc).toFixed(2), y, z: +(z - 1.6 * sc).toFixed(2), linkId: pA, color, msg: `S${secNum}: Balance Plate A weighted — now step on Plate B!` });
        plates.push({ x: +(cx + 2.2 * sc).toFixed(2), y, z: +(z - 1.6 * sc).toFixed(2), linkId: pB, color, msg: `S${secNum}: Balance Plate B stepped!` });
        comboLinks.push({ requires: [pA, pB], grants: linkId, permanent: true, msg: `S${secNum}: 🌉 ${who} latched the Counter-Switch Balance & ${actionMsg}` });
      } else if (mechIdx === 27) {
        // 27. Twin-Mirror Beam Relay (M1 -> M2 -> Receiver!)
        extraPuzzles.push({
          kind: "twin_mirrors", x: +cx.toFixed(2), y, z: +z.toFixed(2), linkId, color,
          m1: { x: +(cx - 2.4 * sc).toFixed(2), z: +(z + 1.4 * sc).toFixed(2), curStep: 0, targetStep: 1 }, // aim +X to M2
          m2: { x: +(cx + 2.4 * sc).toFixed(2), z: +(z + 1.4 * sc).toFixed(2), curStep: 1, targetStep: 2 }, // aim -Z to Receiver
          rx: +(cx + 2.4 * sc).toFixed(2), rz: +(z - 1.8 * sc).toFixed(2),
          msg: `S${secNum}: ✴ ${who} aligned BOTH Crystal Mirrors & ${actionMsg}`,
        });
      } else if (mechIdx === 28) {
        // 28. Orbiting Halo Trail (run a lap around central spire to absorb 4 orbiting sparks!)
        extraPuzzles.push({
          kind: "halo_circle", x: +cx.toFixed(2), y, z: +z.toFixed(2), rad: +(2.3 * sc).toFixed(2), linkId, color,
          orbs: [0, 1, 2, 3].map((i) => ({ a: i * Math.PI * 0.5, got: false })),
          msg: `S${secNum}: ⭕ ${who} absorbed all 4 Orbiting Halo Sparks & ${actionMsg}`,
        });
      } else {
        // 29. Companion Dance Stage (stand on stage & press T or jump 3x with biome animal!)
        CR(biome, +(cx - sgn * 2.5 * sc).toFixed(2), y, +(z + 1.6 * sc).toFixed(2), sgn * 0.4, 1.0);
        extraPuzzles.push({
          kind: "dance_stage", x: +(cx + sgn * 1.4 * sc).toFixed(2), y, z: +(z - 1.1 * sc).toFixed(2), linkId, color,
          msg: `S${secNum}: 🎉 ${who} cheered on the Companion Dance Stage & ${actionMsg}`,
        });
      }
    }

    // Helper: Place one of the 7 Upper-Rim Interactive Bonus Mechanics (gives +3 Bonus Stars & +15s Time!)
    function placeBonusShrine(mechIdx, cx, yPos, zPos, role, biome, secNum, tag) {
      const lid = `${pfx}_bonus_${tag}`;
      const col = role === "girl" ? "pink" : "blue";
      placeInteractivePuzzle(mechIdx, {
        cx, y: yPos, z: zPos, role, color: col, linkId: lid, biome, secNum, compact: true, tagSuffix: `_b${tag}`,
        actionMsg: "unlocked a Bonus Star Shrine (+3 ★ & +15s Time)!",
      });
      bonusLinks.push({ linkId: lid, x: cx, y: yPos, z: zPos, mechIdx });
    }

    // Starting Courtyards (Girl in girlBiome at GX=-140, Boy in boyBiome at BX=+140)
    const gB = cfg.girlBiome;
    const bB = cfg.boyBiome;
    const eB = cfg.endBiome;
    P({ x: GX, y: 0, z: 0, sx: 9.2, sy: 1.1, sz: 7.4, prefab: platPref(gB) }, gB);
    P({ x: BX, y: 0, z: 0, sx: 9.2, sy: 1.1, sz: 7.4, prefab: platPref(bB) }, bB);
    PR(gB, GX - 3.6, 0, 2.3, 1.08, 0, 0.35); PR(gB, GX + 3.6, 0, 2.3, 0.92, 1, -0.45);
    PR(bB, BX - 3.6, 0, 2.3, 1.08, 0, 0.35); PR(bB, BX + 3.6, 0, 2.3, 0.92, 1, -0.45);
    CR(gB, GX + 2.6, 0, -1.8, -0.55, 1.05);
    CR(bB, BX - 2.6, 0, -1.8,  0.55, 1.05);

    function addCourtyardPair(zPos, yPos) {
      P({ x: GX, y: yPos, z: zPos, sx: 9.2, sy: 1.1, sz: 7.2, prefab: platPref(gB) }, gB);
      P({ x: BX, y: yPos, z: zPos, sx: 9.2, sy: 1.1, sz: 7.2, prefab: platPref(bB) }, bB);
      PR(gB, GX - 3.6, yPos, zPos + 2.1, 0.95, 0);
      PR(gB, GX + 3.6, yPos, zPos + 2.1, 0.85, 1);
      PR(bB, BX - 3.6, yPos, zPos + 2.1, 0.85, 0);
      PR(bB, BX + 3.6, yPos, zPos + 2.1, 0.95, 1);
      CR(gB, GX + 2.7, yPos, zPos - 1.6, -0.4, 0.98);
      CR(bB, BX - 2.7, yPos, zPos - 1.6,  0.4, 0.98);
      // Sector Courtyard Checkpoint (updates ch.spawn cleanly without granting free hearts!)
      const nextSecLabel = curSecIdx < 10 ? `Sector ${curSecIdx + 2} Courtyard` : "Convergence Gate Courtyard";
      milestoneZones.push({
        idx: milestoneZones.length,
        zMin: +(zPos - 3.8).toFixed(2),
        zMax: +(zPos + 3.8).toFixed(2),
        title: nextSecLabel,
        noHeal: true,
      });
      // Glowing Genshin Teleport Waypoint Spires on outer courtyard shoulders (±4.0m, zero collision!)
      landmarks.push({ kind: "waypoint", x: +(GX - 4.0).toFixed(2), y: yPos, z: +(zPos - 1.6).toFixed(2), s: 0.92, yaw: 0.3, biome: gB, lit: false });
      landmarks.push({ kind: "waypoint", x: +(BX + 4.0).toFixed(2), y: yPos, z: +(zPos - 1.6).toFixed(2), s: 0.92, yaw: -0.3, biome: bB, lit: false });
    }

    // -----------------------------------------------------------------------
    // ALL 30 DIFFERENT MECHANICS IN EVERY SINGLE LEVEL!
    // Sector 4: Paired Dual-Realm Sync Stomp (1 mechanic)
    // Other 11 Sectors: 11 distinct Girl mechanics + 11 distinct Boy mechanics (22)
    // 7 Wide Upper-Rim / Promenade Platforms: 7 remaining distinct mechanics (7)
    // Total per level = 1 + 11 + 11 + 7 = 30 DIFFERENT MECHANICS PER LEVEL!
    // -----------------------------------------------------------------------
    const singlePool = [];
    for (let i = 0; i < MECHANIC_SPECS.length; i++) if (i !== 3) singlePool.push(i); // 29 single-realm mechanics
    const permStep = (chIdx % 2 === 0) ? 1 : 3; // gcd(1,29)=1, gcd(3,29)=1
    const permStart = (chIdx * 7 + pSeed * 5) % singlePool.length;
    const orderedSingles = [];
    for (let i = 0; i < singlePool.length; i++) {
      orderedSingles.push(singlePool[(permStart + i * permStep) % singlePool.length]);
    }
    const levelMechSet = new Set([3, ...orderedSingles]); // Guaranteed all 30 mechanics!
    const bonusMechs = orderedSingles.slice(22, 29);      // 7 distinct bonus-shrine mechanics
    let singleSlot = 0;

    let z = 0.0, y = 0.0, sepEndZ = 0.0;
    const chapterPuzzleIds = [];
    const sideWalls = [];
    const N_MECH = MECHANIC_SPECS.length; // 30

    // Helper: Build TWO genuine branching side paths per split sector (Free Scenic Wing + Teammate-Gated Shortcut Vault!)
    // Includes impassable biome walls/trees blocking forbidden areas & teammate-marked gates requiring partner help!
    function addBranchingSidePaths(sIdx, z0, y0, z1, y1, secId, secNum) {
      const span = z0 - z1;
      if (span < 40) return;
      const midZ = +((z0 + z1) * 0.5).toFixed(2);
      const midY = +((y0 + y1) * 0.5).toFixed(2);
      const sideA = ((sIdx + chIdx) % 2 === 0) ? -1 : 1; // Free Parkour / Teammate-Lever Wing
      const sideB = -sideA;                              // Teammate-Gated Co-op Shortcut Vault
      const gSideLink = `${secId}_side_g`;
      const bSideLink = `${secId}_side_b`;

      const realms = [
        { cx: GX, bm: gB, role: "girl", myLink: gSideLink, needLink: bSideLink, myCol: "pink", needCol: "blue", partnerName: "Boy" },
        { cx: BX, bm: bB, role: "boy",  myLink: bSideLink, needLink: gSideLink, myCol: "blue", needCol: "pink", partnerName: "Girl" },
      ];

      for (const rm of realms) {
        const ax = +(rm.cx + sideA * 12.2).toFixed(2);
        const bx = +(rm.cx + sideB * 12.2).toFixed(2);
        const elevA = +(midY + ((sIdx % 2 === 0) ? 1.4 : -0.8)).toFixed(2);
        const elevB = +(midY + ((sIdx % 2 === 0) ? 0.6 : 1.6)).toFixed(2);

        // --- SIDE PATH A (Free Exploration Wing + Partner Lever + Crumbling Sprint-Out Exit) ---
        P({ x: +(rm.cx + sideA * 7.6).toFixed(2), y: y0, z: +(z0 - 1.2).toFixed(2), sx: 6.4, sy: 0.45, sz: 3.6, prefab: "wood_bridge" }, rm.bm);
        P({ x: ax, y: y0, z: +(z0 - 7.5).toFixed(2), sx: 6.2, sy: 1.0, sz: 12.5, prefab: platPref(rm.bm) }, rm.bm);
        P({ x: ax, y: elevA, z: midZ, sx: 6.8, sy: 1.1, sz: Math.max(14.0, +(span * 0.42).toFixed(1)), prefab: platPref(rm.bm) }, rm.bm);
        bounces.push({ x: ax, y: y0, z: +(z0 - 11.8).toFixed(2) });
        // Side-Path Partner Lever unlocks teammate's Gated Shortcut Vault in the other realm!
        levers.push({
          x: ax, y: elevA, z: midZ, linkId: rm.myLink, color: rm.myCol,
          msg: `S${secNum}: 🗝 ${rm.role === "girl" ? "Girl" : "Boy"} unlocked ${rm.partnerName}'s Side Shortcut Vault!`,
        });
        ST(ax, elevA + 1.5, midZ + 4.2); ST(ax, elevA + 1.5, midZ - 4.2);
        CR(rm.bm, +(ax - sideA * 1.9).toFixed(2), elevA, +(midZ + 2.4).toFixed(2), sideA * 0.6, 0.96);
        // Rejoin bridge back to sector exit courtyard (crumbling sprint-out!)
        P({ x: ax, y: y1, z: +(z1 + 7.5).toFixed(2), sx: 6.0, sy: 1.0, sz: 12.5, prefab: platPref(rm.bm) }, rm.bm);
        P({ x: +(rm.cx + sideA * 7.6).toFixed(2), y: y1, z: +(z1 + 1.2).toFixed(2), sx: 6.4, sy: 0.42, sz: 3.6, prefab: "crumble_ledge", crumble: true }, rm.bm);
        PR(rm.bm, +(ax + sideA * 2.5).toFixed(2), elevA, +(midZ + 4.5).toFixed(2), 1.15, 0, 0.4);
        PR(rm.bm, +(ax + sideA * 2.5).toFixed(2), elevA, +(midZ - 4.5).toFixed(2), 1.08, 1, -0.4);

        // --- SIDE PATH B (Teammate-Gated Co-op Shortcut Vault + 3.2m Walkable Gate Flank Buttresses) ---
        P({ x: +(rm.cx + sideB * 7.6).toFixed(2), y: y0, z: +(z0 - 1.2).toFixed(2), sx: 6.4, sy: 0.45, sz: 3.6, prefab: "wood_bridge" }, rm.bm);
        P({ x: bx, y: y0, z: +(z0 - 7.5).toFixed(2), sx: 6.6, sy: 1.0, sz: 12.5, prefab: platPref(rm.bm) }, rm.bm);
        // Teammate-Locked Gate with unmistakable 3D Teammate-Help Marking + 1:1 3.2m gate buttresses!
        gates.push({
          x: bx, y: y0, z: +(z0 - 11.2).toFixed(2), sx: 5.2,
          linkId: rm.needLink, color: rm.needCol, isSideGate: true,
        });
        sideWalls.push({ x: +(bx - 3.05).toFixed(2), y: y0, z: +(z0 - 11.2).toFixed(2), sx: 1.1, sy: 3.2, sz: 1.8, biome: rm.bm, isGateFlank: true });
        sideWalls.push({ x: +(bx + 3.05).toFixed(2), y: y0, z: +(z0 - 11.2).toFixed(2), sx: 1.1, sy: 3.2, sz: 1.8, biome: rm.bm, isGateFlank: true });
        PR(rm.bm, +(bx - 2.9).toFixed(2), y0, +(z0 - 9.2).toFixed(2), 1.05, 0, 0.3);
        PR(rm.bm, +(bx + 2.9).toFixed(2), y0, +(z0 - 9.2).toFixed(2), 1.05, 1, -0.3);
        // Reward & Safe Shortcut Vault behind the Teammate-Locked Gate!
        P({ x: bx, y: elevB, z: midZ, sx: 7.0, sy: 1.1, sz: Math.max(14.0, +(span * 0.42).toFixed(1)), prefab: platPref(rm.bm) }, rm.bm);
        ST(bx - 1.6, elevB + 1.5, midZ + 3.2); ST(bx + 1.6, elevB + 1.5, midZ + 3.2);
        ST(bx - 1.6, elevB + 1.5, midZ - 3.2); ST(bx + 1.6, elevB + 1.5, midZ - 3.2);
        if (sIdx % 2 === 1) {
          crystals.push({ x: bx, y: elevB + 1.6, z: midZ, bonusTime: 15, echo: true, label: `S${secNum} Vault Echo Crystal` });
        }
        // Rejoin bridge straight to sector exit courtyard
        P({ x: bx, y: y1, z: +(z1 + 7.5).toFixed(2), sx: 6.2, sy: 1.0, sz: 12.5, prefab: platPref(rm.bm) }, rm.bm);
        P({ x: +(rm.cx + sideB * 7.6).toFixed(2), y: y1, z: +(z1 + 1.2).toFixed(2), sx: 6.4, sy: 0.45, sz: 3.6, prefab: "wood_bridge" }, rm.bm);
      }
    }

    // Distinct handcrafted winding S-curve offsets per chapter (Girl & Boy wind independently around blind corners!)
    const CHAPTER_CURVES = [
      { g: [-18,  14, -22,  10,  24, -14, -24,  16,  -8,  20, -12, 0], b: [ 18, -16,  20, -12, -22,  16,  24, -14,  12, -20,  14, 0] },
      { g: [ 20, -14,  22, -18,  12,  24, -20,  14, -22,  16,  -8, 0], b: [-20,  16, -22,  18, -10, -24,  18, -16,  22, -14,  10, 0] },
      { g: [-22, -10,  18,  24, -16,  14, -22,  18,  24, -14,  10, 0], b: [ 22,   8, -18, -24,  16, -12,  22, -18, -24,  14, -10, 0] },
      { g: [ 16,  24, -18, -24,  18, -16,  22, -18,  14,  24, -16, 0], b: [-16, -24,  18,  24, -18,  16, -22,  18, -14, -24,  16, 0] },
    ];
    const chCurve = CHAPTER_CURVES[chIdx % CHAPTER_CURVES.length];

    // Helper: Build a handcrafted winding S-Curve Turn with a low sculpted Genshin Knoll & Scenic Ruin Archway!
    function addWindingCornerBend(oldX, newX, y0, z0, bm, bendElev, sIdx) {
      const dx = newX - oldX;
      const absDx = Math.abs(dx);
      const dir = dx >= 0 ? 1 : -1;

      // 1. Low Sculpted Sunlit Knoll crowning the bend (opens sweeping Mondstadt valley vista right from spawn!)
      const cliffY = +(y0 - 2.6).toFixed(2);
      const cliffH = 3.4;
      const cliffCrownY = +(cliffY + cliffH * 0.80).toFixed(2);
      sideWalls.push({
        x: +oldX.toFixed(2), y: cliffY, z: +(z0 - 10.2).toFixed(2),
        sx: 9.8, sy: cliffH, sz: 4.6, biome: bm, isCornerBluff: true,
      });
      PR(bm, +(oldX - dir * 2.6).toFixed(2), cliffCrownY, +(z0 - 10.2).toFixed(2), 1.35, 0, 0.45, true);
      PR(bm, +(oldX + dir * 2.4).toFixed(2), cliffCrownY, +(z0 - 10.2).toFixed(2), 1.24, 1, -0.55, true);

      // 2. Curved Stepped Lateral Promenade winding from oldX -> newX across organic overlapping terraces!
      const steps = Math.max(3, Math.ceil(absDx / 6.2));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = +(oldX + dx * t).toFixed(2);
        const py = +(y0 + bendElev * t).toFixed(2);
        // Gentle S-curve Z-bow as we wind sideways around the cliff
        const pz = +(z0 - 2.6 - Math.sin(t * Math.PI) * 3.4 - t * 6.8).toFixed(2);
        P({ x: px, y: py, z: pz, sx: 7.4, sy: 1.15, sz: 6.4, prefab: platPref(bm) }, bm);
        if (i === Math.floor(steps * 0.5)) {
          ST(px, py + 1.5, pz);
          // Firmly grounded framing landmark inside the outer rim of the 7.4x6.4 terrace
          PR(bm, +(px - dir * 2.1).toFixed(2), py, +(pz + 1.8).toFixed(2), 1.18, sIdx % 2, dir * 0.5);
        }
      }

      // 3. Corner-Reveal Overlook Courtyard at (newX, y0 + bendElev, z0 - 15.0) — opens onto the newly revealed sector!
      const endY = +(y0 + bendElev).toFixed(2);
      const endZ = +(z0 - 15.0).toFixed(2);
      P({ x: newX, y: endY, z: endZ, sx: 9.4, sy: 1.2, sz: 7.6, prefab: platPref(bm) }, bm);
      PR(bm, +(newX - 3.6).toFixed(2), endY, +(endZ + 2.2).toFixed(2), 1.16, 0, 0.3);
      PR(bm, +(newX + 3.6).toFixed(2), endY, +(endZ + 2.2).toFixed(2), 1.12, 1, -0.3);
      // Scenic Carved Travertine Ruin Archway framing Sector 1 entrance & every 3rd corner overlook (zero collision!)
      if (sIdx === 0 || sIdx % 3 === 0) {
        landmarks.push({
          kind: "arch",
          x: +(newX + dir * 5.8).toFixed(2),
          y: endY,
          z: +(endZ - 1.5).toFixed(2),
          s: 1.05,
          yaw: dir * 0.35,
          biome: bm,
        });
      }
      // Sculpted low coastal/meadow overlook ridge framing the bend below the sky horizon
      sideWalls.push({
        x: +(newX + dir * 8.6).toFixed(2), y: +(endY - 2.4).toFixed(2), z: +(endZ + 3.5).toFixed(2),
        sx: 4.2, sy: 4.4, sz: 9.6, biome: bm, isCornerBluff: true,
      });
    }

    for (let s = 0; s < 12; s++) {
      curSecIdx = s;
      const id = `${pfx}_s${s}`;
      const secNum = s + 1;
      const isConverged = (s === 11);
      const tIdx = (cfg.sectorOrder && cfg.sectorOrder[s] !== undefined) ? cfg.sectorOrder[s] : s;

      // Wind Girl & Boy around a blind handcrafted corner bend BEFORE every split sector (including S1!)
      if (!isConverged) {
        const nextGX = BASE_GX + chCurve.g[s];
        const nextBX = BASE_BX + chCurve.b[s];
        const bendElev = (s % 3 === 0) ? 1.4 : ((s % 3 === 1) ? -1.0 : 1.0);
        addWindingCornerBend(GX, nextGX, y, z, gB, bendElev, s);
        addWindingCornerBend(BX, nextBX, y, z, bB, bendElev, s);
        GX = nextGX;
        BX = nextBX;
        y = +(y + bendElev).toFixed(2);
        z = +(z - 15.0).toFixed(2);
      }

      const zStart = z, yStart = y;
      const gMech = (tIdx === 3) ? 3 : orderedSingles[singleSlot];
      const bMech = (tIdx === 3) ? 3 : orderedSingles[11 + singleSlot];
      if (tIdx !== 3) singleSlot++;

      const gPuz = PUZZLE_CATALOG[tIdx * N_MECH + gMech];
      const bPuz = PUZZLE_CATALOG[tIdx * N_MECH + bMech];
      chapterPuzzleIds.push(gPuz.id);
      if (bPuz.id !== gPuz.id) chapterPuzzleIds.push(bPuz.id);

      const mG = MECHANIC_SPECS[gMech];
      const mB = MECHANIC_SPECS[bMech];
      sectorMarks.push({
        sec: secNum, z,
        name: TERRAIN_SPECS[tIdx].name,
        puzzleId: gPuz.id,
        puzzleTitle: gMech === bMech ? gPuz.fullTitle : `${gPuz.id} ${mG.icon}${mG.name} | ${mB.icon}${mB.name}`,
        puzzleHint: gMech === bMech ? mG.hint : `Girl: ${mG.hint} · Boy: ${mB.hint}`,
        gName: mG.name, gHint: mG.hint,
        bName: mB.name, bHint: mB.hint,
        gMech, bMech,
        converged: isConverged,
        gB: isConverged ? eB : gB,
        bB: isConverged ? eB : bB,
      });

      if (!isConverged) {
        crystals.push({ x: GX, y: y + 1.5, z: z - 2.2, bonusTime: 12, echo: true, label: `S${secNum} Girl Echo · ${gPuz.name}` });
        crystals.push({ x: BX, y: y + 1.5, z: z - 2.2, bonusTime: 12, echo: true, label: `S${secNum} Boy Echo · ${bPuz.name}` });
      }

      const gMain = `${id}_gMain`;
      const bMain = `${id}_bMain`;
      const syncId = `${id}_sync`;
      const bothGrants = [gMain, bMain];

      if (tIdx === 0) {
        // ===================================================================
        // TERRAIN 0: TERRACED VALLEY
        // Walkable Stairs UP (+2.4m) -> Plunge DOWN (-5.5m) into Sunken Valley Arena ->
        // Partner-Locked Gate & Lift UP (+5.5m) -> Lateral Switchback & Moving Bridge!
        // ===================================================================
        addStairs(GX, y, z - 2.4, 4, 0.60, -3.2, 5.4, 3.6, gB);
        addStairs(BX, y, z - 2.4, 4, 0.60, -3.2, 5.4, 3.6, bB);
        P({ x: GX, y: y + 2.4, z: z - 19.8, sx: 8.2, sy: 1.0, sz: 5.8, prefab: platPref(gB) }, gB);
        P({ x: BX, y: y + 2.4, z: z - 19.8, sx: 8.2, sy: 1.0, sz: 5.8, prefab: platPref(bB) }, bB);
        // Stepped Cliff Drop DOWN (-5.9m) into Wide Sunken Valley Puzzle Arenas!
        P({ x: GX, y: y - 0.6, z: z - 27.0, sx: 5.4, sy: 0.42, sz: 4.8, prefab: "crumble_ledge", crumble: true }, gB);
        P({ x: BX, y: y - 0.6, z: z - 27.0, sx: 5.4, sy: 0.42, sz: 4.8, prefab: "crumble_ledge", crumble: true }, bB);
        P({ x: GX, y: y - 3.5, z: z - 38.0, sx: 12.2, sy: 1.2, sz: 12.0, prefab: platPref(gB) }, gB);
        P({ x: BX, y: y - 3.5, z: z - 38.0, sx: 12.2, sy: 1.2, sz: 12.0, prefab: platPref(bB) }, bB);
        PR(gB, GX - 4.8, y - 3.5, z - 33.4, 0.9, 0); PR(bB, BX + 4.8, y - 3.5, z - 33.4, 0.9, 1);

        // Unique Interactive Puzzle in BOTH Valley Arenas!
        placeInteractivePuzzle(gMech, { cx: GX, y: y - 3.5, z: z - 37.2, role: "girl", color: "pink", linkId: bMain, grants: bothGrants, syncId, biome: gB, secNum, actionMsg: "powered Boy's Valley Elevator!" });
        placeInteractivePuzzle(bMech, { cx: BX, y: y - 3.5, z: z - 37.2, role: "boy",  color: "blue", linkId: gMain, grants: bothGrants, syncId, biome: bB, secNum, actionMsg: "opened Girl's Valley Gate!" });

        // Girl: Partner-Locked Gate -> Bounce Pad rockets +5.5m UP out of valley!
        gates.push({ x: GX, y: y - 3.5, z: z - 41.8, sx: 11.4, linkId: gMain, color: "blue" });
        bounces.push({ x: GX, y: y - 3.5, z: z - 43.2 });
        P({ x: GX, y: y + 1.2, z: z - 51.0, sx: 8.8, sy: 1.1, sz: 7.8, prefab: platPref(gB) }, gB);
        placeBonusShrine(bonusMechs[0], GX, y + 1.2, z - 51.0, "girl", gB, secNum, "0");
        P({ x: GX + 5.6, y: y + 2.0, z: z - 60.4, sx: 6.8, sy: 1.0, sz: 6.4, prefab: platPref(gB) }, gB);
        BP(GX + 5.6, y + 2.0, z - 60.4, 2.2, 2.5, 0.5, gB);
        P({ x: GX + 2.4, y: y + 2.0, z: z - 69.8, sx: 4.4, sy: 0.42, sz: 4.4, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 1.8 } }, gB);
        P({ x: GX, y: y + 2.0, z: z - 78.2, sx: 4.8, sy: 0.42, sz: 4.6, prefab: "crumble_ledge", crumble: true }, gB);

        // Boy: Bridge -> Partner-Locked Co-op Lift rising +5.5m UP out of valley!
        P({ x: BX, y: y - 3.5, z: z - 47.4, sx: 4.0, sy: 0.35, sz: 6.6, prefab: "wood_bridge" }, bB);
        P({ x: BX, y: y - 3.5, z: z - 54.4, sx: 5.4, sy: 0.44, sz: 5.4, prefab: "coop_lift", linkId: bMain, liftY: 5.5, color: "pink" }, bB);
        P({ x: BX, y: y + 2.0, z: z - 63.2, sx: 8.8, sy: 1.1, sz: 7.8, prefab: platPref(bB) }, bB);
        placeBonusShrine(bonusMechs[1], BX, y + 2.0, z - 63.2, "boy", bB, secNum, "1");
        P({ x: BX - 2.6, y: y + 2.0, z: z - 71.8, sx: 4.4, sy: 0.42, sz: 4.4, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 1.8, phase: 2.2 } }, bB);
        P({ x: BX, y: y + 2.0, z: z - 78.8, sx: 4.8, sy: 0.42, sz: 4.6, prefab: "crumble_ledge", crumble: true }, bB);

        ST(GX, y + 2.6, z - 12.0); ST(BX, y + 2.6, z - 12.0); ST(GX, y - 2.0, z - 38.0); ST(BX, y - 2.0, z - 38.0);
        ST(GX, y + 2.8, z - 51.0); ST(BX, y + 3.4, z - 54.4); ST(GX + 5.6, y + 3.5, z - 60.4); ST(BX - 2.6, y + 3.4, z - 71.8);
        z -= 86.0; y += 2.0; addCourtyardPair(z, y);

      } else if (tIdx === 1) {
        // ===================================================================
        // TERRAIN 1: TWO-STORY FORTRESS
        // Lower Courtyard w/ Partner-Locked Gate + Overlapping 2nd-Story Rooftop Deck (+5.4m)!
        // Bounce UP to solve Rooftop Puzzle -> Drop DOWN through Gate -> Moat (-2.4m) -> Vertical Elevator UP!
        // ===================================================================
        P({ x: GX, y, z: z - 15.0, sx: 11.8, sy: 1.1, sz: 14.0, prefab: platPref(gB) }, gB);
        P({ x: BX, y, z: z - 15.0, sx: 11.8, sy: 1.1, sz: 14.0, prefab: platPref(bB) }, bB);
        gates.push({ x: GX, y, z: z - 21.4, sx: 11.2, linkId: gMain, color: "blue" });
        gates.push({ x: BX, y, z: z - 21.4, sx: 11.2, linkId: bMain, color: "pink" });
        // Side Bounce Towers -> Overlapping 2nd-Story Rooftop Decks (+5.4m directly overhead!)
        P({ x: GX - 8.2, y: y + 0.4, z: z - 13.4, sx: 4.8, sy: 1.0, sz: 5.2, prefab: platPref(gB) }, gB);
        bounces.push({ x: GX - 8.2, y: y + 0.4, z: z - 13.4 });
        P({ x: GX, y: y + 5.4, z: z - 14.6, sx: 11.2, sy: 0.9, sz: 10.4, prefab: platPref(gB) }, gB);

        P({ x: BX + 8.2, y: y + 0.4, z: z - 13.4, sx: 4.8, sy: 1.0, sz: 5.2, prefab: platPref(bB) }, bB);
        bounces.push({ x: BX + 8.2, y: y + 0.4, z: z - 13.4 });
        P({ x: BX, y: y + 5.4, z: z - 14.6, sx: 11.2, sy: 0.9, sz: 10.4, prefab: platPref(bB) }, bB);

        placeInteractivePuzzle(gMech, { cx: GX, y: y + 5.4, z: z - 14.6, role: "girl", color: "pink", linkId: bMain, grants: bothGrants, syncId, biome: gB, secNum, actionMsg: "opened Boy's Fortress Gate!" });
        placeInteractivePuzzle(bMech, { cx: BX, y: y + 5.4, z: z - 14.6, role: "boy",  color: "blue", linkId: gMain, grants: bothGrants, syncId, biome: bB, secNum, actionMsg: "opened Girl's Fortress Gate!" });

        // Drop to Lower Moat (-2.4m) -> Vertical Moving Elevator UP (+2.4m) -> High Tower (+6.0m) -> Stepped Roof Descent!
        for (const [CX, bm, ph] of [[GX, gB, 0.0], [BX, bB, 1.7]]) {
          P({ x: CX, y: y - 1.2, z: z - 27.8, sx: 6.4, sy: 1.0, sz: 5.2, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y - 2.4, z: z - 35.6, sx: 8.6, sy: 1.1, sz: 7.4, prefab: platPref(bm) }, bm);
          BP(CX, y - 2.4, z - 35.6, 3.0, 2.6, ph, bm);
          P({ x: CX, y: y + 0.0, z: z - 44.0, sx: 4.6, sy: 0.42, sz: 4.6, prefab: "mover_platform", move: { ax: 0, ay: 2.3, az: 0, speed: 1.7, phase: ph } }, bm);
          P({ x: CX, y: y + 2.4, z: z - 52.8, sx: 8.4, sy: 1.1, sz: 7.6, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y + 2.4, z: z - 61.4, sx: 3.8, sy: 0.36, sz: 6.4, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX, y: y + 2.4, z: z - 68.4, sx: 6.4, sy: 1.0, sz: 5.4, prefab: platPref(bm) }, bm);
          bounces.push({ x: CX, y: y + 2.4, z: z - 69.2 });
          P({ x: CX, y: y + 6.0, z: z - 76.2, sx: 7.2, sy: 1.0, sz: 6.2, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y + 4.2, z: z - 82.4, sx: 5.2, sy: 0.42, sz: 4.6, prefab: "mover_platform", move: { ax: 0, ay: 1.1, az: 0, speed: 1.85, phase: ph } }, bm);
        }
        ST(GX, y + 6.8, z - 14.6); ST(BX, y + 6.8, z - 14.6); ST(GX, y - 0.9, z - 35.6); ST(BX, y - 0.9, z - 35.6);
        ST(GX, y + 3.8, z - 52.8); ST(BX, y + 3.8, z - 52.8); ST(GX, y + 7.4, z - 76.2); ST(BX, y + 7.4, z - 76.2);
        z -= 88.0; y += 2.5; addCourtyardPair(z, y);

      } else if (tIdx === 2) {
        // ===================================================================
        // TERRAIN 2: DEEP BASIN SANCTUARY (MILESTONE CHECKPOINT 1!)
        // Sanctuary Hub -> 3-Tier Plunge (-6.5m) into Deep Basin Arena ->
        // Partner-Locked Wind Fans (+9.5m UP!) -> Alternating Bridges + Sky-Nest Warp!
        // ===================================================================
        const hubZ = z - 9.2;
        P({ x: GX, y, z: hubZ, sx: 10.4, sy: 1.1, sz: 8.4, prefab: platPref(gB) }, gB);
        P({ x: BX, y, z: hubZ, sx: 10.4, sy: 1.1, sz: 8.4, prefab: platPref(bB) }, bB);
        milestoneZones.push({ idx: milestoneZones.length, zMin: hubZ - 4.4, zMax: hubZ + 4.4, title: `Sanctuary Milestone ${milestoneZones.length + 1}` });
        landmarks.push({ kind: "waypoint", x: +(GX - 4.0).toFixed(2), y, z: +(hubZ - 1.2).toFixed(2), s: 1.0, yaw: 0, biome: gB, lit: false });
        landmarks.push({ kind: "waypoint", x: +(BX + 4.0).toFixed(2), y, z: +(hubZ - 1.2).toFixed(2), s: 1.0, yaw: 0, biome: bB, lit: false });
        CR(gB, GX + 3.5, y, hubZ - 2.6, -0.5, 1.0); CR(bB, BX - 3.5, y, hubZ - 2.6, 0.5, 1.0);

        for (const [CX, bm] of [[GX, gB], [BX, bB]]) {
          P({ x: CX, y: y - 2.0, z: z - 17.8, sx: 6.4, sy: 1.0, sz: 5.2, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y - 4.2, z: z - 24.6, sx: 5.4, sy: 0.42, sz: 4.8, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX, y: y - 6.5, z: z - 35.4, sx: 12.4, sy: 1.2, sz: 12.6, prefab: platPref(bm) }, bm);
          PR(bm, CX - 5.0, y - 6.5, z - 30.4, 0.92, 0); PR(bm, CX + 5.0, y - 6.5, z - 30.4, 0.88, 1);
        }

        placeInteractivePuzzle(gMech, { cx: GX, y: y - 6.5, z: z - 34.4, role: "girl", color: "pink", linkId: bMain, grants: bothGrants, syncId, biome: gB, secNum, actionMsg: "powered Boy's Basin Wind Fan!" });
        placeInteractivePuzzle(bMech, { cx: BX, y: y - 6.5, z: z - 34.4, role: "boy",  color: "blue", linkId: gMain, grants: bothGrants, syncId, biome: bB, secNum, actionMsg: "powered Girl's Basin Wind Fan!" });

        fans.push({ x: GX, y: y - 6.5, z: z - 40.0, vx: 0, vy: 25.4, vz: -9.9, lockTime: 1.12, linkId: gMain, color: "blue" });
        fans.push({ x: BX, y: y - 6.5, z: z - 40.0, vx: 0, vy: 25.4, vz: -9.9, lockTime: 1.12, linkId: bMain, color: "pink" });

        // Upper Rim Overlook (+9.5m above Basin!) + Bonus Shrines -> Alternating Toggle Bridge + Sky-Nest Portal!
        P({ x: GX, y: y + 3.0, z: z - 51.0, sx: 10.2, sy: 1.1, sz: 9.2, prefab: platPref(gB) }, gB);
        P({ x: BX, y: y + 3.0, z: z - 51.0, sx: 10.2, sy: 1.1, sz: 9.2, prefab: platPref(bB) }, bB);
        placeBonusShrine(bonusMechs[2], GX, y + 3.0, z - 51.0, "girl", gB, secNum, "2");
        placeBonusShrine(bonusMechs[3], BX, y + 3.0, z - 51.0, "boy",  bB, secNum, "3");
        P({ x: GX, y: y + 3.2, z: z - 60.4, sx: 3.4, sy: 0.35, sz: 8.2, prefab: "drawbridge", linkId: `${id}_alt`, invertLink: true, color: "pink" }, gB);
        P({ x: BX, y: y + 3.2, z: z - 60.4, sx: 3.4, sy: 0.35, sz: 8.2, prefab: "drawbridge", linkId: `${id}_alt`, color: "pink" }, bB);
        P({ x: GX, y: y + 3.4, z: z - 69.0, sx: 8.6, sy: 1.1, sz: 7.4, prefab: platPref(gB) }, gB);
        P({ x: BX, y: y + 3.4, z: z - 69.0, sx: 8.6, sy: 1.1, sz: 7.4, prefab: platPref(bB) }, bB);
        levers.push({ x: GX, y: y + 3.4, z: z - 70.8, linkId: `${id}_alt`, color: "pink", toggle: true, msg: `S${secNum}: Toggle Lever flipped — Boy's Upper Bridge extended!` });
        timedSwitches.push({ x: BX, y: y + 3.4, z: z - 67.8, linkId: `${id}_nest`, duration: 14.0, color: "gold", msg: `S${secNum}: Bonus Sky-Nest Portal opened (14s)!` });
        P({ x: GX - 8.2, y: y + 7.2, z: z - 69.0, sx: 5.4, sy: 0.9, sz: 5.4, prefab: platPref(gB) }, gB);
        portals.push({ a: [GX - 3.0, y + 3.4, z - 69.0], b: [GX - 8.2, y + 7.2, z - 69.0], color: "gold", linkId: `${id}_nest`, msg: "Warped to the Elevated Sky-Nest!" });
        P({ x: GX, y: y + 2.8, z: z - 78.2, sx: 4.8, sy: 0.42, sz: 4.8, prefab: "mover_platform", move: { ax: 1.6, ay: 0, az: 0, speed: 1.85 } }, gB);
        P({ x: BX, y: y + 2.8, z: z - 78.2, sx: 4.8, sy: 0.42, sz: 4.8, prefab: "mover_platform", move: { ax: 1.6, ay: 0, az: 0, speed: 1.85, phase: 3.14 } }, bB);

        ST(GX, y - 5.0, z - 35.4); ST(BX, y - 5.0, z - 35.4); ST(GX, y + 4.2, z - 45.4); ST(BX, y + 4.2, z - 45.4);
        ST(GX - 8.2, y + 8.6, z - 69.0); ST(GX - 6.8, y + 8.6, z - 69.0); ST(GX, y + 4.2, z - 78.2); ST(BX, y + 4.2, z - 78.2);
        z -= 88.0; y += 2.5; addCourtyardPair(z, y);

      } else if (tIdx === 3) {
        // ===================================================================
        // TERRAIN 3: DESCENDING VAULT SPIRE (NET DOWNHILL Δy = -2.0m!)
        // Stepped Plunge (-5.5m) into Sunken Vault -> Partner-Locked Sky Spire Portals (+11m UP!) ->
        // 4-Tier Dramatic Mountain Descent DOWN to y - 2.0m!
        // ===================================================================
        for (const [CX, bm] of [[GX, gB], [BX, bB]]) {
          P({ x: CX, y, z: z - 9.4, sx: 8.6, sy: 1.0, sz: 6.4, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y - 2.6, z: z - 17.4, sx: 6.4, sy: 1.0, sz: 5.2, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y - 5.5, z: z - 28.4, sx: 12.2, sy: 1.2, sz: 12.2, prefab: platPref(bm) }, bm);
          PR(bm, CX - 4.8, y - 5.5, z - 23.6, 0.9, 0); PR(bm, CX + 4.8, y - 5.5, z - 23.6, 0.9, 1);
        }

        placeInteractivePuzzle(gMech, { cx: GX, y: y - 5.5, z: z - 27.2, role: "girl", color: "pink", linkId: bMain, grants: bothGrants, syncId, biome: gB, secNum, actionMsg: "activated Boy's Sky Spire Warp Portal!" });
        placeInteractivePuzzle(bMech, { cx: BX, y: y - 5.5, z: z - 27.2, role: "boy",  color: "blue", linkId: gMain, grants: bothGrants, syncId, biome: bB, secNum, actionMsg: "activated Girl's Sky Spire Warp Portal!" });

        portals.push({ a: [GX, y - 5.5, z - 32.8], b: [GX, y + 5.5, z - 46.8], color: "blue", linkId: gMain, msg: `S${secNum}: Girl warped +11m UP to the Sky Spire!` });
        portals.push({ a: [BX, y - 5.5, z - 32.8], b: [BX, y + 5.5, z - 46.8], color: "pink", linkId: bMain, msg: `S${secNum}: Boy warped +11m UP to the Sky Spire!` });

        // Sky Spire Peaks (+11.0m above Vaults!) -> 4-Tier Dramatic Cliff Descent DOWN!
        for (const [CX, bm, side] of [[GX, gB, 1], [BX, bB, -1]]) {
          P({ x: CX, y: y + 5.5, z: z - 49.0, sx: 10.2, sy: 1.1, sz: 9.2, prefab: platPref(bm) }, bm);
          CR(bm, CX + side * 3.6, y + 5.5, z - 46.0, -side * 0.5, 0.98);
          BP(CX, y + 5.5, z - 51.0, 3.2, 2.6, side > 0 ? 0.0 : 1.9, bm);
          P({ x: CX, y: y + 3.4, z: z - 58.6, sx: 6.4, sy: 1.0, sz: 5.4, prefab: platPref(bm) }, bm);
          P({ x: CX + side * 4.0, y: y + 1.2, z: z - 66.2, sx: 5.2, sy: 0.42, sz: 4.8, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX + side * 1.8, y: y - 0.6, z: z - 74.0, sx: 4.4, sy: 0.40, sz: 4.4, prefab: "mover_platform", move: { ax: 1.6, ay: 0, az: 0, speed: 1.9, phase: side > 0 ? 0 : 2.1 } }, bm);
          P({ x: CX, y: y - 1.6, z: z - 81.2, sx: 5.6, sy: 0.9, sz: 4.8, prefab: platPref(bm) }, bm);
        }
        ST(GX, y - 4.0, z - 28.4); ST(BX, y - 4.0, z - 28.4); ST(GX, y + 7.0, z - 49.0); ST(BX, y + 7.0, z - 49.0);
        ST(GX + 4.0, y + 2.6, z - 66.2); ST(BX - 4.0, y + 2.6, z - 66.2); ST(GX + 1.8, y + 0.8, z - 74.0); ST(BX - 1.8, y + 0.8, z - 74.0);
        z -= 88.0; y -= 2.0; addCourtyardPair(z, y);

      } else if (tIdx === 4) {
        // ===================================================================
        // TERRAIN 4: SWITCHBACK MOUNTAIN
        // Zigzag Lateral Stairs + Bounce Climb UP (+6.5m) to Peak Arena ->
        // Canyon Plunge DOWN (-7.0m) -> Partner-Locked Canyon Wind Fans UP (+2.5m)!
        // ===================================================================
        for (const [CX, bm, sgn] of [[GX, gB, -1], [BX, bB, 1]]) {
          P({ x: CX + sgn * 5.0, y: y + 1.0, z: z - 8.0, sx: 6.4, sy: 1.0, sz: 5.6, prefab: platPref(bm) }, bm);
          addStairs(CX + sgn * 5.0, y + 1.0, z - 10.6, 3, 0.60, -3.0, 5.2, 3.4, bm);
          P({ x: CX - sgn * 1.4, y: y + 3.2, z: z - 23.4, sx: 7.4, sy: 1.0, sz: 5.8, prefab: platPref(bm) }, bm);
          bounces.push({ x: CX - sgn * 3.0, y: y + 3.2, z: z - 24.0 });
          P({ x: CX, y: y + 6.5, z: z - 33.4, sx: 12.0, sy: 1.1, sz: 11.4, prefab: platPref(bm) }, bm);
          PR(bm, CX - sgn * 4.6, y + 6.5, z - 29.0, 1.0, 0);
        }

        placeInteractivePuzzle(gMech, { cx: GX, y: y + 6.5, z: z - 33.4, role: "girl", color: "pink", linkId: bMain, grants: bothGrants, syncId, biome: gB, secNum, actionMsg: "powered Boy's Canyon Wind Fan!" });
        placeInteractivePuzzle(bMech, { cx: BX, y: y + 6.5, z: z - 33.4, role: "boy",  color: "blue", linkId: gMain, grants: bothGrants, syncId, biome: bB, secNum, actionMsg: "powered Girl's Canyon Wind Fan!" });

        // Dramatic Canyon Plunge DOWN (-7.0m) -> Partner-Locked Wind Fan UP!
        for (const [CX, bm, sgn, lId, col] of [[GX, gB, -1, gMain, "blue"], [BX, bB, 1, bMain, "pink"]]) {
          P({ x: CX + sgn * 3.0, y: y + 3.8, z: z - 43.4, sx: 6.2, sy: 1.0, sz: 5.4, prefab: platPref(bm) }, bm);
          P({ x: CX - sgn * 2.2, y: y + 1.4, z: z - 51.0, sx: 5.4, sy: 0.42, sz: 4.8, prefab: "mover_platform", move: { ax: 1.9, ay: 0, az: 0, speed: 1.85, phase: sgn < 0 ? 0.4 : 2.1 } }, bm);
          P({ x: CX, y: y - 0.8, z: z - 60.8, sx: 10.4, sy: 1.2, sz: 10.0, prefab: platPref(bm) }, bm);
          BP(CX, y - 0.8, z - 58.6, 3.2, 2.7, sgn < 0 ? 0.4 : 2.1, bm);
          fans.push({ x: CX, y: y - 0.8, z: z - 64.4, vx: 0, vy: 18.8, vz: -10.9, lockTime: 1.06, linkId: lId, color: col });
          P({ x: CX, y: y + 2.0, z: z - 76.0, sx: 8.6, sy: 1.1, sz: 7.8, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y + 2.0, z: z - 82.4, sx: 5.4, sy: 0.9, sz: 4.4, prefab: platPref(bm) }, bm);
        }
        ST(GX - 5.0, y + 3.2, z - 16.6); ST(BX + 5.0, y + 3.2, z - 16.6); ST(GX, y + 8.0, z - 33.4); ST(BX, y + 8.0, z - 33.4);
        ST(GX, y + 0.8, z - 60.8); ST(BX, y + 0.8, z - 60.8); ST(GX, y + 3.6, z - 76.0); ST(BX, y + 3.6, z - 76.0);
        z -= 88.0; y += 2.0; addCourtyardPair(z, y);

      } else if (tIdx === 5) {
        // ===================================================================
        // TERRAIN 5: TWIN ARCH GROTTO (MILESTONE CHECKPOINT 2!)
        // Sanctuary Hub -> Elevated Twin Cliffs (+2.8m) -> Plunge (-5.2m) into Grotto Arena ->
        // Partner-Locked Drawbridges across Grotto Chasm -> Bounce Ascent to Rim!
        // ===================================================================
        const hubZ = z - 9.2;
        P({ x: GX, y, z: hubZ, sx: 10.4, sy: 1.1, sz: 8.4, prefab: platPref(gB) }, gB);
        P({ x: BX, y, z: hubZ, sx: 10.4, sy: 1.1, sz: 8.4, prefab: platPref(bB) }, bB);
        milestoneZones.push({ idx: milestoneZones.length, zMin: hubZ - 4.4, zMax: hubZ + 4.4, title: `Sanctuary Milestone ${milestoneZones.length + 1}` });
        landmarks.push({ kind: "waypoint", x: +(GX - 4.0).toFixed(2), y, z: +(hubZ - 1.2).toFixed(2), s: 1.0, yaw: 0, biome: gB, lit: false });
        landmarks.push({ kind: "waypoint", x: +(BX + 4.0).toFixed(2), y, z: +(hubZ - 1.2).toFixed(2), s: 1.0, yaw: 0, biome: bB, lit: false });
        CR(gB, GX + 3.5, y, hubZ - 2.6, -0.5, 1.0); CR(bB, BX - 3.5, y, hubZ - 2.6, 0.5, 1.0);

        for (const [CX, bm] of [[GX, gB], [BX, bB]]) {
          addStairs(CX, y, z - 13.0, 4, 0.60, -2.9, 5.4, 3.4, bm); // y + 2.4 at z - 24.6
          P({ x: CX, y: y + 2.4, z: z - 28.4, sx: 7.4, sy: 1.0, sz: 5.2, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y - 2.6, z: z - 39.2, sx: 12.2, sy: 1.2, sz: 12.0, prefab: platPref(bm) }, bm);
          PR(bm, CX - 4.8, y - 2.6, z - 34.4, 0.9, 0); PR(bm, CX + 4.8, y - 2.6, z - 34.4, 0.9, 1);
        }

        placeInteractivePuzzle(gMech, { cx: GX, y: y - 2.6, z: z - 38.6, role: "girl", color: "pink", linkId: bMain, grants: bothGrants, syncId, biome: gB, secNum, actionMsg: "extended Boy's Grotto Drawbridge!" });
        placeInteractivePuzzle(bMech, { cx: BX, y: y - 2.6, z: z - 38.6, role: "boy",  color: "blue", linkId: gMain, grants: bothGrants, syncId, biome: bB, secNum, actionMsg: "extended Girl's Grotto Drawbridge!" });

        // Partner-Locked Drawbridges -> Moving Twin Islands -> Bounce Pad UP (+4.1m) to High Overlook!
        for (const [CX, bm, lId, col, ph] of [[GX, gB, gMain, "blue", 0.0], [BX, bB, bMain, "pink", 2.0]]) {
          P({ x: CX, y: y - 2.6, z: z - 50.0, sx: 3.6, sy: 0.35, sz: 8.6, prefab: "drawbridge", linkId: lId, color: col }, bm);
          P({ x: CX, y: y - 2.6, z: z - 58.2, sx: 7.6, sy: 1.1, sz: 6.4, prefab: platPref(bm) }, bm);
          bounces.push({ x: CX, y: y - 2.6, z: z - 59.6 });
          P({ x: CX, y: y + 1.5, z: z - 67.6, sx: 8.4, sy: 1.1, sz: 7.2, prefab: platPref(bm) }, bm);
          BP(CX, y + 1.5, z - 67.6, 2.8, 2.6, ph, bm);
          P({ x: CX, y: y + 1.5, z: z - 76.2, sx: 4.4, sy: 0.42, sz: 4.4, prefab: "mover_platform", move: { ax: 2.0, ay: 0, az: 0, speed: 1.85, phase: ph } }, bm);
          P({ x: CX, y: y + 1.5, z: z - 82.2, sx: 4.8, sy: 0.42, sz: 4.4, prefab: "crumble_ledge", crumble: true }, bm);
        }
        ST(GX, y + 3.8, z - 28.4); ST(BX, y + 3.8, z - 28.4); ST(GX, y - 1.1, z - 39.2); ST(BX, y - 1.1, z - 39.2);
        ST(GX, y - 1.0, z - 50.0); ST(BX, y - 1.0, z - 50.0); ST(GX, y + 3.0, z - 76.2); ST(BX, y + 3.0, z - 76.2);
        z -= 88.0; y += 1.5; addCourtyardPair(z, y);

      } else if (tIdx === 6) {
        // ===================================================================
        // TERRAIN 6: SPIRAL CANYON WELL
        // Lateral Spiral Descent (-4.8m) into Deep Well Arena ->
        // Partner-Locked Co-op Elevator (+6.8m UP!) -> Crumbling Canyon Bridge Rim!
        // ===================================================================
        for (const [CX, bm, sgn] of [[GX, gB, -1], [BX, bB, 1]]) {
          P({ x: CX + sgn * 4.8, y: y - 1.2, z: z - 8.6,  sx: 6.2, sy: 1.0, sz: 5.6, prefab: platPref(bm) }, bm);
          P({ x: CX + sgn * 6.8, y: y - 2.6, z: z - 16.4, sx: 5.2, sy: 0.42, sz: 5.0, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX + sgn * 2.8, y: y - 3.8, z: z - 24.0, sx: 6.2, sy: 1.0, sz: 5.6, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y - 4.8, z: z - 35.4, sx: 12.2, sy: 1.2, sz: 12.0, prefab: platPref(bm) }, bm);
          PR(bm, CX - 4.8, y - 4.8, z - 30.8, 0.92, 0); PR(bm, CX + 4.8, y - 4.8, z - 30.8, 0.88, 1);
        }

        placeInteractivePuzzle(gMech, { cx: GX, y: y - 4.8, z: z - 35.2, role: "girl", color: "pink", linkId: bMain, grants: bothGrants, syncId, biome: gB, secNum, actionMsg: "powered Boy's Spiral Well Elevator!" });
        placeInteractivePuzzle(bMech, { cx: BX, y: y - 4.8, z: z - 35.2, role: "boy",  color: "blue", linkId: gMain, grants: bothGrants, syncId, biome: bB, secNum, actionMsg: "powered Girl's Spiral Well Elevator!" });

        // Partner-Locked Co-op Elevators climbing +6.8m UP out of the Spiral Well -> Crumbling Canyon Bridge!
        for (const [CX, bm, lId, col, ph] of [[GX, gB, gMain, "blue", 0.0], [BX, bB, bMain, "pink", 2.4]]) {
          P({ x: CX, y: y - 4.8, z: z - 44.8, sx: 4.0, sy: 0.35, sz: 6.4, prefab: "wood_bridge" }, bm);
          P({ x: CX, y: y - 4.8, z: z - 51.8, sx: 5.4, sy: 0.44, sz: 5.4, prefab: "coop_lift", linkId: lId, liftY: 6.8, color: col }, bm);
          P({ x: CX, y: y + 2.0, z: z - 60.4, sx: 8.6, sy: 1.1, sz: 7.4, prefab: platPref(bm) }, bm);
          BP(CX, y + 2.0, z - 60.4, 2.8, 2.7, ph, bm);
          P({ x: CX, y: y + 2.0, z: z - 68.4, sx: 3.8, sy: 0.36, sz: 5.2, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX, y: y + 2.0, z: z - 75.4, sx: 3.8, sy: 0.36, sz: 5.2, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX, y: y + 2.0, z: z - 81.8, sx: 5.8, sy: 0.9, sz: 4.8, prefab: platPref(bm) }, bm);
        }
        ST(GX - 6.8, y - 1.2, z - 16.4); ST(BX + 6.8, y - 1.2, z - 16.4); ST(GX, y - 3.2, z - 35.4); ST(BX, y - 3.2, z - 35.4);
        ST(GX, y + 3.4, z - 51.8); ST(BX, y + 3.4, z - 51.8); ST(GX, y + 3.4, z - 71.8); ST(BX, y + 3.4, z - 71.8);
        z -= 88.0; y += 2.0; addCourtyardPair(z, y);

      } else if (tIdx === 7) {
        // ===================================================================
        // TERRAIN 7: HANGING BRIDGE GORGE
        // Walkable Approach -> Suspended Gorge Arena -> Partner-Locked Drawbridge ->
        // Vertical Mover & Crumbling Ledge Gauntlet -> Raised Sanctuary Rim!
        // ===================================================================
        for (const [CX, bm] of [[GX, gB], [BX, bB]]) {
          P({ x: CX, y: y + 0.5, z: z - 7.4,  sx: 4.0, sy: 0.36, sz: 4.0, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX, y: y + 0.5, z: z - 12.0, sx: 4.0, sy: 0.36, sz: 4.0, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX, y: y + 0.5, z: z - 21.4, sx: 12.2, sy: 1.2, sz: 12.2, prefab: platPref(bm) }, bm);
          PR(bm, CX - 4.8, y + 0.5, z - 16.6, 0.95, 0); PR(bm, CX + 4.8, y + 0.5, z - 16.6, 0.88, 1);
        }

        placeInteractivePuzzle(gMech, { cx: GX, y: y + 0.5, z: z - 21.2, role: "girl", color: "pink", linkId: bMain, grants: bothGrants, syncId, biome: gB, secNum, actionMsg: "extended Boy's Gorge Drawbridge!" });
        placeInteractivePuzzle(bMech, { cx: BX, y: y + 0.5, z: z - 21.2, role: "boy",  color: "blue", linkId: gMain, grants: bothGrants, syncId, biome: bB, secNum, actionMsg: "extended Girl's Gorge Drawbridge!" });

        for (const [CX, bm, lId, col, ph] of [[GX, gB, gMain, "blue", 0.0], [BX, bB, bMain, "pink", 1.8]]) {
          P({ x: CX, y: y + 0.5, z: z - 32.4, sx: 3.6, sy: 0.35, sz: 8.8, prefab: "drawbridge", linkId: lId, color: col }, bm);
          P({ x: CX, y: y + 0.5, z: z - 41.2, sx: 7.4, sy: 1.0, sz: 6.4, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y - 2.2, z: z - 49.4, sx: 6.8, sy: 1.0, sz: 5.6, prefab: platPref(bm) }, bm);
          P({ x: CX - 2.4, y: y - 2.2, z: z - 56.8, sx: 3.6, sy: 0.36, sz: 4.8, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX + 2.4, y: y - 2.2, z: z - 63.4, sx: 3.6, sy: 0.36, sz: 4.8, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX, y: y - 2.2, z: z - 70.6, sx: 7.0, sy: 1.1, sz: 6.0, prefab: platPref(bm) }, bm);
          bounces.push({ x: CX, y: y - 2.2, z: z - 72.0 });
          P({ x: CX, y: y + 1.5, z: z - 79.4, sx: 7.4, sy: 1.0, sz: 6.2, prefab: platPref(bm) }, bm);
          BP(CX, y + 1.5, z - 79.4, 2.4, 2.6, ph, bm);
        }
        ST(GX, y + 2.0, z - 21.4); ST(BX, y + 2.0, z - 21.4); ST(GX, y + 2.0, z - 32.4); ST(BX, y + 2.0, z - 32.4);
        ST(GX - 2.4, y - 0.8, z - 56.8); ST(BX + 2.4, y - 0.8, z - 63.4); ST(GX, y + 3.0, z - 79.4); ST(BX, y + 3.0, z - 79.4);
        z -= 86.0; y += 1.5; addCourtyardPair(z, y);

      } else if (tIdx === 8) {
        // ===================================================================
        // TERRAIN 8: TIERED AMPHITHEATER (MILESTONE CHECKPOINT 3! NET DOWNHILL Δy = -1.5m!)
        // Sanctuary Hub -> 3-Tier Grand Amphitheater Climb (+3.6m) -> Puzzle Arena w/ Partner Gate ->
        // Overlapping High Balcony (+4.8m bonus stars) -> 3-Tier Grand Plunge DOWN (-5.1m)!
        // ===================================================================
        const hubZ = z - 9.2;
        P({ x: GX, y, z: hubZ, sx: 10.4, sy: 1.1, sz: 8.4, prefab: platPref(gB) }, gB);
        P({ x: BX, y, z: hubZ, sx: 10.4, sy: 1.1, sz: 8.4, prefab: platPref(bB) }, bB);
        milestoneZones.push({ idx: milestoneZones.length, zMin: hubZ - 4.4, zMax: hubZ + 4.4, title: `Sanctuary Milestone ${milestoneZones.length + 1}` });
        landmarks.push({ kind: "waypoint", x: +(GX - 4.0).toFixed(2), y, z: +(hubZ - 1.2).toFixed(2), s: 1.0, yaw: 0, biome: gB, lit: false });
        landmarks.push({ kind: "waypoint", x: +(BX + 4.0).toFixed(2), y, z: +(hubZ - 1.2).toFixed(2), s: 1.0, yaw: 0, biome: bB, lit: false });
        CR(gB, GX + 3.5, y, hubZ - 2.6, -0.5, 1.0); CR(bB, BX - 3.5, y, hubZ - 2.6, 0.5, 1.0);

        for (const [CX, bm] of [[GX, gB], [BX, bB]]) {
          addStairs(CX, y, z - 13.0, 6, 0.60, -2.8, 6.4, 3.2, bm); // y + 3.6 at z - 29.8
          P({ x: CX, y: y + 3.6, z: z - 38.6, sx: 12.2, sy: 1.2, sz: 12.4, prefab: platPref(bm) }, bm);
          PR(bm, CX - 4.8, y + 3.6, z - 33.8, 0.92, 0); PR(bm, CX + 4.8, y + 3.6, z - 33.8, 0.92, 1);
        }

        placeInteractivePuzzle(gMech, { cx: GX, y: y + 3.6, z: z - 37.6, role: "girl", color: "pink", linkId: bMain, grants: bothGrants, syncId, biome: gB, secNum, actionMsg: "opened Boy's Amphitheater Gate!" });
        placeInteractivePuzzle(bMech, { cx: BX, y: y + 3.6, z: z - 37.6, role: "boy",  color: "blue", linkId: gMain, grants: bothGrants, syncId, biome: bB, secNum, actionMsg: "opened Girl's Amphitheater Gate!" });

        gates.push({ x: GX, y: y + 3.6, z: z - 43.2, sx: 11.4, linkId: gMain, color: "blue" });
        gates.push({ x: BX, y: y + 3.6, z: z - 43.2, sx: 11.4, linkId: bMain, color: "pink" });

        // Stepped Grand Amphitheater Descent DOWN (+3.6m -> +1.8m -> 0.0m -> -1.5m) w/ Bonus Balcony!
        for (const [CX, bm, sgn] of [[GX, gB, -1], [BX, bB, 1]]) {
          P({ x: CX, y: y + 2.2, z: z - 51.6, sx: 9.2, sy: 1.1, sz: 7.8, prefab: platPref(bm) }, bm);
          bounces.push({ x: CX + sgn * 3.4, y: y + 2.2, z: z - 51.6 });
          P({ x: CX, y: y + 6.8, z: z - 51.6, sx: 6.4, sy: 0.85, sz: 5.2, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y + 0.4, z: z - 61.0, sx: 7.4, sy: 1.0, sz: 6.4, prefab: platPref(bm) }, bm);
          BP(CX, y + 0.4, z - 61.0, 2.4, 2.7, sgn < 0 ? 0.3 : 2.1, bm);
          P({ x: CX, y: y - 0.8, z: z - 70.6, sx: 4.6, sy: 0.42, sz: 4.6, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 1.9, phase: sgn < 0 ? 0 : 3.14 } }, bm);
          P({ x: CX, y: y - 1.5, z: z - 79.8, sx: 5.2, sy: 0.42, sz: 5.0, prefab: "crumble_ledge", crumble: true }, bm);
        }
        ST(GX, y + 5.0, z - 38.6); ST(BX, y + 5.0, z - 38.6); ST(GX, y + 8.2, z - 51.6); ST(BX, y + 8.2, z - 51.6);
        ST(GX, y + 1.8, z - 61.0); ST(BX, y + 1.8, z - 61.0); ST(GX, y + 0.6, z - 70.6); ST(BX, y + 0.6, z - 70.6);
        z -= 88.0; y -= 1.5; addCourtyardPair(z, y);

      } else if (tIdx === 9) {
        // ===================================================================
        // TERRAIN 9: SKY CATWALK SHAFT (NET DOWNHILL Δy = -1.0m!)
        // High Catwalk Climb (+3.6m) -> Deep Shaft Plunge (-6.0m) into Vault Pit Arena ->
        // Partner-Locked Wind Fans (+8.5m UP!) -> Stepped Descent (-3.5m) to Exit!
        // ===================================================================
        for (const [CX, bm, sgn] of [[GX, gB, -1], [BX, bB, 1]]) {
          P({ x: CX, y: y + 0.2, z: z - 8.2, sx: 6.4, sy: 1.0, sz: 5.2, prefab: platPref(bm) }, bm);
          bounces.push({ x: CX, y: y + 0.2, z: z - 9.2 });
          P({ x: CX + sgn * 3.8, y: y + 3.6, z: z - 17.6, sx: 6.8, sy: 1.0, sz: 6.4, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y + 0.2, z: z - 26.2, sx: 5.2, sy: 0.42, sz: 4.6, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX, y: y - 5.5, z: z - 37.0, sx: 12.2, sy: 1.2, sz: 12.6, prefab: platPref(bm) }, bm);
          PR(bm, CX - 4.8, y - 5.5, z - 32.0, 0.92, 0); PR(bm, CX + 4.8, y - 5.5, z - 32.0, 0.88, 1);
        }

        placeInteractivePuzzle(gMech, { cx: GX, y: y - 5.5, z: z - 35.8, role: "girl", color: "pink", linkId: bMain, grants: bothGrants, syncId, biome: gB, secNum, actionMsg: "powered Boy's Shaft Wind Fan!" });
        placeInteractivePuzzle(bMech, { cx: BX, y: y - 5.5, z: z - 35.8, role: "boy",  color: "blue", linkId: gMain, grants: bothGrants, syncId, biome: bB, secNum, actionMsg: "powered Girl's Shaft Wind Fan!" });

        // High-Power Shaft Wind Fans (+8.5m UP to y + 3.0m!) -> Upper Rim Bonus Shrines -> Stepped Canyon Descent!
        fans.push({ x: GX, y: y - 5.5, z: z - 41.6, vx: 0, vy: 24.4, vz: -10.0, lockTime: 1.10, linkId: gMain, color: "blue" });
        fans.push({ x: BX, y: y - 5.5, z: z - 41.6, vx: 0, vy: 24.4, vz: -10.0, lockTime: 1.10, linkId: bMain, color: "pink" });

        for (const [CX, bm, sgn] of [[GX, gB, -1], [BX, bB, 1]]) {
          P({ x: CX, y: y + 3.0, z: z - 52.6, sx: 10.2, sy: 1.1, sz: 9.2, prefab: platPref(bm) }, bm);
          P({ x: CX - sgn * 3.2, y: y + 1.4, z: z - 62.2, sx: 5.4, sy: 0.42, sz: 4.8, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 1.9, phase: sgn < 0 ? 0.5 : 2.6 } }, bm);
          P({ x: CX + sgn * 2.2, y: y + 0.0, z: z - 70.6, sx: 4.4, sy: 0.42, sz: 4.4, prefab: "mover_platform", move: { ax: 1.8, ay: 0, az: 0, speed: 1.95, phase: sgn < 0 ? 0 : 2.5 } }, bm);
          P({ x: CX, y: y - 1.0, z: z - 79.8, sx: 6.0, sy: 0.9, sz: 5.2, prefab: platPref(bm) }, bm);
        }
        placeBonusShrine(bonusMechs[4], GX, y + 3.0, z - 52.6, "girl", gB, secNum, "4");
        placeBonusShrine(bonusMechs[5], BX, y + 3.0, z - 52.6, "boy",  bB, secNum, "5");
        ST(GX - 3.8, y + 5.0, z - 17.6); ST(BX + 3.8, y + 5.0, z - 17.6); ST(GX, y - 4.0, z - 37.0); ST(BX, y - 4.0, z - 37.0);
        ST(GX, y + 4.4, z - 52.6); ST(BX, y + 4.4, z - 52.6); ST(GX - 2.2, y + 1.4, z - 70.6); ST(BX + 2.2, y + 1.4, z - 70.6);
        z -= 88.0; y -= 1.0; addCourtyardPair(z, y);

      } else if (tIdx === 10) {
        // ===================================================================
        // TERRAIN 10: CANYON RAPIDS FERRY + GRAND CONVERGENCE PORTALS!
        // Plunge (-3.2m) to Sunken River Arena -> Partner-Locked River Co-op Lift (+5.2m UP!) ->
        // Moving Ferry Rafts -> GRAND CONVERGENCE PORTALS INTO SECTOR 12 (x = 0, endBiome)!
        // ===================================================================
        for (const [CX, bm] of [[GX, gB], [BX, bB]]) {
          P({ x: CX, y: y - 1.6, z: z - 9.0,  sx: 5.4, sy: 0.42, sz: 4.8, prefab: "crumble_ledge", crumble: true }, bm);
          P({ x: CX, y: y - 3.2, z: z - 20.6, sx: 12.2, sy: 1.2, sz: 12.2, prefab: platPref(bm) }, bm);
          PR(bm, CX - 4.8, y - 3.2, z - 15.8, 0.92, 0); PR(bm, CX + 4.8, y - 3.2, z - 15.8, 0.92, 1);
        }

        placeInteractivePuzzle(gMech, { cx: GX, y: y - 3.2, z: z - 20.4, role: "girl", color: "pink", linkId: bMain, grants: bothGrants, syncId, biome: gB, secNum, actionMsg: "powered Boy's Canyon Rapids Lift!" });
        placeInteractivePuzzle(bMech, { cx: BX, y: y - 3.2, z: z - 20.4, role: "boy",  color: "blue", linkId: gMain, grants: bothGrants, syncId, biome: bB, secNum, actionMsg: "powered Girl's Canyon Rapids Lift!" });

        for (const [CX, bm, lId, col, ph] of [[GX, gB, gMain, "blue", 0.0], [BX, bB, bMain, "pink", 2.2]]) {
          P({ x: CX, y: y - 3.2, z: z - 30.0, sx: 4.0, sy: 0.35, sz: 6.4, prefab: "wood_bridge" }, bm);
          P({ x: CX, y: y - 3.2, z: z - 37.0, sx: 5.4, sy: 0.44, sz: 5.4, prefab: "coop_lift", linkId: lId, liftY: 5.2, color: col }, bm);
          P({ x: CX, y: y + 2.0, z: z - 46.2, sx: 8.6, sy: 1.1, sz: 7.6, prefab: platPref(bm) }, bm);
          BP(CX, y + 2.0, z - 46.2, 2.8, 2.8, ph, bm);
          P({ x: CX, y: y + 2.0, z: z - 55.0, sx: 4.6, sy: 0.42, sz: 4.6, prefab: "mover_platform", move: { ax: 2.2, ay: 0, az: 0, speed: 1.8, phase: ph } }, bm);
          P({ x: CX, y: y + 2.0, z: z - 64.0, sx: 4.6, sy: 0.42, sz: 4.6, prefab: "mover_platform", move: { ax: -2.2, ay: 0, az: 0, speed: 1.8, phase: ph + 1.2 } }, bm);
          P({ x: CX, y: y + 2.0, z: z - 73.2, sx: 6.6, sy: 1.0, sz: 6.0, prefab: platPref(bm) }, bm);
          P({ x: CX, y: y + 2.0, z: z - 81.2, sx: 5.0, sy: 0.42, sz: 4.6, prefab: "crumble_ledge", crumble: true }, bm);
        }
        ST(GX, y - 1.6, z - 20.6); ST(BX, y - 1.6, z - 20.6); ST(GX, y + 3.4, z - 37.0); ST(BX, y + 3.4, z - 37.0);
        ST(GX, y + 3.4, z - 55.0); ST(BX, y + 3.4, z - 55.0); ST(GX, y + 3.4, z - 64.0); ST(BX, y + 3.4, z - 64.0);

        z -= 88.0; y += 2.0; addCourtyardPair(z, y);

      } else {
        // ===================================================================
        // TERRAIN 11 (Sector 12): GRAND CONVERGENCE TEMPLE AT x = 0 (UNIFIED endBiome!)
        // ===================================================================
        const arrZ = z - 12.0;
        P({ x: 0.0, y, z: arrZ, sx: 17.4, sy: 1.2, sz: 12.4, prefab: platPref(eB) }, eB);
        milestoneZones.push({ idx: milestoneZones.length, zMin: arrZ - 5.5, zMax: arrZ + 5.5, title: `✨ Reunited in ${BIOME_THEMES[eB].name} Temple`, isReunion: true });
        landmarks.push({ kind: "waypoint", x: -6.8, y, z: +(arrZ - 1.2).toFixed(2), s: 1.05, yaw: 0, biome: eB, lit: false });
        landmarks.push({ kind: "waypoint", x:  6.8, y, z: +(arrZ - 1.2).toFixed(2), s: 1.05, yaw: 0, biome: eB, lit: false });
        PR(gB, -7.2, y, arrZ + 4.2, 1.12, 0, 0.4); PR(bB, 7.2, y, arrZ + 4.2, 1.12, 1, -0.4);
        PR(eB, -7.0, y, arrZ - 4.2, 0.95, 0, 0.2); PR(eB, 7.0, y, arrZ - 4.2, 0.95, 1, -0.2);
        CR(gB, -4.4, y, arrZ + 3.6, 0.35, 1.05); CR(bB, 4.4, y, arrZ + 3.6, -0.35, 1.05);
        crystals.push({ x: 0.0, y: y + 1.6, z: arrZ - 2.0, bonusTime: 20, label: "Reunion Resonance Crystal" });

        // Grand Staircase Descent DOWN (-5.0m) into Sunken Convergence Chamber!
        P({ x: 0.0, y: y - 1.6, z: arrZ - 8.6,  sx: 12.0, sy: 1.0, sz: 4.8, prefab: platPref(eB) }, eB);
        P({ x: -3.8, y: y - 3.3, z: arrZ - 13.6, sx: 4.6, sy: 0.42, sz: 4.6, prefab: "mover_platform", move: { ax: 1.4, ay: 0, az: 0, speed: 1.9, phase: 0 } }, eB);
        P({ x:  3.8, y: y - 3.3, z: arrZ - 13.6, sx: 4.6, sy: 0.42, sz: 4.6, prefab: "mover_platform", move: { ax: 1.4, ay: 0, az: 0, speed: 1.9, phase: 3.14 } }, eB);
        const chamZ = arrZ - 22.8;
        const chamY = y - 5.0;
        P({ x: 0.0, y: chamY, z: chamZ, sx: 18.8, sy: 1.2, sz: 13.6, prefab: platPref(eB) }, eB);
        PR(eB, -8.2, chamY, chamZ + 5.0, 0.92, 0); PR(eB, 8.2, chamY, chamZ + 5.0, 0.92, 1);

        // Unique Finale Interactive Mechanics on West (Girl) & East (Boy) halves of the Chamber!
        const fanL = `${id}_fanL`, fanR = `${id}_fanR`;
        const twinLinks = [fanL, fanR];
        placeInteractivePuzzle(gMech, { cx: -4.8, y: chamY, z: chamZ + 0.4, role: "girl", color: "pink", linkId: fanL, grants: twinLinks, syncId: `${id}_s12sync`, biome: eB, secNum, compact: true, actionMsg: "locked the West Temple Core!" });
        placeInteractivePuzzle(bMech, { cx:  4.8, y: chamY, z: chamZ + 0.4, role: "boy",  color: "blue", linkId: fanR, grants: twinLinks, syncId: `${id}_s12sync`, biome: eB, secNum, compact: true, actionMsg: "locked the East Temple Core!" });

        // TWIN TEMPLE WIND FANS: Require BOTH West & East Cores to rocket +9.5m UP to the Upper Promenade!
        fans.push({ x: -4.4, y: chamY, z: chamZ - 5.0, vx: 0, vy: 25.4, vz: -9.9, lockTime: 1.12, linkId: fanL, linkIds: twinLinks, color: "gold" });
        fans.push({ x:  4.4, y: chamY, z: chamZ - 5.0, vx: 0, vy: 25.4, vz: -9.9, lockTime: 1.12, linkId: fanR, linkIds: twinLinks, color: "gold" });

        // Upper Convergence Promenade (+9.5m) + 30th Bonus Shrine + Overlapping 2-Story Temple Balcony (+5.0m)
        const promZ = chamZ - 16.0;
        const promY = y + 4.5;
        P({ x: 0.0, y: promY, z: promZ, sx: 16.4, sy: 1.2, sz: 11.4, prefab: platPref(eB) }, eB);
        placeBonusShrine(bonusMechs[6], 0.0, promY, promZ, "girl", eB, secNum, "6");
        PR(eB, -6.8, promY, promZ + 4.2, 0.92, 0); PR(eB, 6.8, promY, promZ + 4.2, 0.92, 1);
        CR(eB, -4.8, promY, promZ - 3.6, 0.4, 1.0); CR(eB, 4.8, promY, promZ - 3.6, -0.4, 1.0);
        crystals.push({ x: 0.0, y: promY + 1.8, z: promZ + 0.5, bonusTime: 20, label: "Convergence Promenade Crystal" });
        bounces.push({ x: -6.4, y: promY, z: promZ });
        bounces.push({ x:  6.4, y: promY, z: promZ });
        P({ x: 0.0, y: promY + 5.0, z: promZ, sx: 9.6, sy: 0.9, sz: 6.4, prefab: platPref(eB) }, eB);
        ST(-2.6, promY + 6.4, promZ); ST(0.0, promY + 6.4, promZ); ST(2.6, promY + 6.4, promZ);

        // Grand Marble Staircase & Movers UP to the Dual Summit Plaza!
        P({ x: -4.8, y: promY + 0.8, z: promZ - 9.8, sx: 4.0, sy: 0.42, sz: 4.0, prefab: "mover_platform", move: { ax: 1.6, ay: 0, az: 0, speed: 2.0, phase: 0 } }, eB);
        P({ x:  4.8, y: promY + 0.8, z: promZ - 9.8, sx: 4.0, sy: 0.42, sz: 4.0, prefab: "mover_platform", move: { ax: 1.6, ay: 0, az: 0, speed: 2.0, phase: 3.14 } }, eB);
        addStairs(0.0, promY + 1.2, promZ - 13.8, 4, 0.65, -3.2, 11.4, 3.6, eB);

        const sumZ = promZ - 32.0;
        const sumY = y + 8.5;
        P({ x: 0.0, y: sumY, z: sumZ, sx: 16.4, sy: 1.6, sz: 12.4, prefab: platPref(eB) }, eB);
        BP(0.0, sumY, sumZ + 3.8, 5.6, 3.0, 0.0, eB);
        BP(0.0, sumY, sumZ + 1.8, 5.6, 3.0, 3.14, eB);
        PR(gB, -6.6, sumY, sumZ - 4.0, 1.25, 0, 0.4); PR(bB, 6.6, sumY, sumZ - 4.0, 1.25, 1, -0.4);
        PR(eB, -6.6, sumY, sumZ + 4.2, 1.05, 0, 0.3); PR(eB, 6.6, sumY, sumZ + 4.2, 1.05, 1, -0.3);
        CR(gB, -4.6, sumY, sumZ - 1.6, 0.5, 1.08); CR(bB, 4.6, sumY, sumZ - 1.6, -0.5, 1.08);

        ST(-5.0, chamY + 1.6, chamZ); ST(5.0, chamY + 1.6, chamZ);
        ST(-4.4, promY + 0.6, chamZ - 10.2); ST(4.4, promY + 0.6, chamZ - 10.2);
        ST(-4.8, promY + 2.2, promZ - 9.8); ST(4.8, promY + 2.2, promZ - 9.8);
        ST(0.0, sumY + 1.6, sumZ + 3.8); ST(0.0, sumY + 1.6, sumZ + 1.8);
        // Bonus Sector 12 Resonance Star clusters (BUG-006 softlock prevention in Arcade Mode!)
        ST(-4.2, y + 1.5, arrZ); ST(0.0, y + 1.5, arrZ + 2.4); ST(4.2, y + 1.5, arrZ);
        ST(-3.4, y - 0.1, arrZ - 8.6); ST(3.4, y - 0.1, arrZ - 8.6);
        ST(-3.4, y - 1.8, arrZ - 13.6); ST(3.4, y - 1.8, arrZ - 13.6);
        ST(-7.2, chamY + 1.5, chamZ - 2.6); ST(7.2, chamY + 1.5, chamZ - 2.6);
        ST(-5.2, promY + 1.5, promZ + 2.2); ST(5.2, promY + 1.5, promZ + 2.2);
        ST(-5.2, promY + 1.5, promZ - 2.2); ST(5.2, promY + 1.5, promZ - 2.2);
        ST(-3.6, promY + 3.2, promZ - 17.0); ST(3.6, promY + 3.2, promZ - 17.0);
        ST(-4.8, sumY + 1.6, sumZ + 2.4); ST(4.8, sumY + 1.6, sumZ + 2.4); ST(0.0, sumY + 1.6, sumZ - 2.6);

        z = sumZ; y = sumY;
      }

      // Build Left & Right Branching Side Paths (Free Parkour Wing + Teammate-Gated Shortcut Vault!) on every split sector
      if (!isConverged) {
        addBranchingSidePaths(s, zStart, yStart, z, y, id, secNum);
      }

      // After the 11th split sector (s === 10), place bidirectional Grand Convergence Portals into Sector 12 (BUG-006 fix!)
      if (s === 10) {
        sepEndZ = z;
        const convZ = z - 12.0;
        portals.push({
          a: [GX, y, z - 1.8], b: [-5.5, y, convZ + 2.0],
          color: "gold", oneWay: false,
          msg: `✨ Hana entered the Grand Convergence Portal → ${BIOME_THEMES[eB].name} Temple!`,
          backMsg: `↩ Hana returned to Sector 11 (${BIOME_THEMES[gB].name}) via the Convergence Portal!`,
        });
        portals.push({
          a: [BX, y, z - 1.8], b: [ 5.5, y, convZ + 2.0],
          color: "gold", oneWay: false,
          msg: `✨ Ren entered the Grand Convergence Portal → ${BIOME_THEMES[eB].name} Temple!`,
          backMsg: `↩ Ren returned to Sector 11 (${BIOME_THEMES[bB].name}) via the Convergence Portal!`,
        });
      }
    }

    // =========================================================================
    // GROUNDED BIOME TERRAIN, NATURAL BIOME BARRIERS & NATURAL BIOME TRAP BEDS
    // =========================================================================
    const hazardZones = [];
    const cliffPillars = [];
    const rooftopPillars = [];
    const naturalWalls = [...sideWalls];

    const TERRAIN_PREFABS = new Set(["grass_island", "sand_island", "ice_island", "coral_island"]);

    // 1. Continuous Stepped Natural Biome Trap Floors & Canyon Walls following the winding S-curves!
    const realms = [
      { cx: BASE_GX, biome: gB, zStart: 12, zEnd: Math.floor(sepEndZ) - 16, xMin: BASE_GX - 68, xMax: BASE_GX + 68 },
      { cx: BASE_BX, biome: bB, zStart: 12, zEnd: Math.floor(sepEndZ) - 16, xMin: BASE_BX - 68, xMax: BASE_BX + 68 },
      { cx: 0,       biome: eB, zStart: Math.ceil(sepEndZ) + 4, zEnd: Math.floor(z) - 24, xMin: -52, xMax: 52 },
    ];
    for (const rl of realms) {
      for (let cz = rl.zStart; cz >= rl.zEnd; cz -= 22) {
        let localMinY = 9999, localMaxY = -9999;
        let sliceMinX = 99999, sliceMaxX = -99999;
        let found = false;
        for (const p of platforms) {
          if (p.x < rl.xMin || p.x > rl.xMax || Math.abs(p.z - cz) > 28) continue;
          found = true;
          const pyLow = p.y + Math.min(0, p.liftY || 0);
          if (pyLow < localMinY) localMinY = pyLow;
          if (p.y > localMaxY) localMaxY = p.y;
          if (Math.abs(p.z - cz) <= 22) {
            sliceMinX = Math.min(sliceMinX, p.x - p.sx * 0.5);
            sliceMaxX = Math.max(sliceMaxX, p.x + p.sx * 0.5);
          }
        }
        if (!found) continue;
        if (sliceMinX > sliceMaxX) { sliceMinX = rl.cx - 8.0; sliceMaxX = rl.cx + 8.0; }
        const sliceMidX = +((sliceMinX + sliceMaxX) * 0.5).toFixed(2);
        const trapSx = Math.max(64, Math.ceil((sliceMaxX - sliceMinX) + 28));
        const trapY = +(localMinY - 4.2).toFixed(2);
        hazardZones.push({ x: sliceMidX, y: trapY, z: cz, sx: trapSx, sz: 26, biome: rl.biome });

        // Sculpted low/medium Genshin terraced meadow & coastal foothills (opens sweeping Teyvat sky vistas!)
        const waveL = 0.5 + 0.5 * Math.sin(cz * 0.055 + rl.cx * 0.07);
        const waveR = 0.5 + 0.5 * Math.cos(cz * 0.048 - rl.cx * 0.05);
        const baseY = +(trapY - 2.2).toFixed(2);
        const ridgeTopL = localMinY - 0.5 + waveL * 3.1; // Crests between -0.5m and +2.6m (well below camera horizon!)
        const ridgeTopR = localMinY - 0.5 + waveR * 3.1;
        const wallHL = Math.max(4.4, ridgeTopL - baseY);
        const wallHR = Math.max(4.4, ridgeTopR - baseY);
        naturalWalls.push({
          x: +(sliceMinX - (11.8 + waveL * 4.2)).toFixed(2),
          y: baseY, z: cz, sx: 10.6, sy: +wallHL.toFixed(2), sz: 24,
          biome: rl.biome, isCanyon: true,
        });
        naturalWalls.push({
          x: +(sliceMaxX + (11.8 + waveR * 4.2)).toFixed(2),
          y: baseY, z: cz, sx: 10.6, sy: +wallHR.toFixed(2), sz: 24,
          biome: rl.biome, isCanyon: true,
        });
        // Distant Liyue/Mondstadt panoramic vista silhouettes every 2nd slice (pure scenic depth, fades into horizon haze!)
        if ((Math.abs(Math.round(cz)) % 44) < 22) {
          const vistaH = +(9.5 + waveL * 5.0).toFixed(2);
          naturalWalls.push({
            x: +(sliceMinX - (30.0 + waveR * 7.0)).toFixed(2),
            y: +(baseY - 1.5).toFixed(2), z: cz - 6, sx: 16.0, sy: vistaH, sz: 34,
            biome: rl.biome, isVista: true,
          });
          naturalWalls.push({
            x: +(sliceMaxX + (30.0 + waveL * 7.0)).toFixed(2),
            y: +(baseY - 1.5).toFixed(2), z: cz + 6, sx: 16.0, sy: +(8.8 + waveR * 5.2).toFixed(2), sz: 34,
            biome: rl.biome, isVista: true,
          });
        }
      }
    }

    function getTrapYAt(px, pz) {
      let best = null, bestD = 9999;
      for (const hz of hazardZones) {
        if (Math.abs(px - hz.x) > hz.sx * 0.5 + 8) continue;
        const d = Math.abs(pz - hz.z);
        if (d < bestD) { bestD = d; best = hz; }
      }
      return best ? best.y : -10.0;
    }

    // 2. Ground every Terrain Plateau with a Biome Cliff Pillar (or 4 Architectural Columns on 2nd-story rooftops!)
    const solidPlats = platforms.filter((p) => TERRAIN_PREFABS.has(p.prefab));
    const rooftopSet = new Set();
    for (const p of solidPlats) {
      const under = solidPlats.find((o) =>
        o !== p && o.y < p.y - 1.5 &&
        Math.abs(o.x - p.x) < (o.sx + p.sx) * 0.45 &&
        Math.abs(o.z - p.z) < (o.sz + p.sz) * 0.45
      );
      if (under) {
        rooftopSet.add(p);
        const topY = p.y - p.sy;
        const colH = Math.max(1.0, topY - under.y);
        const dx = p.sx * 0.5 - 0.65, dz = p.sz * 0.5 - 0.65;
        for (const sxSign of [-1, 1]) {
          for (const szSign of [-1, 1]) {
            rooftopPillars.push({
              x: +(p.x + sxSign * dx).toFixed(2),
              y: +topY.toFixed(2),
              z: +(p.z + szSign * dz).toFixed(2),
              sy: +colH.toFixed(2),
              biome: p.biome,
            });
          }
        }
      } else {
        const trapY = getTrapYAt(p.x, p.z);
        const topY = p.y - p.sy;
        const cliffH = Math.max(4.5, topY - (trapY - 2.4));
        cliffPillars.push({
          x: p.x,
          y: +topY.toFixed(2),
          z: p.z,
          sx: +(p.sx * 0.90).toFixed(2),
          sy: +cliffH.toFixed(2),
          sz: +(p.sz * 0.90).toFixed(2),
          biome: p.biome,
        });
      }
    }

    // 3. Collect Interactive Objects (avoid placing decorative micro-details over puzzle mechanics)
    // Wave 4 IB-03: Zero auto-generated platform rim curbs — open Genshin meadow edges!
    const beamReceivers = beamRelays.map((br) => ({ x: br.rx, y: br.y, z: br.rz }));
    const orbSockets = magnetOrbs.map((ob) => ({ x: ob.sx, y: ob.sy, z: ob.sz }));
    const extraPoints = [];
    for (const ep of extraPuzzles) {
      const py = ep.baseY !== undefined ? ep.baseY : ep.y;
      extraPoints.push({ x: ep.x, y: py, z: ep.z });
      if (ep.bx !== undefined) extraPoints.push({ x: ep.bx, y: py, z: ep.bz });
      if (ep.ax !== undefined) extraPoints.push({ x: ep.ax, y: py, z: ep.az });
      if (ep.gx !== undefined) extraPoints.push({ x: ep.gx, y: py, z: ep.gz });
      if (ep.swX !== undefined) extraPoints.push({ x: ep.swX, y: py, z: ep.swZ });
      if (ep.m1) extraPoints.push({ x: ep.m1.x, y: py, z: ep.m1.z });
      if (ep.m2) extraPoints.push({ x: ep.m2.x, y: py, z: ep.m2.z });
      if (ep.rx !== undefined) extraPoints.push({ x: ep.rx, y: py, z: ep.rz });
      if (ep.gems) for (const g of ep.gems) extraPoints.push({ x: g.x, y: py, z: g.z });
      if (ep.gates) for (const g of ep.gates) extraPoints.push({ x: g.x, y: py, z: g.z });
      if (ep.tiles) for (const t of ep.tiles) extraPoints.push({ x: t.x, y: py, z: t.z });
      if (ep.spots) for (const s of ep.spots) extraPoints.push({ x: s[0], y: py, z: s[1] });
    }
    const interactObjs = [
      ...levers, ...plates, ...timedSwitches, ...crates, ...barriers, ...bounces, ...fans, ...props, ...critters,
      ...runePillars, ...syncPads, ...beamRelays, ...beamReceivers, ...animalTotems,
      ...chimeBells, ...flameBraziers, ...flipTiles, ...magnetOrbs, ...orbSockets, ...targetCrystals, ...chargeShrines,
      ...extraPoints,
    ];

    // 4. Rich Biome Micro-Detail Props across every solid platform
    const details = [];
    const glowDetails = new Set(["det_forest_lantern", "det_desert_brazier", "det_snow_lantern", "det_coral_lamp"]);
    let dSeed = 17 + chIdx * 31 + pSeed * 7;
    function dRand() { dSeed = (dSeed * 16807) % 2147483647; return (dSeed - 1) / 2147483646; }
    for (const p of solidPlats) {
      const bt = BIOME_THEMES[p.biome];
      if (!bt || !bt.details) continue;
      const count = p.sx >= 10 ? 5 : (p.sx >= 7 ? 3 : 2);
      for (let i = 0; i < count; i++) {
        const corner = i % 4;
        const sxSign = (corner === 0 || corner === 2) ? -1 : 1;
        const szSign = (corner < 2) ? 1 : -1;
        const dx = sxSign * (p.sx * 0.5 - 0.85 - dRand() * Math.min(1.6, p.sx * 0.18));
        const dz = szSign * (p.sz * 0.5 - 0.85 - dRand() * Math.min(1.4, p.sz * 0.18));
        const px = +(p.x + dx).toFixed(2);
        const pz = +(p.z + dz).toFixed(2);
        const blocked = interactObjs.some((o) => Math.abs(o.y - p.y) < 1.2 && Math.hypot(o.x - px, o.z - pz) < 1.25)
          || naturalWalls.some((nw) => (nw.isGateFlank || nw.isCornerBluff) && Math.abs(nw.y - p.y) < 1.0 && Math.abs(nw.x - px) < nw.sx * 0.5 + 0.55 && Math.abs(nw.z - pz) < nw.sz * 0.5 + 0.45);
        if (blocked) continue;
        const pickIdx = (i === 0 && p.sx >= 7.5) ? 2 : (i % 2);
        const prefab = bt.details[pickIdx];
        details.push({
          prefab,
          x: px, y: p.y, z: pz,
          yaw: +(dRand() * 6.28).toFixed(2),
          s: +(0.88 + dRand() * 0.34).toFixed(2),
          glow: glowDetails.has(prefab),
        });
      }
    }

    // 5. Crown Outer Canyon Cliff Rims with Sculpted 3D Chibi Biome Landmarks (noCollide scenic skyline!)
    let cIdx = 0;
    for (const nw of naturalWalls) {
      if (!nw.isCanyon) continue;
      if ((cIdx++ % 2) !== 0) continue;
      const bt = BIOME_THEMES[nw.biome];
      if (!bt) continue;
      const topY = +(nw.y + nw.sy * 0.78).toFixed(2);
      const jitterZ = ((cIdx * 7) % 9) - 4;
      props.push({
        prefab: propPref(nw.biome, cIdx),
        meshKey: bt.envModel,
        biome: nw.biome,
        x: nw.x,
        y: topY,
        z: nw.z + jitterZ,
        s: +(1.22 + ((cIdx * 3) % 4) * 0.11).toFixed(2),
        yaw: +(((cIdx * 1.7) % 6.28)).toFixed(2),
        noCollide: true,
      });
    }

    // 6. Distant Rotating Mondstadt Windmills on Forest & Ocean panoramic vista hill crests
    let vIdx = 0;
    for (const nw of naturalWalls) {
      if (!nw.isVista) continue;
      if (nw.biome !== "forest" && nw.biome !== "ocean") continue;
      if ((vIdx++ % 2) !== 0) continue;
      landmarks.push({
        kind: "windmill",
        x: nw.x,
        y: +(nw.y + nw.sy * 0.72).toFixed(2),
        z: nw.z,
        s: 1.9,
        yaw: nw.x < 0 ? 0.38 : -0.38,
        phase: +(vIdx * 1.13).toFixed(2),
        biome: nw.biome,
      });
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
      hasForest: cfg.girlBiome === "forest" || cfg.boyBiome === "forest" || cfg.endBiome === "forest",
      hasDesert: cfg.girlBiome === "desert" || cfg.boyBiome === "desert" || cfg.endBiome === "desert",
      hasOcean:  cfg.girlBiome === "ocean"  || cfg.boyBiome === "ocean"  || cfg.endBiome === "ocean",
      friction: BIOME_THEMES[cfg.endBiome].friction,
      timeLimit: cfg.timeLimit,
      starQuota: Math.floor(stars.length * 0.60),
      crumbleTime: cfg.crumbleTime,
      sky: BIOME_THEMES[cfg.endBiome].sky,
      skyGirl: BIOME_THEMES[cfg.girlBiome].sky,
      skyBoy:  BIOME_THEMES[cfg.boyBiome].sky,
      skyEnd:  BIOME_THEMES[cfg.endBiome].sky,
      bounceTint: BIOME_THEMES[cfg.endBiome].bounceTint,
      bumperTint: BIOME_THEMES[cfg.endBiome].bumperTint,
      spawnGirl: [BASE_GX, 0.1, 0],
      spawnBoy:  [BASE_BX, 0.1, 0],
      goal: [0, +y.toFixed(2), +z.toFixed(2)],
      milestoneZones,
      sectorMarks,
      chapterPuzzleIds,
      levelMechanics: [...levelMechSet],
      hint: `Hana in ${gName} · Ren in ${bName} — Reunite at the ${eName} Temple!`,
      platforms, levers, plates, timedSwitches, crates, barriers, fans, portals, gates, bounces, bumpers, stars, crystals, props, critters,
      runePillars, syncPads, beamRelays, dashRings, animalTotems, comboLinks,
      chimeBells, flameBraziers, flipTiles, magnetOrbs, targetCrystals, chargeShrines,
      extraPuzzles, bonusLinks,
      hazardZones, cliffPillars, rooftopPillars, naturalWalls, details, landmarks,
    };
  }

  const CHAPTER_CONFIGS = [
    {
      id: "ch1",
      name: "1. Forest ⇄ Desert → Oasis",
      shortName: "1. Forest⇄Desert",
      girlBiome: "forest",
      boyBiome: "desert",
      endBiome: "forest",
      sectorOrder: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      timeLimit: 1440,
      crumbleTime: 0.44,
      speedMul: 1.35,
    },
    {
      id: "ch2",
      name: "2. Arctic ⇄ Ocean → Reef",
      shortName: "2. Arctic⇄Ocean",
      girlBiome: "arctic",
      boyBiome: "ocean",
      endBiome: "ocean",
      sectorOrder: [5, 2, 7, 3, 9, 0, 10, 4, 1, 8, 6, 11],
      timeLimit: 1380,
      crumbleTime: 0.40,
      speedMul: 1.42,
    },
    {
      id: "ch3",
      name: "3. Desert ⇄ Arctic → Frost",
      shortName: "3. Desert⇄Arctic",
      girlBiome: "desert",
      boyBiome: "arctic",
      endBiome: "arctic",
      sectorOrder: [2, 6, 4, 3, 8, 10, 1, 7, 9, 0, 5, 11],
      timeLimit: 1320,
      crumbleTime: 0.36,
      speedMul: 1.50,
    },
    {
      id: "ch4",
      name: "4. Forest ⇄ Ocean → Sky",
      shortName: "4. Forest⇄Ocean",
      girlBiome: "forest",
      boyBiome: "ocean",
      endBiome: "desert",
      sectorOrder: [9, 4, 8, 3, 1, 6, 2, 10, 5, 7, 0, 11],
      timeLimit: 1260,
      crumbleTime: 0.32,
      speedMul: 1.58,
    },
  ];

  let puzzleSeed = 0;
  let LEVELS = [];
  function rebuildLevels(seed = 0) {
    const nM = MECHANIC_SPECS.length;
    puzzleSeed = ((seed % nM) + nM) % nM;
    LEVELS = CHAPTER_CONFIGS.map((c, idx) => buildEpicChapter({ ...c, chIdx: idx, puzzleSeed }));
  }
  rebuildLevels(0);

  // =========================================================================
  // 7. DUAL-CHARACTER CO-OP STATE (HANA & REN — TETHERED ASYMMETRIC CO-OP)
  // =========================================================================
  const MAX_HEARTS = 5;
  const RECORDS_KEY = "chibi_skybound_records_v3";
  const LEGACY_RECORDS_KEY = "chibi_skybound_records_v2";
  const CHAR_NAMES = { girl: "Hana", boy: "Ren" };
  let isCoarsePointer = typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  let isCompactViewport = typeof window !== "undefined" && window.innerWidth <= 640;

  // Cached DOM references (BUG-009: eliminate per-frame DOM queries & orphaned IDs)
  const DOM = {
    gameWrap: document.getElementById("game-wrap"),
    hudTop: document.getElementById("hud-top"),
    coopBanner: document.getElementById("coop-banner"),
    controlsHint: document.getElementById("controls-hint"),
    controlsHintText: document.getElementById("controls-hint-text"),
    titleBiomes: document.getElementById("title-biomes"),
    hudDrawer: document.getElementById("hud-drawer"),
    btnHudDrawer: document.getElementById("btn-hud-drawer"),
    hudHearts: document.getElementById("hud-hearts"),
    hudStars: document.getElementById("hud-stars"),
    hudStarReq: document.getElementById("hud-star-req"),
    hudTime: document.getElementById("hud-time"),
    hudTether: document.getElementById("hud-tether"),
    hudAbility: document.getElementById("hud-ability"),
    hudRescue: document.getElementById("hud-rescue"),
    hudSector: document.getElementById("hud-sector"),
    coopHint: document.getElementById("coop-hint"),
    hudEvent: document.getElementById("hud-event"),
    hudFriends: document.getElementById("hud-friends"),
    hudBlessing: document.getElementById("hud-blessing"),
    hudCombo: document.getElementById("hud-combo"),
    storyPill: document.getElementById("story-pill"),
    storySpeaker: document.getElementById("story-speaker"),
    storyText: document.getElementById("story-text"),
    toastBanner: document.getElementById("toast-banner"),
    toastText: document.getElementById("toast-text"),
    critterWrap: document.getElementById("critter-prompt-wrap"),
    critterBtn: document.getElementById("btn-critter-interact"),
    pipFrame: document.getElementById("pip-frame"),
    pipLabel: document.getElementById("pip-label"),
    splitDivider: document.getElementById("split-divider"),
    damageFlash: document.getElementById("damage-flash"),
    winOverlay: document.getElementById("win-overlay"),
    winTitle: document.getElementById("win-title"),
    winRank: document.getElementById("win-rank"),
    winScore: document.getElementById("win-score"),
    winBest: document.getElementById("win-best"),
    winStars: document.getElementById("win-stars"),
    winTime: document.getElementById("win-time"),
    winTimeLabel: document.getElementById("win-time-label"),
    winHearts: document.getElementById("win-hearts"),
    winHeartsLabel: document.getElementById("win-hearts-label"),
    winSplits: document.getElementById("win-splits"),
    loseOverlay: document.getElementById("lose-overlay"),
    loseTitle: document.getElementById("lose-title"),
    loseReason: document.getElementById("lose-reason"),
    loseStars: document.getElementById("lose-stars"),
    loseTime: document.getElementById("lose-time"),
    loseHearts: document.getElementById("lose-hearts"),
    loseCheckpointBtn: document.getElementById("btn-lose-checkpoint"),
    titleOverlay: document.getElementById("title-overlay"),
    onlineOverlay: document.getElementById("online-overlay"),
    // Wave 4 Authentic Genshin Environmental HUD (21 new IDs — 0 orphans!)
    tMinimapWrap: document.getElementById("t-minimap-wrap"),
    tMinimap: document.getElementById("t-minimap"),
    tQuestTitle: document.getElementById("t-quest-title"),
    tQuestDist: document.getElementById("t-quest-dist"),
    tPartyRoster: document.getElementById("t-party-roster"),
    tPartyGirl: document.getElementById("t-party-girl"),
    tPartyGirlHp: document.getElementById("t-party-girl-hp"),
    tPartyBoy: document.getElementById("t-party-boy"),
    tPartyBoyHp: document.getElementById("t-party-boy-hp"),
    tStaminaRing: document.getElementById("t-stamina-ring"),
    tStaminaArc: document.getElementById("t-stamina-arc"),
    tWorldWaypoint: document.getElementById("t-world-waypoint"),
    tWpDist: document.getElementById("t-wp-dist"),
    tHpWrap: document.getElementById("t-hp-wrap"),
    tHpFill: document.getElementById("t-hp-fill"),
    tSkillCluster: document.getElementById("t-skill-cluster"),
    tSkillBtn: document.getElementById("t-skill-btn"),
    tSkillCd: document.getElementById("t-skill-cd"),
    tBurstBtn: document.getElementById("t-burst-btn"),
    tBurstRing: document.getElementById("t-burst-ring"),
    tBurstCd: document.getElementById("t-burst-cd"),
  };
  const minimapCtx = DOM.tMinimap ? DOM.tMinimap.getContext("2d") : null;
  let minimapAccum = 0.1;
  const _wpOut = [0, 0, 0];
  if (typeof window !== "undefined") {
    window.__chibiStaminaScreen = {
      girl: { sx: 0, sy: 0, visible: false, stamina: 100, maxStamina: 100, exhausted: false },
      boy:  { sx: 0, sy: 0, visible: false, stamina: 100, maxStamina: 100, exhausted: false },
    };
  }
  const prevHud = {};

  function isEmbedGameVisible() {
    if (typeof window !== "undefined" && window.__CHIBI_EMBED_HOST__) {
      return !!(DOM.gameWrap && DOM.gameWrap.offsetWidth > 0 && DOM.gameWrap.offsetHeight > 0);
    }
    return true;
  }

  function syncHudLayout() {
    isCoarsePointer = typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    isCompactViewport = typeof window !== "undefined" && window.innerWidth <= 640;
    if (!DOM.hudTop || !DOM.coopBanner) return;
    if (DOM.gameWrap && DOM.gameWrap.classList.contains("drawer-open")) return;
    const rect = DOM.hudTop.getBoundingClientRect();
    if (rect.height > 0) {
      const wrapTop = DOM.gameWrap ? DOM.gameWrap.getBoundingClientRect().top : 0;
      const minTop = isCompactViewport ? 54 : 114;
      const gapPx = isCompactViewport ? 8 : 14;
      const topPx = Math.max(minTop, Math.ceil((rect.bottom - wrapTop) + gapPx));
      const topStr = `${topPx}px`;
      if (DOM.coopBanner.style.top !== topStr) {
        DOM.coopBanner.style.top = topStr;
      }
    }
  }

  let activeChar = "girl"; // "girl" (Hana) | "boy" (Ren)
  let coop2P = false;      // false = Solo-Swap (WASD + Tab), true = 2P Local (WASD=Hana, Arrows+Enter=Ren)
  let shadingMode = "lit";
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
  let staminaToastCd = 0;
  let flashTimeout = null;

  // Live Energy Tether, Synergy & Biome Signature Event state
  let tetherDist = 12.0;
  let tetherCharged = false;
  let tetherTaut = false;
  let stringConnectBlend = 0.0;
  let rescueCooldown = 0;
  const VALID_MODES = new Set(["arcade", "abyssal", "cozy"]);
  let gameMode = "arcade"; // "arcade" (Expedition · 5 ♥ DEFAULT) | "abyssal" (Abyssal · 3 ♥) | "cozy" (Cozy · Relaxed)
  function getModeMaxHearts() { return gameMode === "abyssal" ? 3 : MAX_HEARTS; }
  function getModeTimeLimit(lv) { const base = (lv && lv.timeLimit) || 1440; return gameMode === "abyssal" ? Math.round(base * 0.80) : base; }
  function getModeStarQuota(lv) { const n = (lv && lv.stars) ? lv.stars.length : totalStars; return Math.floor(n * (gameMode === "abyssal" ? 0.68 : 0.60)); }
  function getModeMoverMul() { return gameMode === "abyssal" ? 1.48 : (gameMode === "cozy" ? 1.10 : 1.30); }
  function getModePatrolMul() { return gameMode === "abyssal" ? 1.20 : (gameMode === "cozy" ? 0.85 : 1.00); }
  function getModeCrumbleMul() { return gameMode === "abyssal" ? 0.85 : (gameMode === "cozy" ? 1.20 : 1.00); }
  function getModeStaminaMul() { return gameMode === "abyssal" ? 0.85 : (gameMode === "cozy" ? 1.20 : 1.00); }
  function getModeHazardMul() { return gameMode === "abyssal" ? 1.15 : (gameMode === "cozy" ? 0.68 : 1.00); }
  let cozyElapsed = 0;
  let runElapsed = 0;
  let lastTrackedSector = 1;
  let sectorSplits = {};
  let highFiveBonusAwarded = false;
  let pipTimer = 0;
  let pipLabel = "";
  let emoteCd = 0;
  let pingCd = 0;
  let windState = { phase: "calm", timer: 3.8, dir: 1 };
  let forestGustState = { phase: "calm", timer: 4.6, dir: 1 };
  let updraftState = { phase: "calm", timer: 4.5, dir: 1, active: false };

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
  let critters = [];
  let runePillars = [];
  let syncPads = [];
  let beamRelays = [];
  let dashRings = [];
  let animalTotems = [];
  let comboLinks = [];
  let seqProgress = {};
  let chimeBells = [];
  let flameBraziers = [];
  let flipTiles = [];
  let magnetOrbs = [];
  let targetCrystals = [];
  let chargeShrines = [];
  let chimeProgress = {};
  let extraPuzzles = [];
  let bonusLinks = [];
  let remoteLinkState = {};
  let localLinkState = {};
  let netRunEpoch = 1;
  let netEventSeq = 0;
  let netSeenEvents = new Set();
  let hitstopTimer = 0;
  let fovKick = 0;
  let stringPulseT = 0;
  let stringPulseCol = [1.0, 0.85, 0.30];
  let hazardZones = [];
  let cliffPillars = [];
  let rooftopPillars = [];
  let naturalWalls = [];
  let details = [];
  let landmarks = [];
  let animalsBefriended = 0;
  const MAX_PARTICLES = 384;
  let particles = [];
  let linkState = {};
  let barrierHintCd = 0;
  let visitedHubs = new Set();
  let reunionAnnounced = false;
  let goalPos = [0, 28.5, -1086];
  let currentBiome = LEVELS[0];
  let curSky = {
    bot: [...LEVELS[0].skyGirl.bot],
    mid: [...LEVELS[0].skyGirl.mid],
    top: [...LEVELS[0].skyGirl.top],
    sun: [...LEVELS[0].skyGirl.sun],
    fog: [...LEVELS[0].skyGirl.fog],
  };

  // =========================================================================
  // 7A. HARMONY SYNERGY COMBO, 3D CO-OP PINGS & HANA/REN STORY BEATS
  // =========================================================================
  const SYNERGY_WEIGHTS = {
    anchor_slingshot: 26,
    clutch_rescue: 34,
    sync_high_five: 30,
    tether_crystal_slice: 24,
    tether_bumper_stun: 22,
    tether_snap: 20,
    animal_blessing: 22,
    bonus_shrine: 32,
  };
  const synergy = {
    combo: 0,
    peakCombo: 0,
    resonance: 0,
    decayTimer: 0,
    surgeActive: false,
    surgeTimer: 0,
    surgesTriggered: 0,
  };
  function resetSynergy() {
    synergy.combo = 0;
    synergy.peakCombo = 0;
    synergy.resonance = 0;
    synergy.decayTimer = 0;
    synergy.surgeActive = false;
    synergy.surgeTimer = 0;
    synergy.surgesTriggered = 0;
  }
  function getSynergyMultiplier() {
    if (synergy.surgeActive) return 3.0;
    return Math.min(2.5, 1.0 + Math.floor(synergy.combo / 2) * 0.25);
  }
  function recordSynergy(actionId) {
    if (!gameStarted || courseWon || courseLost) return;
    const gain = SYNERGY_WEIGHTS[actionId] || 18;
    synergy.combo += 1;
    if (synergy.combo > synergy.peakCombo) synergy.peakCombo = synergy.combo;
    synergy.decayTimer = 8.0;
    if (synergy.surgeActive) {
      synergy.surgeTimer = Math.min(9.0, synergy.surgeTimer + 1.0);
    } else {
      synergy.resonance = Math.min(100, synergy.resonance + gain);
      if (synergy.resonance >= 100) {
        synergy.surgeActive = true;
        synergy.surgeTimer = 7.5;
        synergy.surgesTriggered += 1;
        SFX.surge();
        triggerStringPulse(LINK_COLORS.gold);
        spawnParticles(chars.girl.x, chars.girl.y + 1.1, chars.girl.z, 22, LINK_COLORS.gold, 4.4, 3.6);
        spawnParticles(chars.boy.x, chars.boy.y + 1.1, chars.boy.z, 22, LINK_COLORS.gold, 4.4, 3.6);
        showToast("🔥 HARMONIC SURGE 3.0x! Speed, Jump & Tether Charge Boosted!");
        triggerBanter("harmonic_surge");
      }
    }
  }
  function onSynergyDamage() {
    synergy.combo = Math.floor(synergy.combo * 0.5);
    if (gameMode === "cozy" || gameMode === "abyssal") {
      synergy.resonance = Math.max(0, synergy.resonance * 0.5);
      if (synergy.surgeActive) {
        synergy.surgeTimer *= 0.5;
        if (synergy.surgeTimer <= 0.05) {
          synergy.surgeActive = false;
          synergy.surgeTimer = 0;
        }
      }
    } else {
      synergy.resonance = Math.max(0, synergy.resonance * 0.70);
    }
  }
  function updateSynergy(dt) {
    if (!gameStarted || courseWon || courseLost) return;
    if (synergy.surgeActive) {
      synergy.surgeTimer -= dt;
      if (synergy.surgeTimer <= 0) {
        synergy.surgeActive = false;
        synergy.surgeTimer = 0;
        synergy.resonance = 25;
        synergy.decayTimer = 5.0;
      }
    } else if (synergy.decayTimer > 0) {
      synergy.decayTimer = Math.max(0, synergy.decayTimer - dt);
    } else if (synergy.resonance > 0) {
      synergy.resonance = Math.max(0, synergy.resonance - dt * 14.0);
      if (synergy.resonance <= 0.01) {
        synergy.resonance = 0;
        synergy.combo = 0;
      }
    }
  }

  // 3D Co-op Ping System (KeyP / 1-4 / Middle-Click / Gamepad RB + 3-2-1 Sync Countdown)
  const PING_CALLOUTS = {
    LOOK_HERE:  { id: "LOOK_HERE",  key: "1", icon: "📍", label: "Look Here!",  colorRgb: [0.32, 0.86, 1.00], sfx: "pingLook",   lifetime: 4.8, hasCountdown: false },
    ANCHOR_NOW: { id: "ANCHOR_NOW", key: "2", icon: "⚓", label: "Anchor Now!", colorRgb: [1.00, 0.78, 0.24], sfx: "pingAnchor", lifetime: 5.2, hasCountdown: false },
    SYNC_JUMP:  { id: "SYNC_JUMP",  key: "3", icon: "⏱", label: "Sync 3-2-1!", colorRgb: [0.36, 0.96, 0.64], sfx: "pingSync",   lifetime: 4.0, hasCountdown: true },
    HELP:       { id: "HELP",       key: "4", icon: "🆘", label: "Need Help!",  colorRgb: [1.00, 0.34, 0.56], sfx: "pingHelp",   lifetime: 5.5, hasCountdown: false },
  };
  const MAX_PING_BEACONS = 8;
  const pingBeacons = Array.from({ length: MAX_PING_BEACONS }, () => ({
    active: false, x: 0, y: 0, z: 0, callout: "LOOK_HERE", sender: "girl",
    age: 0, lifetime: 4.5, pulsePhase: 0, nextCdStep: 0,
  }));
  function resetPingBeacons() {
    pingCd = 0;
    for (let i = 0; i < pingBeacons.length; i++) {
      pingBeacons[i].active = false;
      pingBeacons[i].age = 0;
      pingBeacons[i].nextCdStep = 0;
    }
  }
  function triggerPing(ch, calloutId = "SMART", fromRemote = false, explicitPos = null) {
    if (!gameStarted || courseWon || courseLost || !ch) return;
    if (!fromRemote && pingCd > 0) return;
    if (!fromRemote) pingCd = 0.45;
    let resolvedId = calloutId || "SMART";
    if (resolvedId === "SMART") {
      const partner = ch.key === "girl" ? chars.boy : chars.girl;
      if (isFallingDanger(partner, ch) || isFallingDanger(ch, partner)) resolvedId = "HELP";
      else if (ch.key === "girl" && !chars.boy.anchored) resolvedId = "ANCHOR_NOW";
      else resolvedId = "LOOK_HERE";
    }
    const def = PING_CALLOUTS[resolvedId] || PING_CALLOUTS.LOOK_HERE;
    // Reuse inactive slot or oldest active slot (zero GC)
    let slot = pingBeacons[0];
    let oldestAge = -1;
    for (let i = 0; i < pingBeacons.length; i++) {
      if (!pingBeacons[i].active) { slot = pingBeacons[i]; break; }
      if (pingBeacons[i].age > oldestAge) { oldestAge = pingBeacons[i].age; slot = pingBeacons[i]; }
    }
    const bx = explicitPos ? explicitPos[0] : (ch.x + Math.sin(ch.yaw) * 1.4);
    const by = explicitPos ? explicitPos[1] : ch.y;
    const bz = explicitPos ? explicitPos[2] : (ch.z + Math.cos(ch.yaw) * 1.4);
    slot.active = true;
    slot.x = bx; slot.y = by; slot.z = bz;
    slot.callout = def.id;
    slot.sender = ch.key;
    slot.age = 0;
    slot.lifetime = def.lifetime;
    slot.pulsePhase = 0;
    slot.nextCdStep = def.hasCountdown ? 3 : 0;

    if (SFX[def.sfx]) SFX[def.sfx](3);
    triggerStringPulse(def.colorRgb);
    spawnParticles(bx, by + 1.2, bz, 16, def.colorRgb, 3.2, 3.0);
    const senderBadge = ch.key === "girl" ? "🎀 Hana" : "⚓ Ren";
    if (def.hasCountdown) {
      showToast(`${def.icon} ${senderBadge}: SYNC COUNTDOWN — 3...`);
    } else {
      showToast(`${def.icon} ${senderBadge}: ${def.label}`);
    }
    if (fromRemote || !isSameWorld()) {
      triggerPipPeek(`${def.icon} ${senderBadge}: ${def.label}`, 2.8);
    }
    if (!fromRemote && netRole) {
      sendNetEvent({ t: "ping", type: "ping", epoch: netRunEpoch, eid: `${netRole}-ping-${++netEventSeq}`, sender: ch.key, charKey: ch.key, callout: def.id, pos: [+bx.toFixed(2), +by.toFixed(2), +bz.toFixed(2)] });
    }
  }
  function updatePingBeacons(dt) {
    if (pingCd > 0) pingCd = Math.max(0, pingCd - dt);
    for (let i = 0; i < pingBeacons.length; i++) {
      const b = pingBeacons[i];
      if (!b.active) continue;
      b.age += dt;
      b.pulsePhase = (b.age * 1.35) % 1.0;
      if (b.nextCdStep > 0) {
        if (b.nextCdStep === 3 && b.age >= 0.85) {
          b.nextCdStep = 2;
          SFX.pingSync(2);
          showToast("⏱ SYNC COUNTDOWN — 2...");
        } else if (b.nextCdStep === 2 && b.age >= 1.70) {
          b.nextCdStep = 1;
          SFX.pingSync(1);
          showToast("⏱ SYNC COUNTDOWN — 1...");
        } else if (b.nextCdStep === 1 && b.age >= 2.55) {
          b.nextCdStep = 0;
          SFX.pingSync(0);
          triggerStringPulse(LINK_COLORS.gold);
          showToast("✨ GO!! JUMP / ACT TOGETHER!");
        }
      }
      if (b.age >= b.lifetime) {
        b.active = false;
      }
    }
  }

  // Narrative Story Beats & Reactive Co-op Banter (Hana & Ren + Sky-Loom)
  const STORY_CHAPTERS = {
    ch1: {
      prologue: { speaker: "narrator", text: "A shattered Sky-Loom splits Blossom Gorge from Sunstone Dunes — only Hana & Ren's Red String still bridges both worlds." },
      sectors: {
        1:  { speaker: "girl", text: "Ren! Our lantern thread still glows across the canyon — flip the Sunstone switches and I'll clear the blossoms!" },
        4:  { speaker: "boy",  text: "Solar gusts are picking up on my ridge. I'll plant my Anchor — ride the Super Slingshot whenever you're ready!" },
        6:  { speaker: "girl", text: "Halfway to the Grand Bridge! Wait till you see the forest foxes cheering us on over here." },
        9:  { speaker: "boy",  text: "Ancient rune vaults ahead — ping me with 1–4 if you want a synchronized 3-2-1 leap!" },
        12: { speaker: "girl", text: "We're in the same sky again! Pull our Red String tight and slice the Summit crystals together!" },
      },
      epilogue: { speaker: "narrator", text: "Petal and sandstone chime as one — the First Sky-Loom Ribbon ignites across the horizon!" },
    },
    ch2: {
      prologue: { speaker: "narrator", text: "Crystal Frost faces Floating Coral Atolls — Hana crosses mirror-slick glaciers while Ren rides tidal updrafts toward the Reef." },
      sectors: {
        1:  { speaker: "girl", text: "Whoa — mirror-slick ice over here! Ren, anchor up whenever I need a Tether-Snap brake!" },
        4:  { speaker: "boy",  text: "Tidal updrafts are surging on my reef — Pearl Otters just popped up beside the relay!" },
        6:  { speaker: "girl", text: "Scarf Penguins! Petting one gave my boots glacier grip — these little guys are lifesavers!" },
        9:  { speaker: "boy",  text: "I can spot your Aurora spires through the sea mist — ping me 1–4 if we need a 3-2-1 jump!" },
        12: { speaker: "girl", text: "Coral Reef Temple reunited! High-five before we ring the Ocean Summit!" },
      },
      epilogue: { speaker: "narrator", text: "Aurora frost melts into glowing surf — the Second Sky-Loom Ribbon unfurls across the tide!" },
    },
    ch3: {
      prologue: { speaker: "narrator", text: "Sunstone heat meets Crystal Frost — Hana races Desert Solar Gales while Ren anchors frozen glacier vaults." },
      sectors: {
        1:  { speaker: "girl", text: "Desert winds are howling already! Ren, plant your Anchor whenever a solar gust rolls in!" },
        4:  { speaker: "boy",  text: "Brrr! Frozen glass everywhere on my ridge — my Heavy Anchor keeps both of us steady!" },
        6:  { speaker: "girl", text: "Desert Fennecs! Petting one gave me a Wind Shield and dug up a hidden star!" },
        9:  { speaker: "boy",  text: "Nearly at the Frost Sanctuary — watch those Ice Golems, our charged string stuns them flat!" },
        12: { speaker: "girl", text: "Desert meets Frost at Sector 12 — let's pull the Red String bright and slice these crystals!" },
      },
      epilogue: { speaker: "narrator", text: "Frost refracts desert sunlight into twin rainbows — the Third Sky-Loom Ribbon ignites!" },
    },
    ch4: {
      prologue: { speaker: "narrator", text: "The Final Ascent: Emerald Canopy and Coral Skies converge toward the Sunstone Sky-Loom Spire." },
      sectors: {
        1:  { speaker: "boy",  text: "Last chapter, Hana — every puzzle trick we learned leads straight to the Celestial Loom." },
        4:  { speaker: "girl", text: "Blossom Shrines on my side, Ocean Updrafts on yours — let's chain a Harmonic Surge!" },
        6:  { speaker: "boy",  text: "Halfway up the final ascent! Nothing can snap a Red String woven this tight." },
        9:  { speaker: "girl", text: "I can hear the Summit Chimes echoing from Sector 12 — see you at the Reunion Gate!" },
        12: { speaker: "boy",  text: "Side by side under the Sky-Loom Oasis — let's light up the Grand Finale together!" },
      },
      epilogue: { speaker: "narrator", text: "All four Sky-Loom Ribbons blaze across the heavens — Hana & Ren are skybound forever!" },
    },
  };
  const BANTER_POOLS = {
    super_slingshot: [
      { speaker: "girl", text: "Whoaaa! Anchor Slingshot felt like a comet!" },
      { speaker: "boy",  text: "Planted solid — launch anytime, Hana!" },
    ],
    rescue: [
      { speaker: "girl", text: "Whew! Thanks for catching me on the Red String!" },
      { speaker: "boy",  text: "Gotcha! Neither of us falls alone up here." },
    ],
    high_five: [
      { speaker: "girl", text: "Best high-five in the clouds!" },
      { speaker: "boy",  text: "Boom! That's pure Sky-Loom teamwork!" },
    ],
    animal_blessing: [
      { speaker: "girl", text: "Aww, they want to tag along with us!" },
      { speaker: "boy",  text: "Best hiking buddies in all four biomes!" },
    ],
    harmonic_surge: [
      { speaker: "girl", text: "Harmonic Surge! Feel the Red String glowing golden!" },
      { speaker: "boy",  text: "3.0x Harmony — we're unstoppable right now!" },
    ],
    storm_survived: [
      { speaker: "boy",  text: "Desert gale passed! Anchor held without budging an inch." },
      { speaker: "girl", text: "Clear skies again — let's keep moving!" },
    ],
    cozy_respawn: [
      { speaker: "girl", text: "Oops — back to the Sector Checkpoint! Good thing Cozy Mode has our backs." },
      { speaker: "boy",  text: "Dusting off and regrouping at the waypoint — take two!" },
    ],
  };
  const story = {
    chapterId: "ch1",
    seenBeats: new Set(),
    banterIdx: {},
    banterCd: 0,
    activeTimer: 0,
    speaker: "narrator",
    text: "",
  };
  function resetStoryForChapter(chId) {
    story.chapterId = STORY_CHAPTERS[chId] ? chId : "ch1";
    story.seenBeats = new Set();
    story.banterCd = 2.0;
    story.activeTimer = 0;
    story.text = "";
    if (DOM.storyPill) DOM.storyPill.classList.add("hidden");
  }
  function showStoryBeat(speaker, text, dur = 4.4, playSfx = true) {
    if (!text) return;
    story.speaker = speaker || "narrator";
    story.text = text;
    story.activeTimer = dur;
    if (playSfx && gameStarted) SFX.storyBeat();
    if (DOM.storyPill && DOM.storySpeaker && DOM.storyText) {
      const badge = speaker === "girl" ? "✦ Hana" : (speaker === "boy" ? "✦ Ren" : "✦ Sky-Loom");
      const badgeBg = speaker === "girl"
        ? "story-speaker story-speaker-girl"
        : (speaker === "boy"
          ? "story-speaker story-speaker-boy"
          : "story-speaker story-speaker-narrator");
      DOM.storySpeaker.className = badgeBg;
      DOM.storySpeaker.textContent = badge;
      DOM.storyText.textContent = text;
      DOM.storyPill.classList.remove("hidden");
    }
  }
  function triggerStoryPrologue() {
    const ch = STORY_CHAPTERS[story.chapterId];
    if (!ch || !ch.prologue || story.seenBeats.has("prologue")) return;
    story.seenBeats.add("prologue");
    showStoryBeat(ch.prologue.speaker, ch.prologue.text, 5.2, false);
  }
  function triggerStorySector(secNum) {
    const ch = STORY_CHAPTERS[story.chapterId];
    const beat = ch && ch.sectors && ch.sectors[secNum];
    const key = `sec_${secNum}`;
    if (!beat || story.seenBeats.has(key)) return;
    story.seenBeats.add(key);
    showStoryBeat(beat.speaker, beat.text, 4.6, true);
  }
  function triggerStoryEpilogue() {
    const ch = STORY_CHAPTERS[story.chapterId];
    if (!ch || !ch.epilogue || story.seenBeats.has("epilogue")) return;
    story.seenBeats.add("epilogue");
    showStoryBeat(ch.epilogue.speaker, ch.epilogue.text, 6.0, false);
  }
  function triggerBanter(eventType) {
    if (!gameStarted || courseWon || courseLost) return;
    if (story.banterCd > 0 || story.activeTimer > 0.4) return;
    const pool = BANTER_POOLS[eventType];
    if (!pool || pool.length === 0) return;
    const idx = (story.banterIdx[eventType] || 0) % pool.length;
    story.banterIdx[eventType] = idx + 1;
    story.banterCd = 16.0;
    const line = pool[idx];
    showStoryBeat(line.speaker, line.text, 3.8, false);
  }
  function updateStoryBeats(dt) {
    if (story.banterCd > 0) story.banterCd = Math.max(0, story.banterCd - dt);
    if (story.activeTimer > 0) {
      story.activeTimer -= dt;
      if (story.activeTimer <= 0) {
        story.activeTimer = 0;
        if (DOM.storyPill) DOM.storyPill.classList.add("hidden");
      }
    }
  }

  function isSameWorld() {
    return Math.abs(chars.girl.x - chars.boy.x) < 60.0;
  }

  function getCharBiome(ch) {
    if (ch.onPlatform && ch.onPlatform.biome) return ch.onPlatform.biome;
    if (Math.abs(ch.x) < 55.0) return currentBiome.endBiome;
    return ch.key === "girl" ? currentBiome.girlBiome : currentBiome.boyBiome;
  }

  function getCharSky(ch) {
    const b = getCharBiome(ch);
    return (BIOME_THEMES[b] && BIOME_THEMES[b].sky) || currentBiome.skyEnd || currentBiome.sky;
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
    return { ...cur, total: marks.length || 12, pct, reunited: isSameWorld() };
  }

  // Isolated Expedition vs Abyssal vs Cozy Records & Sector Split Personal Bests
  function loadRecords() {
    const empty = { arcade: {}, abyssal: {}, cozy: {}, splits: {} };
    try {
      const raw = localStorage.getItem(RECORDS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          arcade: parsed.arcade || {},
          abyssal: parsed.abyssal || {},
          cozy: parsed.cozy || {},
          splits: parsed.splits || {},
        };
      }
      // One-time migration from legacy v2 into arcade bucket
      const leg = localStorage.getItem(LEGACY_RECORDS_KEY);
      if (leg) {
        const old = JSON.parse(leg);
        return { arcade: old || {}, abyssal: {}, cozy: {}, splits: {} };
      }
    } catch (e) {}
    return empty;
  }
  function writeRecords(rec) {
    try { localStorage.setItem(RECORDS_KEY, JSON.stringify(rec)); } catch (e) {}
  }
  function saveRecord(idx, score, rank, mode = gameMode, elapsed = 0) {
    const rec = loadRecords();
    const bucket = mode === "cozy" ? "cozy" : (mode === "abyssal" ? "abyssal" : "arcade");
    const prev = rec[bucket][idx];
    const isNewBest = !prev || score > prev.score;
    if (isNewBest) {
      rec[bucket][idx] = { score, rank, bestTime: +elapsed.toFixed(1) };
      writeRecords(rec);
    }
    refreshTitleBadges();
    return {
      isNewBest,
      bestScore: isNewBest ? score : prev.score,
      bestRank: isNewBest ? rank : prev.rank,
    };
  }
  function recordSectorSplit(secNum, elapsedSec) {
    const chId = CHAPTER_CONFIGS[currentLevelIdx]?.id || `ch${currentLevelIdx + 1}`;
    const rec = loadRecords();
    if (!rec.splits[chId]) rec.splits[chId] = {};
    const prevBest = rec.splits[chId][secNum];
    const delta = typeof prevBest === "number" ? (elapsedSec - prevBest) : null;
    const isPb = prevBest === undefined || elapsedSec < prevBest;
    if (isPb) {
      rec.splits[chId][secNum] = +elapsedSec.toFixed(1);
      writeRecords(rec);
    }
    sectorSplits[secNum] = { time: +elapsedSec.toFixed(1), delta: delta !== null ? +delta.toFixed(1) : null, isPb };
    if (delta !== null && Math.abs(delta) >= 0.5) {
      const sign = delta < 0 ? "-" : "+";
      showToast(`⏱ Sector ${secNum} Split: ${formatTime(elapsedSec)} (${sign}${Math.abs(delta).toFixed(1)}s vs PB)`);
    }
  }
  function refreshTitleBadges() {
    const rec = loadRecords();
    const bucket = gameMode === "cozy" ? rec.cozy : (gameMode === "abyssal" ? rec.abyssal : rec.arcade);
    const modeLabel = gameMode === "cozy" ? "Cozy" : (gameMode === "abyssal" ? "Abyssal" : "Expedition");
    const root = DOM.titleBiomes || document;
    root.querySelectorAll("[data-rank-badge]").forEach((el) => {
      const idx = Number(el.dataset.rankBadge);
      const r = bucket[idx];
      const rankCls = r ? (r.rank === "S+" ? " rank-Splus" : ` rank-${r.rank}`) : "";
      el.className = "rank-badge" + rankCls;
      el.textContent = r ? r.rank : "—";
      el.title = r ? `${modeLabel} Best: ${r.score.toLocaleString()}` : `Not cleared in ${modeLabel} Mode yet`;
    });
  }

  function completeCourseVictory(fromRemote = false) {
    if (courseWon || courseLost) return;
    courseWon = true;
    SFX.win();
    spawnParticles(goalPos[0], goalPos[1] + 2.0, goalPos[2], 60, LINK_COLORS.gold, 7.5, 6.2);
    spawnParticles(chars.girl.x, chars.girl.y + 1.4, chars.girl.z, 28, LINK_COLORS.pink, 5.2, 4.4);
    spawnParticles(chars.boy.x, chars.boy.y + 1.4, chars.boy.z, 28, LINK_COLORS.blue, 5.2, 4.4);
    recordSectorSplit(12, runElapsed);

    const harmonyBonus = Math.round(synergy.peakCombo * 120 + synergy.surgesTriggered * 350);
    const isCozy = gameMode === "cozy";
    const isAbyssal = gameMode === "abyssal";
    const maxH = getModeMaxHearts();
    const modeTimeCap = getModeTimeLimit(currentBiome);
    let score = 0;
    let rank = "B";
    if (isCozy) {
      score = starsCollected * 150 + crystalsActivated * 350 + animalsBefriended * 400 + harmonyBonus + 1200;
      if (starsCollected >= Math.ceil(totalStars * 0.85) && synergy.peakCombo >= 4) rank = "S+";
      else if (starsCollected >= Math.ceil(totalStars * 0.65)) rank = "S";
      else if (starsCollected >= Math.ceil(totalStars * 0.45)) rank = "A";
      else rank = "B";
    } else {
      const rawScore = starsCollected * 150 + crystalsActivated * 350 + animalsBefriended * 400 + timeLeft * 12 + hearts * 500 + harmonyBonus;
      score = Math.round(rawScore * (isAbyssal ? 1.35 : 1.0));
      if (hearts === maxH && starsCollected >= Math.ceil(totalStars * 0.80) && synergy.peakCombo >= 4 && timeLeft >= modeTimeCap * 0.25) rank = "S+";
      else if (hearts >= Math.max(2, maxH - 1) && starsCollected >= Math.ceil(totalStars * 0.72)) rank = "S";
      else if (hearts >= Math.max(1, maxH - 2) && starsCollected >= starQuota) rank = "A";
      else if (hearts >= Math.max(1, maxH - 3)) rank = "B";
      else rank = "C";
    }

    const rec = saveRecord(currentLevelIdx, score, rank, gameMode, isCozy ? cozyElapsed : runElapsed);
    if (DOM.winTitle) DOM.winTitle.textContent = `${currentBiome.name} — Summit Clear!`;
    if (DOM.winRank) {
      DOM.winRank.textContent = rank;
      DOM.winRank.className = "text-4xl font-black tracking-tight " + (
        rank === "S+" || rank === "S" ? "text-amber-300" :
        rank === "A" ? "text-emerald-300" :
        rank === "B" ? "text-sky-300" : "text-rose-300"
      );
    }
    if (DOM.winScore) DOM.winScore.textContent = score.toLocaleString();
    if (DOM.winStars) DOM.winStars.textContent = `${starsCollected} / ${totalStars}`;
    if (isCozy) {
      if (DOM.winTimeLabel) DOM.winTimeLabel.textContent = "Cozy Time";
      if (DOM.winTime) DOM.winTime.textContent = formatTime(cozyElapsed);
      if (DOM.winHeartsLabel) DOM.winHeartsLabel.textContent = "Harmony Peak";
      if (DOM.winHearts) DOM.winHearts.textContent = `${synergy.peakCombo}x (${synergy.surgesTriggered}⚡)`;
      if (DOM.winBest) {
        DOM.winBest.textContent = rec.isNewBest
          ? `✨ NEW COZY BEST! ${score.toLocaleString()} (Expedition & Abyssal kept separate)`
          : `Cozy Best: ${rec.bestScore.toLocaleString()} (${rec.bestRank})`;
      }
    } else {
      const mName = isAbyssal ? "ABYSSAL" : "EXPEDITION";
      const mShort = isAbyssal ? "Abyssal" : "Expedition";
      if (DOM.winTimeLabel) DOM.winTimeLabel.textContent = "Time Left";
      if (DOM.winTime) DOM.winTime.textContent = formatTime(Math.max(0, timeLeft));
      if (DOM.winHeartsLabel) DOM.winHeartsLabel.textContent = "Hearts";
      if (DOM.winHearts) DOM.winHearts.textContent = `${hearts} / ${maxH}`;
      if (DOM.winBest) {
        DOM.winBest.textContent = rec.isNewBest
          ? `🏆 NEW ${mName} BEST! ${score.toLocaleString()}${isAbyssal ? " (1.35×)" : ""}`
          : `${mShort} Best: ${rec.bestScore.toLocaleString()} (${rec.bestRank})`;
      }
    }
    if (DOM.winSplits) {
      const splitKeys = Object.keys(sectorSplits).map(Number).sort((a, b) => a - b);
      if (splitKeys.length > 0) {
        const parts = splitKeys.slice(-4).map((s) => {
          const sp = sectorSplits[s];
          const dStr = sp.delta !== null ? ` (${sp.delta < 0 ? "-" : "+"}${Math.abs(sp.delta).toFixed(1)}s)` : (sp.isPb ? " ★PB" : "");
          return `S${s} ${formatTime(sp.time)}${dStr}`;
        });
        DOM.winSplits.textContent = `⏱ Splits: ${parts.join(" · ")}`;
        DOM.winSplits.classList.remove("hidden");
      } else {
        DOM.winSplits.classList.add("hidden");
      }
    }
    triggerStoryEpilogue();
    if (DOM.winOverlay) DOM.winOverlay.classList.remove("hidden");
    if (!fromRemote && netRole) {
      sendNetEvent({ t: "win", epoch: netRunEpoch, score, rank, gm: gameMode, stars: starsCollected, tm: +timeLeft.toFixed(2), ce: +cozyElapsed.toFixed(2) });
    }
    updateHud(0);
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
      overTrap: false,
      stepTimer: 0,
      onPlatform: null,
      spawn: [0, 0.1, 0],
      lastSafePos: [0, 0.1, 0],
      fingerPos: null,
      anim: createAnimController("Idle"),
      emoteTimer: 0,
      invulnTimer: 0,
      hurtFlashTimer: 0,
      anchored: false,
      dashTimer: 0,
      dashCd: 0,
      fanLockTimer: 0,
      portalCd: 0,
      speedBuff: 0,
      windShield: 0,
      iceGrip: 0,
      jumpBuff: 0,
      flameTimer: 0,
      onGoalPad: false,
      dashing: false,
      stamina: 100,
      maxStamina: 100,
      staminaExhausted: false,
      staminaRegenDelay: 0,
      staminaFade: 0,
    };
  }
  const chars = {
    girl: createCharacter("girl"),
    boy:  createCharacter("boy"),
  };

  function consumeStamina(ch, cost) {
    if (!ch || cost <= 0) return true;
    if (ch.staminaExhausted || ch.stamina < cost) {
      if (staminaToastCd <= 0) {
        staminaToastCd = 1.4;
        SFX.staminaEmpty();
        showToast(ch.staminaExhausted
          ? "⚡ Stamina exhausted — recover on solid ground!"
          : "⚡ Low Stamina — pause briefly on solid ground!");
      }
      return false;
    }
    ch.stamina = Math.max(0, ch.stamina - cost);
    ch.staminaFade = 0.75;
    if (ch.stamina <= 0.01) {
      ch.stamina = 0;
      ch.staminaExhausted = true;
      ch.staminaRegenDelay = 0.45;
    }
    return true;
  }

  let camYaw = 0.0;
  let camPitch = 0.34;
  let camDist = 10.5;
  let camTargetX = -5.5, camTargetY = 1.6, camTargetZ = 0;

  let toastTimer = 0;
  function showToast(msg) {
    if (DOM.toastText) DOM.toastText.textContent = msg;
    if (DOM.toastBanner) DOM.toastBanner.style.opacity = "1";
    toastTimer = 2.6;
  }

  function triggerDamageFlash() {
    const fl = DOM.damageFlash;
    if (!fl) return;
    fl.style.opacity = "1";
    if (flashTimeout) clearTimeout(flashTimeout);
    flashTimeout = setTimeout(() => { fl.style.opacity = "0"; }, 220);
  }

  function pushParticle(x, y, z, vx, vy, vz, life, scale, col, grav = 9.8, sway = 0, kind = "spark") {
    const phase = Math.random() * 6.283185;
    const spin = (Math.random() - 0.5) * (kind === "petal" ? 3.2 : 5.6);
    if (particles.length >= MAX_PARTICLES) {
      // Recycle oldest slot at index 0 via O(1) overwrite to enforce hard 384 cap
      const p = particles[0];
      p.x = x; p.y = y; p.z = z;
      p.vx = vx; p.vy = vy; p.vz = vz;
      p.life = life; p.maxLife = life; p.scale = scale; p.col = col;
      p.grav = grav; p.sway = sway; p.phase = phase; p.spin = spin; p.kind = kind;
      return;
    }
    particles.push({
      x, y, z, vx, vy, vz,
      life, maxLife: life, scale, col, grav, sway, phase, spin, kind,
    });
  }

  function spawnParticles(x, y, z, count, color, speed = 3.5, up = 2.5) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * speed;
      const life = 0.45 + Math.random() * 0.45;
      pushParticle(
        x, y, z,
        Math.cos(a) * r, up * (0.4 + Math.random() * 0.9), Math.sin(a) * r,
        life, 0.24 + Math.random() * 0.30, color, 5.4, 0, "spark"
      );
    }
  }

  function respawnChar(ch, playSfx = true) {
    ch.x = ch.spawn[0]; ch.y = ch.spawn[1] + 0.6; ch.z = ch.spawn[2];
    ch.vx = 0; ch.vy = 0; ch.vz = 0;
    ch.grounded = false; ch.jumpsLeft = 2; ch.flipAngle = 0;
    ch.squashY = 1.15; ch.squashXZ = 0.9;
    const respInv = gameMode === "abyssal" ? 1.00 : (gameMode === "cozy" ? 1.50 : 1.35);
    ch.invulnTimer = Math.max(ch.invulnTimer, respInv);
    ch.hurtFlashTimer = 0;
    ch.stamina = ch.maxStamina;
    ch.staminaExhausted = false;
    ch.staminaRegenDelay = 0;
    ch.staminaFade = 0;
    // Gently pause any patrolling guardian near the spawn point so players never respawn directly into a hit!
    for (const bp of bumpers) {
      if (Math.abs(bp.y - ch.spawn[1]) < 1.8 && Math.hypot(bp.x - ch.spawn[0], bp.z - ch.spawn[2]) < 3.4) {
        bp.stunTimer = Math.max(bp.stunTimer || 0, 2.2);
        bp.wavePhase = "idle";
        bp.waveRadius = 0;
      }
    }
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
    if (DOM.loseTitle) DOM.loseTitle.textContent = title;
    if (DOM.loseReason) DOM.loseReason.textContent = reason;
    if (DOM.loseStars) DOM.loseStars.textContent = `${starsCollected} / ${totalStars}`;
    if (DOM.loseTime) DOM.loseTime.textContent = formatTime(Math.max(0, timeLeft));
    if (DOM.loseHearts) DOM.loseHearts.textContent = `${hearts} / ${getModeMaxHearts()}`;
    if (DOM.loseCheckpointBtn) {
      const canCp = timeLeft > 15;
      DOM.loseCheckpointBtn.classList.toggle("hidden", !canCp);
      const sec = getCurrentSectorInfo();
      DOM.loseCheckpointBtn.textContent = `Resume Sector ${sec.sec} (-45s) [Enter]`;
    }
    if (DOM.loseOverlay) DOM.loseOverlay.classList.remove("hidden");
    updateHud(0);
  }

  function sendNetEvent(obj) {
    if (netConn && netConn.open && netRole) {
      try { netConn.send(obj); } catch (e) {}
    }
  }

  function triggerStringPulse(col) {
    stringPulseT = 1.0;
    stringPulseCol = col || [1.0, 0.85, 0.30];
  }

  function triggerPipPeek(label, dur = 2.6) {
    if (isSameWorld() || (coop2P && !netRole)) return;
    pipTimer = Math.max(pipTimer, dur);
    if (label) pipLabel = label;
  }

  function triggerEmote(ch, fromRemote = false) {
    if (!gameStarted || courseWon || courseLost) return;
    if (!fromRemote && emoteCd > 0) return;
    if (!fromRemote) emoteCd = 1.1;
    ch.emoteTimer = 1.05;
    ch.squashY = 1.24; ch.squashXZ = 0.84;
    if (ch.grounded) { ch.vy = 5.4; ch.grounded = false; }
    const partner = ch.key === "girl" ? chars.boy : chars.girl;
    const isHighFive = isSameWorld() && Math.hypot(ch.x - partner.x, ch.z - partner.z) < 2.9 && Math.abs(ch.y - partner.y) < 1.8;
    if (isHighFive) {
      partner.emoteTimer = 1.1;
      partner.squashY = 1.24; partner.squashXZ = 0.84;
      if (partner.grounded) { partner.vy = 5.8; partner.grounded = false; }
      SFX.crownGet();
      spawnParticles((ch.x + partner.x) * 0.5, ch.y + 1.5, (ch.z + partner.z) * 0.5, 30, LINK_COLORS.gold, 4.8, 4.4);
      spawnParticles(ch.x, ch.y + 1.3, ch.z, 16, LINK_COLORS.pink, 3.6, 3.2);
      spawnParticles(partner.x, partner.y + 1.3, partner.z, 16, LINK_COLORS.blue, 3.6, 3.2);
      recordSynergy("sync_high_five");
      triggerBanter("high_five");
      // Cap High-Five bonus stars once per chapter reunion (B-09 anti-farming!)
      if (!highFiveBonusAwarded) {
        highFiveBonusAwarded = true;
        starsCollected += 2;
        if (!fromRemote && netRole) {
          const eid = `${netRole}_${netRunEpoch}_${++netEventSeq}`;
          netSeenEvents.add(eid);
          sendNetEvent({ t: "bonusStar", epoch: netRunEpoch, eid, delta: 2 });
        }
        if (starsCollected >= starQuota && !quotaAnnounced) {
          quotaAnnounced = true;
          SFX.quotaReady();
        }
        showToast("🙌 Synchronized High-Five! (+2 Reunion Bonus ★ & Harmony Boost!)");
      } else {
        showToast("🙌 Synchronized High-Five! (+Harmony Boost!)");
      }
    } else {
      SFX.critterFriend();
      const col = ch.key === "girl" ? LINK_COLORS.pink : LINK_COLORS.blue;
      const badge = ch.key === "girl" ? "🎀 Hana" : "⚓ Ren";
      triggerStringPulse(col);
      spawnParticles(ch.x, ch.y + 1.4, ch.z, 18, col, 3.4, 3.2);
      if (fromRemote) {
        triggerPipPeek(`${badge} waved at you!`, 2.2);
        showToast(`${badge} cheered & waved across the Red String!`);
      } else {
        showToast(`${badge} waved & cheered! (H: Wave · P / 1-4: 3D Ping · V: Peek)`);
      }
    }
    if (!fromRemote && netRole) {
      sendNetEvent({ t: "emote", epoch: netRunEpoch, charKey: ch.key });
    }
    updateHud(0);
  }

  function retryFromCheckpoint(fromRemote = false) {
    const isRemote = fromRemote === true;
    if (!courseLost || timeLeft <= 15) {
      loadLevel(currentLevelIdx, false, isRemote);
      return;
    }
    if (!isRemote) netRunEpoch++;
    courseLost = false;
    hearts = getModeMaxHearts();
    timeLeft = Math.max(30, timeLeft - 45);
    remoteTarget = null;
    respawnChar(chars.girl, false);
    respawnChar(chars.boy, false);
    const cpInv = gameMode === "abyssal" ? 1.00 : 1.35;
    chars.girl.invulnTimer = cpInv;
    chars.boy.invulnTimer = cpInv;
    chars.girl.hurtFlashTimer = 0;
    chars.boy.hurtFlashTimer = 0;
    if (DOM.loseOverlay) DOM.loseOverlay.classList.add("hidden");
    SFX.hubCheck();
    const sec = getCurrentSectorInfo();
    showToast(`✨ Resumed at Sector ${sec.sec}/${sec.total} Checkpoint! Hearts Refilled (-45s)`);
    if (!isRemote && netRole) {
      sendNetEvent({ t: "ctrl", action: "resume", epoch: netRunEpoch, tm: +timeLeft.toFixed(2) });
    }
    updateHud(0);
  }

  function damageTeam(ch, causeMsg, isFall = false, fromRemote = false) {
    if (!gameStarted || courseWon || courseLost) return;
    if (!fromRemote && ch.invulnTimer > 0) return;
    ch.invulnTimer = gameMode === "abyssal" ? 0.85 : (gameMode === "cozy" ? 1.50 : 1.15);
    ch.hurtFlashTimer = 0.85;
    onSynergyDamage();
    camShake = 0.28;
    triggerDamageFlash();
    if (isFall) SFX.fall(); else SFX.hurt();
    spawnParticles(ch.x, ch.y + 1.0, ch.z, 16, [1.0, 0.28, 0.38], 4.2, 3.2);
    if (!fromRemote && netRole) {
      const eid = `${netRole}_${netRunEpoch}_${++netEventSeq}`;
      netSeenEvents.add(eid);
      sendNetEvent({ t: "dmg", epoch: netRunEpoch, eid, charKey: ch.key, cause: causeMsg, isFall: !!isFall });
    }
    if (fromRemote) {
      triggerPipPeek(`😂 ${CHAR_NAMES[ch.key]} tumbled!`, 2.4);
    }
    // Cozy Mode: zero heart loss / Game Over, but falls & hazard hits knock character back to Sector Checkpoint & drain 50% Synergy!
    if (gameMode === "cozy") {
      if (!isFall) respawnChar(ch, false);
      showToast(`✨ Cozy Checkpoint — ${causeMsg} (-50% Synergy)`);
      triggerBanter("cozy_respawn");
      updateHud(0);
      return;
    }
    hearts = Math.max(0, hearts - 1);
    updateHud(0);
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
    const root = DOM.titleBiomes || document;
    root.querySelectorAll("[data-title-level]").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.titleLevel) === idx);
    });
  }

  function showTitleScreen() {
    gameStarted = false;
    courseWon = false;
    courseLost = false;
    if (DOM.gameWrap) DOM.gameWrap.classList.add("on-title");
    if (typeof setDrawerOpen === "function") setDrawerOpen(false);
    if (DOM.winOverlay) DOM.winOverlay.classList.add("hidden");
    if (DOM.loseOverlay) DOM.loseOverlay.classList.add("hidden");
    if (DOM.titleOverlay) DOM.titleOverlay.classList.remove("hidden");
    syncTitleModeButtons();
    syncTitleBiomeCards(currentLevelIdx);
    refreshTitleBadges();
  }

  function startGameRun(idx) {
    gameStarted = true;
    if (DOM.gameWrap) DOM.gameWrap.classList.remove("on-title");
    if (DOM.titleOverlay) DOM.titleOverlay.classList.add("hidden");
    loadLevel(idx !== undefined ? idx : currentLevelIdx, false);
    SFX.unlock();
  }

  function triggerRoleAction(ch) {
    if (!gameStarted || courseWon || courseLost) return;
    if (ch.key === "girl") {
      if (ch.dashCd > 0) return;
      if (!consumeStamina(ch, 28)) return;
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
      ch.dashCd = synergy.surgeActive ? 1.12 : 1.55;
      fovKick = superBoost ? 7.0 : 4.8;
      // Real-Time Kinetic Synergy: Hana's Slingshot Dash sends a Spark Surge down the Red String to boost Ren's speed!
      chars.boy.speedBuff = Math.max(chars.boy.speedBuff, 3.2);
      triggerStringPulse(LINK_COLORS.pink);
      ch.squashY = 0.82; ch.squashXZ = 1.24;
      ch.emoteTimer = 0.35;
      if (superBoost) {
        SFX.superDash();
        spawnParticles(ch.x, ch.y + 0.8, ch.z, 22, LINK_COLORS.gold, 4.6, 3.2);
        spawnParticles(ch.x, ch.y + 0.8, ch.z, 12, LINK_COLORS.pink, 3.8, 2.5);
        recordSynergy("anchor_slingshot");
        triggerBanter("super_slingshot");
        showToast("⚡ SUPER SLINGSHOT! (Ren Anchored)");
      } else {
        SFX.dash();
        spawnParticles(ch.x, ch.y + 0.7, ch.z, 14, LINK_COLORS.pink, 3.5, 2.2);
      }
    } else {
      // Ren: Toggle Heavy Anchor Stance (0 stamina; +15% ground stamina regen bonus!)
      if (!ch.anchored && !ch.grounded) {
        showToast("Land on solid ground to plant Ren's Anchor!");
        return;
      }
      ch.anchored = !ch.anchored;
      if (ch.anchored) {
        ch.vx = 0; ch.vz = 0;
        ch.squashY = 0.82; ch.squashXZ = 1.22;
        SFX.anchorOn();
        spawnParticles(ch.x, ch.y + 0.2, ch.z, 18, LINK_COLORS.blue, 4.0, 2.4);
        // Heavy Anchor Slam Shockwave: shatters nearby Cracked Boulders & stuns nearby Guardians!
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
            showToast("💥 Ren's Anchor Slam shattered the Cracked Boulder!");
          }
        }
        for (const bp of bumpers) {
          if (bp.stunTimer > 0) continue;
          if (Math.hypot(ch.x - bp.x, ch.z - bp.z) < 2.75 && Math.abs(ch.y - bp.y) < 1.8) {
            bp.stunTimer = 3.2;
            bp.wavePhase = "idle";
            bp.waveRadius = 0;
            smashed = true;
            SFX.stun();
            recordSynergy("tether_bumper_stun");
            spawnParticles(bp.x, bp.y + 0.8, bp.z, 18, LINK_COLORS.blue, 4.2, 3.0);
          }
        }
        for (const tc of targetCrystals) {
          if (tc.broken) continue;
          if (Math.hypot(ch.x - tc.x, ch.z - tc.z) < 3.25 && Math.abs((ch.y + 1.0) - tc.y) < 2.6) {
            tc.broken = true;
            smashed = true;
            camShake = Math.max(camShake, 0.22);
            SFX.shatter();
            spawnParticles(tc.x, tc.y, tc.z, 24, LINK_COLORS[tc.color] || LINK_COLORS.blue, 4.6, 3.8);
            const grp = targetCrystals.filter((o) => o.tSetId === tc.tSetId);
            const done = grp.filter((o) => o.broken).length;
            if (done >= grp.length) {
              for (const o of grp) o.solved = true;
              SFX.unlock();
              showToast(tc.msg);
            } else {
              showToast(`🎯 Ren's Anchor Slam shattered Target ${done}/${grp.length}!`);
            }
          }
        }
        for (const ep of extraPuzzles) {
          if (ep.solved || ep.kind !== "gem_stomp" || Math.abs(ch.y - ep.y) > 1.8) continue;
          for (const g of ep.gems) {
            if (g.lit) continue;
            if (Math.hypot(ch.x - g.x, ch.z - g.z) < 2.95) {
              g.lit = true;
              smashed = true;
              camShake = Math.max(camShake, 0.18);
              SFX.stompGem();
              spawnParticles(g.x, ep.y + 0.35, g.z, 18, LINK_COLORS[ep.color] || LINK_COLORS.gold, 3.6, 3.2);
              const done = ep.gems.filter((o) => o.lit).length;
              if (done >= ep.gems.length) {
                ep.solved = true;
                SFX.unlock();
                ch.spawn = [ep.x, ep.y + 0.1, ep.z];
                showToast(ep.msg);
              } else {
                showToast(`💥 Anchor Slam stomped Floor Gem ${done}/${ep.gems.length}!`);
              }
            }
          }
        }
        if (smashed) {
          hitstopTimer = 0.048;
          triggerStringPulse(LINK_COLORS.blue);
        } else {
          showToast("⚓ Ren Anchored! (Shield + Super Slingshot + Boulder Slam)");
        }
      } else {
        SFX.anchorOff();
        spawnParticles(ch.x, ch.y + 0.4, ch.z, 8, LINK_COLORS.blue, 2.4, 1.8);
        showToast("Ren Anchor Released");
      }
    }
    updateHud(0);
  }

  function isFallingDanger(ch, other) {
    // Only trigger Rescue when genuinely falling fast over a lethal trap void (no solid floor beneath!)
    return !ch.grounded && ch.vy < -5.2 && (ch.overTrap || ch.shadowY < -500);
  }

  function applyTetherRescue(target, saver) {
    const sp = target.lastSafePos || target.spawn;
    target.x = sp[0];
    target.y = sp[1] + 1.4;
    target.z = sp[2];
    target.vx = 0; target.vz = 0; target.vy = 5.4;
    target.grounded = false;
    target.jumpsLeft = 1;
    target.flipAngle = Math.PI * 2;
    target.invulnTimer = 1.4;
    target.hurtFlashTimer = 0;
    rescueCooldown = 6.0;
    SFX.rescue();
    triggerStringPulse(LINK_COLORS.gold);
    recordSynergy("clutch_rescue");
    triggerBanter("rescue");
    spawnParticles(target.x, target.y + 0.8, target.z, 24, LINK_COLORS.gold, 4.8, 3.8);
    if (saver) spawnParticles(saver.x, saver.y + 1.0, saver.z, 14, LINK_COLORS.blue, 3.2, 2.5);
    showToast(`🔗 Clutch Tether Rescue! ${CHAR_NAMES[target.key]} Saved!`);
    updateHud(0);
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
      const maxRescueDist = isSameWorld() ? 36.0 : 52.0;
      if (tetherDist > maxRescueDist) {
        showToast("Too far to Tether Rescue!");
        return;
      }
      if (!consumeStamina(saver, 24)) return;
      applyTetherRescue(target, saver);
      if (netRole) {
        sendNetEvent({ t: "rescue", epoch: netRunEpoch, targetKey: target.key, saverKey: saver.key });
      }
      return;
    }

    // 2. Ice-Grip / Tether Snap Boost (when Ren is Anchored, snaps Hana forward & kills ice slide!)
    if (chars.boy.anchored && initiator.key === "girl") {
      if (!consumeStamina(chars.girl, 24)) return;
      const dz = chars.boy.z - chars.girl.z;
      const dirZ = Math.abs(dz) > 0.5 ? Math.sign(dz) : -1;
      chars.girl.vx *= 0.15;
      chars.girl.vz = dirZ * 11.8;
      chars.girl.vy = Math.max(chars.girl.vy, 4.4);
      chars.girl.grounded = false;
      rescueCooldown = 2.8;
      SFX.rescue();
      recordSynergy("tether_snap");
      spawnParticles(chars.girl.x, chars.girl.y + 0.9, chars.girl.z, 18, LINK_COLORS.gold, 3.8, 2.8);
      showToast("🔗 Tether Snap! Drift Cancelled & Boosted!");
      updateHud(0);
      return;
    }

    // 3. Playful Red String Tug! (It Takes Two toyfulness — 0 stamina, tugs partner with a cheerful hop & pulse!)
    rescueCooldown = 1.8;
    SFX.swap();
    const tugCol = initiator.key === "girl" ? LINK_COLORS.pink : LINK_COLORS.blue;
    triggerStringPulse(tugCol);
    if (partner.grounded && !partner.anchored) { partner.vy = 4.6; partner.grounded = false; }
    partner.squashY = 1.18; partner.squashXZ = 0.86;
    spawnParticles(partner.x, partner.y + 1.0, partner.z, 12, tugCol, 2.8, 2.4);
    showToast(`🎀 ${CHAR_NAMES[initiator.key]} playfully tugged the Red String!`);
    if (netRole) {
      sendNetEvent({ t: "tug", epoch: netRunEpoch, fromKey: initiator.key });
    }
    updateHud(0);
  }

  function findNearCritter(ch, maxDist = 3.5) {
    let best = null, bestD = maxDist;
    for (const cr of critters) {
      const d = Math.hypot(ch.x - cr.x, ch.z - cr.z);
      if (d < bestD && Math.abs(ch.y - cr.baseY) < 2.4) {
        bestD = d;
        best = cr;
      }
    }
    return best;
  }

  function findNearMirror(ch, maxDist = 2.6) {
    let best = null, bestD = maxDist;
    for (const br of beamRelays) {
      if (br.solved) continue;
      const d = Math.hypot(ch.x - br.x, ch.z - br.z);
      if (d < bestD && Math.abs(ch.y - br.y) < 2.2) { bestD = d; best = br; }
    }
    return best;
  }

  function findNearTotem(ch, maxDist = 2.6) {
    let best = null, bestD = maxDist;
    for (const tm of animalTotems) {
      if (tm.solved) continue;
      const d = Math.hypot(ch.x - tm.x, ch.z - tm.z);
      if (d < bestD && Math.abs(ch.y - tm.y) < 2.2) { bestD = d; best = tm; }
    }
    return best;
  }

  function rotateMirror(br, ch) {
    if (!br || br.solved || br.cd > 0) return false;
    br.curStep = (br.curStep + 1) % 4;
    br.cd = 0.55;
    SFX.mirrorTurn();
    spawnParticles(br.x, br.y + 1.0, br.z, 12, LINK_COLORS[br.color] || LINK_COLORS.gold, 2.8, 2.4);
    if (br.curStep === br.targetStep) {
      br.solved = true;
      SFX.unlock();
      spawnParticles(br.rx, br.y + 1.0, br.rz, 24, [0.36, 0.98, 0.68], 4.2, 3.8);
      if (ch) ch.spawn = [br.x, br.y + 0.1, br.z];
      showToast(br.msg);
    } else {
      showToast("🔦 Crystal Mirror rotated 90° — aim the beam into the Prism!");
    }
    return true;
  }

  function solveAnimalTotem(tm, cr, ch) {
    if (!tm || tm.solved) return false;
    tm.solved = true;
    if (cr) {
      cr.x = tm.x; cr.z = tm.z;
      cr.homeX = tm.x; cr.homeZ = tm.z;
      cr.happyTimer = 1.4; cr.spinTimer = 1.1;
    }
    SFX.critterFriend();
    SFX.unlock();
    spawnParticles(tm.x, tm.y + 0.9, tm.z, 26, LINK_COLORS.pink, 4.2, 3.8);
    spawnParticles(tm.x, tm.y + 0.9, tm.z, 18, [0.36, 0.98, 0.68], 3.6, 3.2);
    if (ch) ch.spawn = [tm.x, tm.y + 0.1, tm.z];
    showToast(tm.msg);
    return true;
  }

  const DIAL_COLORS = [
    [1.00, 0.34, 0.56], // 0: Rose Pink
    [0.28, 0.78, 1.00], // 1: Sky Blue
    [1.00, 0.84, 0.24], // 2: Sun Gold
    [0.32, 0.94, 0.62], // 3: Emerald Mint
  ];
  const DIAL_NAMES = ["Rose Pink", "Sky Blue", "Sun Gold", "Emerald Mint"];

  function cycleColorDial(ep, ch) {
    if (!ep || ep.solved || ep.cd > 0) return false;
    ep.curCol = (ep.curCol + 1) % 4;
    ep.cd = 0.48;
    SFX.dialTurn();
    spawnParticles(ep.x, ep.y + 1.1, ep.z, 14, DIAL_COLORS[ep.curCol], 3.0, 2.6);
    if (ep.curCol === ep.targetCol) {
      ep.solved = true;
      SFX.unlock();
      spawnParticles(ep.bx, ep.y + 1.1, ep.bz, 24, [0.34, 0.98, 0.66], 4.2, 3.8);
      if (ch) ch.spawn = [ep.x, ep.y + 0.1, ep.z];
      showToast(ep.msg);
    } else {
      showToast(`🌈 Prism Dial → ${DIAL_NAMES[ep.curCol]} (match ${DIAL_NAMES[ep.targetCol]} Beacon!)`);
    }
    return true;
  }

  function rotateTwinMirror(ep, mObj, ch) {
    if (!ep || ep.solved || !mObj || mObj.cd > 0) return false;
    mObj.curStep = (mObj.curStep + 1) % 4;
    mObj.cd = 0.48;
    SFX.mirrorTurn();
    spawnParticles(mObj.x, ep.y + 1.0, mObj.z, 12, LINK_COLORS[ep.color] || LINK_COLORS.gold, 2.8, 2.4);
    if (ep.m1.curStep === ep.m1.targetStep && ep.m2.curStep === ep.m2.targetStep) {
      ep.solved = true;
      SFX.unlock();
      spawnParticles(ep.rx, ep.y + 1.0, ep.rz, 26, [0.34, 0.98, 0.66], 4.4, 3.8);
      if (ch) ch.spawn = [ep.x, ep.y + 0.1, ep.z];
      showToast(ep.msg);
    } else {
      showToast("✴ Twin Mirror rotated 90° — align BOTH mirrors to bounce the beam into the Prism!");
    }
    return true;
  }

  function cheerDanceStage(ep, ch) {
    if (!ep || ep.solved) return false;
    ep.solved = true;
    ch.emoteTimer = 1.1;
    ch.squashY = 1.24; ch.squashXZ = 0.84;
    for (const cr of critters) {
      if (Math.abs(cr.baseY - ep.y) < 1.2 && Math.hypot(cr.x - ep.x, cr.z - ep.z) < 10.5) {
        cr.happyTimer = 1.8; cr.spinTimer = 1.2;
      }
    }
    SFX.critterFriend();
    SFX.unlock();
    spawnParticles(ep.x, ep.y + 0.8, ep.z, 28, LINK_COLORS.pink, 4.4, 4.0);
    spawnParticles(ep.x, ep.y + 0.8, ep.z, 20, LINK_COLORS.gold, 3.8, 3.4);
    ch.spawn = [ep.x, ep.y + 0.1, ep.z];
    showToast(ep.msg);
    return true;
  }

  function findNearExtraInteract(ch) {
    for (const ep of extraPuzzles) {
      if (ep.solved) continue;
      if (ep.kind === "color_dial" && Math.abs(ch.y - ep.y) < 2.2 && Math.hypot(ch.x - ep.x, ch.z - ep.z) < 2.6) {
        return { ep, sub: "dial" };
      }
      if (ep.kind === "twin_mirrors" && Math.abs(ch.y - ep.y) < 2.2) {
        const d1 = Math.hypot(ch.x - ep.m1.x, ch.z - ep.m1.z);
        const d2 = Math.hypot(ch.x - ep.m2.x, ch.z - ep.m2.z);
        if (d1 < 2.5 && d1 <= d2) return { ep, sub: "m1" };
        if (d2 < 2.5) return { ep, sub: "m2" };
      }
      if (ep.kind === "dance_stage" && Math.abs(ch.y - ep.y) < 1.6 && Math.hypot(ch.x - ep.x, ch.z - ep.z) < 2.35) {
        return { ep, sub: "dance" };
      }
    }
    return null;
  }

  function interactWithCritter(ch) {
    if (!gameStarted || courseWon || courseLost) return false;
    // 0. Interact with extraPuzzles (Color Prism Dial, Twin Crystal Mirrors, Companion Dance Stage)
    const nearEx = findNearExtraInteract(ch);
    if (nearEx) {
      ch.emoteTimer = 0.45;
      if (nearEx.sub === "dial") return cycleColorDial(nearEx.ep, ch);
      if (nearEx.sub === "m1") return rotateTwinMirror(nearEx.ep, nearEx.ep.m1, ch);
      if (nearEx.sub === "m2") return rotateTwinMirror(nearEx.ep, nearEx.ep.m2, ch);
      if (nearEx.sub === "dance") return cheerDanceStage(nearEx.ep, ch);
    }
    // 1. Rotate nearby Crystal Mirror Pedestal (T / , / Click)
    const nearMir = findNearMirror(ch, 2.7);
    if (nearMir) {
      ch.emoteTimer = 0.45;
      return rotateMirror(nearMir, ch);
    }
    // 2. Call a befriended animal on the same platform directly onto a nearby Paw-Print Totem!
    const nearTm = findNearTotem(ch, 2.7);
    if (nearTm) {
      const friendCr = critters.find((c) => c.befriended && Math.abs(c.baseY - nearTm.y) < 1.2 && Math.hypot(c.x - nearTm.x, c.z - nearTm.z) < 12.5);
      if (friendCr) {
        ch.emoteTimer = 0.65;
        return solveAnimalTotem(nearTm, friendCr, ch);
      }
      const unbefCr = findNearCritter(ch, 3.6);
      if (!unbefCr) {
        showToast("🐾 Pet the cute animal nearby (T) first, then lead or call it onto this Paw Totem!");
        return true;
      }
    }
    // 3. Pet / Befriend / Play with nearby Cute Chibi Animal!
    const cr = findNearCritter(ch, 3.6);
    if (!cr) return false;
    const bt = BIOME_THEMES[cr.biome] || BIOME_THEMES.forest;

    // Face each other & play cute wave/cheer emote + joyful 360 spin-hop!
    ch.yaw = Math.atan2(cr.x - ch.x, cr.z - ch.z);
    cr.yaw = Math.atan2(ch.x - cr.x, ch.z - cr.z);
    ch.emoteTimer = 0.72;
    cr.happyTimer = 1.15;
    cr.spinTimer = 0.92;
    cr.greetCd = 2.0;

    spawnParticles(cr.x, cr.baseY + 1.05, cr.z, 18, LINK_COLORS.pink, 3.2, 3.4);
    spawnParticles(cr.x, cr.baseY + 1.05, cr.z, 12, LINK_COLORS.gold, 2.8, 3.0);

    if (!cr.befriended) {
      cr.befriended = true;
      cr.followChar = ch.key;
      animalsBefriended++;
      SFX.critterFriend();
      recordSynergy("animal_blessing");
      triggerBanter("animal_blessing");
      if (cr.biome === "forest") {
        ch.speedBuff = Math.max(ch.speedBuff, 11.0);
        timeLeft += 10.0;
        showToast(`🦊 Befriended Forest Fox! +22% Nimble Speed (11s) & +10s Time!`);
      } else if (cr.biome === "desert") {
        ch.windShield = Math.max(ch.windShield, 15.0);
        starsCollected++;
        if (netRole) {
          const eid = `${netRole}_${netRunEpoch}_${++netEventSeq}`;
          netSeenEvents.add(eid);
          sendNetEvent({ t: "bonusStar", epoch: netRunEpoch, eid, delta: 1 });
        }
        SFX.star(starsCollected);
        if (starsCollected >= starQuota && !quotaAnnounced) {
          quotaAnnounced = true;
          SFX.quotaReady();
        }
        showToast(`🦊 Befriended Desert Fennec! Dug up +1 Bonus ★ & Wind Shield (15s)!`);
      } else if (cr.biome === "arctic") {
        ch.iceGrip = Math.max(ch.iceGrip, 16.0);
        showToast(`🐧 Befriended Scarf Penguin! Anti-Slip Glacier Grip (16s)!`);
      } else {
        ch.jumpBuff = Math.max(ch.jumpBuff, 12.0);
        const maxH = getModeMaxHearts();
        if (hearts < maxH) {
          hearts = Math.min(maxH, hearts + 1);
          showToast(`🦦 Befriended Pearl Otter! Pearl restored +1 ♥ & Buoyant Jump (12s)!`);
        } else {
          timeLeft += 15.0;
          showToast(`🦦 Befriended Pearl Otter! +15s Bonus Time & Buoyant Jump (12s)!`);
        }
      }
    } else {
      cr.followChar = ch.key;
      SFX.critter();
      if (cr.biome === "forest") ch.speedBuff = Math.max(ch.speedBuff, 7.0);
      else if (cr.biome === "desert") ch.windShield = Math.max(ch.windShield, 9.0);
      else if (cr.biome === "arctic") ch.iceGrip = Math.max(ch.iceGrip, 10.0);
      else ch.jumpBuff = Math.max(ch.jumpBuff, 8.0);
      const chats = bt.animalChats || [`${bt.animalIcon} ${bt.animalName} hops happily beside you!`];
      showToast(chats[(cr.chatIdx++) % chats.length]);
    }
    updateHud(0);
    return true;
  }

  function loadLevel(idx, keepTitle = false, fromRemote = false) {
    const isRemote = fromRemote === true;
    if (!isRemote && !keepTitle && netRole) {
      netRunEpoch++;
    }
    currentLevelIdx = idx;
    const lv = LEVELS[idx];
    currentBiome = lv;
    courseWon = false;
    courseLost = false;
    loseTitle = "";
    loseReason = "";
    hearts = getModeMaxHearts();
    timeLeft = getModeTimeLimit(lv);
    cozyElapsed = 0;
    runElapsed = 0;
    lastTrackedSector = 1;
    sectorSplits = {};
    highFiveBonusAwarded = false;
    pipTimer = 0;
    starQuota = getModeStarQuota(lv);
    quotaAnnounced = false;
    crystalsActivated = 0;
    rescueCooldown = 0;
    tetherDist = 12.0;
    tetherCharged = false;
    tetherTaut = false;
    stringConnectBlend = 0.0;
    tautToastCd = 0;
    staminaToastCd = 0;
    barrierHintCd = 0;
    visitedHubs = new Set();
    reunionAnnounced = false;
    remoteLinkState = {};
    localLinkState = {};
    remoteTarget = null;
    hitstopTimer = 0;
    fovKick = 0;
    camStates.main.pitchLift = 0;
    camStates.girl.pitchLift = 0;
    camStates.boy.pitchLift = 0;
    camStates.pip.pitchLift = 0;
    resetSynergy();
    resetPingBeacons();
    resetStoryForChapter(CHAPTER_CONFIGS[idx]?.id || "ch1");
    const initSky = (netRole === "guest" && !keepTitle) ? lv.skyBoy : lv.skyGirl;
    curSky = {
      bot: [...initSky.bot],
      mid: [...initSky.mid],
      top: [...initSky.top],
      sun: [...initSky.sun],
      fog: [...initSky.fog],
    };
    windState = { phase: "calm", timer: 3.8, dir: 1 };
    forestGustState = { phase: "calm", timer: 4.6, dir: 1 };
    updraftState = { phase: "calm", timer: 4.5, dir: 1, active: false };
    lastTickSec = -1;
    earlySummitToastCd = 0;
    camShake = 0;
    starsCollected = 0;
    animalsBefriended = 0;
    particles = [];
    linkState = {};
    seqProgress = {};
    chimeProgress = {};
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
    for (const br of barriers) {
      for (const l of levers) {
        if (Math.hypot(l.x - br.x, l.z - br.z) < 4.2 && Math.abs(l.y - br.y) < 0.8) l.guardBarrier = br;
      }
      for (const cr of crates) {
        if (Math.hypot(cr.x - br.x, cr.z - br.z) < 4.2 && Math.abs(cr.y - br.y) < 0.8) cr.guardBarrier = br;
      }
    }
    fans = (lv.fans || []).map((f) => ({ ...f, spin: 0, active: !(f.linkId || f.linkIds), biome: f.biome || (Math.abs(f.x) < 40 ? lv.endBiome : (f.x < 0 ? lv.girlBiome : lv.boyBiome)) }));
    portals = (lv.portals || []).map((pt) => ({ ...pt, active: !pt.linkId, biome: pt.biome || (Math.abs(pt.a[0]) < 40 ? lv.endBiome : (pt.a[0] < 0 ? lv.girlBiome : lv.boyBiome)) }));
    gates  = (lv.gates || []).map((g) => ({ ...g, openT: 0.0, biome: g.biome || (Math.abs(g.x) < 40 ? lv.endBiome : (g.x < 0 ? lv.girlBiome : lv.boyBiome)) }));
    bounces = (lv.bounces || []).map((b) => ({ ...b, anim: 0 }));
    bumpers = (lv.bumpers || []).map((bp, i) => ({
      ...bp,
      baseX: bp.x, baseZ: bp.z,
      stunTimer: 0, animT: 0, facingYaw: 0,
      wavePhase: "idle",
      waveTimer: 1.4 + (i % 3) * 0.65,
      waveRadius: 0,
      waveMaxR: 3.4,
      waveHit: { girl: false, boy: false },
    }));
    stars = lv.stars.map((s) => ({ x: s[0], y: s[1], z: s[2], collected: false, phase: Math.random() * 6.28 }));
    crystals = (lv.crystals || []).map((cr) => ({ ...cr, charge: 0, activated: false }));
    props = lv.props.map((pr) => ({ ...pr }));
    critters = (lv.critters || []).map((cr) => {
      const homeP = platforms.find((p) =>
        Math.abs(cr.x - p.x) <= p.sx * 0.5 + 0.3 &&
        Math.abs(cr.z - p.z) <= p.sz * 0.5 + 0.3 &&
        Math.abs(cr.y - p.y) < 0.3
      );
      const pad = 0.85;
      return {
        ...cr,
        homeX: cr.x,
        homeZ: cr.z,
        homeMinX: homeP ? homeP.x - Math.max(0.5, homeP.sx * 0.5 - pad) : cr.x - 1.2,
        homeMaxX: homeP ? homeP.x + Math.max(0.5, homeP.sx * 0.5 - pad) : cr.x + 1.2,
        homeMinZ: homeP ? homeP.z - Math.max(0.5, homeP.sz * 0.5 - pad) : cr.z - 1.2,
        homeMaxZ: homeP ? homeP.z + Math.max(0.5, homeP.sz * 0.5 - pad) : cr.z + 1.2,
        baseY: cr.y,
        baseYaw: cr.yaw || 0,
        yaw: cr.yaw || 0,
        phase: Math.random() * 6.28,
        happyTimer: 0,
        spinTimer: 0,
        greetCd: 0,
        hopY: 0,
        squashY: 1.0,
        squashXZ: 1.0,
        befriended: false,
        followChar: null,
        chatIdx: 0,
        inRange: false,
      };
    });
    runePillars = (lv.runePillars || []).map((rp) => ({ ...rp, lit: false, solved: false, wasNear: false, cd: 0 }));
    syncPads = (lv.syncPads || []).map((sp) => ({ ...sp, timer: 0, locked: false, wasNear: false }));
    beamRelays = (lv.beamRelays || []).map((br) => ({ ...br, solved: false, cd: 0, wasNear: false }));
    dashRings = (lv.dashRings || []).map((dr) => ({ ...dr, collected: false, solved: false }));
    animalTotems = (lv.animalTotems || []).map((tm) => ({ ...tm, solved: false, hintCd: 0 }));
    comboLinks = (lv.comboLinks || []).map((cl) => ({ ...cl, active: false, announced: false }));
    chimeBells = (lv.chimeBells || []).map((cb) => ({ ...cb, solved: false, wasNear: false, cd: 0, ringAnim: 0 }));
    flameBraziers = (lv.flameBraziers || []).map((fb) => ({ ...fb, lit: !!fb.isSource, solved: false, cd: 0 }));
    flipTiles = (lv.flipTiles || []).map((ft) => ({ ...ft, solved: false, wasNear: false, cd: 0 }));
    magnetOrbs = (lv.magnetOrbs || []).map((ob) => ({ ...ob, baseX: ob.x, baseY: ob.y, baseZ: ob.z, carrier: null, solved: false }));
    targetCrystals = (lv.targetCrystals || []).map((tc) => ({ ...tc, broken: false, solved: false }));
    chargeShrines = (lv.chargeShrines || []).map((cs) => ({ ...cs, charge: 0, solved: false, pulseCd: 0 }));
    extraPuzzles = (lv.extraPuzzles || []).map((ep) => {
      const o = { ...ep, solved: false, cd: 0, wasNear: false, timer: 0 };
      if (ep.kind === "gem_stomp") o.gems = ep.gems.map((g) => ({ ...g, lit: false }));
      else if (ep.kind === "sprint_gates") o.gates = ep.gates.map((g) => ({ ...g, passed: false }));
      else if (ep.kind === "wind_vane") { o.spin = 0; o.spinRate = 0.8; o.charge = 0; o.pulseCd = 0; }
      else if (ep.kind === "echo_bells") { o.aTimer = 0; o.bTimer = 0; o.aAnim = 0; o.bAnim = 0; o.aCd = 0; o.bCd = 0; }
      else if (ep.kind === "roll_ball") { o.bx = ep.x; o.bz = ep.z; o.vx = 0; o.vz = 0; o.rollAngle = 0; }
      else if (ep.kind === "memory_pairs") {
        o.tiles = ep.tiles.map((t) => ({ ...t, revealed: false, matched: false, wasNear: false, cd: 0 }));
        o.openIndices = [];
        o.mismatchTimer = 0;
      }
      else if (ep.kind === "role_pad") { o.charge = 0; o.pulseCd = 0; }
      else if (ep.kind === "sentinel_idol") { o.yaw = 0; o.warnCd = 0; }
      else if (ep.kind === "star_catcher") { o.caught = 0; o.starY = 4.6; o.phase = 0; }
      else if (ep.kind === "twin_mirrors") {
        o.m1 = { ...ep.m1, cd: 0, wasNear: false };
        o.m2 = { ...ep.m2, cd: 0, wasNear: false };
      }
      else if (ep.kind === "halo_circle") { o.orbs = ep.orbs.map((ob) => ({ ...ob, got: false })); }
      else if (ep.kind === "dance_stage") { o.jumps = 0; o.wasInAir = false; }
      return o;
    });
    bonusLinks = (lv.bonusLinks || []).map((bl) => ({ ...bl, claimed: false }));
    hazardZones = (lv.hazardZones || []).map((hz) => ({ ...hz }));
    cliffPillars = (lv.cliffPillars || []).map((cp) => ({ ...cp }));
    rooftopPillars = (lv.rooftopPillars || []).map((rp) => ({ ...rp }));
    naturalWalls = (lv.naturalWalls || []).map((nw) => ({ ...nw }));
    details = (lv.details || []).map((d) => ({ ...d }));
    landmarks = (lv.landmarks || []).map((lm) => ({ ...lm }));
    totalStars = stars.length;

    chars.girl.spawn = [...lv.spawnGirl];
    chars.boy.spawn  = [...lv.spawnBoy];
    chars.girl.lastSafePos = [...lv.spawnGirl];
    chars.boy.lastSafePos  = [...lv.spawnBoy];
    chars.girl.invulnTimer = 0; chars.boy.invulnTimer = 0;
    chars.girl.hurtFlashTimer = 0; chars.boy.hurtFlashTimer = 0;
    chars.girl.anchored = false; chars.boy.anchored = false;
    chars.girl.dashTimer = 0; chars.girl.dashCd = 0;
    chars.boy.dashTimer = 0; chars.boy.dashCd = 0;
    chars.girl.fanLockTimer = 0; chars.boy.fanLockTimer = 0;
    chars.girl.portalCd = 0; chars.boy.portalCd = 0;
    chars.girl.speedBuff = 0; chars.boy.speedBuff = 0;
    chars.girl.windShield = 0; chars.boy.windShield = 0;
    chars.girl.iceGrip = 0; chars.boy.iceGrip = 0;
    chars.girl.jumpBuff = 0; chars.boy.jumpBuff = 0;
    chars.girl.flameTimer = 0; chars.boy.flameTimer = 0;
    chars.girl.stamina = 100; chars.boy.stamina = 100;
    chars.girl.staminaExhausted = false; chars.boy.staminaExhausted = false;
    chars.girl.staminaRegenDelay = 0; chars.boy.staminaRegenDelay = 0;
    chars.girl.staminaFade = 0; chars.boy.staminaFade = 0;
    respawnChar(chars.girl, false);
    respawnChar(chars.boy, false);
    // Guarantee zero pink hurt-flash on initial level spawn!
    chars.girl.hurtFlashTimer = 0;
    chars.boy.hurtFlashTimer = 0;

    activeChar = netRole ? (netRole === "host" ? "girl" : "boy") : "girl";
    syncCharButtons();
    const camCh = chars[activeChar] || chars.girl;
    camYaw = 0.0;
    camPitch = 0.34;
    camTargetX = camCh.x;
    camTargetY = keepTitle ? camCh.y + 2.2 : camCh.y + 1.5;
    camTargetZ = keepTitle ? camCh.z - 4.0 : camCh.z;

    document.querySelectorAll("[data-level]").forEach((b) => b.classList.toggle("active", Number(b.dataset.level) === idx));
    syncTitleBiomeCards(idx);
    if (DOM.coopHint) { DOM.coopHint.textContent = lv.hint; prevHud.coopHint = lv.hint; }
    document.getElementById("win-overlay").classList.add("hidden");
    document.getElementById("lose-overlay").classList.add("hidden");
    if (!keepTitle) {
      gameStarted = true;
      document.getElementById("title-overlay").classList.add("hidden");
      if (DOM.gameWrap) DOM.gameWrap.classList.remove("on-title");
      setDrawerOpen(false);
      triggerStoryPrologue();
      if (!isRemote && netRole) {
        sendNetEvent({ t: "ctrl", action: "restart", epoch: netRunEpoch, lv: idx, seed: puzzleSeed, gm: gameMode });
      }
    } else if (DOM.gameWrap) {
      DOM.gameWrap.classList.add("on-title");
    }
    promptScanAccum = 1.0;
    updateHud(0);
    syncHudLayout();
  }

  function syncCharButtons() {
    document.getElementById("btn-char-girl").classList.toggle("active-pink", activeChar === "girl" || coop2P);
    document.getElementById("btn-char-boy").classList.toggle("active-sky", activeChar === "boy" || coop2P);
    const cb = document.getElementById("btn-coop");
    cb.textContent = coop2P ? "2P Co-op" : "Solo Swap";
    cb.classList.toggle("active-emerald", coop2P);
    syncTitleModeButtons();
    if (DOM.controlsHintText) {
      const nextControlsHtml = netRole
        ? (netRole === "host"
          ? `<span><b class="text-pink-300">Hana:</b> <kbd class="t-kbd">WASD</kbd> Move</span><span><kbd class="t-kbd">Space</kbd> 2x Jump</span><span><kbd class="t-kbd">F</kbd> Dash</span><span><kbd class="t-kbd">G</kbd> Rescue</span><span><kbd class="t-kbd">H</kbd> Wave</span><span><kbd class="t-kbd">P</kbd> Ping</span><span><kbd class="t-kbd">T</kbd> Interact</span><span><kbd class="t-kbd">Q/E</kbd> Cam</span><span><kbd class="t-kbd">V</kbd> Peek</span>`
          : `<span><b class="text-sky-300">Ren:</b> <kbd class="t-kbd">WASD</kbd> Move</span><span><kbd class="t-kbd">Space</kbd> 2x Jump</span><span><kbd class="t-kbd">F</kbd> Anchor</span><span><kbd class="t-kbd">G</kbd> Rescue</span><span><kbd class="t-kbd">H</kbd> Wave</span><span><kbd class="t-kbd">P</kbd> Ping</span><span><kbd class="t-kbd">T</kbd> Interact</span><span><kbd class="t-kbd">Q/E</kbd> Cam</span><span><kbd class="t-kbd">V</kbd> Peek</span>`)
        : coop2P
          ? `<span><b class="text-pink-300">Hana:</b> <kbd class="t-kbd">WASD</kbd> <kbd class="t-kbd">Space</kbd> <kbd class="t-kbd">F</kbd> Dash <kbd class="t-kbd">G</kbd> Pull <kbd class="t-kbd">H</kbd> Wave <kbd class="t-kbd">T</kbd> Act</span><span><b class="text-sky-300">Ren:</b> <kbd class="t-kbd">Arrows</kbd> <kbd class="t-kbd">Enter</kbd> <kbd class="t-kbd">/</kbd> Anchor <kbd class="t-kbd">'</kbd> Pull <kbd class="t-kbd">.</kbd> Wave <kbd class="t-kbd">,</kbd> Act</span><span><kbd class="t-kbd">P</kbd> Ping</span>`
          : `<span><kbd class="t-kbd">WASD</kbd> Move</span><span><kbd class="t-kbd">Space</kbd> 2x Jump</span><span><kbd class="t-kbd">Tab</kbd> Swap</span><span><kbd class="t-kbd">F</kbd> Skill</span><span><kbd class="t-kbd">G</kbd> Rescue</span><span><kbd class="t-kbd">H</kbd> Wave</span><span><kbd class="t-kbd">P</kbd> Ping</span><span><kbd class="t-kbd">T</kbd> Interact</span><span><kbd class="t-kbd">Q/E</kbd> Cam</span><span><kbd class="t-kbd">V</kbd> Peek</span>`;
      if (prevHud.controlsHtml !== nextControlsHtml) {
        prevHud.controlsHtml = nextControlsHtml;
        DOM.controlsHintText.innerHTML = nextControlsHtml;
      }
    }
  }

  function switchActiveChar(target) {
    if (netRole) return; // Locked to assigned role in Online 2P
    activeChar = target || (activeChar === "girl" ? "boy" : "girl");
    syncCharButtons();
    SFX.swap();
    const ch = chars[activeChar];
    if (!isSameWorld()) {
      camTargetX = ch.x;
      camTargetY = ch.y + 1.5;
      camTargetZ = ch.z;
      const tSky = getCharSky(ch);
      for (const k of ["bot", "mid", "top", "sun", "fog"]) {
        curSky[k][0] = tSky[k][0]; curSky[k][1] = tSky[k][1]; curSky[k][2] = tSky[k][2];
      }
    }
    spawnParticles(ch.x, ch.y + 1.0, ch.z, 12, activeChar === "girl" ? LINK_COLORS.pink : LINK_COLORS.blue, 3.0, 2.5);
    const bName = BIOME_THEMES[getCharBiome(ch)].name;
    showToast(activeChar === "girl"
      ? `🎀 Hana (${bName} Realm) — F: Slingshot Dash`
      : `⚓ Ren (${bName} Realm) — F: Anchor Slam`);
    promptScanAccum = 1.0;
    updateHud(0);
  }

  function formatTime(sec) {
    const totalTenths = Math.round(Math.max(0, sec) * 10);
    const m = Math.floor(totalTenths / 600);
    const s = ((totalTenths % 600) / 10).toFixed(1).padStart(4, "0");
    return `${m}:${s}`;
  }

  function getNextWaypointPos(ch, out = _wpOut) {
    if (!ch) { out[0] = goalPos[0]; out[1] = goalPos[1] + 2.4; out[2] = goalPos[2]; return out; }
    if (isSameWorld()) {
      out[0] = goalPos[0]; out[1] = goalPos[1] + 2.4; out[2] = goalPos[2];
      return out;
    }
    const marks = currentBiome.sectorMarks || [];
    let nextMk = null;
    for (let i = 0; i < marks.length; i++) {
      if (marks[i].z < ch.z - 4.0) { nextMk = marks[i]; break; }
    }
    if (nextMk) {
      let bestP = null, bestDz = 9999;
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (Math.abs(p.x - ch.x) > 42.0) continue;
        const dz = Math.abs(p.z - nextMk.z);
        if (dz < bestDz) { bestDz = dz; bestP = p; }
      }
      if (bestP) {
        out[0] = bestP.x; out[1] = bestP.y + 2.4; out[2] = bestP.z;
        return out;
      }
      out[0] = ch.x; out[1] = ch.y + 2.4; out[2] = nextMk.z;
      return out;
    }
    for (let i = portals.length - 1; i >= 0; i--) {
      const pt = portals[i];
      if (Math.abs(pt.a[0] - ch.x) < 35.0 && pt.a[2] < ch.z + 8.0) {
        out[0] = pt.a[0]; out[1] = pt.a[1] + 2.2; out[2] = pt.a[2];
        return out;
      }
    }
    out[0] = goalPos[0]; out[1] = goalPos[1] + 2.4; out[2] = goalPos[2];
    return out;
  }

  function drawMinimap(dt) {
    if (!minimapCtx || !gameStarted || isCompactViewport) return;
    minimapAccum += dt > 0 ? dt : 0.06;
    if (minimapAccum < 0.05) return;
    minimapAccum = 0;

    const ctx = minimapCtx;
    const R = 84;
    const scale = 80 / 46;
    const ac = chars[activeChar] || chars.girl;
    const pt = ac.key === "girl" ? chars.boy : chars.girl;
    const bm = getCharBiome(ac);

    ctx.save();
    ctx.clearRect(0, 0, 168, 168);
    ctx.beginPath();
    ctx.arc(R, R, R - 2, 0, Math.PI * 2);
    ctx.clip();

    // Layer 1: Biome-tinted parchment/meadow radial backdrop
    const bgCols = bm === "desert" ? ["#3a2d1d", "#22190e"]
      : bm === "arctic" ? ["#1c2d42", "#0f1b2b"]
      : bm === "ocean"  ? ["#163644", "#0b1f29"]
      : ["#1e362a", "#102018"];
    const grad = ctx.createRadialGradient(R, R, 8, R, R, R);
    grad.addColorStop(0, bgCols[0]);
    grad.addColorStop(1, bgCols[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 168, 168);

    // Subtle compass ring
    ctx.strokeStyle = "rgba(227, 198, 135, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(R, R, 48, 0, Math.PI * 2);
    ctx.stroke();

    // Layer 2: Rotating camera FOV cone (±32° around -camYaw; North = -Z = up)
    const fovCenter = -Math.PI * 0.5 - camYaw;
    const fovSpread = 0.56;
    const coneGrad = ctx.createRadialGradient(R, R, 2, R, R, 64);
    coneGrad.addColorStop(0, "rgba(246, 213, 142, 0.28)");
    coneGrad.addColorStop(1, "rgba(246, 213, 142, 0.0)");
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(R, R);
    ctx.arc(R, R, 64, fovCenter - fovSpread, fovCenter + fovSpread);
    ctx.closePath();
    ctx.fill();

    // Layer 3: Nearby platforms in biome-matched miniature polygons
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (p.fallen) continue;
      if (p.prefab === "drawbridge" && p.ext < 0.20) continue;
      const dx = p.x - ac.x;
      const dz = p.z - ac.z;
      if (Math.abs(dx) > 48 || Math.abs(dz) > 48) continue;
      const pBm = p.biome || bm;
      ctx.fillStyle = pBm === "desert" ? "rgba(218, 176, 108, 0.72)"
        : pBm === "arctic" ? "rgba(176, 216, 245, 0.72)"
        : pBm === "ocean"  ? "rgba(98, 198, 210, 0.72)"
        : "rgba(116, 178, 92, 0.72)";
      const rw = Math.max(3, p.sx * scale);
      const rh = Math.max(3, p.sz * (p.prefab === "drawbridge" ? p.ext : 1.0) * scale);
      ctx.fillRect(R + dx * scale - rw * 0.5, R + dz * scale - rh * 0.5, rw, rh);
    }

    // Layer 4: Uncollected golden stars & Red String tether line
    ctx.fillStyle = "#f6d58e";
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      if (s.collected) continue;
      const dx = s.x - ac.x;
      const dz = s.z - ac.z;
      if (Math.abs(dx) > 46 || Math.abs(dz) > 46) continue;
      ctx.beginPath();
      ctx.arc(R + dx * scale, R + dz * scale, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const sameW = isSameWorld();
    let ptx = R + (sameW ? (pt.x - ac.x) : (pt.key === "boy" ? 26 : -26)) * scale;
    let pty = R + (pt.z - ac.z) * scale;
    const pLen = Math.hypot(ptx - R, pty - R);
    if (pLen > 68) {
      ptx = R + ((ptx - R) / pLen) * 68;
      pty = R + ((pty - R) / pLen) * 68;
    }
    ctx.strokeStyle = tetherTaut ? "#ff4d6d" : "#ff6b8b";
    ctx.lineWidth = 1.6;
    if (!sameW) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(R, R);
    ctx.lineTo(ptx, pty);
    ctx.stroke();
    ctx.setLineDash([]);

    // Layer 5: Partner dot + Pulsing Gold Waypoint Diamond + Active Hero Directional Chevron
    ctx.fillStyle = pt.key === "boy" ? "#8bd5ff" : "#f9a8c4";
    ctx.strokeStyle = "#101622";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ptx, pty, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    getNextWaypointPos(ac, _wpOut);
    let wpx = R + (_wpOut[0] - ac.x) * scale;
    let wpy = R + (_wpOut[2] - ac.z) * scale;
    const wpLen = Math.hypot(wpx - R, wpy - R);
    if (wpLen > 70) {
      wpx = R + ((wpx - R) / wpLen) * 70;
      wpy = R + ((wpy - R) / wpLen) * 70;
    }
    const pulse = 5.4 + Math.sin(simTime * 5.0) * 1.1;
    ctx.save();
    ctx.translate(wpx, wpy);
    ctx.fillStyle = "#f6d58e";
    ctx.strokeStyle = "#33220a";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -pulse);
    ctx.lineTo(pulse * 0.76, 0);
    ctx.lineTo(0, pulse);
    ctx.lineTo(-pulse * 0.76, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Active hero chevron
    const heroAng = Math.atan2(Math.cos(ac.yaw), Math.sin(ac.yaw));
    ctx.save();
    ctx.translate(R, R);
    ctx.rotate(heroAng + Math.PI * 0.5);
    ctx.fillStyle = "#fff8e7";
    ctx.strokeStyle = "#d4a64e";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(5.2, 5.8);
    ctx.lineTo(0, 2.8);
    ctx.lineTo(-5.2, 5.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  let promptScanAccum = 1.0;
  function updateHud(dt = 0) {
    const maxH = getModeMaxHearts();
    // 1. Hearts pill + Bottom-Center Genshin HP Bar + Party Roster HP Bars
    if (DOM.hudHearts) {
      const lowHeart = gameStarted && !courseWon && !courseLost && hearts === 1;
      const heartsKey = gameMode === "cozy" ? "cozy" : `${gameMode}:${hearts}:${maxH}:${lowHeart ? 1 : 0}`;
      if (prevHud.heartsKey !== heartsKey) {
        prevHud.heartsKey = heartsKey;
        if (gameMode === "cozy") {
          DOM.hudHearts.innerHTML = `<span class="text-emerald-300 text-xs font-extrabold">&#8734; Cozy</span>`;
          DOM.hudHearts.classList.remove("danger-pulse");
        } else {
          let html = "";
          for (let i = 0; i < maxH; i++) {
            html += i < hearts
              ? `<span class="text-rose-400">&#9829;</span>`
              : `<span class="text-slate-400" style="opacity:0.35;">&#9825;</span>`;
          }
          DOM.hudHearts.innerHTML = html;
          DOM.hudHearts.classList.toggle("danger-pulse", lowHeart);
        }
      }
    }
    const hpPct = gameMode === "cozy" ? 100 : Math.round((hearts / Math.max(1, maxH)) * 100);
    const hpWarn = gameMode !== "cozy" && hpPct <= 60 && hpPct > 20;
    const hpLow = gameMode !== "cozy" && hpPct <= 20;
    const hpKey = `${hpPct}:${hpWarn ? 1 : 0}:${hpLow ? 1 : 0}`;
    if (prevHud.hpKey !== hpKey) {
      prevHud.hpKey = hpKey;
      const wStr = `${hpPct}%`;
      if (DOM.tHpFill) {
        DOM.tHpFill.style.width = wStr;
        DOM.tHpFill.classList.toggle("warn", hpWarn);
        DOM.tHpFill.classList.toggle("low", hpLow);
      }
      if (DOM.tPartyGirlHp) {
        DOM.tPartyGirlHp.style.width = wStr;
        DOM.tPartyGirlHp.classList.toggle("low", hpLow);
      }
      if (DOM.tPartyBoyHp) {
        DOM.tPartyBoyHp.style.width = wStr;
        DOM.tPartyBoyHp.classList.toggle("low", hpLow);
      }
    }
    const rosterKey = `${activeChar}:${coop2P ? 1 : 0}`;
    if (prevHud.rosterKey !== rosterKey) {
      prevHud.rosterKey = rosterKey;
      if (DOM.tPartyGirl) DOM.tPartyGirl.classList.toggle("active", activeChar === "girl" || coop2P);
      if (DOM.tPartyBoy) DOM.tPartyBoy.classList.toggle("active", activeChar === "boy" || coop2P);
    }

    // 2. Stars & Quota
    const starsTxt = `${starsCollected} / ${totalStars}`;
    if (DOM.hudStars && prevHud.starsTxt !== starsTxt) {
      prevHud.starsTxt = starsTxt;
      DOM.hudStars.textContent = starsTxt;
    }
    if (DOM.hudStarReq) {
      let reqTxt, reqCls;
      if (gameMode === "cozy") {
        reqTxt = "✓ Cozy";
        reqCls = "text-[11px] font-bold text-emerald-300";
      } else if (starsCollected >= starQuota) {
        reqTxt = "✓ Summit Open";
        reqCls = "text-[11px] font-bold text-emerald-300";
      } else {
        reqTxt = `(${starQuota} req)`;
        reqCls = "text-[11px] font-bold text-slate-400";
      }
      if (prevHud.reqTxt !== reqTxt) { prevHud.reqTxt = reqTxt; DOM.hudStarReq.textContent = reqTxt; }
      if (prevHud.reqCls !== reqCls) { prevHud.reqCls = reqCls; DOM.hudStarReq.className = reqCls; }
    }

    // 3. Timer (dirty-checked string so static title/paused frames perform 0 mutations!)
    if (DOM.hudTime) {
      let timeTxt, timeCls;
      if (gameMode === "cozy") {
        timeTxt = formatTime(cozyElapsed);
        timeCls = "font-mono font-bold text-xs tabular-nums text-emerald-300";
      } else {
        timeTxt = formatTime(timeLeft);
        const lowTime = gameStarted && !courseWon && !courseLost && timeLeft <= 10.0;
        const warnTime = gameStarted && !courseWon && !courseLost && timeLeft <= 30.0 && timeLeft > 10.0;
        timeCls = "font-mono font-bold text-xs tabular-nums " +
          (lowTime ? "text-rose-400 danger-pulse" : warnTime ? "text-amber-300" : "text-slate-100");
      }
      if (prevHud.timeTxt !== timeTxt) { prevHud.timeTxt = timeTxt; DOM.hudTime.textContent = timeTxt; }
      if (prevHud.timeCls !== timeCls) { prevHud.timeCls = timeCls; DOM.hudTime.className = timeCls; }
    }

    // 4. Live Red String Pill (compact on mobile so top-right bar stays strictly 1 row!)
    if (DOM.hudTether) {
      const sameW = isSameWorld();
      const meCh = chars[activeChar] || chars.girl;
      const partnerCh = meCh.key === "girl" ? chars.boy : chars.girl;
      const relAhead = Math.round(meCh.z - partnerCh.z);
      const relLbl = sameW ? "REUNITED" : (Math.abs(relAhead) <= 4 ? "Parallel" : (relAhead > 0 ? `+${relAhead}m ahead` : `${Math.abs(relAhead)}m behind`));
      const stateLabel = tetherTaut ? "TAUT!" : (synergy.surgeActive ? "SURGE ✦" : (chars.boy.anchored ? "ANCHORED" : (tetherCharged ? "CHARGED ✦" : relLbl)));
      const compactHud = isCoarsePointer || isCompactViewport;
      const tetherTxt = compactHud
        ? `✦ ${tetherDist.toFixed(1)}m · ${stateLabel}`
        : `Red String ${tetherDist.toFixed(1)}m · ${stateLabel}`;
      const tetherCls = "text-[11px] font-mono font-bold whitespace-nowrap px-1 " +
        (tetherTaut ? "text-rose-400 danger-pulse" : ((tetherCharged || synergy.surgeActive) ? "text-amber-300" : "text-rose-300"));
      if (prevHud.tetherTxt !== tetherTxt) { prevHud.tetherTxt = tetherTxt; DOM.hudTether.textContent = tetherTxt; }
      if (prevHud.tetherCls !== tetherCls) { prevHud.tetherCls = tetherCls; DOM.hudTether.className = tetherCls; }
    }

    // 5. Active Role Ability Pill & Bottom-Right Skill Medallion Cooldown Sweep
    if (DOM.hudAbility) {
      let abHtml, abCls;
      if (!coop2P && activeChar === "boy") {
        abHtml = `<kbd class="t-kbd">F</kbd> ${chars.boy.anchored ? "ANCHORED" : "Anchor"}`;
        abCls = "text-[11px] font-bold whitespace-nowrap px-1 " + (chars.boy.anchored ? "text-sky-300" : "text-slate-200");
      } else {
        const cd = chars.girl.dashCd;
        const sup = chars.boy.anchored;
        abHtml = `<kbd class="t-kbd">F</kbd> ${cd > 0 ? cd.toFixed(1) + "s" : (sup ? "SUPER!" : "Dash")}`;
        abCls = "text-[11px] font-bold whitespace-nowrap px-1 " + (cd > 0 ? "text-slate-400" : (sup ? "text-amber-300" : "text-pink-300"));
      }
      if (prevHud.abHtml !== abHtml) { prevHud.abHtml = abHtml; DOM.hudAbility.innerHTML = abHtml; }
      if (prevHud.abCls !== abCls) { prevHud.abCls = abCls; DOM.hudAbility.className = abCls; }
    }
    if (DOM.tSkillCd) {
      const skillDeg = (!coop2P && activeChar === "boy")
        ? "0deg"
        : `${Math.round(Math.min(1, chars.girl.dashCd / 1.55) * 360)}deg`;
      if (prevHud.skillDeg !== skillDeg) {
        prevHud.skillDeg = skillDeg;
        DOM.tSkillCd.style.setProperty("--cd-deg", skillDeg);
      }
    }

    // 6. Clutch Rescue / Snap Pill & Bottom-Right Burst Medallion Sweep + Resonance Ring
    if (DOM.hudRescue) {
      const partnerDanger = gameStarted && !courseWon && !courseLost &&
        ((isFallingDanger(chars.girl, chars.boy) && chars.boy.grounded) ||
         (isFallingDanger(chars.boy, chars.girl) && chars.girl.grounded));
      let resHtml, resCls;
      if (rescueCooldown > 0) {
        resHtml = `<kbd class="t-kbd">G</kbd> ${rescueCooldown.toFixed(1)}s`;
        resCls = "text-[11px] font-bold whitespace-nowrap px-1 text-slate-400";
      } else if (partnerDanger) {
        resHtml = `<kbd class="t-kbd">G</kbd> RESCUE!`;
        resCls = "text-[11px] font-extrabold whitespace-nowrap px-1 text-emerald-300 danger-pulse";
      } else {
        resHtml = `<kbd class="t-kbd">G</kbd> ${chars.boy.anchored ? "Snap" : "Rescue"}`;
        resCls = "text-[11px] font-bold whitespace-nowrap px-1 text-emerald-300";
      }
      if (prevHud.resHtml !== resHtml) { prevHud.resHtml = resHtml; DOM.hudRescue.innerHTML = resHtml; }
      if (prevHud.resCls !== resCls) { prevHud.resCls = resCls; DOM.hudRescue.className = resCls; }
    }
    if (DOM.tBurstCd) {
      const burstDeg = `${Math.round(Math.min(1, rescueCooldown / 6.0) * 360)}deg`;
      if (prevHud.burstDeg !== burstDeg) {
        prevHud.burstDeg = burstDeg;
        DOM.tBurstCd.style.setProperty("--cd-deg", burstDeg);
      }
    }
    if (DOM.tBurstRing) {
      const resFrac = synergy.surgeActive ? 1.0 : Math.max(0, Math.min(1, synergy.resonance / 100));
      const dashOff = (182.21 * (1 - resFrac)).toFixed(1);
      if (prevHud.burstDash !== dashOff) {
        prevHud.burstDash = dashOff;
        DOM.tBurstRing.style.strokeDashoffset = dashOff;
      }
    }
    if (DOM.tBurstBtn && prevHud.surgeReady !== synergy.surgeActive) {
      prevHud.surgeReady = synergy.surgeActive;
      DOM.tBurstBtn.classList.toggle("surge-ready", synergy.surgeActive);
    }

    // 7. Sector Progress, Mid-Left Genshin Quest Title/Distance & Concise Quest Objective Line
    const sec = getCurrentSectorInfo();
    if (DOM.hudSector) {
      const secTxt = sec.reunited
        ? `✦ REUNITED · S${sec.sec}/${sec.total} (${sec.pct}%)`
        : `✦ S${sec.sec}/${sec.total} · ${sec.pct}%`;
      const secCls = sec.reunited
        ? "text-[11px] font-extrabold text-amber-300 whitespace-nowrap"
        : "text-[11px] font-bold text-slate-100 whitespace-nowrap";
      if (prevHud.secTxt !== secTxt) { prevHud.secTxt = secTxt; DOM.hudSector.textContent = secTxt; }
      if (prevHud.secCls !== secCls) { prevHud.secCls = secCls; DOM.hudSector.className = secCls; }
    }
    if (DOM.tQuestTitle) {
      const qTitle = `Sector ${sec.sec} · ${sec.name}`;
      if (prevHud.qTitle !== qTitle) { prevHud.qTitle = qTitle; DOM.tQuestTitle.textContent = qTitle; }
    }
    if (DOM.tQuestDist) {
      const focusCh = chars[activeChar] || chars.girl;
      getNextWaypointPos(focusCh, _wpOut);
      const qDist = `${Math.round(Math.hypot(_wpOut[0] - focusCh.x, _wpOut[2] - focusCh.z))}m`;
      if (prevHud.qDist !== qDist) { prevHud.qDist = qDist; DOM.tQuestDist.textContent = qDist; }
    }
    if (DOM.coopHint && gameStarted && sec.puzzleTitle && sec.puzzleHint) {
      const pfx = CHAPTER_CONFIGS[currentLevelIdx]?.id || "ch1";
      const sIdx = Math.max(0, (sec.sec || 1) - 1);
      const gSolved = !!linkState[`${pfx}_s${sIdx}_bMain`];
      const bSolved = !!linkState[`${pfx}_s${sIdx}_gMain`];
      const gName = sec.gName || sec.puzzleTitle;
      const gHint = sec.gHint || sec.puzzleHint;
      const bName = sec.bName || gName;
      const bHint = sec.bHint || gHint;
      let nextHint;
      if (!sec.converged && gSolved && bSolved) {
        nextHint = `S${sec.sec} Paths Open (Hana ✓ · Ren ✓) — Ascend to Next Sector!`;
      } else if (sec.gMech === sec.bMech || sec.converged) {
        nextHint = `${gName} — ${gHint}`;
      } else if (coop2P) {
        nextHint = `Hana${gSolved ? " ✓" : ""}: ${gName} · Ren${bSolved ? " ✓" : ""}: ${bName}`;
      } else {
        const focusIsGirl = netRole ? (netRole === "host") : (activeChar === "girl");
        if (focusIsGirl) {
          nextHint = gSolved
            ? (netRole ? `Hana ✓ · Waiting on Ren: ${bName}` : `Hana ✓ · Swap [Tab] → Ren: ${bName}`)
            : `Hana · ${gName}: ${gHint}`;
        } else {
          nextHint = bSolved
            ? (netRole ? `Ren ✓ · Waiting on Hana: ${gName}` : `Ren ✓ · Swap [Tab] → Hana: ${gName}`)
            : `Ren · ${bName}: ${bHint}`;
        }
      }
      if (prevHud.coopHint !== nextHint) { prevHud.coopHint = nextHint; DOM.coopHint.textContent = nextHint; }
    }

    // 8. Harmony Synergy Combo Badge (#hud-combo)
    if (DOM.hudCombo) {
      const showCombo = gameStarted && !courseWon && !courseLost && (synergy.surgeActive || synergy.resonance >= 20 || synergy.combo >= 2);
      if (showCombo) {
        const mul = getSynergyMultiplier();
        const comboTxt = synergy.surgeActive
          ? `🔥 HARMONIC SURGE 3.0x (${synergy.surgeTimer.toFixed(1)}s)`
          : `✨ Harmony ${mul.toFixed(1)}x · ${synergy.combo}-Chain (${Math.round(synergy.resonance)}%)`;
        const comboCls = synergy.surgeActive
          ? "glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold text-amber-300 whitespace-nowrap danger-pulse"
          : "glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold text-sky-300 whitespace-nowrap";
        if (prevHud.comboShown !== true) { prevHud.comboShown = true; DOM.hudCombo.classList.remove("hidden"); }
        if (prevHud.comboTxt !== comboTxt) { prevHud.comboTxt = comboTxt; DOM.hudCombo.textContent = comboTxt; }
        if (prevHud.comboCls !== comboCls) { prevHud.comboCls = comboCls; DOM.hudCombo.className = comboCls; }
      } else if (prevHud.comboShown !== false) {
        prevHud.comboShown = false;
        DOM.hudCombo.classList.add("hidden");
      }
    }

    // 9. Biome Event Pill (Desert Solar Wind, Forest Anemo Gust, Ocean Surge!)
    if (DOM.hudEvent) {
      const viewCh = chars[activeChar] || chars.girl;
      const viewBiome = getCharBiome(viewCh);
      const showDesert = (coop2P ? currentBiome.hasDesert : viewBiome === "desert") && windState.phase !== "calm";
      const showForest = (coop2P ? currentBiome.hasForest : viewBiome === "forest") && forestGustState.phase !== "calm";
      const showOcean = (coop2P ? currentBiome.hasOcean : viewBiome === "ocean") && updraftState.phase !== "calm";
      if (gameStarted && !courseWon && !courseLost && showDesert) {
        const arrow = windState.dir > 0 ? "→" : "←";
        const tip = viewCh.key === "boy" ? "(Anchor F!)" : (viewCh.windShield > 0 ? "(Fennec Shielded)" : "(Brace / Dash F!)");
        const evTxt = windState.phase === "warn"
          ? `🌪 DESERT WIND ${arrow} ${tip}`
          : ((viewCh.key === "boy" && chars.boy.anchored) ? `🛡 ANCHOR SHIELDED ${arrow}` : `🌪 DESERT WIND ${arrow}`);
        const evCls = "glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold whitespace-nowrap " +
          ((viewCh.key === "boy" && chars.boy.anchored) ? "text-sky-300" : "text-amber-300 danger-pulse");
        if (prevHud.evShown !== true) { prevHud.evShown = true; DOM.hudEvent.classList.remove("hidden"); }
        if (prevHud.evTxt !== evTxt) { prevHud.evTxt = evTxt; DOM.hudEvent.textContent = evTxt; }
        if (prevHud.evCls !== evCls) { prevHud.evCls = evCls; DOM.hudEvent.className = evCls; }
      } else if (gameStarted && !courseWon && !courseLost && showForest) {
        const arrow = forestGustState.dir > 0 ? "→" : "←";
        const evTxt = forestGustState.phase === "warn"
          ? `🍃 ANEMO GUST ${arrow} (Brace on Ledges!)`
          : `🍃 ANEMO GUST ${arrow}`;
        const evCls = "glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold whitespace-nowrap text-emerald-300 danger-pulse";
        if (prevHud.evShown !== true) { prevHud.evShown = true; DOM.hudEvent.classList.remove("hidden"); }
        if (prevHud.evTxt !== evTxt) { prevHud.evTxt = evTxt; DOM.hudEvent.textContent = evTxt; }
        if (prevHud.evCls !== evCls) { prevHud.evCls = evCls; DOM.hudEvent.className = evCls; }
      } else if (gameStarted && !courseWon && !courseLost && showOcean) {
        const arrow = updraftState.dir > 0 ? "→" : "←";
        const evTxt = updraftState.phase === "warn"
          ? `🌊 OCEAN SURGE ${arrow} (Incoming Tide!)`
          : `🌊 OCEAN SURGE ${arrow} (Low-G + Tide!)`;
        const evCls = "glass-pill rounded-full px-3 py-1 text-[11px] font-extrabold whitespace-nowrap text-sky-300 danger-pulse";
        if (prevHud.evShown !== true) { prevHud.evShown = true; DOM.hudEvent.classList.remove("hidden"); }
        if (prevHud.evTxt !== evTxt) { prevHud.evTxt = evTxt; DOM.hudEvent.textContent = evTxt; }
        if (prevHud.evCls !== evCls) { prevHud.evCls = evCls; DOM.hudEvent.className = evCls; }
      } else if (prevHud.evShown !== false) {
        prevHud.evShown = false;
        DOM.hudEvent.classList.add("hidden");
      }
    }

    // 10. Befriended Animals & Active Blessing
    const frTxt = `${animalsBefriended}`;
    if (DOM.hudFriends && prevHud.frTxt !== frTxt) { prevHud.frTxt = frTxt; DOM.hudFriends.textContent = frTxt; }
    if (DOM.hudBlessing) {
      const fch = chars[activeChar] || chars.girl;
      const buffs = [];
      if (fch.speedBuff > 0)  buffs.push(`🦊 Speed ${fch.speedBuff.toFixed(0)}s`);
      if (fch.windShield > 0) buffs.push(`🦊 Wind Shield ${fch.windShield.toFixed(0)}s`);
      if (fch.iceGrip > 0)    buffs.push(`🐧 Ice-Grip ${fch.iceGrip.toFixed(0)}s`);
      if (fch.jumpBuff > 0)   buffs.push(`🦦 Jump+ ${fch.jumpBuff.toFixed(0)}s`);
      if (fch.flameTimer > 0) buffs.push(`🔥 Spirit Fire ${fch.flameTimer.toFixed(1)}s`);
      if (gameStarted && !courseWon && !courseLost && buffs.length > 0) {
        const blTxt = buffs.join(" · ");
        if (prevHud.blShown !== true) { prevHud.blShown = true; DOM.hudBlessing.classList.remove("hidden"); }
        if (prevHud.blTxt !== blTxt) { prevHud.blTxt = blTxt; DOM.hudBlessing.textContent = blTxt; }
      } else if (prevHud.blShown !== false) {
        prevHud.blShown = false;
        DOM.hudBlessing.classList.add("hidden");
      }
    }

    // 11. Genshin Contextual Interaction Prompt — throttled to 10Hz (0.1s), golden keycap on desktop & Tap crest on touch!
    promptScanAccum += dt > 0 ? dt : 0.2;
    if (promptScanAccum >= 0.10 && DOM.critterWrap && DOM.critterBtn) {
      promptScanAccum = 0;
      let promptHtml = null;
      if (gameStarted && !courseWon && !courseLost) {
        const checkOrder = coop2P ? [[chars.girl, "T"], [chars.boy, ","]] : [[chars[activeChar], "T"]];
        for (const [ch, keyLbl] of checkOrder) {
          const prefix = isCoarsePointer
            ? `<span class="t-star">✦</span> Tap:`
            : `<kbd class="t-kbd t-kbd-gold">${keyLbl}</kbd>`;
          const ex = findNearExtraInteract(ch);
          if (ex) {
            if (ex.sub === "dial") promptHtml = `${prefix} Cycle Prism Dial (${DIAL_NAMES[ex.ep.targetCol]})`;
            else if (ex.sub === "m1" || ex.sub === "m2") promptHtml = `${prefix} Rotate Twin Mirror 90°`;
            else if (ex.sub === "dance") promptHtml = `${prefix} Cheer on Dance Stage`;
            break;
          }
          const mir = findNearMirror(ch, 2.7);
          if (mir) {
            promptHtml = `${prefix} Rotate Crystal Mirror`;
            break;
          }
          const tm = findNearTotem(ch, 2.7);
          if (tm) {
            const hasFriend = critters.some((c) => c.befriended && Math.abs(c.baseY - tm.y) < 1.2 && Math.hypot(c.x - tm.x, c.z - tm.z) < 12.5);
            promptHtml = hasFriend
              ? `${prefix} Call Companion to Totem`
              : `${prefix} Befriend Animal for Totem`;
            break;
          }
          const cr = findNearCritter(ch, 3.6);
          if (cr) {
            const bt = BIOME_THEMES[cr.biome] || BIOME_THEMES.forest;
            promptHtml = cr.befriended
              ? `${prefix} Play with ${bt.animalName}`
              : `${prefix} Pet ${bt.animalName} · ${bt.animalPower}`;
            break;
          }
          const whoNeeded = (col) => col === "pink" ? "Hana (Pink Mark)" : (col === "blue" ? "Ren (Blue Mark)" : "Both Sync (Gold Mark)");
          const nearGate = gates.find((g) => g.openT < 0.85 && Math.abs(ch.y - g.y) < 3.5 && Math.hypot(ch.x - g.x, ch.z - g.z) < 5.6);
          if (nearGate) {
            promptHtml = `<span class="t-star">✦</span> ${whoNeeded(nearGate.color)} unlocks this ${nearGate.isSideGate ? "Vault Gate" : "Gate"}`;
            break;
          }
          const nearPlat = platforms.find((p) => !p.fallen && p.linkId && ((p.prefab === "drawbridge" && p.ext < 0.65) || (p.prefab === "coop_lift" && p.liftT < 0.45)) && Math.abs(ch.y - p.y) < 4.5 && Math.hypot(ch.x - p.x, ch.z - p.z) < 7.2);
          if (nearPlat) {
            promptHtml = `<span class="t-star">✦</span> ${whoNeeded(nearPlat.color)} powers this ${nearPlat.prefab === "drawbridge" ? "Drawbridge" : "Lift"}`;
            break;
          }
          const nearFan = fans.find((f) => (f.linkId || f.linkIds) && !f.active && Math.abs(ch.y - f.y) < 3.5 && Math.hypot(ch.x - f.x, ch.z - f.z) < 5.2);
          if (nearFan) {
            promptHtml = `<span class="t-star">✦</span> ${whoNeeded(nearFan.color)} powers this Wind Fan`;
            break;
          }
          const nearPt = portals.find((pt) => pt.linkId && !pt.active && Math.abs(ch.y - pt.a[1]) < 3.5 && Math.hypot(ch.x - pt.a[0], ch.z - pt.a[2]) < 5.2);
          if (nearPt) {
            promptHtml = `<span class="t-star">✦</span> ${whoNeeded(nearPt.color)} opens this Warp Portal`;
            break;
          }
        }
      }
      if (promptHtml) {
        if (prevHud.promptShown !== true) { prevHud.promptShown = true; DOM.critterWrap.classList.remove("hidden"); }
        if (prevHud.promptHtml !== promptHtml) { prevHud.promptHtml = promptHtml; DOM.critterBtn.innerHTML = promptHtml; }
      } else if (prevHud.promptShown !== false) {
        prevHud.promptShown = false;
        DOM.critterWrap.classList.add("hidden");
      }
    }

    // 12. 20Hz Circular Teyvat Minimap Radar
    drawMinimap(dt);
  }

  // =========================================================================
  // 8. INPUT HANDLING (SOLO-SWAP + 2P LOCAL + DUAL GAMEPADS + MOUSE + TOUCH)
  // =========================================================================
  const keys = {};

  function isOverlayOpen(id) {
    const el = document.getElementById(id);
    return !!(el && !el.classList.contains("hidden"));
  }
  function isModalOpen() {
    return isOverlayOpen("title-overlay") || isOverlayOpen("online-overlay")
        || isOverlayOpen("lose-overlay") || isOverlayOpen("win-overlay");
  }
  function setDrawerOpen(open) {
    if (!DOM.hudDrawer || !DOM.btnHudDrawer) return;
    DOM.hudDrawer.classList.toggle("hidden", !open);
    DOM.btnHudDrawer.classList.toggle("active-sky", open);
    if (DOM.gameWrap) DOM.gameWrap.classList.toggle("drawer-open", open);
    if (!open) syncHudLayout();
  }
  function clearHeldInputs() {
    for (const k in keys) keys[k] = false;
    touchDash = false;
    joyX = 0; joyY = 0;
    if (joyKnob) joyKnob.style.transform = "";
    gpMoveP1X = 0; gpMoveP1Z = 0; gpRunP1 = false;
    gpMoveP2X = 0; gpMoveP2Z = 0; gpRunP2 = false;
    gpCamYawDelta = 0; gpCamPitchDelta = 0; gpPeekHeld = false;
  }

  window.addEventListener("blur", clearHeldInputs);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearHeldInputs();
  });

  // Never leave DOM focus trapped on HUD/drawer buttons (prevents 2P Enter jump re-clicking Menu/Restart!)
  document.addEventListener("click", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest("#game-wrap button") : null;
    if (btn) btn.blur();
  });

  window.addEventListener("keydown", (e) => {
    if (!isEmbedGameVisible()) return;
    const k = e.code;
    const onlineOpen = isOverlayOpen("online-overlay");
    // Unified Escape handler: closes #online-overlay first (even from room-code input), else toggles HUD Drawer
    if (k === "Escape") {
      if (onlineOpen) {
        document.getElementById("online-overlay").classList.add("hidden");
        return;
      }
      if (gameStarted && !courseWon && !courseLost && DOM.hudDrawer) {
        setDrawerOpen(DOM.hudDrawer.classList.contains("hidden"));
      }
      return;
    }

    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    const modalOpen = isModalOpen();
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(k)) e.preventDefault();
    if (k === "Enter" && gameStarted && !courseWon && !courseLost && !modalOpen) e.preventDefault();

    if (!keys[k]) {
      // Title screen start shortcut (blocked when #online-overlay is open)
      if (!gameStarted) {
        if ((k === "Enter" || k === "Space") && !onlineOpen) {
          startGameRun(currentLevelIdx);
        }
        keys[k] = true;
        return;
      }
      // Block gameplay keys while #online-overlay modal is open
      if (onlineOpen) {
        keys[k] = true;
        return;
      }
      // Win / Lose modal shortcuts
      if (courseWon || courseLost) {
        if (k === "KeyR") {
          loadLevel(currentLevelIdx, false);
          showToast(`Restarted ${currentBiome.name}`);
        } else if (k === "Enter" || k === "Space") {
          if (courseLost) retryFromCheckpoint(false);
          else loadLevel((currentLevelIdx + 1) % LEVELS.length, false);
        }
        keys[k] = true;
        return;
      }
      // Visual / Audio toggles (allowed even with HUD Drawer open!)
      if (k === "KeyL") {
        toggleShading();
      } else if (k === "KeyO") {
        toggleOutline();
      } else if (k === "KeyM") {
        toggleSound();
      } else if (modalOpen) {
        keys[k] = true;
        return;
      } else if (k === "KeyR") {
        loadLevel(currentLevelIdx, false);
        showToast(`Restarted ${currentBiome.name}`);
      } else if (k === "Space") {
        const ch = coop2P ? chars.girl : chars[activeChar];
        if (ch.anchored) { ch.anchored = false; SFX.anchorOff(); }
        ch.jumpBuffer = 0.14;
      } else if (k === "Enter" || k === "Numpad0") {
        const ch = coop2P ? chars.boy : chars[activeChar];
        if (ch.anchored) { ch.anchored = false; SFX.anchorOff(); }
        ch.jumpBuffer = 0.14;
      } else if ((k === "Tab" || k === "KeyC") && !coop2P) {
        switchActiveChar();
      } else if (k === "KeyF") {
        triggerRoleAction(coop2P ? chars.girl : chars[activeChar]);
      } else if (k === "Slash") {
        if (coop2P) triggerRoleAction(chars.boy);
      } else if (k === "KeyG") {
        triggerTetherPull(coop2P ? chars.girl : chars[activeChar]);
      } else if (k === "Quote" || k === "Semicolon") {
        if (coop2P) triggerTetherPull(chars.boy);
      } else if (k === "KeyH") {
        triggerEmote(coop2P ? chars.girl : chars[activeChar]);
      } else if (k === "Period") {
        if (coop2P) triggerEmote(chars.boy);
      } else if (k === "KeyP") {
        triggerPing(coop2P ? chars.girl : chars[activeChar], null);
      } else if (k === "Digit1") {
        triggerPing(coop2P ? chars.girl : chars[activeChar], "LOOK_HERE");
      } else if (k === "Digit2") {
        triggerPing(coop2P ? chars.girl : chars[activeChar], "ANCHOR_NOW");
      } else if (k === "Digit3") {
        triggerPing(coop2P ? chars.girl : chars[activeChar], "SYNC_JUMP");
      } else if (k === "Digit4") {
        triggerPing(coop2P ? chars.girl : chars[activeChar], "HELP");
      } else if (k === "KeyT") {
        interactWithCritter(coop2P ? chars.girl : chars[activeChar]);
      } else if (k === "Comma" && coop2P) {
        interactWithCritter(chars.boy);
      }
    }
    keys[k] = true;
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });

  const btnCritterInteract = document.getElementById("btn-critter-interact");
  if (btnCritterInteract) {
    btnCritterInteract.addEventListener("click", () => {
      if (coop2P) {
        if (!interactWithCritter(chars.girl)) interactWithCritter(chars.boy);
      } else {
        interactWithCritter(chars[activeChar]);
      }
    });
  }

  let dragging = false, lastX = 0, lastY = 0;
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button === 1 && gameStarted && !courseWon && !courseLost && !isModalOpen()) {
      e.preventDefault();
      triggerPing(coop2P ? chars.girl : chars[activeChar], null);
      return;
    }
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

  // Touch virtual joystick (88x88 circular base, max travel 22px)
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
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width * 0.38);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height * 0.38);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    joyX = dx; joyY = dy;
    joyKnob.style.transform = `translate(${dx * 22}px, ${dy * 22}px)`;
  }
  document.getElementById("touch-jump").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (gameStarted && !courseWon && !courseLost) {
      const ch = chars[activeChar];
      if (ch.anchored) { ch.anchored = false; SFX.anchorOff(); }
      ch.jumpBuffer = 0.14;
    }
  });
  const touchDashEl = document.getElementById("touch-dash");
  touchDashEl.addEventListener("pointerdown", (e) => { e.preventDefault(); touchDash = true; });
  touchDashEl.addEventListener("pointerup", () => { touchDash = false; });
  touchDashEl.addEventListener("pointercancel", () => { touchDash = false; });
  touchDashEl.addEventListener("pointerleave", () => { touchDash = false; });
  document.getElementById("touch-swap").addEventListener("pointerdown", (e) => { e.preventDefault(); if (gameStarted && !courseWon && !courseLost) switchActiveChar(); });
  document.getElementById("touch-action").addEventListener("pointerdown", (e) => { e.preventDefault(); triggerRoleAction(chars[activeChar]); });
  document.getElementById("touch-rescue").addEventListener("pointerdown", (e) => { e.preventDefault(); triggerTetherPull(chars[activeChar]); });

  function toggleShading() {
    shadingMode = shadingMode === "unlit" ? "lit" : "unlit";
    const b = document.getElementById("btn-shading");
    b.textContent = shadingMode === "lit" ? "✦ Cel Lit" : "Unlit";
    b.classList.toggle("active-sky", shadingMode === "lit");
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
  if (DOM.tPartyGirl) DOM.tPartyGirl.addEventListener("click", () => { if (!coop2P && !netRole && activeChar !== "girl") switchActiveChar("girl"); });
  if (DOM.tPartyBoy) DOM.tPartyBoy.addEventListener("click", () => { if (!coop2P && !netRole && activeChar !== "boy") switchActiveChar("boy"); });
  if (DOM.tSkillBtn) DOM.tSkillBtn.addEventListener("click", () => triggerRoleAction(chars[activeChar]));
  if (DOM.tBurstBtn) DOM.tBurstBtn.addEventListener("click", () => triggerTetherPull(chars[activeChar]));
  document.getElementById("btn-coop").addEventListener("click", () => {
    coop2P = !coop2P;
    syncCharButtons();
    syncHudLayout();
    showToast(coop2P ? "2P Co-op: WASD=Hana, Arrows+Enter=Ren" : "Solo Swap: WASD + Tab to switch Hana & Ren");
  });
  document.getElementById("btn-shading").addEventListener("click", toggleShading);
  document.getElementById("btn-outline").addEventListener("click", toggleOutline);
  document.getElementById("btn-sound").addEventListener("click", toggleSound);
  document.getElementById("btn-reset").addEventListener("click", () => { loadLevel(currentLevelIdx, false); showToast(`Restarted ${currentBiome.name}`); });
  document.getElementById("btn-title").addEventListener("click", showTitleScreen);
  document.getElementById("btn-win-title").addEventListener("click", showTitleScreen);
  document.getElementById("btn-lose-title").addEventListener("click", showTitleScreen);
  document.getElementById("btn-lose-retry").addEventListener("click", () => loadLevel(currentLevelIdx, false));
  const cpBtnEl = document.getElementById("btn-lose-checkpoint");
  if (cpBtnEl) cpBtnEl.addEventListener("click", () => retryFromCheckpoint(false));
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
  function setGameModeState(nextMode, fromRemote = false) {
    const prevMode = gameMode;
    const prevMax = getModeMaxHearts();
    gameMode = VALID_MODES.has(nextMode) ? nextMode : "arcade";
    const newMax = getModeMaxHearts();
    if (!gameStarted) {
      hearts = newMax;
      timeLeft = getModeTimeLimit(currentBiome);
      starQuota = getModeStarQuota(currentBiome);
    } else if (prevMode !== gameMode) {
      const dmgTaken = prevMode === "cozy" ? 0 : Math.max(0, prevMax - hearts);
      hearts = Math.max(1, Math.min(newMax, newMax - dmgTaken));
      starQuota = getModeStarQuota(currentBiome);
      timeLeft = Math.min(timeLeft, getModeTimeLimit(currentBiome));
    }
    const isCozy = gameMode === "cozy";
    const isAbyssal = gameMode === "abyssal";
    const lbl = isCozy ? "✦ Cozy · Relaxed" : (isAbyssal ? "✦ Abyssal · 3 ♥" : "✦ Expedition · 5 ♥");
    for (const el of [document.getElementById("btn-gamemode"), document.getElementById("title-gamemode")]) {
      if (!el) continue;
      el.textContent = lbl;
      el.classList.toggle("active", gameMode === "arcade");
      el.classList.toggle("active-abyssal", isAbyssal);
      el.classList.toggle("active-emerald", isCozy);
    }
    refreshTitleBadges();
    syncHudLayout();
    if (!fromRemote && netRole) {
      sendNetEvent({ t: "ctrl", action: "mode", epoch: netRunEpoch, gm: gameMode });
    }
    updateHud();
  }
  function toggleGameMode() {
    const nextMode = gameMode === "arcade" ? "abyssal" : (gameMode === "abyssal" ? "cozy" : "arcade");
    setGameModeState(nextMode, false);
    showToast(nextMode === "cozy"
      ? "🌿 Cozy Mode: Infinite hearts — falls & hits return you to the Sector Checkpoint (-50% Synergy)!"
      : nextMode === "abyssal"
        ? "🔥 Abyssal Mode: 3 ♥, 0.80× clock, ruthless hazards & 1.35× score bonus!"
        : "✦ Expedition Mode: 5 shared ♥, tight clocks, Genshin Stamina & Guardian Shockwaves!");
  }
  const btnGamemode = document.getElementById("btn-gamemode");
  if (btnGamemode) btnGamemode.addEventListener("click", toggleGameMode);
  const titleGamemode = document.getElementById("title-gamemode");
  if (titleGamemode) titleGamemode.addEventListener("click", toggleGameMode);
  if (DOM.btnHudDrawer && DOM.hudDrawer) {
    DOM.btnHudDrawer.addEventListener("click", () => {
      setDrawerOpen(DOM.hudDrawer.classList.contains("hidden"));
    });
  }
  const btnShufflePuzzles = document.getElementById("btn-shuffle-puzzles");
  if (btnShufflePuzzles) {
    btnShufflePuzzles.addEventListener("click", () => {
      rebuildLevels(puzzleSeed + 1);
      loadLevel(currentLevelIdx, true);
      const nDeals = MECHANIC_SPECS.length;
      const seedEl = document.getElementById("title-puzzle-seed");
      if (seedEl) seedEl.textContent = `360-Puzzle Codex · 30 Mechanics per Level · Deal #${puzzleSeed + 1}/${nDeals}`;
      SFX.unlock();
      showToast(`🎲 Shuffled 30 Mechanics per Level (Deal #${puzzleSeed + 1}/${nDeals} of 360-Puzzle Codex)!`);
    });
  }

  // --- DUAL HTML5 GAMEPAD API POLLING (ZERO-GC PER FRAME: Pad 0 -> Active/Hana, Pad 1 -> Ren) ---
  const gpPrevMasks = new Uint32Array(2);
  const gpSlotIdx = new Int16Array([-1, -1]);
  const gpStickOut = new Float32Array(2);
  let gpMoveP1X = 0, gpMoveP1Z = 0, gpRunP1 = false;
  let gpMoveP2X = 0, gpMoveP2Z = 0, gpRunP2 = false;
  let gpCamYawDelta = 0, gpCamPitchDelta = 0, gpPeekHeld = false;

  function gpDeadzone(rx, ry, dz = 0.18) {
    const len = Math.hypot(rx, ry);
    if (len <= dz || !Number.isFinite(len)) { gpStickOut[0] = 0; gpStickOut[1] = 0; return gpStickOut; }
    const norm = Math.min(1.0, (len - dz) / (0.95 - dz));
    const sc = norm / len;
    gpStickOut[0] = rx * sc;
    gpStickOut[1] = ry * sc;
    return gpStickOut;
  }
  function gpBtnDown(pad, i) {
    const b = pad.buttons && pad.buttons[i];
    if (!b) return false;
    return typeof b === "number" ? b > 0.45 : (!!b.pressed || b.value > 0.45);
  }
  function pollGamepads(dt) {
    gpMoveP1X = 0; gpMoveP1Z = 0; gpRunP1 = false;
    gpMoveP2X = 0; gpMoveP2Z = 0; gpRunP2 = false;
    gpCamYawDelta = 0; gpCamPitchDelta = 0; gpPeekHeld = false;
    if (typeof navigator === "undefined" || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    if (!pads || !pads.length) return;

    // Validate slot assignments & assign newly connected pads cleanly
    for (let s = 0; s < 2; s++) {
      const idx = gpSlotIdx[s];
      if (idx >= 0 && (!pads[idx] || pads[idx].connected === false)) {
        gpSlotIdx[s] = -1;
        gpPrevMasks[s] = 0;
      }
    }
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p || p.connected === false) continue;
      if (gpSlotIdx[0] === i || gpSlotIdx[1] === i) continue;
      if (gpSlotIdx[0] === -1) { gpSlotIdx[0] = i; gpPrevMasks[0] = 0; }
      else if (gpSlotIdx[1] === -1) { gpSlotIdx[1] = i; gpPrevMasks[1] = 0; }
    }

    const modalOpen = isModalOpen();
    for (let s = 0; s < 2; s++) {
      const idx = gpSlotIdx[s];
      if (idx < 0) continue;
      const pad = pads[idx];
      if (!pad) continue;

      let mask = 0;
      for (let b = 0; b < 16; b++) if (gpBtnDown(pad, b)) mask |= (1 << b);
      const prev = gpPrevMasks[s];
      const rising = mask & ~prev;
      gpPrevMasks[s] = mask;

      // Start (9) toggles Menu Drawer or dismisses Online modal
      if (rising & (1 << 9)) {
        if (isOverlayOpen("online-overlay")) {
          document.getElementById("online-overlay").classList.add("hidden");
        } else if (!gameStarted) {
          startGameRun(currentLevelIdx);
        } else if (!courseWon && !courseLost && DOM.hudDrawer) {
          setDrawerOpen(DOM.hudDrawer.classList.contains("hidden"));
        }
        continue;
      }
      // A (0) on Title/Win/Lose overlays confirms cleanly
      if (rising & (1 << 0)) {
        if (!gameStarted && !isOverlayOpen("online-overlay")) { startGameRun(currentLevelIdx); continue; }
        if (courseLost) { retryFromCheckpoint(false); continue; }
        if (courseWon) { loadLevel((currentLevelIdx + 1) % LEVELS.length, false); continue; }
      }
      if (!gameStarted || courseWon || courseLost || modalOpen) continue;

      const ch = s === 0 ? (coop2P ? chars.girl : chars[activeChar]) : chars.boy;
      const axes = pad.axes || [];
      const ls = gpDeadzone(axes[0] || 0, axes[1] || 0);
      let mx = ls[0], mz = ls[1];
      if (mask & (1 << 14)) mx -= 1;
      if (mask & (1 << 15)) mx += 1;
      if (mask & (1 << 12)) mz -= 1;
      if (mask & (1 << 13)) mz += 1;
      const runHeld = (mask & (1 << 6)) !== 0; // LT = Sprint

      if (s === 0) { gpMoveP1X = mx; gpMoveP1Z = mz; gpRunP1 = runHeld; }
      else         { gpMoveP2X = mx; gpMoveP2Z = mz; gpRunP2 = runHeld; }

      // Right-stick camera orbit
      const rs = gpDeadzone(axes[2] || 0, axes[3] || 0);
      if (rs[0] !== 0) gpCamYawDelta -= rs[0] * 2.5 * dt;
      if (rs[1] !== 0) gpCamPitchDelta += rs[1] * 1.6 * dt;

      // Select (8) = Partner Peek PiP
      if (mask & (1 << 8)) gpPeekHeld = true;
      // A (0) = Jump
      if (rising & (1 << 0)) {
        if (ch.anchored) { ch.anchored = false; SFX.anchorOff(); }
        ch.jumpBuffer = 0.14;
      }
      // X (2) or RT (7) = Dash / Anchor
      if (rising & ((1 << 2) | (1 << 7))) triggerRoleAction(ch);
      // Y (3) or LB (4) = Tether Rescue / Pull
      if (rising & ((1 << 3) | (1 << 4))) triggerTetherPull(ch);
      // B (1) = Contextual Interact/Pet, else Wave Emote!
      if (rising & (1 << 1)) {
        if (!interactWithCritter(ch)) triggerEmote(ch);
      }
      // RB (5) = Smart 3D Ping
      if (rising & (1 << 5)) triggerPing(ch, null);
      // L3 (10) = Solo Swap
      if ((rising & (1 << 10)) && !coop2P && s === 0) switchActiveChar();
    }
  }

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

  function isGuardedByBarrier(obj) {
    return !!(obj && obj.guardBarrier && !obj.guardBarrier.broken);
  }

  function stepCharacter(ch, inX, inZ, dashing, dt) {
    if (ch.invulnTimer > 0) ch.invulnTimer = Math.max(0, ch.invulnTimer - dt);
    if (ch.hurtFlashTimer > 0) ch.hurtFlashTimer = Math.max(0, ch.hurtFlashTimer - dt);
    if (ch.dashCd > 0) ch.dashCd = Math.max(0, ch.dashCd - dt);
    if (ch.dashTimer > 0) ch.dashTimer = Math.max(0, ch.dashTimer - dt);
    if (ch.fanLockTimer > 0) ch.fanLockTimer = Math.max(0, ch.fanLockTimer - dt);
    if (ch.portalCd > 0) ch.portalCd = Math.max(0, ch.portalCd - dt);

    const inLen = Math.hypot(inX, inZ);
    if (inLen > 1) { inX /= inLen; inZ /= inLen; }
    const sinC = Math.sin(camYaw), cosC = Math.cos(camYaw);
    const moveX = inX * cosC + inZ * sinC;
    const moveZ = -inX * sinC + inZ * cosC;

    // Genshin Stamina: Sprint drains 22/s while moving; exhaustion locks sprint until recovered to >= 25
    const activeSprint = gameStarted && !courseWon && !courseLost
      && dashing && !ch.staminaExhausted && ch.stamina > 0
      && inLen > 0.1 && !ch.anchored && ch.dashTimer <= 0;
    if (activeSprint) {
      ch.stamina = Math.max(0, ch.stamina - 22.0 * dt);
      ch.staminaFade = 0.75;
      if (ch.stamina <= 0.01) {
        ch.stamina = 0;
        ch.staminaExhausted = true;
        ch.staminaRegenDelay = 0.45;
        SFX.staminaEmpty();
      }
    }
    ch.dashing = activeSprint || ch.dashTimer > 0;
    const isGirl = ch.key === "girl";

    const charBiome = getCharBiome(ch);
    if (ch.speedBuff > 0) ch.speedBuff = Math.max(0, ch.speedBuff - dt);
    if (ch.windShield > 0) ch.windShield = Math.max(0, ch.windShield - dt);
    if (ch.iceGrip > 0) ch.iceGrip = Math.max(0, ch.iceGrip - dt);
    if (ch.jumpBuff > 0) ch.jumpBuff = Math.max(0, ch.jumpBuff - dt);

    let platFriction = (BIOME_THEMES[charBiome] && BIOME_THEMES[charBiome].friction) || 38.0;
    if (charBiome === "arctic") {
      platFriction = ch.iceGrip > 0 ? 26.0 : (gameMode === "abyssal" ? 4.2 : (gameMode === "cozy" ? 7.2 : 5.0));
    }

    if (ch.anchored) {
      // Heavy Anchor Stance: locked solidly in place against ice, wind, and knockback
      ch.vx = 0;
      ch.vz = 0;
    } else if (ch.dashTimer > 0) {
      // Preserve Slingshot Air-Dash burst momentum with subtle steering
      ch.vx += moveX * 6.0 * dt;
      ch.vz += moveZ * 6.0 * dt;
      if (Math.random() < 0.75) {
        pushParticle(
          ch.x + (Math.random() - 0.5) * 0.28, ch.y + 0.65 + (Math.random() - 0.5) * 0.25, ch.z + (Math.random() - 0.5) * 0.28,
          (Math.random() - 0.5) * 1.4, 0.35 + Math.random() * 0.55, (Math.random() - 0.5) * 1.4,
          0.42, 0.26, chars.boy.anchored ? [1.0, 0.92, 0.62] : [1.0, 0.80, 0.89], 1.2, 0.35, "wisp"
        );
      }
    } else if (ch.fanLockTimer > 0) {
      // Preserve Wind Fan vault arc with light mid-air steering
      ch.vx += moveX * 9.5 * dt;
      ch.vz += moveZ * 9.5 * dt;
      if (Math.random() < 0.55) {
        pushParticle(
          ch.x + (Math.random() - 0.5) * 0.32, ch.y + 0.4 + (Math.random() - 0.5) * 0.2, ch.z + (Math.random() - 0.5) * 0.32,
          (Math.random() - 0.5) * 1.3, 0.6 + Math.random() * 0.9, (Math.random() - 0.5) * 1.3,
          0.48, 0.26, [0.66, 0.98, 0.92], 0.8, 0.45, "wisp"
        );
      }
    } else {
      const surgeSpdMul = synergy.surgeActive ? 1.18 : 1.0;
      const speedMulBuff = Math.min(1.38, (ch.speedBuff > 0 ? 1.22 : 1.0) * surgeSpdMul);
      const maxSpeed = (isGirl ? (activeSprint ? 9.6 : 6.8) : (activeSprint ? 8.9 : 6.3)) * speedMulBuff;
      const airAccel = isGirl ? 22.0 : 17.5;
      const accel = ch.grounded ? platFriction : airAccel;
      const blend = Math.min(1, accel * dt);
      ch.vx += (moveX * maxSpeed - ch.vx) * blend;
      ch.vz += (moveZ * maxSpeed - ch.vz) * blend;
      if ((ch.speedBuff > 0 || synergy.surgeActive) && ch.grounded && Math.hypot(ch.vx, ch.vz) > 2.5 && Math.random() < 0.25) {
        pushParticle(
          ch.x + (Math.random() - 0.5) * 0.24, ch.y + 0.28, ch.z + (Math.random() - 0.5) * 0.24,
          (Math.random() - 0.5) * 1.1, 0.45 + Math.random() * 0.65, (Math.random() - 0.5) * 1.1,
          0.55, 0.22, synergy.surgeActive ? [1.0, 0.93, 0.66] : [1.0, 0.85, 0.92], 1.4, 0.55, "petal"
        );
      }
    }

    // 4-Biome Dynamic Environmental Hazards
    const hazardMul = getModeHazardMul();
    // Desert Solar Sandstorm (16.0 base, 1.15x mid-air; Anchor or Fennec Shield protects!)
    if (gameStarted && !courseWon && !courseLost && currentBiome.hasDesert && charBiome === "desert" && windState.phase === "gust" && !ch.anchored && ch.windShield <= 0) {
      const airMul = ch.grounded ? 1.0 : 1.15;
      const windForce = (chars.boy.anchored ? 2.4 : 16.0) * hazardMul * airMul;
      ch.vx += windState.dir * windForce * dt;
    }
    // Forest Anemo Gust Bursts on elevated/exposed spans (11.5 base; Anchor protects!)
    if (gameStarted && !courseWon && !courseLost && currentBiome.hasForest && charBiome === "forest" && forestGustState.phase === "gust" && !ch.anchored) {
      const pRef = ch.onPlatform;
      const isExposedSpan = !ch.grounded
        || (pRef && (pRef.prefab === "crumble_ledge" || pRef.prefab === "mover_platform" || pRef.prefab === "wood_bridge" || pRef.prefab === "drawbridge"))
        || (ch.y >= (ch.spawn[1] + 1.2));
      if (isExposedSpan) {
        const gustForce = (chars.boy.anchored ? 1.8 : 11.5) * hazardMul;
        ch.vx += forestGustState.dir * gustForce * dt;
      }
    }
    // Ocean Surging Currents lateral tide push (12.5 base during surge; Anchor protects!)
    if (gameStarted && !courseWon && !courseLost && currentBiome.hasOcean && charBiome === "ocean" && updraftState.active && !ch.anchored && ch.fanLockTimer <= 0) {
      const surgeForce = (chars.boy.anchored ? 2.0 : 12.5) * hazardMul;
      ch.vx += updraftState.dir * surgeForce * dt;
    }

    const hSpeed = Math.hypot(ch.vx, ch.vz);
    if (hSpeed > 0.35 && !ch.anchored) {
      const targetYaw = Math.atan2(ch.vx, ch.vz);
      let diff = targetYaw - ch.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ch.yaw += diff * Math.min(1, 14 * dt);
      if (ch.grounded && activeSprint && Math.random() < 0.3) {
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
      const surgeJmpMul = synergy.surgeActive ? 1.12 : 1.0;
      const jumpMul = Math.min(1.22, (ch.jumpBuff > 0 ? 1.12 : 1.0) * surgeJmpMul);
      if (ch.coyoteTimer > 0) {
        // Single jump from ground/coyote is ALWAYS 0 stamina!
        ch.vy = 10.8 * jumpMul; ch.grounded = false; ch.coyoteTimer = 0; ch.jumpsLeft = 1; ch.jumpBuffer = 0;
        ch.squashY = 1.22; ch.squashXZ = 0.86;
        SFX.jump();
        spawnParticles(ch.x, ch.y + 0.08, ch.z, 6, ch.jumpBuff > 0 ? [0.56, 0.96, 1.0] : [0.96, 0.96, 0.98], 2.0, 1.3);
      } else if (ch.jumpsLeft > 0) {
        // Air double-jump costs 18 Genshin Stamina
        if (!consumeStamina(ch, 18)) {
          ch.jumpBuffer = 0;
        } else {
          ch.vy = 8.4 * jumpMul; ch.jumpsLeft = 0; ch.jumpBuffer = 0; ch.flipAngle = Math.PI * 2;
          ch.squashY = 1.20; ch.squashXZ = 0.86;
          SFX.doubleJump();
          spawnParticles(ch.x, ch.y + 0.3, ch.z, 6, [0.84, 0.98, 0.94], 2.8, 1.7);
          spawnParticles(ch.x, ch.y + 0.3, ch.z, 4, [1.0, 0.93, 0.66], 2.5, 2.0);
        }
      }
    }

    const prevY = ch.y;
    // Ocean Regional Event: Surging Currents reduce gravity to 24.5 on Ocean terrain
    const grav = (gameStarted && ch.fanLockTimer <= 0 && currentBiome.hasOcean && charBiome === "ocean" && updraftState.active) ? 24.5 : 31.0;
    ch.vy = Math.max(-30.0, ch.vy - grav * dt);
    ch.x += ch.vx * dt;
    ch.y += ch.vy * dt;
    ch.z += ch.vz * dt;

    // 3-Axis 1:1 WYSIWYG Anti-Clipping Collision Solver (ZERO Invisible Barriers!)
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

      if (ch.vy <= 0 && prevY >= topY - 0.34 && ch.y <= topY + 0.08) {
        if (Math.abs(ch.x - cx) <= halfW + 0.24 && Math.abs(ch.z - cz) <= halfD + 0.24) {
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
      // Smooth auto-step-up onto walkable terraced staircases (step height <= 0.68m!) & mid-air ledge mantle (<= 0.52m!)
      if (isPlat && ((wasGrounded && ch.vy <= 0.5 && topY > ch.y + 0.02 && topY - ch.y <= 0.68)
        || (!wasGrounded && ch.vy <= 2.2 && topY > ch.y + 0.02 && topY - ch.y <= 0.52))) {
        ch.y = topY;
        ch.vy = 0;
        ch.grounded = true;
        ch.onPlatform = platRef;
        bestShadowY = topY;
        if (!wasGrounded) { ch.squashY = 0.86; ch.squashXZ = 1.12; }
        return "top";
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
        if (p.fallen || Math.abs(p.z - ch.z) > 22 || Math.abs(p.x - ch.x) > 40) continue;
        if (p.prefab === "drawbridge" && p.ext < 0.20) continue;
        const curSz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
        resolveBox(p.x, p.y, p.y - p.sy, p.z, p.sx * 0.5, curSz * 0.5, true, p);
      }
      const isRemoteForHint = !!netRole && ((netRole === "host" && ch.key === "boy") || (netRole === "guest" && ch.key === "girl"));
      const notifyPartnerLock = (msg, col) => {
        if (isRemoteForHint) return;
        if (gameStarted && barrierHintCd <= 0) {
          barrierHintCd = 2.4;
          SFX.bump();
          spawnParticles(ch.x, ch.y + 1.1, ch.z, 10, col || LINK_COLORS.gold, 2.8, 2.2);
          showToast(msg);
        }
      };

      // 0. 1:1 WYSIWYG Sculpted Hills & Gate Flanks (IB-01/02: exact visible height, walkable on top, ZERO sky extensions!)
      for (const nw of naturalWalls) {
        if (nw.isVista) continue; // Distant skyline silhouettes never collide
        if (Math.abs(nw.z - ch.z) > nw.sz * 0.5 + 4 || Math.abs(nw.x - ch.x) > nw.sx * 0.5 + 4) continue;
        resolveBox(nw.x, nw.y + nw.sy, nw.y, nw.z, nw.sx * 0.5, nw.sz * 0.5, true, null);
      }

      // 1. 1:1 WYSIWYG 3.2m Sculpted Ruin Seal Gates (IB-04: exact g.sx * 0.5, 3.2m tall, 0.34m half-depth, ZERO wings/sky wall!)
      const GATE_H = 3.2;
      for (const g of gates) {
        const curH = GATE_H * (1.0 - g.openT);
        if (curH > 0.25 && Math.abs(g.z - ch.z) < 8 && Math.abs(g.x - ch.x) < 22) {
          const hitG = resolveBox(g.x, g.y + curH, g.y, g.z, g.sx * 0.5, 0.34, false, null);
          if (hitG === "side") {
            notifyPartnerLock("✦ Ruin Seal Arch locked! Have your partner solve their linked trial to dispel it!", LINK_COLORS[g.color]);
          }
        }
      }

      // 2. 1:1 WYSIWYG Cracked Crystal / Boulder Barriers (IB-09: exact 2.3m height, 0.46 half-depth, walkable!)
      for (const br of barriers) {
        if (br.broken || Math.abs(br.z - ch.z) > 8 || Math.abs(br.x - ch.x) > 20) continue;
        const dxB = Math.max(0, Math.abs(ch.x - br.x) - br.sx * 0.5);
        const dzB = Math.max(0, Math.abs(ch.z - br.z) - br.sz * 0.46);
        const nearB = (dxB * dxB + dzB * dzB) < (PLAYER_R + 0.25) * (PLAYER_R + 0.25) && ch.y < br.y + 2.4 && ch.y + PLAYER_H > br.y;
        if (nearB && ch.key === "girl" && ch.dashTimer > 0 && (br.role === "girl" || br.role === "any")) {
          br.broken = true;
          camShake = Math.max(camShake, 0.24);
          SFX.shatter();
          spawnParticles(br.x, br.y + 1.1, br.z, 28, LINK_COLORS[br.color] || LINK_COLORS.pink, 5.2, 4.4);
          showToast("💎 Hana's Slingshot Dash shattered the Crystal Barrier!");
          continue;
        }
        const hitB = resolveBox(br.x, br.y + 2.3, br.y, br.z, br.sx * 0.5, br.sz * 0.46, true, null);
        if (hitB === "side") {
          notifyPartnerLock(
            br.role === "girl"
              ? "💎 Sealed by Cracked Crystal! Hana must Slingshot-Dash (F) into it to shatter!"
              : "🪨 Sealed by Cracked Boulder! Ren must Anchor-Slam (F) near it to smash!",
            LINK_COLORS[br.color]
          );
        }
      }

      // 3. Pushable Heavy Rune Crates (IB-10: exact 1:1 crate collider, ZERO 6.5m cage — push gated cleanly by guardian barrier!)
      for (const cr of crates) {
        if (Math.abs(cr.z - ch.z) > 8 || Math.abs(cr.x - ch.x) > 20) continue;
        const hitC = resolveBox(cr.x, cr.y + cr.h, cr.y, cr.z, cr.half, cr.half, true, cr.onPlatform || null);
        if (hitC === "side" && !ch.anchored) {
          if (isGuardedByBarrier(cr)) {
            const br = cr.guardBarrier;
            notifyPartnerLock(
              br.role === "girl"
                ? "🔒 Crate Sealed! Hana must shatter the Pink Cracked Crystal (F-Dash) first!"
                : "🔒 Crate Sealed! Ren must smash the Blue Cracked Boulder (F-Anchor Slam) first!",
              LINK_COLORS[br.color]
            );
            continue;
          }
          const dcx = cr.x - ch.x, dcz = cr.z - ch.z;
          const pushSpeed = ch.key === "boy" ? 5.4 : 3.8;
          const dt60 = Math.min(2.0, dt * 60.0);
          if (Math.abs(dcx) > Math.abs(dcz)) {
            const dir = Math.sign(dcx) || 1;
            if (Math.sign(moveX) === dir || Math.abs(ch.vx) > 0.2) {
              cr.vx = dir * pushSpeed;
              cr.x += dir * 0.04 * dt60;
            }
          } else {
            const dir = Math.sign(dcz) || 1;
            if (Math.sign(moveZ) === dir || Math.abs(ch.vz) > 0.2) {
              cr.vz = dir * pushSpeed;
              cr.z += dir * 0.04 * dt60;
            }
          }
        }
      }
      // Solid Biome Props (micro-tightened 0.36*s trunks, 0.48*s ruins), Cute Chibi Animals & Rune Pillars
      for (const pr of props) {
        if (pr.noCollide || Math.abs(pr.z - ch.z) > 8 || Math.abs(pr.x - ch.x) > 20) continue;
        const trunkR = (pr.prefab === "desert_ruin" || pr.meshKey === "desert_ruin") ? 0.48 * pr.s : 0.36 * pr.s;
        resolveCyl(pr.x, pr.z, pr.y, pr.y + 2.2 * pr.s, trunkR);
      }
      for (const cr of critters) {
        if (Math.abs(cr.z - ch.z) > 8 || Math.abs(cr.x - ch.x) > 20) continue;
        resolveCyl(cr.x, cr.z, cr.baseY, cr.baseY + 0.95 * cr.s, 0.34 * cr.s);
      }
      for (const rp of runePillars) {
        if (Math.abs(rp.z - ch.z) > 8 || Math.abs(rp.x - ch.x) > 20) continue;
        resolveCyl(rp.x, rp.z, rp.y, rp.y + 1.28, 0.36);
      }
      for (const br of beamRelays) {
        if (Math.abs(br.z - ch.z) > 10 || Math.abs(br.x - ch.x) > 20) continue;
        resolveCyl(br.x, br.z, br.y, br.y + 1.45, 0.48);
        resolveCyl(br.rx, br.rz, br.y, br.y + 1.35, 0.42);
      }
      // Goal Arch Pillars + Overhead Beam
      if (Math.abs(goalPos[0] - ch.x) < 20 && Math.abs(goalPos[2] - ch.z) < 12) {
        resolveCyl(goalPos[0] - 2.6, goalPos[2], goalPos[1], goalPos[1] + 3.8, 0.30);
        resolveCyl(goalPos[0] + 2.6, goalPos[2], goalPos[1], goalPos[1] + 3.8, 0.30);
        resolveBox(goalPos[0], goalPos[1] + 4.0, goalPos[1] + 3.35, goalPos[2], 2.9, 0.26, false, null);
      }

      // Patrolling Biome Guardians (tight per-asset radius * 0.92, sharper 14.5/6.4 knockback!)
      const OBSTACLE_NAMES = {
        forest: "a grumpy Chestnut",
        desert: "a Jewel Beetle",
        arctic: "a Snow Yeti",
        ocean:  "a Pufferfish",
      };
      for (const bp of bumpers) {
        if (Math.abs(bp.z - ch.z) > 8 || Math.abs(bp.x - ch.x) > 20) continue;
        const bpR = (WORLD_MESHES[bp.meshKey]?.radius || 0.68) * 0.92;
        const hit = resolveCyl(bp.x, bp.z, bp.y, bp.y + 1.25, bpR);
        if (hit) {
          if (bp.stunTimer > 0) {
            continue;
          }
          if (ch.anchored) {
            bp.stunTimer = 3.2;
            bp.wavePhase = "idle";
            bp.waveRadius = 0;
            SFX.stun();
            recordSynergy("tether_bumper_stun");
            camShake = Math.max(camShake, 0.16);
            spawnParticles(bp.x, bp.y + 0.8, bp.z, 18, LINK_COLORS.blue, 4.2, 3.0);
            showToast(`⚓ Ren's Anchor Shield deflected & stunned ${OBSTACLE_NAMES[bp.biome] || "the guardian"}!`);
            continue;
          }
          const dx = ch.x - bp.x, dz = ch.z - bp.z, d = Math.hypot(dx, dz) || 1;
          ch.vx = (dx / d) * 14.5;
          ch.vz = (dz / d) * 14.5;
          ch.vy = Math.max(ch.vy, 6.4);
          if (gameStarted && !courseWon && !courseLost && ch.invulnTimer <= 0) {
            damageTeam(ch, `Bonked by ${OBSTACLE_NAMES[bp.biome] || "a guardian"}!`, false);
          } else {
            SFX.bump();
          }
        }
      }

      // Bounce Pads
      for (const b of bounces) {
        if (Math.abs(b.z - ch.z) > 6 || Math.abs(b.x - ch.x) > 12) continue;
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
        if (!fan.active || Math.abs(fan.z - ch.z) > 6 || Math.abs(fan.x - ch.x) > 12) continue;
        const d = Math.hypot(ch.x - fan.x, ch.z - fan.z);
        if (d < 1.18 && ch.y >= fan.y - 0.15 && ch.y <= fan.y + 1.65 && ch.fanLockTimer <= 0.08) {
          ch.y = Math.max(ch.y, fan.y + 0.45);
          ch.vx = fan.vx;
          ch.vy = fan.vy;
          ch.vz = fan.vz;
          ch.grounded = false;
          ch.anchored = false;
          ch.jumpsLeft = 1;
          ch.fanLockTimer = fan.lockTime || 0.78;
          ch.flipAngle = Math.PI * 2;
          ch.squashY = 1.32; ch.squashXZ = 0.78;
          SFX.fan();
          spawnParticles(fan.x, fan.y + 0.5, fan.z, 18, [0.72, 0.96, 1.0], 4.2, 5.4);
        }
      }

      // Paired Co-op Warp Portals (including bidirectional Sector 11 <-> Sector 12 Grand Convergence Portals!)
      if (gameStarted && !courseWon && !courseLost && ch.portalCd <= 0) {
        for (const pt of portals) {
          if (!pt.active) continue;
          const dA = Math.hypot(ch.x - pt.a[0], ch.z - pt.a[2]);
          const dB = Math.hypot(ch.x - pt.b[0], ch.z - pt.b[2]);
          let dest = null, src = null, goingBack = false;
          if (dA < 1.35 && Math.abs(ch.y - pt.a[1]) < 1.8) { src = pt.a; dest = pt.b; }
          else if (!pt.oneWay && dB < 1.35 && Math.abs(ch.y - pt.b[1]) < 1.8) { src = pt.b; dest = pt.a; goingBack = true; }
          if (dest) {
            const crossRealm = Math.abs(dest[0] - ch.x) > 50.0;
            ch.x = dest[0]; ch.y = dest[1] + 0.35; ch.z = dest[2];
            ch.vx = 0; ch.vz = 0; ch.vy = 2.6;
            ch.grounded = false; ch.anchored = false; ch.jumpsLeft = 2;
            ch.portalCd = 1.65;
            ch.squashY = 1.26; ch.squashXZ = 0.80;
            if (crossRealm) {
              ch.spawn = [dest[0], dest[1] + 0.1, dest[2]];
              ch.lastSafePos = [dest[0], dest[1], dest[2]];
              if (!coop2P && ch.key === activeChar) {
                camTargetX = dest[0]; camTargetY = dest[1] + 1.5; camTargetZ = dest[2];
              }
            }
            SFX.portal();
            const pCol = LINK_COLORS[pt.color] || LINK_COLORS.gold;
            spawnParticles(src[0], src[1] + 1.1, src[2], 18, pCol, 4.0, 3.2);
            spawnParticles(dest[0], dest[1] + 1.1, dest[2], 24, pCol, 4.6, 3.8);
            const pMsg = goingBack ? (pt.backMsg || pt.msg) : pt.msg;
            if (pMsg) showToast(`🌀 ${pMsg}`);
            break;
          }
        }
      }
    }
    ch.shadowY = bestShadowY;

    // Genshin Stamina Ground Regeneration (34/s * modeMul * surge * anchor; 0.45s delay after exhaustion, clears at >= 25)
    if (ch.grounded && !activeSprint && ch.dashTimer <= 0) {
      if (ch.staminaRegenDelay > 0) {
        ch.staminaRegenDelay = Math.max(0, ch.staminaRegenDelay - dt);
      } else if (ch.stamina < ch.maxStamina) {
        const rate = 34.0 * getModeStaminaMul() * (synergy.surgeActive ? 1.18 : 1.0) * (ch.anchored ? 1.15 : 1.0);
        ch.stamina = Math.min(ch.maxStamina, ch.stamina + rate * dt);
        if (ch.staminaExhausted && ch.stamina >= 25.0) ch.staminaExhausted = false;
      }
    }
    if (ch.stamina >= ch.maxStamina - 0.1 && !ch.staminaExhausted) {
      ch.staminaFade = Math.max(0, (ch.staminaFade || 0) - dt);
    } else {
      ch.staminaFade = 0.75;
    }

    // Auto-save Sector Courtyard & Sanctuary Milestone Checkpoints (Sanctuary + Reunion grant +1 ♥; Sector Courtyards have noHeal: true)
    if (gameStarted && ch.grounded && currentBiome.milestoneZones) {
      for (const mz of currentBiome.milestoneZones) {
        if (ch.z >= mz.zMin && ch.z <= mz.zMax) {
          const hk = `${ch.key}_${mz.idx}`;
          if (!visitedHubs.has(hk)) {
            visitedHubs.add(hk);
            ch.spawn = [ch.x, ch.y + 0.1, (mz.zMin + mz.zMax) * 0.5 + 1.0];
            const teamHubKey = `team_${mz.idx}`;
            let healed = false;
            if (!mz.noHeal && !visitedHubs.has(teamHubKey)) {
              visitedHubs.add(teamHubKey);
              const maxH = getModeMaxHearts();
              if (hearts < maxH) { hearts = Math.min(maxH, hearts + 1); healed = true; }
            }
            SFX.hubCheck();
            spawnParticles(ch.x, ch.y + 1.0, ch.z, mz.noHeal ? 12 : 22, LINK_COLORS.gold, 4.0, 3.2);
            showToast(mz.noHeal
              ? `✦ ${mz.title} — Checkpoint Saved!`
              : `${mz.title} — Checkpoint Saved${healed ? " & +1 ♥!" : "!"}`);
          }
          break;
        }
      }
    }

    // Record last safe solid ledge for Clutch Tether Rescue (G)
    if (ch.grounded && ch.onPlatform && !ch.onPlatform.crumble && !ch.onPlatform.fallen) {
      ch.lastSafePos = [ch.x, ch.y, ch.z];
    }
    // If Anchored Ren's platform collapses underneath him, release Anchor cleanly
    if (ch.anchored && !ch.grounded) {
      ch.anchored = false;
    }

    // Collectible Stars (X+Z culled for 60 FPS across 250+ stars)
    if (gameStarted && !courseWon && !courseLost) {
      for (const s of stars) {
        if (s.collected || Math.abs(ch.z - s.z) > 3.5 || Math.abs(ch.x - s.x) > 3.5) continue;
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

    // Natural Biome Trap Floor Check (Cider Lake Rapids, Sumeru Quicksand, Glacial Fjord, Fontaine Lagoon!)
    let activeTrap = null, bestTrapD = 9999;
    for (const hz of hazardZones) {
      if (Math.abs(ch.x - hz.x) > hz.sx * 0.5 + 12) continue;
      const d = Math.abs(ch.z - hz.z);
      if (d < bestTrapD) { bestTrapD = d; activeTrap = hz; }
    }
    ch.overTrap = !ch.grounded && ch.shadowY < -500;
    if (ch.overTrap && activeTrap) {
      ch.shadowY = activeTrap.y + 0.05; // Always-visible mid-air drop shadow even over pit gaps!
    }
    const isRemoteNetChar = !!netRole && ((netRole === "host" && ch.key === "boy") || (netRole === "guest" && ch.key === "girl"));
    const trapLimit = activeTrap ? (activeTrap.y + 0.52) : (ch.spawn[1] - 11.5);
    if (!isRemoteNetChar && ch.y < trapLimit) {
      const trapBiome = (activeTrap && activeTrap.biome) || charBiome;
      const bt = BIOME_THEMES[trapBiome] || BIOME_THEMES.forest;
      const hitY = activeTrap ? activeTrap.y + 0.35 : ch.y + 0.3;
      spawnParticles(ch.x, hitY, ch.z, 22, bt.trapCol, 4.4, 3.8);
      spawnParticles(ch.x, hitY, ch.z, 14, bt.trapCol2, 3.2, 2.8);
      if (SFX[bt.trapSfx]) SFX[bt.trapSfx]();
      if (gameStarted && !courseWon && !courseLost) {
        if (ch.invulnTimer <= 0) {
          damageTeam(ch, `${bt.trapIcon} ${CHAR_NAMES[ch.key]} fell into the ${bt.trapName}!`, true);
        }
        if (!courseLost) respawnChar(ch, false);
      } else {
        respawnChar(ch, false);
      }
    }

    // Subtle tactile footstep Foley when running on solid ground
    const hSpd = Math.hypot(ch.vx, ch.vz);
    if (!isRemoteNetChar && ch.grounded && hSpd > 2.4 && gameStarted && !courseWon && !courseLost) {
      ch.stepTimer -= dt * (0.9 + hSpd * 0.14);
      if (ch.stepTimer <= 0) {
        ch.stepTimer = 0.52;
        if (SFX.step) SFX.step(charBiome);
      }
    } else {
      ch.stepTimer = Math.min(ch.stepTimer, 0.12);
    }

    ch.squashY += (1.0 - ch.squashY) * Math.min(1, 12 * dt);
    ch.squashXZ += (1.0 - ch.squashXZ) * Math.min(1, 12 * dt);
    if (ch.flipAngle > 0) ch.flipAngle = Math.max(0, ch.flipAngle - dt * 13.5);
    if (ch.emoteTimer > 0) ch.emoteTimer = Math.max(0, ch.emoteTimer - dt);
  }

  function updatePhysics(dt) {
    simTime += dt;
    pollGamepads(dt);
    updateSynergy(dt);
    updatePingBeacons(dt);
    updateStoryBeats(dt);
    if (camShake > 0) camShake = Math.max(0, camShake - dt * 1.9);
    if (earlySummitToastCd > 0) earlySummitToastCd = Math.max(0, earlySummitToastCd - dt);
    if (tautToastCd > 0) tautToastCd = Math.max(0, tautToastCd - dt);
    if (staminaToastCd > 0) staminaToastCd = Math.max(0, staminaToastCd - dt);
    if (barrierHintCd > 0) barrierHintCd = Math.max(0, barrierHintCd - dt);
    if (rescueCooldown > 0) rescueCooldown = Math.max(0, rescueCooldown - dt);
    if (pipTimer > 0) pipTimer = Math.max(0, pipTimer - dt);
    if (emoteCd > 0) emoteCd = Math.max(0, emoteCd - dt);
    if (chars.boy.anchored) {
      // Real-Time Kinetic Synergy: Ren's Heavy Anchor gives Hana continuous Tether Uplift (+jump height)!
      chars.girl.jumpBuff = Math.max(chars.girl.jumpBuff, 0.35);
    }

    // Cozy (count-up stopwatch) vs Expedition / Abyssal (countdown timer) + Sector Splits & Story Beats
    if (gameStarted && !courseWon && !courseLost) {
      runElapsed += dt;
      const curSecInfo = getCurrentSectorInfo();
      if (curSecInfo.sec > lastTrackedSector) {
        recordSectorSplit(lastTrackedSector, runElapsed);
        lastTrackedSector = curSecInfo.sec;
        triggerStorySector(curSecInfo.sec);
      }
      if (gameMode === "cozy") {
        cozyElapsed += dt;
      } else {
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
      }

      // Desert Regional Event: Faster Solar Sandstorms (calm 3.8s -> warn 1.35s -> gust 3.2s)
      if (currentBiome.hasDesert) {
        windState.timer -= dt;
        if (windState.timer <= 0) {
          if (windState.phase === "calm") {
            windState.phase = "warn";
            windState.timer = 1.35;
            windState.dir = -windState.dir;
            const viewCh = chars[activeChar] || chars.girl;
            const localInDesert = coop2P
              ? (getCharBiome(chars.girl) === "desert" || getCharBiome(chars.boy) === "desert")
              : (getCharBiome(viewCh) === "desert");
            if (localInDesert) {
              SFX.windWarn();
              showToast(viewCh.key === "boy"
                ? (chars.boy.anchored ? "🌪 Desert Sandstorm incoming — Anchor Shield ready!" : "🌪 Desert Sandstorm incoming! Plant Anchor (F)!")
                : "🌪 Desert Sandstorm incoming! Brace or Dash (F)!");
            }
          } else if (windState.phase === "warn") {
            windState.phase = "gust";
            windState.timer = 3.2;
          } else {
            windState.phase = "calm";
            windState.timer = 3.8;
            if (getCharBiome(chars.girl) === "desert" || getCharBiome(chars.boy) === "desert") {
              triggerBanter("storm_survived");
            }
          }
        }
        if (windState.phase === "gust" && Math.random() < 0.78) {
          const chD = getCharBiome(chars.girl) === "desert" ? chars.girl : chars.boy;
          const baseZ = chD.z + (Math.random() - 0.5) * 18;
          const baseY = chD.y + Math.random() * 4.5;
          pushParticle(
            chD.x - windState.dir * 13.0, baseY, baseZ,
            windState.dir * 26.0, 0.4, (Math.random() - 0.5) * 2.0,
            0.65, 0.55, [1.0, 0.80, 0.42], 0.0, 0.4
          );
        }
      }

      // Forest Regional Event: Anemo Gust Bursts on elevated/exposed spans (calm 4.4s -> warn 1.25s -> gust 2.4s)
      if (currentBiome.hasForest) {
        forestGustState.timer -= dt;
        if (forestGustState.timer <= 0) {
          if (forestGustState.phase === "calm") {
            forestGustState.phase = "warn";
            forestGustState.timer = 1.25;
            forestGustState.dir = -forestGustState.dir;
            const viewCh = chars[activeChar] || chars.girl;
            const localInForest = coop2P
              ? (getCharBiome(chars.girl) === "forest" || getCharBiome(chars.boy) === "forest")
              : (getCharBiome(viewCh) === "forest");
            if (localInForest) {
              SFX.windWarn();
              showToast(`🍃 Anemo Gust ${forestGustState.dir > 0 ? "→" : "←"} rising on elevated ledges!`);
            }
          } else if (forestGustState.phase === "warn") {
            forestGustState.phase = "gust";
            forestGustState.timer = 2.4;
          } else {
            forestGustState.phase = "calm";
            forestGustState.timer = 4.4;
          }
        }
        if (forestGustState.phase === "gust" && Math.random() < 0.72) {
          const chF = getCharBiome(chars.girl) === "forest" ? chars.girl : chars.boy;
          const baseZ = chF.z + (Math.random() - 0.5) * 16;
          const baseY = chF.y + 0.5 + Math.random() * 4.0;
          pushParticle(
            chF.x - forestGustState.dir * 12.0, baseY, baseZ,
            forestGustState.dir * 21.0, 0.6, (Math.random() - 0.5) * 1.6,
            0.68, 0.46, Math.random() < 0.5 ? [0.62, 0.98, 0.80] : [0.96, 1.0, 0.94], 0.0, 0.6, "petal"
          );
        }
      }

      // Ocean Regional Event: Surging Currents (calm 4.2s -> warn 1.2s -> surge 3.4s: Low-G 24.5 + Lateral Tide!)
      if (currentBiome.hasOcean) {
        updraftState.timer -= dt;
        if (updraftState.timer <= 0) {
          if (updraftState.phase === "calm") {
            updraftState.phase = "warn";
            updraftState.active = false;
            updraftState.timer = 1.2;
            updraftState.dir = -updraftState.dir;
            const viewCh = chars[activeChar] || chars.girl;
            const localInOcean = coop2P
              ? (getCharBiome(chars.girl) === "ocean" || getCharBiome(chars.boy) === "ocean")
              : (getCharBiome(viewCh) === "ocean");
            if (localInOcean) {
              SFX.windWarn();
              showToast(`🌊 Ocean Surge ${updraftState.dir > 0 ? "→" : "←"} incoming! Low-G + lateral tide!`);
            }
          } else if (updraftState.phase === "warn") {
            updraftState.phase = "surge";
            updraftState.active = true;
            updraftState.timer = 3.4;
          } else {
            updraftState.phase = "calm";
            updraftState.active = false;
            updraftState.timer = 4.2;
          }
        }
        if (updraftState.active && Math.random() < 0.72) {
          const ch = getCharBiome(chars.girl) === "ocean" ? chars.girl : chars.boy;
          pushParticle(
            ch.x - updraftState.dir * 11.0, ch.y + Math.random() * 3.8, ch.z + (Math.random() - 0.5) * 14.0,
            updraftState.dir * 19.0, 3.2, (Math.random() - 0.5) * 1.4,
            0.72, 0.48, [0.42, 0.95, 0.98], 0.0, 0.5
          );
        }
      }
    }

    // Simulate Pushable Heavy Rune Crates (per-platform friction, X+Z culled collisions, relative cliff respawn)
    for (const cr of crates) {
      const nearG = Math.abs(cr.z - chars.girl.z) <= 45 && Math.abs(cr.x - chars.girl.x) <= 45;
      const nearB = Math.abs(cr.z - chars.boy.z)  <= 45 && Math.abs(cr.x - chars.boy.x)  <= 45;
      if (!nearG && !nearB && cr.vx === 0 && cr.vz === 0 && cr.vy === 0) {
        cr.onPlate = false;
        continue;
      }
      if (cr.onPlatform) {
        cr.x += cr.onPlatform.dx;
        cr.y += cr.onPlatform.dy;
        cr.z += cr.onPlatform.dz;
      }
      const crateFric = (cr.onPlatform && cr.onPlatform.biome === "arctic") ? 2.4 : 13.5;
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
        if (p.fallen || Math.abs(p.z - cr.z) > 16 || Math.abs(p.x - cr.x) > 20) continue;
        if (p.prefab === "drawbridge" && p.ext < 0.20) continue;
        const curSz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
        if (Math.abs(cr.x - p.x) <= p.sx * 0.5 + cr.half * 0.65 && Math.abs(cr.z - p.z) <= curSz * 0.5 + cr.half * 0.65) {
          if (cr.vy <= 0 && prevY >= p.y - 0.35 && cr.y <= p.y + 0.06) {
            cr.y = p.y;
            cr.vy = 0;
            cr.onPlatform = p;
          }
        }
      }
      // Block crate 1:1 against intact Cracked Barriers (2.3m) & closed Ruin Seal Gates (3.2m)
      for (const br of barriers) {
        if (br.broken || Math.abs(br.z - cr.z) > 6) continue;
        if (cr.y < br.y + 2.3 && cr.y + cr.h > br.y) {
          const penX = br.sx * 0.5 + cr.half - Math.abs(cr.x - br.x);
          const penZ = br.sz * 0.46 + cr.half - Math.abs(cr.z - br.z);
          if (penX > 0 && penZ > 0) {
            if (penX < penZ) { cr.x += (cr.x >= br.x ? 1 : -1) * penX; cr.vx = 0; }
            else { cr.z += (cr.z >= br.z ? 1 : -1) * penZ; cr.vz = 0; }
          }
        }
      }
      for (const g of gates) {
        const curH = 3.2 * (1.0 - g.openT);
        if (curH > 0.25 && Math.abs(g.z - cr.z) < 6 && cr.y < g.y + curH && cr.y + cr.h > g.y) {
          const penX = g.sx * 0.5 + cr.half - Math.abs(cr.x - g.x);
          const penZ = 0.34 + cr.half - Math.abs(cr.z - g.z);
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

    // 2. Evaluate Co-op Levers (IB-10: non-blocking lock toast when guarded by an unbroken Cracked Barrier — zero 6.5m cage!)
    for (const lv of levers) {
      if (lv.cd > 0) lv.cd = Math.max(0, lv.cd - dt);
      if (lv.guardBarrier && !lv.guardBarrier.broken) {
        lv.wasNear = false;
        if (gameStarted && !courseWon && !courseLost && barrierHintCd <= 0) {
          for (const ch of [chars.girl, chars.boy]) {
            if (Math.hypot(ch.x - lv.x, ch.z - lv.z) < 1.45 && Math.abs(ch.y - lv.y) < 1.6) {
              barrierHintCd = 2.4;
              const br = lv.guardBarrier;
              SFX.bump();
              spawnParticles(lv.x, lv.y + 0.9, lv.z, 8, LINK_COLORS[br.color] || LINK_COLORS.gold, 2.2, 1.8);
              showToast(br.role === "girl"
                ? "🔒 Lever Sealed! Shatter the Pink Cracked Crystal (Hana F-Dash) first!"
                : "🔒 Lever Sealed! Smash the Blue Cracked Boulder (Ren F-Anchor Slam) first!");
              break;
            }
          }
        }
        continue;
      }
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

    // 4. Evaluate Ordered 3-Rune Sequence Pillars (1 -> 2 -> 3!)
    for (const rp of runePillars) {
      if (rp.cd > 0) rp.cd = Math.max(0, rp.cd - dt);
      if (rp.solved) {
        nextLinks[rp.linkId] = true;
        continue;
      }
      let nearChar = null;
      for (const ch of [chars.girl, chars.boy]) {
        if (Math.hypot(ch.x - rp.x, ch.z - rp.z) < 1.48 && Math.abs(ch.y - rp.y) < 1.4) {
          nearChar = ch;
          break;
        }
      }
      if (nearChar && !rp.wasNear && rp.cd <= 0 && gameStarted && !courseWon && !courseLost) {
        const curStep = seqProgress[rp.seqId] || 0;
        if (rp.orderIdx === curStep) {
          rp.lit = true;
          rp.cd = 0.5;
          seqProgress[rp.seqId] = curStep + 1;
          SFX.runeStep(curStep);
          spawnParticles(rp.x, rp.y + 1.1, rp.z, 16, LINK_COLORS.gold, 3.4, 3.0);
          if (curStep + 1 >= rp.totalSteps) {
            for (const other of runePillars) {
              if (other.seqId === rp.seqId) { other.solved = true; other.lit = true; }
            }
            nextLinks[rp.linkId] = true;
            SFX.unlock();
            spawnParticles(rp.x, rp.y + 1.2, rp.z, 26, [0.34, 0.98, 0.68], 4.5, 4.0);
            nearChar.spawn = [rp.x, rp.y + 0.1, rp.z];
            showToast(rp.msg);
          } else {
            showToast(`🔮 Rune Pillar ${curStep + 1}/${rp.totalSteps} lit — find the next glowing gold ring!`);
          }
        } else if (!rp.lit) {
          seqProgress[rp.seqId] = 0;
          for (const other of runePillars) {
            if (other.seqId === rp.seqId) { other.lit = false; other.cd = 0.85; }
          }
          SFX.runeFail();
          spawnParticles(rp.x, rp.y + 1.0, rp.z, 14, [1.0, 0.30, 0.36], 3.4, 2.6);
          showToast("❌ Wrong Rune Order! Follow the glowing gold ring (1 → 2 → 3)!");
        }
      }
      rp.wasNear = !!nearChar;
    }

    // 5. Evaluate Synchronized Dual-Realm Stomp Pads (charge both within 5.5s -> permanent unlock!)
    const syncGroups = {};
    for (const sp of syncPads) {
      if (!syncGroups[sp.syncId]) syncGroups[sp.syncId] = [];
      syncGroups[sp.syncId].push(sp);
      if (sp.locked) {
        for (const gid of (sp.grants || [])) nextLinks[gid] = true;
        continue;
      }
      if (sp.timer > 0) sp.timer = Math.max(0, sp.timer - dt);
      let nearChar = null;
      for (const ch of [chars.girl, chars.boy]) {
        if (Math.hypot(ch.x - sp.x, ch.z - sp.z) < 1.38 && Math.abs(ch.y - sp.y) < 1.0) {
          nearChar = ch;
          break;
        }
      }
      if (nearChar && gameStarted && !courseWon && !courseLost) {
        const wasOff = sp.timer <= 0;
        sp.timer = sp.duration;
        if (wasOff) {
          SFX.syncCharge();
          spawnParticles(sp.x, sp.y + 0.4, sp.z, 18, LINK_COLORS[sp.color] || LINK_COLORS.gold, 3.6, 3.2);
          showToast(`⚡ ${nearChar.key === "girl" ? "Girl" : "Boy"}'s Sync Pad Charged (${sp.duration.toFixed(1)}s)! Swap (Tab) & stomp partner's pad!`);
        }
      }
      sp.wasNear = !!nearChar;
    }
    for (const sid of Object.keys(syncGroups)) {
      const grp = syncGroups[sid];
      if (grp.length > 0 && !grp[0].locked && grp.every((p) => p.timer > 0)) {
        for (const p of grp) {
          p.locked = true;
          p.timer = p.duration;
          for (const gid of (p.grants || [])) nextLinks[gid] = true;
          spawnParticles(p.x, p.y + 0.6, p.z, 26, [0.34, 0.98, 0.68], 4.6, 4.0);
        }
        SFX.crystalDone();
        showToast(grp[0].msg);
      }
    }

    // 6. Evaluate Rotatable Crystal Mirror Light-Beams (touch or press T to rotate 90°!)
    for (const br of beamRelays) {
      if (br.cd > 0) br.cd = Math.max(0, br.cd - dt);
      if (br.solved) {
        nextLinks[br.linkId] = true;
        continue;
      }
      let nearChar = null;
      for (const ch of [chars.girl, chars.boy]) {
        if (Math.hypot(ch.x - br.x, ch.z - br.z) < 1.48 && Math.abs(ch.y - br.y) < 1.4) {
          nearChar = ch;
          break;
        }
      }
      if (nearChar && !br.wasNear && br.cd <= 0 && gameStarted && !courseWon && !courseLost) {
        rotateMirror(br, nearChar);
        if (br.solved) nextLinks[br.linkId] = true;
      }
      br.wasNear = !!nearChar;
    }

    // 7. Evaluate Aerial Dash-Target Bell Rings (bounce/jump/dash through all 3 floating rings!)
    for (const dr of dashRings) {
      if (dr.solved) {
        nextLinks[dr.linkId] = true;
        continue;
      }
      if (!dr.collected && gameStarted && !courseWon && !courseLost) {
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.hypot(ch.x - dr.x, (ch.y + 0.95) - dr.y, ch.z - dr.z) < 1.55) {
            dr.collected = true;
            const grp = dashRings.filter((o) => o.ringSetId === dr.ringSetId);
            const doneCount = grp.filter((o) => o.collected).length;
            SFX.star(doneCount);
            spawnParticles(dr.x, dr.y, dr.z, 18, LINK_COLORS.gold, 3.8, 3.2);
            if (doneCount >= grp.length) {
              for (const o of grp) o.solved = true;
              nextLinks[dr.linkId] = true;
              SFX.unlock();
              spawnParticles(dr.x, dr.y, dr.z, 26, [0.34, 0.98, 0.68], 4.6, 3.8);
              showToast(dr.msg);
            } else {
              showToast(`🔔 Aerial Bell Ring ${doneCount}/${grp.length} rung!`);
            }
            break;
          }
        }
      }
    }

    // 8. Evaluate Interactive Animal Companion Paw-Print Totems!
    for (const tm of animalTotems) {
      if (tm.hintCd > 0) tm.hintCd = Math.max(0, tm.hintCd - dt);
      if (tm.solved) {
        nextLinks[tm.linkId] = true;
        continue;
      }
      // Check if any befriended cute animal trotted onto (or near) the Paw Totem!
      for (const cr of critters) {
        if (!cr.befriended || Math.abs(cr.baseY - tm.y) > 1.0) continue;
        if (Math.hypot(cr.x - tm.x, cr.z - tm.z) < 2.35) {
          solveAnimalTotem(tm, cr, null);
          nextLinks[tm.linkId] = true;
          break;
        }
      }
      if (!tm.solved && tm.hintCd <= 0 && gameStarted && !courseWon && !courseLost) {
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.hypot(ch.x - tm.x, ch.z - tm.z) < 1.55 && Math.abs(ch.y - tm.y) < 1.1) {
            const hasFriend = critters.some((c) => c.befriended && Math.abs(c.baseY - tm.y) < 1.2 && Math.hypot(c.x - tm.x, c.z - tm.z) < 12.5);
            if (!hasFriend) {
              tm.hintCd = 3.5;
              showToast("🐾 Pet the cute animal nearby (T) first, then lead it onto this Paw Totem!");
            }
          }
        }
      }
    }

    // 9. Evaluate Twin Counterweight & Counter-Switch Balance Combo Links
    for (const cl of comboLinks) {
      if (cl.permanent && cl.announced) {
        cl.active = true;
        nextLinks[cl.grants] = true;
        continue;
      }
      const ok = cl.requires.every((k) => !!nextLinks[k]);
      cl.active = ok;
      if (ok) {
        nextLinks[cl.grants] = true;
        if (!cl.announced) {
          cl.announced = true;
          SFX.unlock();
          showToast(cl.msg);
        }
      }
    }

    // 10. Evaluate Musical Crystal Wind-Chime Melodies (3-note musical sequence!)
    for (const cb of chimeBells) {
      if (cb.cd > 0) cb.cd = Math.max(0, cb.cd - dt);
      if (cb.ringAnim > 0) cb.ringAnim = Math.max(0, cb.ringAnim - dt * 2.4);
      if (cb.solved) {
        nextLinks[cb.linkId] = true;
        continue;
      }
      let nearChar = null;
      for (const ch of [chars.girl, chars.boy]) {
        if (Math.hypot(ch.x - cb.x, ch.z - cb.z) < 1.48 && Math.abs(ch.y - cb.y) < 1.8) {
          nearChar = ch;
          break;
        }
      }
      if (nearChar && !cb.wasNear && cb.cd <= 0 && gameStarted && !courseWon && !courseLost) {
        cb.ringAnim = 1.0;
        cb.cd = 0.55;
        const step = chimeProgress[cb.chimeId] || 0;
        const expectedNote = cb.melody[step];
        if (cb.noteIdx === expectedNote) {
          SFX.chimeNote(cb.noteIdx);
          spawnParticles(cb.x, cb.y + 1.3, cb.z, 16, LINK_COLORS.gold, 3.2, 3.0);
          chimeProgress[cb.chimeId] = step + 1;
          if (step + 1 >= cb.melody.length) {
            for (const o of chimeBells) if (o.chimeId === cb.chimeId) o.solved = true;
            nextLinks[cb.linkId] = true;
            SFX.unlock();
            spawnParticles(cb.x, cb.y + 1.4, cb.z, 26, [0.34, 0.98, 0.66], 4.5, 4.0);
            nearChar.spawn = [cb.x, cb.y + 0.1, cb.z];
            showToast(cb.msg);
          } else {
            showToast(`🎵 Melody Note ${step + 1}/${cb.melody.length} harmonized — ring the next glowing chime!`);
          }
        } else {
          chimeProgress[cb.chimeId] = 0;
          SFX.runeFail();
          spawnParticles(cb.x, cb.y + 1.2, cb.z, 12, [1.0, 0.30, 0.36], 3.0, 2.4);
          showToast("🎵 Off-key chime! Follow the glowing golden halo note!");
        }
      }
      cb.wasNear = !!nearChar;
    }

    // 11. Evaluate Spirit Lantern Torch-Carry Relay (carry 9.0s Spirit Fire to both Cold Braziers!)
    for (const ch of [chars.girl, chars.boy]) {
      if (ch.flameTimer > 0) {
        ch.flameTimer = Math.max(0, ch.flameTimer - dt);
        if (Math.random() < 0.48) {
          spawnParticles(ch.x + (Math.random() - 0.5) * 0.5, ch.y + 1.15, ch.z + (Math.random() - 0.5) * 0.5, 1, [1.0, 0.58, 0.16], 1.2, 2.2);
        }
      }
    }
    for (const fb of flameBraziers) {
      if (fb.cd > 0) fb.cd = Math.max(0, fb.cd - dt);
      if (fb.solved) {
        nextLinks[fb.linkId] = true;
        continue;
      }
      for (const ch of [chars.girl, chars.boy]) {
        if (Math.hypot(ch.x - fb.x, ch.z - fb.z) < 1.52 && Math.abs(ch.y - fb.y) < 1.4 && gameStarted && !courseWon && !courseLost) {
          if (fb.isSource) {
            if (ch.flameTimer < 7.5 && fb.cd <= 0) {
              ch.flameTimer = 9.0;
              fb.cd = 0.8;
              SFX.flamePick();
              spawnParticles(fb.x, fb.y + 1.2, fb.z, 16, [1.0, 0.62, 0.18], 3.4, 3.2);
              showToast("🔥 Carrying Spirit Fire (9s)! Run to both Cold Spirit Lanterns!");
            }
          } else if (!fb.lit && ch.flameTimer > 0) {
            fb.lit = true;
            SFX.flameLight();
            spawnParticles(fb.x, fb.y + 1.25, fb.z, 22, [1.0, 0.68, 0.22], 3.8, 3.6);
            const targets = flameBraziers.filter((o) => o.setId === fb.setId && !o.isSource);
            const litCount = targets.filter((o) => o.lit).length;
            if (litCount >= targets.length) {
              for (const o of flameBraziers) if (o.setId === fb.setId) o.solved = true;
              nextLinks[fb.linkId] = true;
              SFX.unlock();
              ch.spawn = [fb.x, fb.y + 0.1, fb.z];
              showToast(fb.msg);
            } else {
              showToast(`🔥 Spirit Lantern ${litCount}/${targets.length} lit — light the second one!`);
            }
          }
        }
      }
    }

    // 12. Evaluate Lights-Out 2x2 Glow Tile Grid (stepping flips tile + clockwise neighbor!)
    for (const ft of flipTiles) {
      if (ft.cd > 0) ft.cd = Math.max(0, ft.cd - dt);
      if (ft.solved) {
        nextLinks[ft.linkId] = true;
        continue;
      }
      let nearChar = null;
      for (const ch of [chars.girl, chars.boy]) {
        if (Math.hypot(ch.x - ft.x, ch.z - ft.z) < 0.88 && Math.abs(ch.y - ft.y) < 0.85) {
          nearChar = ch;
          break;
        }
      }
      if (nearChar && !ft.wasNear && ft.cd <= 0 && gameStarted && !courseWon && !courseLost) {
        const grp = flipTiles.filter((o) => o.gridId === ft.gridId);
        const nextIdx = (ft.tileIdx + 1) % 4;
        for (const o of grp) {
          if (o.tileIdx === ft.tileIdx || o.tileIdx === nextIdx) {
            o.lit = !o.lit;
            o.cd = 0.35;
          }
        }
        SFX.tileFlip();
        spawnParticles(ft.x, ft.y + 0.3, ft.z, 12, ft.lit ? [0.34, 0.98, 0.66] : LINK_COLORS.gold, 2.8, 2.4);
        if (grp.every((o) => o.lit)) {
          for (const o of grp) o.solved = true;
          nextLinks[ft.linkId] = true;
          SFX.unlock();
          spawnParticles(ft.x, ft.y + 0.5, ft.z, 26, [0.34, 0.98, 0.66], 4.4, 3.8);
          nearChar.spawn = [ft.x, ft.y + 0.1, ft.z];
          showToast(ft.msg);
        }
      }
      ft.wasNear = !!nearChar;
    }

    // 13. Evaluate Magnetic Energy Orb Escort (touch orb -> trails behind you -> dock in Socket!)
    for (const ob of magnetOrbs) {
      if (ob.solved) {
        nextLinks[ob.linkId] = true;
        continue;
      }
      if (!ob.carrier && gameStarted && !courseWon && !courseLost) {
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.hypot(ch.x - ob.x, (ch.y + 0.95) - ob.y, ch.z - ob.z) < 1.65) {
            ob.carrier = ch.key;
            SFX.orbAttach();
            spawnParticles(ob.x, ob.y, ob.z, 18, LINK_COLORS[ob.color] || LINK_COLORS.gold, 3.4, 3.0);
            showToast("🧲 Energy Orb tethered! Escort it into the glowing Pedestal Socket!");
            break;
          }
        }
      }
      if (ob.carrier) {
        const ch = chars[ob.carrier];
        if (!ch || Math.abs(ch.y - ob.sy) > 4.5 || Math.hypot(ch.x - ob.baseX, ch.z - ob.baseZ) > 16.0) {
          ob.carrier = null;
          ob.x = ob.baseX; ob.y = ob.baseY; ob.z = ob.baseZ;
        } else {
          const tx = ch.x - Math.sin(ch.yaw) * 1.15;
          const ty = ch.y + 1.25 + Math.sin(simTime * 4.2) * 0.14;
          const tz = ch.z - Math.cos(ch.yaw) * 1.15;
          const lerp = Math.min(1, 6.5 * dt);
          ob.x += (tx - ob.x) * lerp;
          ob.y += (ty - ob.y) * lerp;
          ob.z += (tz - ob.z) * lerp;
          if (Math.random() < 0.35) {
            spawnParticles(ob.x, ob.y, ob.z, 1, LINK_COLORS[ob.color] || LINK_COLORS.gold, 1.0, 1.0);
          }
          if (Math.hypot(ob.x - ob.sx, ob.z - ob.sz) < 1.65 && Math.abs(ob.y - (ob.sy + 1.0)) < 1.8) {
            ob.solved = true;
            ob.carrier = null;
            ob.x = ob.sx; ob.y = ob.sy + 1.18; ob.z = ob.sz;
            nextLinks[ob.linkId] = true;
            SFX.crystalDone();
            spawnParticles(ob.sx, ob.sy + 1.1, ob.sz, 28, [0.34, 0.98, 0.66], 4.6, 4.0);
            ch.spawn = [ob.sx, ob.sy + 0.1, ob.sz];
            showToast(ob.msg);
          }
        }
      }
    }

    // 14. Evaluate Resonance Target Crystals (shattered by Dash F, Anchor Slam F, or Jump-Strike!)
    for (const tc of targetCrystals) {
      if (tc.solved) {
        nextLinks[tc.linkId] = true;
        continue;
      }
      if (!tc.broken && gameStarted && !courseWon && !courseLost) {
        for (const ch of [chars.girl, chars.boy]) {
          const d = Math.hypot(ch.x - tc.x, (ch.y + 0.95) - tc.y, ch.z - tc.z);
          if (d < 1.55) {
            tc.broken = true;
            camShake = Math.max(camShake, 0.18);
            SFX.shatter();
            spawnParticles(tc.x, tc.y, tc.z, 24, LINK_COLORS[tc.color] || LINK_COLORS.gold, 4.4, 3.6);
            const grp = targetCrystals.filter((o) => o.tSetId === tc.tSetId);
            const done = grp.filter((o) => o.broken).length;
            if (done >= grp.length) {
              for (const o of grp) o.solved = true;
              nextLinks[tc.linkId] = true;
              SFX.unlock();
              showToast(tc.msg);
            } else {
              showToast(`🎯 Resonance Target ${done}/${grp.length} shattered!`);
            }
            break;
          }
        }
      }
    }

    // 15. Evaluate Channeling Shrine Hold (stand inside glowing altar for 2.4s to fully charge!)
    for (const cs of chargeShrines) {
      if (cs.pulseCd > 0) cs.pulseCd = Math.max(0, cs.pulseCd - dt);
      if (cs.solved) {
        nextLinks[cs.linkId] = true;
        continue;
      }
      let insideCh = null;
      for (const ch of [chars.girl, chars.boy]) {
        if (Math.hypot(ch.x - cs.x, ch.z - cs.z) < 1.75 && Math.abs(ch.y - cs.y) < 1.4) {
          insideCh = ch;
          break;
        }
      }
      if (insideCh && gameStarted && !courseWon && !courseLost) {
        cs.charge = Math.min(1.0, cs.charge + dt / cs.duration);
        if (cs.pulseCd <= 0) {
          cs.pulseCd = 0.34;
          SFX.shrinePulse(cs.charge);
          spawnParticles(cs.x, cs.y + 0.5 + cs.charge * 1.4, cs.z, 6, LINK_COLORS.gold, 2.4, 2.6);
        }
        if (cs.charge >= 1.0) {
          cs.solved = true;
          nextLinks[cs.linkId] = true;
          SFX.crystalDone();
          spawnParticles(cs.x, cs.y + 1.2, cs.z, 30, [0.34, 0.98, 0.66], 4.8, 4.4);
          insideCh.spawn = [cs.x, cs.y + 0.1, cs.z];
          showToast(cs.msg);
        }
      } else if (cs.charge > 0) {
        cs.charge = Math.max(0, cs.charge - dt * 0.25);
      }
    }

    // 16–29. Evaluate All 14 Additional Interactive Mechanics (extraPuzzles — 30 Mechanics per Level!)
    for (const ep of extraPuzzles) {
      if (ep.cd > 0) ep.cd = Math.max(0, ep.cd - dt);
      if (ep.solved) {
        nextLinks[ep.linkId] = true;
        if (ep.kind === "wind_vane") ep.spin += dt * 11.5;
        continue;
      }
      if (!gameStarted || courseWon || courseLost) continue;

      if (ep.kind === "gem_stomp") {
        // 15. Jump-Stomp Gem Trio (land/fall onto all 3 floor gems, or Boy Anchor Slam F)
        for (const g of ep.gems) {
          if (g.lit) continue;
          for (const ch of [chars.girl, chars.boy]) {
            const dXZ = Math.hypot(ch.x - g.x, ch.z - g.z);
            const stomping = (!ch.grounded && ch.vy < -1.0 && ch.y <= ep.y + 1.35 && ch.y >= ep.y - 0.35) || (ch.grounded && ch.squashY < 0.92 && Math.abs(ch.y - ep.y) < 0.7);
            if (dXZ < 1.25 && stomping) {
              g.lit = true;
              ch.vy = Math.max(ch.vy, 6.2);
              ch.grounded = false;
              SFX.stompGem();
              spawnParticles(g.x, ep.y + 0.35, g.z, 18, LINK_COLORS[ep.color] || LINK_COLORS.gold, 3.4, 3.0);
              const done = ep.gems.filter((o) => o.lit).length;
              if (done >= ep.gems.length) {
                ep.solved = true;
                nextLinks[ep.linkId] = true;
                SFX.unlock();
                ch.spawn = [ep.x, ep.y + 0.1, ep.z];
                showToast(ep.msg);
              } else {
                showToast(`💥 Floor Gem ${done}/${ep.gems.length} stomped! Jump-stomp the rest!`);
              }
              break;
            }
          }
        }
      } else if (ep.kind === "color_dial") {
        // 16. Chromatic Prism Dial (touch or press T to cycle 4 colors to match Beacon!)
        let nearCh = null;
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.hypot(ch.x - ep.x, ch.z - ep.z) < 1.45 && Math.abs(ch.y - ep.y) < 1.4) { nearCh = ch; break; }
        }
        if (nearCh && !ep.wasNear && ep.cd <= 0) {
          cycleColorDial(ep, nearCh);
          if (ep.solved) nextLinks[ep.linkId] = true;
        }
        ep.wasNear = !!nearCh;
      } else if (ep.kind === "sprint_gates") {
        // 17. Speed-Gate Relay (pass through all 3 arches within 4.8s!)
        if (ep.timer > 0) {
          ep.timer = Math.max(0, ep.timer - dt);
          if (ep.timer === 0) {
            for (const g of ep.gates) g.passed = false;
            SFX.timedExpire();
            showToast("🏃 Speed-Gate timer expired — sprint through all 3 arches again!");
          }
        }
        for (const g of ep.gates) {
          if (g.passed) continue;
          for (const ch of [chars.girl, chars.boy]) {
            if (Math.hypot(ch.x - g.x, ch.z - g.z) < 1.48 && Math.abs(ch.y - ep.y) < 1.8) {
              g.passed = true;
              if (ep.timer <= 0) ep.timer = ep.duration;
              const done = ep.gates.filter((o) => o.passed).length;
              SFX.gatePass(done - 1);
              spawnParticles(g.x, ep.y + 1.2, g.z, 16, LINK_COLORS.gold, 3.4, 3.0);
              if (done >= ep.gates.length) {
                ep.solved = true;
                nextLinks[ep.linkId] = true;
                SFX.unlock();
                ch.spawn = [ep.x, ep.y + 0.1, ep.z];
                showToast(ep.msg);
              } else {
                showToast(`🏃 Speed-Gate ${done}/${ep.gates.length} cleared (${ep.timer.toFixed(1)}s left)!`);
              }
              break;
            }
          }
        }
      } else if (ep.kind === "wind_vane") {
        // 18. Wind-Vane Turbine Spinner (dash F, jump, or sprint around turbine to spin to 100%!)
        if (ep.pulseCd > 0) ep.pulseCd = Math.max(0, ep.pulseCd - dt);
        let boost = 0;
        let actor = null;
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.hypot(ch.x - ep.x, ch.z - ep.z) < 2.85 && Math.abs(ch.y - ep.y) < 2.2) {
            const spd = Math.hypot(ch.vx, ch.vz);
            if (ch.dashTimer > 0) { boost = Math.max(boost, 1.35); actor = ch; }
            else if (spd > 2.2 || !ch.grounded) { boost = Math.max(boost, 0.48 + spd * 0.05); actor = ch; }
          }
        }
        if (boost > 0) {
          ep.charge = Math.min(1.0, ep.charge + boost * dt);
          ep.spinRate = 3.0 + ep.charge * 15.0;
          if (ep.pulseCd <= 0) {
            ep.pulseCd = 0.28;
            SFX.vaneSpin(ep.charge);
            spawnParticles(ep.x, ep.y + 1.5, ep.z, 6, [0.58, 0.96, 1.0], 2.6, 2.2);
          }
          if (ep.charge >= 1.0) {
            ep.solved = true;
            nextLinks[ep.linkId] = true;
            SFX.crystalDone();
            spawnParticles(ep.x, ep.y + 1.5, ep.z, 28, [0.34, 0.98, 0.66], 4.6, 4.0);
            if (actor) actor.spawn = [ep.x, ep.y + 0.1, ep.z];
            showToast(ep.msg);
          }
        } else {
          ep.charge = Math.max(0, ep.charge - dt * 0.16);
          ep.spinRate = Math.max(0.8, ep.spinRate - dt * 4.0);
        }
        ep.spin += dt * ep.spinRate;
      } else if (ep.kind === "echo_bells") {
        // 19. Twin Echo Resonance Bells (ring Bell A & Bell B within 4.2s!)
        if (ep.aTimer > 0) ep.aTimer = Math.max(0, ep.aTimer - dt);
        if (ep.bTimer > 0) ep.bTimer = Math.max(0, ep.bTimer - dt);
        if (ep.aAnim > 0) ep.aAnim = Math.max(0, ep.aAnim - dt * 2.5);
        if (ep.bAnim > 0) ep.bAnim = Math.max(0, ep.bAnim - dt * 2.5);
        if (ep.aCd > 0) ep.aCd = Math.max(0, ep.aCd - dt);
        if (ep.bCd > 0) ep.bCd = Math.max(0, ep.bCd - dt);
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.abs(ch.y - ep.y) > 1.8) continue;
          if (ep.aCd <= 0 && Math.hypot(ch.x - ep.ax, ch.z - ep.az) < 1.48) {
            ep.aTimer = ep.duration; ep.aAnim = 1.0; ep.aCd = 0.7;
            SFX.chimeNote(0);
            spawnParticles(ep.ax, ep.y + 1.3, ep.az, 16, LINK_COLORS.gold, 3.2, 2.8);
            if (ep.bTimer <= 0) showToast(`🛎 Echo Bell A resonating (${ep.duration.toFixed(1)}s) — ring Bell B!`);
          }
          if (ep.bCd <= 0 && Math.hypot(ch.x - ep.bx, ch.z - ep.bz) < 1.48) {
            ep.bTimer = ep.duration; ep.bAnim = 1.0; ep.bCd = 0.7;
            SFX.chimeNote(2);
            spawnParticles(ep.bx, ep.y + 1.3, ep.bz, 16, LINK_COLORS.gold, 3.2, 2.8);
            if (ep.aTimer <= 0) showToast(`🛎 Echo Bell B resonating (${ep.duration.toFixed(1)}s) — ring Bell A!`);
          }
          if (ep.aTimer > 0 && ep.bTimer > 0) {
            ep.solved = true;
            nextLinks[ep.linkId] = true;
            SFX.crystalDone();
            spawnParticles(ep.x, ep.y + 1.4, ep.z, 26, [0.34, 0.98, 0.66], 4.6, 3.8);
            ch.spawn = [ep.x, ep.y + 0.1, ep.z];
            showToast(ep.msg);
            break;
          }
        }
      } else if (ep.kind === "roll_ball") {
        // 20. Crystal Marble Rolling Basin (dribble crystal marble into glowing Pedestal Cup!)
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.abs(ch.y - ep.y) > 1.3) continue;
          const dx = ep.bx - ch.x, dz = ep.bz - ch.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 1.05 && dist > 0.001) {
            const nx = dx / dist, nz = dz / dist;
            const push = Math.max(4.4, Math.hypot(ch.vx, ch.vz) * 1.15);
            ep.vx = nx * push;
            ep.vz = nz * push;
            if (ep.cd <= 0) { ep.cd = 0.28; SFX.plateOn(); }
          }
        }
        const damp = Math.exp(-2.8 * dt);
        ep.vx *= damp; ep.vz *= damp;
        ep.bx += ep.vx * dt;
        ep.bz += ep.vz * dt;
        ep.rollAngle += Math.hypot(ep.vx, ep.vz) * dt * 1.8;
        if (ep.bx < ep.minX) { ep.bx = ep.minX; ep.vx = Math.abs(ep.vx) * 0.65; }
        if (ep.bx > ep.maxX) { ep.bx = ep.maxX; ep.vx = -Math.abs(ep.vx) * 0.65; }
        if (ep.bz < ep.minZ) { ep.bz = ep.minZ; ep.vz = Math.abs(ep.vz) * 0.65; }
        if (ep.bz > ep.maxZ) { ep.bz = ep.maxZ; ep.vz = -Math.abs(ep.vz) * 0.65; }
        if (Math.hypot(ep.bx - ep.gx, ep.bz - ep.gz) < 1.15) {
          ep.bx = ep.gx; ep.bz = ep.gz; ep.vx = 0; ep.vz = 0;
          ep.solved = true;
          nextLinks[ep.linkId] = true;
          SFX.crystalDone();
          spawnParticles(ep.gx, ep.y + 0.8, ep.gz, 28, [0.34, 0.98, 0.66], 4.6, 3.8);
          showToast(ep.msg);
        }
      } else if (ep.kind === "memory_pairs") {
        // 21. Rune Memory Match (match 2 glowing color pairs on 4 floor tiles!)
        if (ep.mismatchTimer > 0) {
          ep.mismatchTimer = Math.max(0, ep.mismatchTimer - dt);
          if (ep.mismatchTimer === 0) {
            for (const t of ep.tiles) if (!t.matched) t.revealed = false;
            ep.openIndices = [];
          }
        }
        for (let ti = 0; ti < ep.tiles.length; ti++) {
          const t = ep.tiles[ti];
          if (t.cd > 0) t.cd = Math.max(0, t.cd - dt);
          let nearCh = null;
          for (const ch of [chars.girl, chars.boy]) {
            if (Math.hypot(ch.x - t.x, ch.z - t.z) < 0.86 && Math.abs(ch.y - ep.y) < 0.85) { nearCh = ch; break; }
          }
          if (nearCh && !t.wasNear && !t.matched && !t.revealed && t.cd <= 0 && ep.mismatchTimer <= 0) {
            t.revealed = true;
            t.cd = 0.4;
            ep.openIndices.push(ti);
            SFX.tileFlip();
            spawnParticles(t.x, ep.y + 0.3, t.z, 12, t.pair === 0 ? LINK_COLORS.pink : LINK_COLORS.blue, 2.8, 2.4);
            if (ep.openIndices.length === 2) {
              const a = ep.tiles[ep.openIndices[0]], b = ep.tiles[ep.openIndices[1]];
              if (a.pair === b.pair) {
                a.matched = true; b.matched = true;
                ep.openIndices = [];
                SFX.memoryMatch();
                spawnParticles(b.x, ep.y + 0.5, b.z, 20, [0.34, 0.98, 0.66], 3.8, 3.4);
                if (ep.tiles.every((o) => o.matched)) {
                  ep.solved = true;
                  nextLinks[ep.linkId] = true;
                  SFX.unlock();
                  nearCh.spawn = [ep.x, ep.y + 0.1, ep.z];
                  showToast(ep.msg);
                } else {
                  showToast("🃏 Memory Pair Matched! Match the second glowing pair!");
                }
              } else {
                ep.mismatchTimer = 0.85;
                SFX.runeFail();
              }
            }
          }
          t.wasNear = !!nearCh;
        }
      } else if (ep.kind === "sky_crown") {
        // 22. High-Apex Double-Jump Sky Crown (Double-Jump Space×2 or Dash F to snatch!)
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.hypot(ch.x - ep.x, (ch.y + 1.05) - ep.y, ch.z - ep.z) < 1.58) {
            ep.solved = true;
            nextLinks[ep.linkId] = true;
            SFX.crownGet();
            spawnParticles(ep.x, ep.y, ep.z, 30, LINK_COLORS.gold, 4.8, 4.2);
            ch.spawn = [ep.x, ep.baseY + 0.1, ep.z];
            showToast(ep.msg);
            break;
          }
        }
      } else if (ep.kind === "role_pad") {
        // 23. Role Power-Pad (Girl Slingshot-Dash F across it; Boy Anchor-Hold F on it!)
        if (ep.pulseCd > 0) ep.pulseCd = Math.max(0, ep.pulseCd - dt);
        let charging = false;
        let actor = null;
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.hypot(ch.x - ep.x, ch.z - ep.z) < 1.75 && Math.abs(ch.y - ep.y) < 1.5) {
            actor = ch;
            if (ch.key === "girl" && ch.dashTimer > 0) {
              ep.charge = 1.0; charging = true;
            } else if (ch.key === "boy" && ch.anchored) {
              ep.charge = Math.min(1.0, ep.charge + dt / 1.15); charging = true;
            } else {
              ep.charge = Math.min(1.0, ep.charge + dt / 2.6); charging = true;
            }
            break;
          }
        }
        if (charging) {
          if (ep.pulseCd <= 0) {
            ep.pulseCd = 0.32;
            SFX.shrinePulse(ep.charge);
            spawnParticles(ep.x, ep.y + 0.4 + ep.charge, ep.z, 8, LINK_COLORS[ep.color] || LINK_COLORS.gold, 2.4, 2.4);
          }
          if (ep.charge >= 1.0) {
            ep.solved = true;
            nextLinks[ep.linkId] = true;
            SFX.crystalDone();
            spawnParticles(ep.x, ep.y + 0.8, ep.z, 28, [0.34, 0.98, 0.66], 4.6, 4.0);
            if (actor) actor.spawn = [ep.x, ep.y + 0.1, ep.z];
            showToast(ep.msg);
          }
        } else if (ep.charge > 0) {
          ep.charge = Math.max(0, ep.charge - dt * 0.35);
        }
      } else if (ep.kind === "sentinel_idol") {
        // 24. Watchful Sentinel Idol (sneak behind rotating beam to hit Calm Switch!)
        ep.yaw = (ep.yaw + dt * 1.12) % (Math.PI * 2);
        if (ep.warnCd > 0) ep.warnCd = Math.max(0, ep.warnCd - dt);
        const fx = Math.sin(ep.yaw), fz = Math.cos(ep.yaw);
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.abs(ch.y - ep.y) > 1.6) continue;
          if (Math.hypot(ch.x - ep.swX, ch.z - ep.swZ) < 1.38) {
            ep.solved = true;
            nextLinks[ep.linkId] = true;
            SFX.unlock();
            spawnParticles(ep.swX, ep.y + 0.6, ep.swZ, 26, [0.34, 0.98, 0.66], 4.4, 3.8);
            ch.spawn = [ep.swX, ep.y + 0.1, ep.swZ];
            showToast(ep.msg);
            break;
          }
          const dx = ch.x - ep.x, dz = ch.z - ep.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.6 && dist < 3.35 && ep.warnCd <= 0) {
            const dot = (dx / dist) * fx + (dz / dist) * fz;
            if (dot > 0.86) {
              ep.warnCd = 1.25;
              ch.vx = (dx / dist) * 7.5;
              ch.vz = (dz / dist) * 7.5;
              ch.vy = 3.2;
              SFX.sentinelWarn();
              spawnParticles(ch.x, ch.y + 0.8, ch.z, 14, [1.0, 0.30, 0.34], 3.4, 2.6);
              showToast("👁 Spotted by Sentinel Eye! Sneak behind its beam to press the Calm Switch!");
            }
          }
        }
      } else if (ep.kind === "star_catcher") {
        // 25. Falling Star Catcher (catch 3 glowing descending sky-stars!)
        ep.starY -= dt * 1.45;
        if (ep.starY < 0.75) ep.starY = 0.75;
        const spot = ep.spots[ep.caught % ep.spots.length];
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.hypot(ch.x - spot[0], ch.z - spot[1]) < 1.52 && Math.abs((ch.y + 0.9) - (ep.y + ep.starY)) < 1.85) {
            ep.caught++;
            ep.starY = 4.6;
            SFX.star(ep.caught);
            spawnParticles(spot[0], ep.y + 1.2, spot[1], 20, LINK_COLORS.gold, 3.8, 3.4);
            if (ep.caught >= ep.spots.length) {
              ep.solved = true;
              nextLinks[ep.linkId] = true;
              SFX.unlock();
              ch.spawn = [ep.x, ep.y + 0.1, ep.z];
              showToast(ep.msg);
            } else {
              showToast(`🌠 Caught Falling Star ${ep.caught}/${ep.spots.length}! Chase the next star!`);
            }
            break;
          }
        }
      } else if (ep.kind === "twin_mirrors") {
        // 27. Twin-Mirror Beam Relay (align BOTH mirrors M1 -> M2 -> Receiver!)
        for (const mObj of [ep.m1, ep.m2]) {
          if (mObj.cd > 0) mObj.cd = Math.max(0, mObj.cd - dt);
          let nearCh = null;
          for (const ch of [chars.girl, chars.boy]) {
            if (Math.hypot(ch.x - mObj.x, ch.z - mObj.z) < 1.45 && Math.abs(ch.y - ep.y) < 1.4) { nearCh = ch; break; }
          }
          if (nearCh && !mObj.wasNear && mObj.cd <= 0) {
            rotateTwinMirror(ep, mObj, nearCh);
            if (ep.solved) nextLinks[ep.linkId] = true;
          }
          mObj.wasNear = !!nearCh;
        }
      } else if (ep.kind === "halo_circle") {
        // 28. Orbiting Halo Trail (absorb all 4 orbiting sparks around central spire!)
        for (const ob of ep.orbs) {
          if (ob.got) continue;
          const ang = ob.a + simTime * 1.15;
          const ox = ep.x + Math.cos(ang) * ep.rad;
          const oz = ep.z + Math.sin(ang) * ep.rad;
          for (const ch of [chars.girl, chars.boy]) {
            if (Math.hypot(ch.x - ox, ch.z - oz) < 1.48 && Math.abs(ch.y - ep.y) < 1.8) {
              ob.got = true;
              const done = ep.orbs.filter((o) => o.got).length;
              SFX.star(done);
              spawnParticles(ox, ep.y + 1.1, oz, 16, LINK_COLORS.gold, 3.4, 2.8);
              if (done >= ep.orbs.length) {
                ep.solved = true;
                nextLinks[ep.linkId] = true;
                SFX.unlock();
                ch.spawn = [ep.x, ep.y + 0.1, ep.z];
                showToast(ep.msg);
              } else {
                showToast(`⭕ Orbiting Halo Spark ${done}/${ep.orbs.length} absorbed!`);
              }
              break;
            }
          }
        }
      } else if (ep.kind === "dance_stage") {
        // 29. Companion Dance Stage (press T or jump 3× on stage!)
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.hypot(ch.x - ep.x, ch.z - ep.z) < 2.15 && Math.abs(ch.y - ep.y) < 2.6) {
            if (!ch.grounded && !ep.wasInAir && ch.vy > 2.0) {
              ep.wasInAir = true;
              ep.jumps++;
              SFX.star(ep.jumps);
              spawnParticles(ep.x, ep.y + 0.6, ep.z, 12, LINK_COLORS.pink, 3.0, 2.8);
              if (ep.jumps >= 3) {
                cheerDanceStage(ep, ch);
                nextLinks[ep.linkId] = true;
              } else {
                showToast(`🎉 Festival Cheer ${ep.jumps}/3 — jump again or press T!`);
              }
            } else if (ch.grounded) {
              ep.wasInAir = false;
            }
          }
        }
      }
    }

    // Snapshot strictly local links BEFORE merging remoteLinkState (prevents Online 2P echoing!)
    localLinkState = { ...nextLinks };

    // Merge remote peer's solved linkState in Online 2P (guarantees all 30 mechanics sync across realms!)
    for (const rk of Object.keys(remoteLinkState)) {
      if (remoteLinkState[rk]) nextLinks[rk] = true;
    }

    // Evaluate 7 Upper-Rim Bonus Shrine Links (+3 Bonus Stars & +15s Time each!)
    for (const bl of bonusLinks) {
      if (!bl.claimed && nextLinks[bl.linkId]) {
        bl.claimed = true;
        starsCollected += 3;
        timeLeft += 15.0;
        SFX.crystalDone();
        recordSynergy("bonus_shrine");
        triggerStringPulse(LINK_COLORS.gold);
        spawnParticles(bl.x, bl.y + 1.2, bl.z, 32, LINK_COLORS.gold, 5.0, 4.4);
        if (starsCollected >= starQuota && !quotaAnnounced) {
          quotaAnnounced = true;
          SFX.quotaReady();
          showToast(`★ Star Quota Reached (${starQuota}/${totalStars})! Summit Goal Pads Unlocked!`);
        }
        updateHud();
      }
    }

    // Fire a diegetic light pulse down the Red String whenever any new puzzle link unlocks!
    for (const lk of Object.keys(nextLinks)) {
      if (nextLinks[lk] && !linkState[lk]) {
        triggerStringPulse(lk.includes("_g") ? LINK_COLORS.pink : (lk.includes("_b") ? LINK_COLORS.blue : LINK_COLORS.gold));
        break;
      }
    }
    linkState = nextLinks;

    // Update Wind Fans & Warp Portals active states + ambient wind/portal particles
    for (const fan of fans) {
      const wasActive = fan.active;
      fan.active = fan.linkIds ? fan.linkIds.every((k) => !!linkState[k]) : (!fan.linkId || !!linkState[fan.linkId]);
      if (fan.active && !wasActive && fan.linkIds && fan.x < 0) {
        SFX.unlock();
        showToast("✨ Both Temple Cores Locked — Twin Wind Fans Powered!");
      }
      if (fan.active) {
        fan.spin += dt * 13.5;
        if (Math.random() < 0.35) {
          pushParticle(
            fan.x + (Math.random() - 0.5) * 1.4, fan.y + 0.25, fan.z + (Math.random() - 0.5) * 1.4,
            fan.vx * 0.22 + (Math.random() - 0.5) * 0.6, 6.8 + Math.random() * 2.5, fan.vz * 0.22 + (Math.random() - 0.5) * 0.6,
            0.45, 0.36, [0.76, 0.96, 1.0], 6.0, 0
          );
        }
      }
    }
    for (const pt of portals) {
      pt.active = !pt.linkId || !!linkState[pt.linkId];
      if (pt.active && Math.random() < 0.22) {
        const end = Math.random() < 0.5 ? pt.a : pt.b;
        const a = Math.random() * Math.PI * 2;
        pushParticle(
          end[0] + Math.cos(a) * 0.85, end[1] + 1.25 + Math.sin(a) * 0.85, end[2] + (Math.random() - 0.5) * 0.3,
          -Math.cos(a) * 0.8, 0.6, 0,
          0.42, 0.30, LINK_COLORS[pt.color] || LINK_COLORS.gold, 2.5, 0
        );
      }
    }

    // Animate Platforms (Mode-scaled Movers, Drawbridges w/ invertLink, Co-op Lifts, Tight Crumbling Ledges)
    const crumbleDur = (currentBiome.crumbleTime || 0.44) * getModeCrumbleMul();
    const moverMul = getModeMoverMul();
    for (const p of platforms) {
      const prevX = p.x, prevY = p.y, prevZ = p.z;
      if (p.move) {
        const s = Math.sin(simTime * p.move.speed * moverMul + (p.move.phase || 0));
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
        if (on) {
          // Smooth elevator cycle (ascend -> 2.0s dwell at top -> descend -> 1.8s dwell at bottom) so falling never strands you!
          p.liftCycle = (p.liftCycle || 0) + dt;
          const period = 7.6;
          const ph = p.liftCycle % period;
          let target;
          if (ph < 1.9) target = ph / 1.9;                   // Smooth ride UP
          else if (ph < 3.9) target = 1.0;                   // Dwell at TOP plateau
          else if (ph < 5.8) target = 1.0 - (ph - 3.9) / 1.9;// Smooth return DOWN
          else target = 0.0;                                 // Dwell at BOTTOM bridge
          p.liftT += (target - p.liftT) * Math.min(1, 5.5 * dt);
        } else {
          p.liftCycle = 0;
          p.liftT += (0.0 - p.liftT) * Math.min(1, 2.6 * dt);
        }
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
              p.respawnTimer = 2.6;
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

    // Animate Patrolling Biome Guardians (+40% faster, mode-scaled + Telegraphed Radial Shockwave Rings!)
    const patrolMul = getModePatrolMul();
    const waveIdleDur = gameMode === "abyssal" ? 2.0 : (gameMode === "cozy" ? 3.4 : 2.6);
    const camHearCh = chars[activeChar] || chars.girl;
    for (const bp of bumpers) {
      if (bp.stunTimer > 0) {
        bp.stunTimer = Math.max(0, bp.stunTimer - dt);
        bp.wavePhase = "idle";
        bp.waveRadius = 0;
      } else {
        if (bp.wavePhase !== "charge") {
          const prevX = bp.x;
          bp.animT = (bp.animT || 0) + dt * patrolMul;
          const s = Math.sin(bp.animT * bp.speed + (bp.phase || 0));
          bp.x = bp.baseX + (bp.ax || 0) * s;
          bp.z = bp.baseZ + (bp.az || 0) * s;
          const dxB = bp.x - prevX;
          if (Math.abs(dxB) > 1e-4) {
            const targetYaw = dxB > 0 ? 1.15 : -1.15;
            let diff = targetYaw - (bp.facingYaw || 0);
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            bp.facingYaw = (bp.facingYaw || 0) + diff * Math.min(1, dt * 8.0);
          }
        }

        // Radial Shockwave Ring state machine (active only when a character is within 16m XZ & 4m Y!)
        const nearG = Math.abs(chars.girl.y - bp.y) < 4.0 && Math.hypot(chars.girl.x - bp.x, chars.girl.z - bp.z) < 16.0;
        const nearB = Math.abs(chars.boy.y - bp.y) < 4.0 && Math.hypot(chars.boy.x - bp.x, chars.boy.z - bp.z) < 16.0;
        if (gameStarted && !courseWon && !courseLost && (nearG || nearB)) {
          bp.waveTimer -= dt;
          if (bp.wavePhase === "idle") {
            bp.waveRadius = 0;
            if (bp.waveTimer <= 0) {
              bp.wavePhase = "charge";
              bp.waveTimer = 0.75;
              bp.waveRadius = 1.3;
              if (Math.hypot(camHearCh.x - bp.x, camHearCh.z - bp.z) < 15.0) SFX.shockWarn();
            }
          } else if (bp.wavePhase === "charge") {
            const cu = Math.max(0, Math.min(1, 1.0 - bp.waveTimer / 0.75));
            bp.waveRadius = 1.3 - cu * 0.55;
            if (bp.waveTimer <= 0) {
              bp.wavePhase = "expand";
              bp.waveTimer = 0.65;
              bp.waveRadius = 0.75;
              bp.waveHit.girl = false;
              bp.waveHit.boy = false;
              if (Math.hypot(camHearCh.x - bp.x, camHearCh.z - bp.z) < 16.0) SFX.shockPulse();
              spawnParticles(bp.x, bp.y + 0.25, bp.z, 12, [1.0, 0.36, 0.24], 4.2, 1.6);
            }
          } else if (bp.wavePhase === "expand") {
            const eu = Math.max(0, Math.min(1, 1.0 - bp.waveTimer / 0.65));
            bp.waveRadius = 0.75 + eu * ((bp.waveMaxR || 3.4) - 0.75);
            for (const ch of [chars.girl, chars.boy]) {
              if (bp.waveHit[ch.key]) continue;
              const distXZ = Math.hypot(ch.x - bp.x, ch.z - bp.z);
              if (Math.abs(distXZ - bp.waveRadius) < 0.45 && ch.y >= bp.y - 0.35 && ch.y <= bp.y + 0.62) {
                bp.waveHit[ch.key] = true;
                if (ch.anchored) {
                  SFX.stun();
                  recordSynergy("tether_bumper_stun");
                  spawnParticles(ch.x, ch.y + 0.5, ch.z, 14, LINK_COLORS.blue, 3.6, 2.6);
                  showToast("🛡 Ren's Anchor Shield blocked the Guardian Shockwave!");
                } else {
                  const invD = distXZ > 0.001 ? 1.0 / distXZ : 1.0;
                  ch.vx = (ch.x - bp.x) * invD * 12.5;
                  ch.vz = (ch.z - bp.z) * invD * 12.5;
                  ch.vy = Math.max(ch.vy, 5.6);
                  ch.grounded = false;
                  if (ch.invulnTimer <= 0) {
                    damageTeam(ch, "Blasted by a Guardian Shockwave!", false);
                  } else {
                    SFX.bump();
                  }
                }
              }
            }
            if (bp.waveTimer <= 0) {
              bp.wavePhase = "idle";
              bp.waveTimer = waveIdleDur;
              bp.waveRadius = 0;
            }
          }
        } else if (bp.wavePhase !== "idle") {
          bp.wavePhase = "idle";
          bp.waveTimer = 1.2;
          bp.waveRadius = 0;
        }
      }
    }

    // Animate Cute Chibi Animals (curious wandering, befriended companion following, 360 spin-flips & cheerful hops!)
    for (const cr of critters) {
      if (cr.greetCd > 0) cr.greetCd = Math.max(0, cr.greetCd - dt);
      if (cr.happyTimer > 0) cr.happyTimer = Math.max(0, cr.happyTimer - dt);
      if (cr.spinTimer > 0) cr.spinTimer = Math.max(0, cr.spinTimer - dt);

      let nearCh = null, nearD = 7.5;
      for (const ch of [chars.girl, chars.boy]) {
        const d = Math.hypot(ch.x - cr.x, ch.z - cr.z);
        if (d < nearD && Math.abs(ch.y - cr.baseY) < 3.0) {
          nearD = d;
          nearCh = ch;
        }
      }
      cr.inRange = !!(nearCh && nearD < 3.6);

      // Movement: befriended animals happily trot & follow their friend across the home platform; others gently wander!
      let goalX = cr.homeX, goalZ = cr.homeZ, moveSpd = 0.0;
      const friendCh = cr.befriended && cr.followChar ? chars[cr.followChar] : null;
      if (friendCh && Math.abs(friendCh.y - cr.baseY) < 2.6 && Math.hypot(friendCh.x - cr.homeX, friendCh.z - cr.homeZ) < 10.0) {
        const dToFriend = Math.hypot(friendCh.x - cr.x, friendCh.z - cr.z);
        if (dToFriend > 1.65) {
          const ang = Math.atan2(cr.x - friendCh.x, cr.z - friendCh.z);
          goalX = friendCh.x + Math.sin(ang) * 1.45;
          goalZ = friendCh.z + Math.cos(ang) * 1.45;
          moveSpd = 3.2;
        } else {
          goalX = cr.x; goalZ = cr.z;
        }
      } else if (!nearCh || nearD > 3.2) {
        // Gentle curious idle wander around home spot
        goalX = cr.homeX + Math.sin(simTime * 0.55 + cr.phase) * 0.72;
        goalZ = cr.homeZ + Math.cos(simTime * 0.42 + cr.phase * 1.3) * 0.65;
        moveSpd = 0.85;
      } else {
        goalX = cr.x; goalZ = cr.z;
      }
      // Strictly clamp inside home platform bounds so critters NEVER fall off edges!
      goalX = Math.max(cr.homeMinX, Math.min(cr.homeMaxX, goalX));
      goalZ = Math.max(cr.homeMinZ, Math.min(cr.homeMaxZ, goalZ));

      let moving = false;
      if (moveSpd > 0) {
        const mdx = goalX - cr.x, mdz = goalZ - cr.z;
        const md = Math.hypot(mdx, mdz);
        if (md > 0.08) {
          const step = Math.min(md, moveSpd * dt);
          cr.x += (mdx / md) * step;
          cr.z += (mdz / md) * step;
          moving = true;
          const moveYaw = Math.atan2(mdx, mdz);
          let yd = moveYaw - cr.yaw;
          while (yd > Math.PI) yd -= Math.PI * 2;
          while (yd < -Math.PI) yd += Math.PI * 2;
          cr.yaw += yd * Math.min(1, dt * 6.5);
        }
      }
      if (!moving) {
        const targetYaw = nearCh ? Math.atan2(nearCh.x - cr.x, nearCh.z - cr.z) : cr.baseYaw;
        let yDiff = targetYaw - cr.yaw;
        while (yDiff > Math.PI) yDiff -= Math.PI * 2;
        while (yDiff < -Math.PI) yDiff += Math.PI * 2;
        cr.yaw += yDiff * Math.min(1, dt * 5.2);
      }

      if (nearCh && nearD < 2.15 && cr.greetCd <= 0 && gameStarted) {
        cr.happyTimer = 0.85;
        cr.greetCd = 4.6;
        SFX.critter();
        spawnParticles(cr.x, cr.baseY + 0.95, cr.z, 8, cr.befriended ? LINK_COLORS.pink : LINK_COLORS.gold, 2.2, 2.6);
      }

      if (cr.happyTimer > 0) {
        const u = 1.0 - cr.happyTimer / 1.15;
        cr.hopY = Math.abs(Math.sin(u * Math.PI * 3.0)) * 0.52;
        cr.squashY = 1.0 + Math.sin(u * Math.PI * 6.0) * 0.14;
        cr.squashXZ = 1.0 / Math.sqrt(Math.max(0.7, cr.squashY));
      } else if (moving) {
        const trot = Math.abs(Math.sin(simTime * 10.5 + cr.phase));
        cr.hopY = trot * 0.18;
        cr.squashY = 0.94 + trot * 0.14;
        cr.squashXZ = 1.0 / Math.sqrt(cr.squashY);
      } else {
        const pulse = Math.sin(simTime * 2.5 + cr.phase);
        cr.hopY = pulse > 0.68 ? Math.sin(((pulse - 0.68) / 0.32) * Math.PI) * 0.18 : 0.0;
        const breath = 1.0 + Math.sin(simTime * 3.1 + cr.phase) * 0.035;
        cr.squashY = breath + cr.hopY * 0.45;
        cr.squashXZ = 1.0 / Math.sqrt(cr.squashY);
      }
    }

    // Floating Biome Atmosphere Motes (Forest sakura petals, Desert sand streaks, Arctic snow, Ocean bubbles!)
    const split2P = coop2P && !isSameWorld();
    if (Math.random() < (split2P ? 0.84 : 0.62)) {
      const fch = split2P ? (Math.random() < 0.5 ? chars.girl : chars.boy) : (chars[activeChar] || chars.girl);
      const fb = getCharBiome(fch);
      const bt = BIOME_THEMES[fb] || BIOME_THEMES.forest;
      const isRise = fb === "ocean";
      const isDesert = fb === "desert";
      const isArctic = fb === "arctic";
      const windVx = isDesert ? (windState.phase === "gust" ? windState.dir * 6.8 : 2.6) : (Math.random() - 0.5) * 1.1;
      const vy = isRise ? (1.6 + Math.random() * 1.4) : (isArctic ? -0.9 - Math.random() * 0.5 : (isDesert ? 0.35 : -0.35 + Math.random() * 0.5));
      const grav = isRise ? -0.55 : (isArctic ? 0.45 : (isDesert ? 0.35 : 0.25));
      const col = (fb === "forest" && Math.random() < 0.42) ? [1.0, 0.96, 0.78] : (bt.atmoCol || [1, 1, 1]);
      pushParticle(
        fch.x + (Math.random() - 0.5) * 22.0,
        fch.y + (isRise ? -1.4 : 4.2 + Math.random() * 3.8),
        fch.z + (Math.random() - 0.5) * 24.0,
        windVx, vy, (Math.random() - 0.5) * 1.1,
        1.8 + Math.random() * 1.2,
        0.38 + Math.random() * 0.18,
        col,
        grav,
        isDesert ? 0.45 : 1.15,
        "petal"
      );
    }

    // Ambient Natural Biome Trap Particles (swamp bubbles, quicksand puffs, frost mist, whirlpool foam!)
    if (Math.random() < 0.42) {
      const focus = chars[activeChar] || chars.girl;
      for (const hz of hazardZones) {
        if (Math.abs(hz.x - focus.x) < 28 && Math.abs(hz.z - focus.z) < 26) {
          const bt = BIOME_THEMES[hz.biome] || BIOME_THEMES.forest;
          const col = Math.random() < 0.55 ? bt.trapCol : bt.trapCol2;
          pushParticle(
            focus.x + (Math.random() - 0.5) * 18.0, hz.y + 0.15, focus.z + (Math.random() - 0.5) * 20.0,
            (Math.random() - 0.5) * 0.8, 1.8 + Math.random() * 1.8, (Math.random() - 0.5) * 0.8,
            0.75 + Math.random() * 0.55, 0.34 + Math.random() * 0.32, col, 3.2, 0.4
          );
          break;
        }
      }
    }

    // Animate Bounce Pads & Capped Swap-and-Pop Particles (ZERO splice O(n) churn!)
    for (const b of bounces) if (b.anim > 0) b.anim = Math.max(0, b.anim - dt * 3.5);
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        const last = particles.length - 1;
        if (i !== last) particles[i] = particles[last];
        particles.pop();
        continue;
      }
      pt.vy -= (pt.grav !== undefined ? pt.grav : 9.8) * dt;
      const swayX = pt.sway ? Math.sin(simTime * 2.8 + pt.phase) * pt.sway : 0;
      pt.x += (pt.vx + swayX) * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
    }
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0 && DOM.toastBanner) DOM.toastBanner.style.opacity = "0";
    }

    // Camera orbit keys + Gamepad right-stick (or slow ambient orbit on Title Screen)
    const modalOpen = isModalOpen();
    if (!gameStarted) {
      camYaw += dt * 0.22;
    } else if (!modalOpen) {
      if (keys["KeyQ"]) camYaw += dt * 2.1;
      if (keys["KeyE"]) camYaw -= dt * 2.1;
      if (gpCamYawDelta !== 0) camYaw += gpCamYawDelta;
      if (gpCamPitchDelta !== 0) camPitch = Math.max(0.08, Math.min(1.10, camPitch + gpCamPitchDelta));
    }

    // Gather inputs for Hana (Girl) & Ren (Boy) — Keyboard + Touch + Dual HTML5 Gamepads
    let gX = 0, gZ = 0, gDash = false;
    let bX = 0, bZ = 0, bDash = false;
    if (gameStarted && !courseWon && !courseLost && !modalOpen) {
      if (coop2P) {
        if (keys["KeyA"]) gX -= 1; if (keys["KeyD"]) gX += 1;
        if (keys["KeyW"]) gZ -= 1; if (keys["KeyS"]) gZ += 1;
        gX += gpMoveP1X; gZ += gpMoveP1Z;
        gDash = !!keys["ShiftLeft"] || gpRunP1;
        if (keys["ArrowLeft"]) bX -= 1; if (keys["ArrowRight"]) bX += 1;
        if (keys["ArrowUp"])   bZ -= 1; if (keys["ArrowDown"])  bZ += 1;
        bX += gpMoveP2X; bZ += gpMoveP2Z;
        bDash = !!keys["ShiftRight"] || gpRunP2;
      } else {
        let ax = 0, az = 0;
        if (keys["KeyA"] || keys["ArrowLeft"])  ax -= 1;
        if (keys["KeyD"] || keys["ArrowRight"]) ax += 1;
        if (keys["KeyW"] || keys["ArrowUp"])    az -= 1;
        if (keys["KeyS"] || keys["ArrowDown"])  az += 1;
        ax += joyX + gpMoveP1X;
        az += joyY + gpMoveP1Z;
        const dsh = !!(keys["ShiftLeft"] || keys["ShiftRight"] || touchDash || gpRunP1);
        if (activeChar === "girl") { gX = ax; gZ = az; gDash = dsh; }
        else { bX = ax; bZ = az; bDash = dsh; }
        // Even in Solo Swap, a connected Pad 2 can move Ren directly!
        if (gpMoveP2X !== 0 || gpMoveP2Z !== 0 || gpRunP2) {
          bX += gpMoveP2X; bZ += gpMoveP2Z; bDash = bDash || gpRunP2;
        }
      }
    }

    stepCharacter(chars.girl, gX, gZ, gDash, dt);
    stepCharacter(chars.boy,  bX, bZ, bDash, dt);

    // Hana vs Ren solid separation (never clip into each other!)
    const dx = chars.girl.x - chars.boy.x, dz = chars.girl.z - chars.boy.z;
    const minSep = PLAYER_R * 2.0;
    const d2 = dx*dx + dz*dz;
    if (d2 < minSep * minSep && Math.abs(chars.girl.y - chars.boy.y) < PLAYER_H) {
      const d = Math.sqrt(d2) || 0.001, push = (minSep - d) * 0.5;
      const nx = dx / d, nz = dz / d;
      chars.girl.x += nx * push; chars.girl.z += nz * push;
      chars.boy.x  -= nx * push; chars.boy.z  -= nz * push;
    }

    // === LIVE RED STRING OF FATE: CROSS-REALM SYNC & SAME-WORLD TETHER MECHANICS ===
    const sameW = isSameWorld();
    const gFP = chars.girl.fingerPos, bFP = chars.boy.fingerPos;
    const ax = gFP ? gFP[0] : chars.girl.x, ay = gFP ? gFP[1] : chars.girl.y + 0.45, az = gFP ? gFP[2] : chars.girl.z;
    const bx = bFP ? bFP[0] : chars.boy.x,  by = bFP ? bFP[1] : chars.boy.y  + 0.45, bz = bFP ? bFP[2] : chars.boy.z;
    const txVec = bx - ax, tyVec = by - ay, tzVec = bz - az;

    if (sameW) {
      tetherDist = Math.hypot(txVec, tyVec, tzVec);
      tetherCharged = chars.boy.anchored || (tetherDist >= 17.0 && tetherDist < 24.5);
      tetherTaut = tetherDist >= 24.5;
    } else {
      // Unseen separate realms: sync distance along progression Z & elevation Y (never 280m across the void!)
      tetherDist = Math.hypot(chars.boy.z - chars.girl.z, chars.boy.y - chars.girl.y);
      tetherCharged = chars.boy.anchored || (tetherDist >= 22.0 && tetherDist < 34.0);
      tetherTaut = tetherDist >= 34.0;
    }

    // Grand Reunion Celebration the moment both characters enter Sector 12 (same world) for the FIRST time!
    if (gameStarted && !courseWon && !courseLost && sameW && !reunionAnnounced) {
      reunionAnnounced = true;
      SFX.quotaReady();
      spawnParticles(chars.girl.x, chars.girl.y + 1.2, chars.girl.z, 28, LINK_COLORS.pink, 4.5, 4.2);
      spawnParticles(chars.boy.x,  chars.boy.y  + 1.2, chars.boy.z,  28, LINK_COLORS.blue, 4.5, 4.2);
      spawnParticles(0, (chars.girl.y + chars.boy.y) * 0.5 + 1.5, (chars.girl.z + chars.boy.z) * 0.5, 32, LINK_COLORS.gold, 5.2, 4.6);
      showToast(`✨ WORLDS REUNITED! Hana & Ren finally meet in the ${BIOME_THEMES[currentBiome.endBiome].name} Temple!`);
      triggerStorySector(12);
    }

    if (gameStarted && !courseWon && !courseLost) {
      // IB-11: Zero invisible tether snap-back wall — keep visual taut pulse & non-blocking reminder only!
      const stretchLim = sameW ? 27.5 : 38.0;
      if (tetherDist > stretchLim && tautToastCd <= 0) {
        tautToastCd = 3.2;
        showToast("✦ Red String Taut! Swap [Tab] or advance your partner to stay in sync!");
      }

      // Light up Genshin Teleport Waypoint Spires when either explorer passes beside them
      for (let i = 0; i < landmarks.length; i++) {
        const lm = landmarks[i];
        if (lm.kind !== "waypoint" || lm.lit) continue;
        for (const ch of [chars.girl, chars.boy]) {
          if (Math.abs(ch.x - lm.x) < 16.0 && ch.z <= lm.z + 4.0 && ch.z >= lm.z - 12.0) {
            lm.lit = true;
            spawnParticles(lm.x, lm.y + 2.4, lm.z, 16, LINK_COLORS.gold, 3.2, 3.0);
            break;
          }
        }
      }

      // Resonance Crystals: Echo Crystals (proximity in separate realms) & Tether-Slice Crystals (Sector 12!)
      for (const cr of crystals) {
        if (cr.activated) continue;
        let hitCr = false;
        if (cr.echo || !sameW) {
          for (const ch of [chars.girl, chars.boy]) {
            if (Math.hypot(ch.x - cr.x, (ch.y + 0.9) - cr.y, ch.z - cr.z) < 2.25) {
              hitCr = true;
              break;
            }
          }
        } else {
          hitCr = pointSegDist3D(cr.x, cr.y, cr.z, ax, ay, az, bx, by, bz) < 1.85;
        }
        if (hitCr) {
          const chargeMul = synergy.surgeActive ? 1.45 : 1.0;
          cr.charge = Math.min(1.0, cr.charge + dt * (cr.echo ? 2.4 : (tetherCharged ? 1.85 : 1.05)) * chargeMul);
          if (Math.random() < 0.65) {
            spawnParticles(cr.x, cr.y, cr.z, 1, LINK_COLORS.gold, 2.2, 2.4);
          }
          if (cr.charge >= 1.0) {
            cr.activated = true;
            crystalsActivated++;
            timeLeft += cr.bonusTime;
            if (!cr.echo) starsCollected += 3; // Sector 12 Resonance Crystals also grant +3 Bonus ★!
            SFX.crystalDone();
            recordSynergy("tether_crystal_slice");
            spawnParticles(cr.x, cr.y, cr.z, 26, LINK_COLORS.gold, 5.0, 4.4);
            spawnParticles(cr.x, cr.y, cr.z, 14, LINK_COLORS.blue, 4.2, 3.6);
            showToast(`✦ ${cr.label}! +${cr.bonusTime}s Time & +350 Score!${!cr.echo ? " (+3 ★)" : ""}`);
          }
        } else if (cr.charge > 0) {
          cr.charge = Math.max(0, cr.charge - dt * 0.45);
        }
      }

      // Charged Energy Tether Guardian Stun (active when reunited in the same world!)
      if (sameW && tetherCharged) {
        for (const bp of bumpers) {
          if (bp.stunTimer > 0) continue;
          const dBp = pointSegDist3D(bp.x, bp.y + 0.6, bp.z, ax, ay, az, bx, by, bz);
          if (dBp < 1.45) {
            bp.stunTimer = 3.2;
            bp.wavePhase = "idle";
            bp.waveRadius = 0;
            SFX.stun();
            recordSynergy("tether_bumper_stun");
            spawnParticles(bp.x, bp.y + 0.7, bp.z, 18, [0.38, 0.92, 1.0], 4.2, 3.2);
            showToast("⚡ Guardian Stunned by Charged Red String (3.2s)!");
          }
        }
      }
    }

    // Check Dual Summit Goal Pads (Hana Pad = goalPos.x - 1.5, Ren Pad = goalPos.x + 1.5)
    chars.girl.onGoalPad = Math.hypot(chars.girl.x - (goalPos[0] - 1.5), chars.girl.z - goalPos[2]) < 1.7 && Math.abs(chars.girl.y - goalPos[1]) < 1.8;
    chars.boy.onGoalPad  = Math.hypot(chars.boy.x  - (goalPos[0] + 1.5), chars.boy.z  - goalPos[2]) < 1.7 && Math.abs(chars.boy.y  - goalPos[1]) < 1.8;

    const quotaMet = gameMode === "cozy" || starsCollected >= starQuota;
    if (gameStarted && !courseWon && !courseLost && (chars.girl.onGoalPad || chars.boy.onGoalPad) && !quotaMet && earlySummitToastCd <= 0) {
      earlySummitToastCd = 2.6;
      showToast(`Summit Locked! Collect ${starQuota - starsCollected} more ★ (or return through the Gold Portal) to unlock!`);
    }

    if (gameStarted && !courseWon && !courseLost && quotaMet && chars.girl.onGoalPad && chars.boy.onGoalPad) {
      completeCourseVictory(false);
    }

    // Camera follow (orbits Hana's starting terrace on Title Screen; tracks active character or reunited midpoint in gameplay)
    let tx, ty, tz;
    if (!gameStarted) {
      tx = chars.girl.x; ty = chars.girl.y + 2.0; tz = chars.girl.z - 4.0;
    } else if (coop2P && sameW) {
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

    updateHud(dt);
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
      gl.uniform1f(cLoc.uOutline, 0.0058);
      gl.uniform1i(cLoc.uShading, 2);
      gl.uniform3fv(cLoc.uSolidColor, hurtFlash ? _v3HurtOutline : _v3ChibiOutline);
      gl.drawElements(gl.TRIANGLES, mesh.iCount, gl.UNSIGNED_SHORT, 0);
      gl.cullFace(gl.BACK);
    }
    gl.uniform1f(cLoc.uOutline, 0.0);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.0, 1.0);
    if (hurtFlash) {
      gl.uniform1i(cLoc.uShading, 2);
      gl.uniform3fv(cLoc.uSolidColor, _v3HurtFlash);
    } else {
      gl.uniform1i(cLoc.uShading, shadingMode === "unlit" ? 4 : 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, mesh.tex);
      gl.uniform1i(cLoc.uTex, 0);
    }
    gl.drawElements(gl.TRIANGLES, mesh.iCount, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  function drawChibiProp(mesh, modelMat, tint = _v3One, outlineThick = 0.0028, flashCol = null, isFoliage = 0.0) {
    gl.uniformMatrix4fv(pLoc.uModel, false, modelMat);
    gl.uniform1f(pLoc.uIsFoliage, isFoliage);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bPos); gl.enableVertexAttribArray(pLoc.aPos); gl.vertexAttribPointer(pLoc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bNrm); gl.enableVertexAttribArray(pLoc.aNrm); gl.vertexAttribPointer(pLoc.aNrm, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bCol); gl.enableVertexAttribArray(pLoc.aCol); gl.vertexAttribPointer(pLoc.aCol, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.bIdx);

    if (showOutline && outlineThick > 0) {
      gl.cullFace(gl.FRONT);
      gl.uniform1f(pLoc.uOutline, outlineThick);
      gl.uniform1i(pLoc.uShading, 2);
      gl.uniform3fv(pLoc.uSolidColor, flashCol ? flashCol : _v3PropOutline);
      gl.drawElements(gl.TRIANGLES, mesh.iCount, gl.UNSIGNED_SHORT, 0);
      gl.cullFace(gl.BACK);
    }
    gl.uniform1f(pLoc.uOutline, 0.0);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.0, 1.0);
    if (flashCol) {
      gl.uniform1i(pLoc.uShading, 2);
      gl.uniform3fv(pLoc.uSolidColor, flashCol);
    } else {
      gl.uniform1i(pLoc.uShading, shadingMode === "unlit" ? 4 : 0);
      gl.uniform3fv(pLoc.uTint, tint);
    }
    gl.drawElements(gl.TRIANGLES, mesh.iCount, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  // Helpers for Red String 3D anti-clipping & platform-edge magical fade
  function pushOutBoxStr(pt, cx, topY, botY, cz, halfW, halfD, preferTop) {
    const minX = cx - halfW, maxX = cx + halfW;
    const minZ = cz - halfD, maxZ = cz + halfD;
    if (pt[0] <= minX || pt[0] >= maxX || pt[1] <= botY || pt[1] >= topY || pt[2] <= minZ || pt[2] >= maxZ) return false;
    const toTop = topY - pt[1];
    if (preferTop && toTop <= 0.72) { pt[1] = topY; return true; }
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

  function pushOutCylStr(pt, cx, cz, botY, topY, r) {
    if (pt[1] <= botY || pt[1] >= topY) return;
    const dx = pt[0] - cx, dz = pt[2] - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      const d = Math.sqrt(d2) || 0.0001;
      pt[0] = cx + (dx / d) * r;
      pt[2] = cz + (dz / d) * r;
    }
  }

  function findCharPlatform(ch) {
    if (ch.onPlatform && !ch.onPlatform.fallen) return ch.onPlatform;
    let best = null, bestY = -999;
    for (const p of platforms) {
      if (p.fallen || Math.abs(p.x - ch.x) > 20 || Math.abs(p.z - ch.z) > 20) continue;
      if (p.prefab === "drawbridge" && p.ext < 0.20) continue;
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

  // Per-character posed bone cache & per-viewport camera state (fixes B-06 split-screen/PiP pitch jitter!)
  const charPoseCache = { girl: null, boy: null };
  const camStates = {
    main: { pitchLift: 0 },
    girl: { pitchLift: 0 },
    boy:  { pitchLift: 0 },
    pip:  { pitchLift: 0 },
  };
  const _v3Cam = new Float32Array(3);
  const _v3Eye = new Float32Array(3);
  const _v3Look = new Float32Array(3);
  const _v3Up = new Float32Array([0, 1, 0]);
  const _v3One = new Float32Array([1, 1, 1]);
  const _v3ChibiOutline = new Float32Array([0.19, 0.13, 0.15]);
  const _v3HurtOutline = new Float32Array([1.0, 0.25, 0.35]);
  const _v3HurtFlash = new Float32Array([1.0, 0.56, 0.62]);
  const _v3PropOutline = new Float32Array([0.24, 0.16, 0.18]);
  const _v3TrapShadow = new Float32Array([1.0, 0.28, 0.24]);
  const _v3TrapRing = new Float32Array([1.0, 0.36, 0.22]);
  const BIOME_ID_MAP = { forest: 0.0, desert: 1.0, arctic: 2.0, ocean: 3.0 };

  function rayHitsAabb(ox, oy, oz, dx, dy, dz, minX, maxX, minY, maxY, minZ, maxZ, maxT) {
    let tmin = 0.0, tmax = maxT;
    if (Math.abs(dx) < 1e-6) { if (ox < minX || ox > maxX) return -1; }
    else {
      let t1 = (minX - ox) / dx, t2 = (maxX - ox) / dx;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    if (Math.abs(dy) < 1e-6) { if (oy < minY || oy > maxY) return -1; }
    else {
      let t1 = (minY - oy) / dy, t2 = (maxY - oy) / dy;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    if (Math.abs(dz) < 1e-6) { if (oz < minZ || oz > maxZ) return -1; }
    else {
      let t1 = (minZ - oz) / dz, t2 = (maxZ - oz) / dz;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    return tmin;
  }

  // Zero-GC 3D world-to-2D CSS pixel projection for diegetic Stamina Wheel & Floating Waypoint
  function projectToScreen(wx, wy, wz, vp, cssW, cssH, out) {
    const cx = vp[0]*wx + vp[4]*wy + vp[8]*wz  + vp[12];
    const cy = vp[1]*wx + vp[5]*wy + vp[9]*wz  + vp[13];
    const cz = vp[2]*wx + vp[6]*wy + vp[10]*wz + vp[14];
    const cw = vp[3]*wx + vp[7]*wy + vp[11]*wz + vp[15];
    const inFront = cw > 0.05;
    const invW = 1.0 / (Math.abs(cw) > 0.001 ? Math.abs(cw) : 0.001);
    const nx = (inFront ? cx : -cx) * invW;
    const ny = (inFront ? cy : -cy) * invW;
    out[0] = (nx * 0.5 + 0.5) * cssW;
    out[1] = (0.5 - ny * 0.5) * cssH;
    out[2] = inFront ? (cz * invW) : 2.0;
    return inFront;
  }

  function renderViewport(vx, vy, vw, vh, targetX, targetY, targetZ, sky, hideCharKey, viewWorldX, isUnified2P, dt, camState = camStates.main, viewBiome = "forest") {
    gl.viewport(vx, vy, vw, vh);
    gl.scissor(vx, vy, vw, vh);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const atmoExt = BIOME_ATMO_EXT[viewBiome] || BIOME_ATMO_EXT.forest;

    // Smart Camera Spring-Arm (per-viewport pitchLift + checks both platforms & canyon naturalWalls!)
    const dyn2PDist = Math.max(13.5, Math.min(26.0, 9.5 + tetherDist * 0.72));
    const baseDist = !gameStarted ? 15.0 : (isUnified2P ? Math.max(camDist, dyn2PDist) : camDist);
    let effDist = baseDist;
    let clipRatio = 0.0;
    const rawPitch = camPitch + camState.pitchLift;
    const dirX0 = Math.sin(camYaw) * Math.cos(rawPitch);
    const dirY0 = Math.sin(rawPitch);
    const dirZ0 = Math.cos(camYaw) * Math.cos(rawPitch);
    for (const p of platforms) {
      if (p.fallen || Math.abs(p.z - targetZ) > 32 || Math.abs(p.x - viewWorldX) > 75 || (p.prefab === "drawbridge" && p.ext < 0.20)) continue;
      const pad = 0.35;
      const tmin = rayHitsAabb(
        targetX, targetY, targetZ, dirX0, dirY0, dirZ0,
        p.x - p.sx * 0.5 - pad, p.x + p.sx * 0.5 + pad,
        p.y - p.sy - pad, p.y + pad * 0.5,
        p.z - p.sz * 0.5 - pad, p.z + p.sz * 0.5 + pad,
        effDist
      );
      if (tmin > 0.45 && tmin < effDist) {
        effDist = Math.max(4.4, tmin - 0.15);
        clipRatio = Math.max(clipRatio, 1.0 - (effDist / baseDist));
      }
    }
    for (const nw of naturalWalls) {
      if (nw.isVista) continue; // Never pull camera in for distant vista peaks
      if (Math.abs(nw.z - targetZ) > 28 || Math.abs(nw.x - viewWorldX) > 55) continue;
      const pad = 0.28;
      const tmin = rayHitsAabb(
        targetX, targetY, targetZ, dirX0, dirY0, dirZ0,
        nw.x - nw.sx * 0.5 - pad, nw.x + nw.sx * 0.5 + pad,
        nw.y - pad, nw.y + nw.sy + pad,
        nw.z - nw.sz * 0.5 - pad, nw.z + nw.sz * 0.5 + pad,
        effDist
      );
      if (tmin > 0.45 && tmin < effDist) {
        effDist = Math.max(4.4, tmin - 0.15);
        clipRatio = Math.max(clipRatio, 1.0 - (effDist / baseDist));
      }
    }
    const wantLift = clipRatio > 0.05 ? Math.min(0.36, clipRatio * 0.55) : 0.0;
    camState.pitchLift += (wantLift - camState.pitchLift) * Math.min(1, dt * 8.0);
    const effPitch = Math.min(1.18, camPitch + camState.pitchLift);
    const dirX = Math.sin(camYaw) * Math.cos(effPitch);
    const dirY = Math.sin(effPitch);
    const dirZ = Math.cos(camYaw) * Math.cos(effPitch);
    const shakeX = camShake > 0 ? Math.sin(simTime * 82.0) * camShake * 0.45 : 0;
    const shakeY = camShake > 0 ? Math.cos(simTime * 96.0) * camShake * 0.35 : 0;
    const lookX = targetX + shakeX;
    const lookY = targetY + shakeY;
    const lookZ = targetZ;
    const camX = lookX + effDist * dirX;
    const camY = lookY + effDist * dirY;
    const camZ = lookZ + effDist * dirZ;
    _v3Cam[0] = camX; _v3Cam[1] = camY; _v3Cam[2] = camZ;
    _v3Eye[0] = camX; _v3Eye[1] = camY; _v3Eye[2] = camZ;
    _v3Look[0] = lookX; _v3Look[1] = lookY; _v3Look[2] = lookZ;
    const effFov = (45 + fovKick) * Math.PI / 180;
    const proj = mat4Perspective(effFov, vw / Math.max(1, vh), 0.1, 260.0, _mProj);
    const view = mat4LookAt(_v3Eye, _v3Look, _v3Up, _mView);

    // --- PASS 2: 3D BIOME WORLD & PREFABS (STRICT REALM + VIEW-FRUSTUM CULLING!) ---
    const CULL_Z = 108.0;
    const CULL_X = 96.0; // Realms are 280m apart — guarantees ZERO cross-realm visibility even on wide S-curves!
    const fwdX = -Math.sin(camYaw), fwdZ = -Math.cos(camYaw);
    const aspectPad = (vw / Math.max(1, vh)) * Math.tan(effFov * 0.5) * 1.38;
    const inRealm = (x, z, r = 16.0) => {
      if (Math.abs(x - viewWorldX) > CULL_X || Math.abs(z - targetZ) > CULL_Z) return false;
      // Full horizontal + behind-camera view-frustum cull (cuts off-screen triangles >50% with zero popping!)
      const relX = x - camX, relZ = z - camZ;
      const fwd = relX * fwdX + relZ * fwdZ;
      if (fwd < -r) return false;
      const side = Math.abs(relX * (-fwdZ) + relZ * fwdX);
      return side <= Math.max(0.0, fwd) * aspectPad + r;
    };

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.useProgram(worldProg);
    gl.uniformMatrix4fv(wLoc.uProj, false, proj);
    gl.uniformMatrix4fv(wLoc.uView, false, view);
    gl.uniform3fv(wLoc.uCamPos, _v3Cam);
    gl.uniform3fv(wLoc.uFogCol, sky.fog);
    gl.uniform3fv(wLoc.uFogHorizonCol, atmoExt.fogHorizonCol);
    gl.uniform4fv(wLoc.uFogParams, atmoExt.fogParams);
    gl.uniform3fv(wLoc.uHemiSky, atmoExt.hemiSky);
    gl.uniform3fv(wLoc.uHemiGnd, atmoExt.hemiGnd);
    gl.uniform3fv(wLoc.uSunDir, atmoExt.sunDir);
    gl.uniform3fv(wLoc.uSunCol, sky.sun);
    gl.uniform1f(wLoc.uTime, simTime);
    gl.uniform1f(wLoc.uBiomeId, BIOME_ID_MAP[viewBiome] || 0.0);

    // Grounded Natural Biome Trap Floors (Cider Lake / Quicksand Pit / Glacial Fjord / Fontaine Lagoon!)
    for (const hz of hazardZones) {
      if (!inRealm(hz.x, hz.z)) continue;
      const bt = BIOME_THEMES[hz.biome] || BIOME_THEMES.forest;
      const m = PREFABS[bt.trap] || PREFABS.trap_forest;
      const waveY = (hz.biome === "ocean" || hz.biome === "arctic" || hz.biome === "forest")
        ? Math.sin(simTime * 2.0 + hz.z * 0.12) * 0.14
        : 0.0;
      const swirlX = hz.biome === "desert" ? Math.sin(simTime * 1.3 + hz.z * 0.09) * 0.28 : 0.0;
      drawWorldMesh(m, mat4TRS(hz.x + swirlX, hz.y + waveY, hz.z, 0, 0, 0, hz.sx, 1.0, hz.sz, _mTRS));
    }
    // Grounded Biome Cliff Pillars (anchors every terrain plateau down into the canyon floor — ZERO floating boxes!)
    for (const cp of cliffPillars) {
      if (!inRealm(cp.x, cp.z)) continue;
      const bt = BIOME_THEMES[cp.biome] || BIOME_THEMES.forest;
      const m = PREFABS[bt.cliff] || PREFABS.cliff_forest;
      drawWorldMesh(m, mat4TRS(cp.x, cp.y, cp.z, 0, 0, 0, cp.sx, cp.sy, cp.sz, _mTRS));
    }
    // Architectural Columns supporting overlapping 2nd-story rooftops!
    for (const rp of rooftopPillars) {
      if (!inRealm(rp.x, rp.z)) continue;
      const bt = BIOME_THEMES[rp.biome] || BIOME_THEMES.forest;
      drawWorldMesh(PREFABS.rooftop_pillar, mat4TRS(rp.x, rp.y, rp.z, 0, 0, 0, 0.72, rp.sy, 0.72, _mTRS), bt.pillarTint || _v3One);
    }
    // Natural Biome Terraced Foothills & Distant Panoramic Genshin Horizon Vista Silhouettes!
    for (const nw of naturalWalls) {
      if (!inRealm(nw.x, nw.z, nw.isVista ? 28.0 : 16.0)) continue;
      const bt = BIOME_THEMES[nw.biome] || BIOME_THEMES.forest;
      const m = PREFABS[nw.isVista ? bt.vista : bt.ridge] || PREFABS.ridge_forest;
      drawWorldMesh(m, mat4TRS(nw.x, nw.y, nw.z, 0, 0, 0, nw.sx, nw.sy, nw.sz, _mTRS));
    }

    for (const p of platforms) {
      if (p.fallen || !inRealm(p.x, p.z) || (p.prefab === "drawbridge" && p.ext < 0.20)) continue;
      const m = PREFABS[p.prefab] || PREFABS.grass_island;
      const sz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
      let tint = p.color ? LINK_COLORS[p.color] : _v3One;
      if (p.crumble) tint = p.crumbleTimer > 0 ? [1.0, 0.36, 0.28] : [0.98, 0.90, 0.76];
      drawWorldMesh(m, mat4TRS(p.x + (p.shakeX || 0), p.y, p.z, 0, 0, 0, p.sx, p.sy, sz, _mTRS), tint);
    }
    for (const lv of levers) {
      if (!inRealm(lv.x, lv.z)) continue;
      const tilt = lv.active ? 0.55 : -0.35;
      const col = lv.active ? [0.32, 0.96, 0.62] : LINK_COLORS[lv.color];
      drawWorldMesh(PREFABS.coop_lever, mat4TRS(lv.x, lv.y, lv.z, 0, 0, tilt, 1, 1, 1), col);
    }
    for (const pl of plates) {
      if (!inRealm(pl.x, pl.z)) continue;
      const sy = pl.pressed ? 0.45 : 1.0;
      const col = pl.pressed ? [0.32, 0.96, 0.62] : LINK_COLORS[pl.color];
      drawWorldMesh(PREFABS.pressure_plate, mat4TRS(pl.x, pl.y, pl.z, 0, 0, 0, 1, sy, 1), col);
    }
    // Wave 4 1:1 WYSIWYG Gates (3.2m Sculpted Ruin Archway — ZERO sky overhang or side wings!)
    for (const g of gates) {
      if (g.openT >= 0.96 || !inRealm(g.x, g.z)) continue;
      const col = LINK_COLORS[g.color] || LINK_COLORS.pink;
      const curH = (1.0 - g.openT) * 3.2;
      drawWorldMesh(PREFABS.ruin_seal_gate, mat4TRS(g.x, g.y, g.z, 0, 0, 0, g.sx, curH, 1.0, _mTRS), col, 1.0, 0.16);
    }
    // Sleek Low Non-Colliding 1.25m Ruin Bollard Markers on Dormant Partner-Linked Mechanisms (ZERO phantom walls!)
    for (const p of platforms) {
      if (p.fallen || !inRealm(p.x, p.z)) continue;
      if (p.prefab === "drawbridge" && p.linkId && p.ext < 0.65) {
        const col = LINK_COLORS[p.color] || LINK_COLORS.gold;
        drawWorldMesh(PREFABS.ruin_seal_bollard, mat4TRS(p.x, p.y, p.z + p.sz * 0.42, 0, 0, 0, p.sx * 0.92, 1.25, 0.72, _mTRS), col, 1.0, 0.22);
      } else if (p.prefab === "coop_lift" && p.linkId && p.liftT < 0.45) {
        const col = LINK_COLORS[p.color] || LINK_COLORS.blue;
        const wallZ = p.z - p.sz * 0.5 - 0.15;
        drawWorldMesh(PREFABS.ruin_seal_bollard, mat4TRS(p.x, p.y, wallZ, 0, 0, 0, p.sx * 0.85, 1.25, 0.72, _mTRS), col, 1.0, 0.22);
      }
    }
    for (const fan of fans) {
      if ((!fan.linkId && !fan.linkIds) || fan.active || !inRealm(fan.x, fan.z)) continue;
      const col = LINK_COLORS[fan.color] || LINK_COLORS.gold;
      drawWorldMesh(PREFABS.ruin_seal_bollard, mat4TRS(fan.x, fan.y, fan.z - 1.55, 0, 0, 0, 3.0, 1.25, 0.72, _mTRS), col, 1.0, 0.22);
    }
    for (const pt of portals) {
      if (!pt.linkId || pt.active || !inRealm(pt.a[0], pt.a[2])) continue;
      const col = LINK_COLORS[pt.color] || LINK_COLORS.gold;
      drawWorldMesh(PREFABS.ruin_seal_bollard, mat4TRS(pt.a[0], pt.a[1], pt.a[2] - 1.35, 0, 0, 0, 3.2, 1.25, 0.72, _mTRS), col, 1.0, 0.22);
    }
    for (const bp of bumpers) {
      if (!inRealm(bp.x, bp.z) || (bp.meshKey && WORLD_MESHES[bp.meshKey])) continue;
      const stunned = bp.stunTimer > 0;
      const jx = stunned ? Math.sin(simTime * 75.0) * 0.06 : 0;
      const bTint = (bp.biome && BIOME_THEMES[bp.biome]) ? BIOME_THEMES[bp.biome].bumperTint : currentBiome.bumperTint;
      const col = stunned ? [0.32, 0.92, 1.0] : bTint;
      const spin = stunned ? 0 : (bp.animT || simTime) * 1.8;
      drawWorldMesh(PREFABS.hazard_bumper, mat4TRS(bp.x + jx, bp.y, bp.z, spin, 0, 0, 1, 1, 1), col, 1.0, stunned ? 0.35 : 0.0);
    }
    for (const b of bounces) {
      if (!inRealm(b.x, b.z)) continue;
      const sY = 1.0 + Math.sin(b.anim * Math.PI * 2) * 0.28 * b.anim;
      drawWorldMesh(PREFABS.bounce_pad, mat4TRS(b.x, b.y, b.z, 0, 0, 0, 1 / Math.sqrt(sY), sY, 1 / Math.sqrt(sY)), currentBiome.bounceTint);
    }
    for (const cr of crates) {
      if (!inRealm(cr.x, cr.z)) continue;
      const col = cr.onPlate ? [0.46, 0.98, 0.72] : [1.0, 0.96, 0.88];
      drawWorldMesh(PREFABS.rune_crate, mat4TRS(cr.x, cr.y, cr.z, 0, 0, 0, 1, 1, 1), col, 1.0, cr.onPlate ? 0.35 : 0.0);
    }
    for (const sw of timedSwitches) {
      if (!inRealm(sw.x, sw.z)) continue;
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
    // Ordered 3-Rune Sequence Pillars (pulsing gold target ring marks next pillar in 1->2->3 order!)
    for (const rp of runePillars) {
      if (!inRealm(rp.x, rp.z)) continue;
      const curStep = seqProgress[rp.seqId] || 0;
      const isNext = !rp.solved && rp.orderIdx === curStep;
      const col = rp.solved ? [0.34, 0.98, 0.66] : (rp.lit ? [1.0, 0.90, 0.36] : (isNext ? (LINK_COLORS[rp.color] || LINK_COLORS.gold) : [0.54, 0.58, 0.68]));
      drawWorldMesh(PREFABS.rune_pillar, mat4TRS(rp.x, rp.y, rp.z, 0, 0, 0, 1, 1, 1), col, 1.0, (rp.lit || isNext) ? 0.55 : 0.10);
      if (isNext) {
        const rSc = 0.92 + Math.sin(simTime * 5.5) * 0.14;
        drawWorldMesh(PREFABS.ring, mat4TRS(rp.x, rp.y + 1.15 + Math.sin(simTime * 4.0) * 0.12, rp.z, simTime * 2.8, 0, 0, rSc, 1, rSc), LINK_COLORS.gold, 1.0, 0.95);
      }
    }
    // Synchronized Dual-Realm Stomp Pads
    for (const sp of syncPads) {
      if (!inRealm(sp.x, sp.z)) continue;
      const active = sp.locked || sp.timer > 0;
      const frac = sp.locked ? 1.0 : Math.max(0.05, sp.timer / sp.duration);
      const col = sp.locked ? [0.34, 0.98, 0.66] : (active ? [1.0, 0.90, 0.34] : (LINK_COLORS[sp.color] || LINK_COLORS.gold));
      drawWorldMesh(PREFABS.sync_pad, mat4TRS(sp.x, sp.y, sp.z, 0, 0, 0, 1, active ? 0.72 : 1.0, 1), col, 1.0, active ? 0.65 : 0.22);
      if (active && !sp.locked) {
        const rSc = 0.90 + frac * 1.35;
        drawWorldMesh(PREFABS.ring, mat4TRS(sp.x, sp.y + 0.36 + (1 - frac) * 0.22, sp.z, simTime * 3.0, 0, 0, rSc, 1, rSc), [1.0, 0.92, 0.36], 1.0, 0.95);
      }
    }
    // Rotatable Crystal Mirror Light-Beams + Prism Receivers + Glowing 3D Laser Beam!
    const MIRROR_DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    for (const br of beamRelays) {
      if (!inRealm(br.x, br.z)) continue;
      const yaw = br.curStep * Math.PI * 0.5;
      const col = br.solved ? [0.34, 0.98, 0.66] : (LINK_COLORS[br.color] || LINK_COLORS.gold);
      drawWorldMesh(PREFABS.mirror_pedestal, mat4TRS(br.x, br.y, br.z, yaw, 0, 0, 1, 1, 1), col, 1.0, br.solved ? 0.55 : 0.25);
      drawWorldMesh(PREFABS.beam_receiver, mat4TRS(br.rx, br.y, br.rz, simTime * (br.solved ? 3.2 : 0.8), 0, 0, 1, 1, 1), br.solved ? [0.34, 0.98, 0.66] : [0.92, 0.96, 1.0], 1.0, br.solved ? 0.85 : 0.25);
      // Glowing 3D Light Beam shooting from mirror nozzle!
      const [dx, dz] = MIRROR_DIRS[br.curStep % 4];
      const bLen = br.solved ? Math.hypot(br.rx - br.x, br.rz - br.z) : 3.4;
      const bCol = br.solved ? [0.42, 1.0, 0.72] : [1.0, 0.92, 0.42];
      const pulse = 0.14 + Math.sin(simTime * 12.0) * 0.03;
      drawWorldMesh(
        PREFABS.lock_cage,
        mat4TRS(br.x + dx * bLen * 0.5, br.y + 0.90, br.z + dz * bLen * 0.5, yaw, 0, 0, pulse, pulse, bLen),
        bCol, 1.0, 0.98
      );
    }
    // Aerial Dash-Target Bell Rings
    for (const dr of dashRings) {
      if (!inRealm(dr.x, dr.z)) continue;
      const bob = Math.sin(simTime * 3.0 + dr.idx * 1.4) * 0.16;
      const col = dr.solved ? [0.34, 0.98, 0.66] : (dr.collected ? [0.46, 0.98, 0.74] : (LINK_COLORS[dr.color] || LINK_COLORS.gold));
      const sc = dr.collected ? 0.76 : 1.0;
      drawWorldMesh(PREFABS.dash_ring, mat4TRS(dr.x, dr.y + bob, dr.z, simTime * 1.1 + dr.idx, 0, 0, sc, sc, sc), col, 1.0, dr.collected ? 0.75 : 0.45);
    }
    // Interactive Animal Companion Paw-Print Totems
    for (const tm of animalTotems) {
      if (!inRealm(tm.x, tm.z)) continue;
      const col = tm.solved ? [0.34, 0.98, 0.66] : (LINK_COLORS[tm.color] || LINK_COLORS.pink);
      drawWorldMesh(PREFABS.paw_totem, mat4TRS(tm.x, tm.y, tm.z, 0, 0, 0, 1, 1, 1), col, 1.0, tm.solved ? 0.65 : 0.35);
      if (!tm.solved) {
        const pSc = 0.98 + Math.sin(simTime * 4.5) * 0.10;
        drawWorldMesh(PREFABS.ring, mat4TRS(tm.x, tm.y + 0.28, tm.z, simTime * 1.8, 0, 0, pSc, 1, pSc), LINK_COLORS.pink, 1.0, 0.90);
      }
    }
    // Musical Crystal Wind-Chime Bells (golden halo marks next melody note!)
    const CHIME_COLS = [[1.0, 0.45, 0.65], [1.0, 0.86, 0.30], [0.36, 0.88, 1.0], [0.74, 0.52, 1.0]];
    for (const cb of chimeBells) {
      if (!inRealm(cb.x, cb.z)) continue;
      const step = chimeProgress[cb.chimeId] || 0;
      const isNext = !cb.solved && cb.melody[step] === cb.noteIdx;
      const sway = cb.ringAnim > 0 ? Math.sin(cb.ringAnim * Math.PI * 5.0) * 0.28 * cb.ringAnim : Math.sin(simTime * 2.0 + cb.noteIdx) * 0.04;
      const col = cb.solved ? [0.34, 0.98, 0.66] : CHIME_COLS[cb.noteIdx % 4];
      drawWorldMesh(PREFABS.chime_bell, mat4TRS(cb.x, cb.y, cb.z, 0, 0, sway, 1, 1, 1), col, 1.0, (isNext || cb.ringAnim > 0 || cb.solved) ? 0.65 : 0.20);
      if (isNext) {
        const hSc = 0.86 + Math.sin(simTime * 6.0) * 0.16;
        drawWorldMesh(PREFABS.ring, mat4TRS(cb.x, cb.y + 1.48 + Math.sin(simTime * 4.5) * 0.10, cb.z, simTime * 3.0, 0, 0, hSc, 1, hSc), LINK_COLORS.gold, 1.0, 0.95);
      }
    }
    // Spirit Lantern Braziers (Eternal Flame source + Cold/Lit Spirit Lanterns!)
    for (const fb of flameBraziers) {
      if (!inRealm(fb.x, fb.z)) continue;
      const col = fb.solved ? [0.34, 0.98, 0.66] : (fb.isSource ? [1.0, 0.56, 0.14] : (fb.lit ? [1.0, 0.72, 0.22] : [0.44, 0.52, 0.64]));
      const flicker = (fb.isSource || fb.lit) ? (1.0 + Math.sin(simTime * 11.0 + fb.x) * 0.06) : 1.0;
      drawWorldMesh(PREFABS.flame_brazier, mat4TRS(fb.x, fb.y, fb.z, 0, 0, 0, 1, flicker, 1), col, 1.0, (fb.isSource || fb.lit) ? 0.75 : 0.08);
      if (fb.isSource && !fb.solved) {
        drawWorldMesh(PREFABS.ring, mat4TRS(fb.x, fb.y + 0.35, fb.z, simTime * 2.2, 0, 0, 1.15, 1, 1.15), [1.0, 0.58, 0.18], 1.0, 0.92);
      }
    }
    // Lights-Out 2x2 Glow Floor Tiles
    for (const ft of flipTiles) {
      if (!inRealm(ft.x, ft.z)) continue;
      const col = ft.solved ? [0.34, 0.98, 0.66] : (ft.lit ? [1.0, 0.88, 0.34] : [0.28, 0.34, 0.46]);
      drawWorldMesh(PREFABS.flip_tile, mat4TRS(ft.x, ft.y, ft.z, 0, 0, 0, 1, ft.lit ? 1.15 : 0.85, 1), col, 1.0, ft.lit ? 0.75 : 0.10);
    }
    // Magnetic Energy Orbs & Pedestal Sockets
    for (const ob of magnetOrbs) {
      if (!inRealm(ob.x, ob.z) && !inRealm(ob.sx, ob.sz)) continue;
      const col = ob.solved ? [0.34, 0.98, 0.66] : (LINK_COLORS[ob.color] || LINK_COLORS.gold);
      drawWorldMesh(PREFABS.orb_socket, mat4TRS(ob.sx, ob.sy, ob.sz, 0, 0, 0, 1, 1, 1), col, 1.0, ob.solved ? 0.72 : 0.25);
      if (!ob.solved) {
        const sSc = 0.94 + Math.sin(simTime * 5.0) * 0.12;
        drawWorldMesh(PREFABS.ring, mat4TRS(ob.sx, ob.sy + 0.82, ob.sz, simTime * 2.5, 0, 0, sSc, 1, sSc), col, 1.0, 0.92);
      }
      const bob = ob.solved ? 0 : Math.sin(simTime * 4.0) * 0.14;
      drawWorldMesh(PREFABS.energy_orb, mat4TRS(ob.x, ob.y + bob, ob.z, simTime * 2.6, simTime * 1.4, 0, 1, 1, 1), col, 1.0, 0.88);
    }
    // Resonance Target Crystals
    for (const tc of targetCrystals) {
      if (tc.broken || !inRealm(tc.x, tc.z)) continue;
      const bob = Math.sin(simTime * 3.4 + tc.idx * 1.5) * 0.18;
      const col = LINK_COLORS[tc.color] || LINK_COLORS.gold;
      drawWorldMesh(PREFABS.target_crystal, mat4TRS(tc.x, tc.y + bob, tc.z, simTime * 2.4 + tc.idx, 0, 0, 1, 1, 1), col, 1.0, 0.68);
    }
    // Channeling Shrine Altars (with rising progress ring!)
    for (const cs of chargeShrines) {
      if (!inRealm(cs.x, cs.z)) continue;
      const col = cs.solved ? [0.34, 0.98, 0.66] : (cs.charge > 0.02 ? [1.0, 0.88, 0.32] : (LINK_COLORS[cs.color] || LINK_COLORS.gold));
      drawWorldMesh(PREFABS.charge_shrine, mat4TRS(cs.x, cs.y, cs.z, 0, 0, 0, 1, 1, 1), col, 1.0, (cs.solved || cs.charge > 0.02) ? 0.70 : 0.28);
      if (!cs.solved) {
        const rSc = 1.38 - cs.charge * 0.55;
        const rY = cs.y + 0.30 + cs.charge * 1.35;
        drawWorldMesh(PREFABS.ring, mat4TRS(cs.x, rY, cs.z, simTime * (2.2 + cs.charge * 6.0), 0, 0, rSc, 1, rSc), col, 1.0, 0.95);
      }
    }
    // 14 Additional Interactive Mechanics (extraPuzzles — ALL 30 Different Mechanics per Level!)
    for (const ep of extraPuzzles) {
      if (!inRealm(ep.x, ep.z)) continue;
      const doneCol = [0.34, 0.98, 0.66];
      const baseCol = ep.solved ? doneCol : (LINK_COLORS[ep.color] || LINK_COLORS.gold);

      if (ep.kind === "gem_stomp") {
        for (const g of ep.gems) {
          const col = g.lit ? doneCol : baseCol;
          drawWorldMesh(PREFABS.gem_pad, mat4TRS(g.x, ep.y, g.z, 0, 0, 0, 1, g.lit ? 0.55 : 1.0, 1), col, 1.0, g.lit ? 0.78 : 0.38);
        }
      } else if (ep.kind === "color_dial") {
        const dCol = ep.solved ? doneCol : DIAL_COLORS[ep.curCol % 4];
        const tCol = ep.solved ? doneCol : DIAL_COLORS[ep.targetCol % 4];
        drawWorldMesh(PREFABS.color_dial, mat4TRS(ep.x, ep.y, ep.z, ep.curCol * Math.PI * 0.5, 0, 0, 1, 1, 1), dCol, 1.0, 0.62);
        drawWorldMesh(PREFABS.beam_receiver, mat4TRS(ep.bx, ep.y, ep.bz, simTime * 1.6, 0, 0, 1.05, 1.05, 1.05), tCol, 1.0, 0.85);
      } else if (ep.kind === "sprint_gates") {
        for (const g of ep.gates) {
          const col = g.passed || ep.solved ? doneCol : baseCol;
          drawWorldMesh(PREFABS.sprint_gate, mat4TRS(g.x, ep.y, g.z, g.yaw || 0, 0, 0, 1, 1, 1), col, 1.0, g.passed ? 0.78 : 0.35);
        }
      } else if (ep.kind === "wind_vane") {
        const col = ep.solved ? doneCol : (ep.charge > 0.05 ? [0.58, 0.96, 1.0] : baseCol);
        drawWorldMesh(PREFABS.wind_vane, mat4TRS(ep.x, ep.y, ep.z, ep.spin, 0, 0, 1, 1, 1), col, 1.0, ep.solved ? 0.72 : (0.28 + ep.charge * 0.5));
        if (!ep.solved && ep.charge > 0.02) {
          const rSc = 1.45 - ep.charge * 0.6;
          drawWorldMesh(PREFABS.ring, mat4TRS(ep.x, ep.y + 0.35 + ep.charge * 1.3, ep.z, simTime * 6.0, 0, 0, rSc, 1, rSc), col, 1.0, 0.95);
        }
      } else if (ep.kind === "echo_bells") {
        const aCol = (ep.solved || ep.aTimer > 0) ? doneCol : baseCol;
        const bCol = (ep.solved || ep.bTimer > 0) ? doneCol : baseCol;
        drawWorldMesh(PREFABS.chime_bell, mat4TRS(ep.ax, ep.y, ep.az, 0, 0, Math.sin(simTime * 22) * ep.aAnim * 0.25, 1, 1, 1), aCol, 1.0, ep.aTimer > 0 ? 0.82 : 0.35);
        drawWorldMesh(PREFABS.chime_bell, mat4TRS(ep.bx, ep.y, ep.bz, 0, 0, Math.sin(simTime * 22) * ep.bAnim * 0.25, 1, 1, 1), bCol, 1.0, ep.bTimer > 0 ? 0.82 : 0.35);
        if (!ep.solved && ep.aTimer > 0) {
          const rSc = 0.8 + (ep.aTimer / ep.duration) * 1.1;
          drawWorldMesh(PREFABS.ring, mat4TRS(ep.ax, ep.y + 0.28, ep.az, simTime * 4, 0, 0, rSc, 1, rSc), [1.0, 0.88, 0.30], 1.0, 0.95);
        }
        if (!ep.solved && ep.bTimer > 0) {
          const rSc = 0.8 + (ep.bTimer / ep.duration) * 1.1;
          drawWorldMesh(PREFABS.ring, mat4TRS(ep.bx, ep.y + 0.28, ep.bz, simTime * 4, 0, 0, rSc, 1, rSc), [1.0, 0.88, 0.30], 1.0, 0.95);
        }
      } else if (ep.kind === "roll_ball") {
        drawWorldMesh(PREFABS.orb_socket, mat4TRS(ep.gx, ep.y, ep.gz, 0, 0, 0, 1.15, 0.72, 1.15), ep.solved ? doneCol : baseCol, 1.0, ep.solved ? 0.80 : 0.35);
        if (!ep.solved) {
          const rSc = 0.95 + Math.sin(simTime * 5.0) * 0.12;
          drawWorldMesh(PREFABS.ring, mat4TRS(ep.gx, ep.y + 0.52, ep.gz, simTime * 2.5, 0, 0, rSc, 1, rSc), baseCol, 1.0, 0.92);
        }
        drawWorldMesh(PREFABS.roll_ball, mat4TRS(ep.bx, ep.y + 0.44, ep.bz, ep.rollAngle, ep.rollAngle * 0.7, 0, 1, 1, 1), ep.solved ? doneCol : [0.92, 0.98, 1.0], 1.0, 0.65);
      } else if (ep.kind === "memory_pairs") {
        for (const t of ep.tiles) {
          const col = t.matched ? doneCol : (t.revealed ? (t.pair === 0 ? LINK_COLORS.pink : LINK_COLORS.blue) : [0.46, 0.48, 0.56]);
          const glow = (t.matched || t.revealed) ? 0.78 : 0.14;
          drawWorldMesh(PREFABS.flip_tile, mat4TRS(t.x, ep.y, t.z, 0, 0, 0, 1, (t.matched || t.revealed) ? 1.18 : 0.75, 1), col, 1.0, glow);
        }
      } else if (ep.kind === "sky_crown") {
        drawWorldMesh(PREFABS.ring, mat4TRS(ep.x, ep.baseY + 0.08, ep.z, simTime * 2.0, 0, 0, 1.15, 1, 1.15), baseCol, 1.0, 0.82);
        if (!ep.solved) {
          const bob = Math.sin(simTime * 3.6) * 0.22;
          drawWorldMesh(PREFABS.sky_crown, mat4TRS(ep.x, ep.y + bob, ep.z, simTime * 2.2, 0, 0, 1.15, 1.15, 1.15), LINK_COLORS.gold, 1.0, 0.85);
        }
      } else if (ep.kind === "role_pad") {
        const col = ep.solved ? doneCol : (ep.role === "girl" ? LINK_COLORS.pink : LINK_COLORS.blue);
        drawWorldMesh(PREFABS.gem_pad, mat4TRS(ep.x, ep.y, ep.z, simTime * 0.6, 0, 0, 1.35, 1.0, 1.35), col, 1.0, ep.solved ? 0.80 : (0.38 + ep.charge * 0.5));
        if (!ep.solved) {
          const rSc = 1.48 - ep.charge * 0.55;
          drawWorldMesh(PREFABS.ring, mat4TRS(ep.x, ep.y + 0.24 + ep.charge * 1.1, ep.z, simTime * 4.5, 0, 0, rSc, 1, rSc), col, 1.0, 0.95);
        }
      } else if (ep.kind === "sentinel_idol") {
        drawWorldMesh(PREFABS.sentinel_eye, mat4TRS(ep.x, ep.y, ep.z, ep.yaw, 0, 0, 1, 1, 1), ep.solved ? doneCol : [1.0, 0.36, 0.38], 1.0, ep.solved ? 0.55 : 0.72);
        drawWorldMesh(PREFABS.pressure_plate, mat4TRS(ep.swX, ep.y, ep.swZ, 0, 0, 0, 1.05, ep.solved ? 0.45 : 1.0, 1.05), ep.solved ? doneCol : [0.34, 0.96, 0.76], 1.0, 0.65);
        if (!ep.solved) {
          const fx = Math.sin(ep.yaw), fz = Math.cos(ep.yaw);
          drawWorldMesh(PREFABS.lock_cage, mat4TRS(ep.x + fx * 1.75, ep.y + 1.05, ep.z + fz * 1.75, ep.yaw, 0, 0, 0.48, 0.22, 3.2), [1.0, 0.28, 0.32], 1.0, 0.92);
        }
      } else if (ep.kind === "star_catcher") {
        drawWorldMesh(PREFABS.orb_socket, mat4TRS(ep.x, ep.y, ep.z, 0, 0, 0, 0.85, 0.65, 0.85), baseCol, 1.0, ep.solved ? 0.75 : 0.35);
        if (!ep.solved) {
          const spot = ep.spots[ep.caught % ep.spots.length];
          const rSc = 0.85 + Math.sin(simTime * 7.0) * 0.14;
          drawWorldMesh(PREFABS.ring, mat4TRS(spot[0], ep.y + 0.10, spot[1], simTime * 3.5, 0, 0, rSc, 1, rSc), LINK_COLORS.gold, 1.0, 0.95);
          drawWorldMesh(PREFABS.star, mat4TRS(spot[0], ep.y + ep.starY, spot[1], simTime * 4.5, 0, 0, 1.35, 1.35, 1.35), LINK_COLORS.gold, 1.0, 0.95);
        }
      } else if (ep.kind === "twin_mirrors") {
        const rxCol = ep.solved ? doneCol : [0.92, 0.96, 1.0];
        drawWorldMesh(PREFABS.beam_receiver, mat4TRS(ep.rx, ep.y, ep.rz, simTime * (ep.solved ? 3.2 : 0.9), 0, 0, 1, 1, 1), rxCol, 1.0, ep.solved ? 0.88 : 0.30);
        for (const mObj of [ep.m1, ep.m2]) {
          const yaw = mObj.curStep * Math.PI * 0.5;
          const aligned = mObj.curStep === mObj.targetStep;
          const mCol = (ep.solved || aligned) ? doneCol : baseCol;
          drawWorldMesh(PREFABS.mirror_pedestal, mat4TRS(mObj.x, ep.y, mObj.z, yaw, 0, 0, 1, 1, 1), mCol, 1.0, aligned ? 0.68 : 0.28);
          const [dx, dz] = MIRROR_DIRS[mObj.curStep % 4];
          const bLen = (mObj === ep.m1 && aligned) ? Math.hypot(ep.m2.x - ep.m1.x, ep.m2.z - ep.m1.z)
                     : (mObj === ep.m2 && aligned) ? Math.hypot(ep.rx - ep.m2.x, ep.rz - ep.m2.z)
                     : 2.8;
          const pulse = 0.13 + Math.sin(simTime * 12.0) * 0.03;
          drawWorldMesh(PREFABS.lock_cage, mat4TRS(mObj.x + dx * bLen * 0.5, ep.y + 0.90, mObj.z + dz * bLen * 0.5, yaw, 0, 0, pulse, pulse, bLen), ep.solved ? [0.42, 1.0, 0.72] : [1.0, 0.92, 0.42], 1.0, 0.96);
        }
      } else if (ep.kind === "halo_circle") {
        drawWorldMesh(PREFABS.rune_pillar, mat4TRS(ep.x, ep.y, ep.z, simTime * 0.8, 0, 0, 0.92, 0.92, 0.92), baseCol, 1.0, ep.solved ? 0.78 : 0.35);
        for (const ob of ep.orbs) {
          if (ob.got) continue;
          const ang = ob.a + simTime * 1.15;
          const ox = ep.x + Math.cos(ang) * ep.rad;
          const oz = ep.z + Math.sin(ang) * ep.rad;
          drawWorldMesh(PREFABS.energy_orb, mat4TRS(ox, ep.y + 1.05 + Math.sin(simTime * 5 + ob.a) * 0.15, oz, simTime * 3, 0, 0, 0.85, 0.85, 0.85), LINK_COLORS.gold, 1.0, 0.92);
        }
      } else if (ep.kind === "dance_stage") {
        const col = ep.solved ? doneCol : LINK_COLORS.pink;
        drawWorldMesh(PREFABS.dance_stage, mat4TRS(ep.x, ep.y, ep.z, 0, 0, 0, 1, 1, 1), col, 1.0, ep.solved ? 0.82 : 0.45);
        if (!ep.solved) {
          const rSc = 1.45 + Math.sin(simTime * 5.0) * 0.12;
          drawWorldMesh(PREFABS.ring, mat4TRS(ep.x, ep.y + 0.32, ep.z, simTime * 2.5, 0, 0, rSc, 1, rSc), LINK_COLORS.gold, 1.0, 0.90);
        }
      }
    }
    for (const br of barriers) {
      if (br.broken || !inRealm(br.x, br.z)) continue;
      const pulse = 0.5 + 0.5 * Math.sin(simTime * 5.0 + br.x);
      const baseCol = LINK_COLORS[br.color] || LINK_COLORS.pink;
      const col = [baseCol[0] * (0.78 + pulse * 0.22), baseCol[1] * (0.78 + pulse * 0.22), baseCol[2] * (0.78 + pulse * 0.22)];
      drawWorldMesh(PREFABS.cracked_barrier, mat4TRS(br.x, br.y, br.z, 0, 0, 0, br.sx, 1.0, br.sz), col, 1.0, 0.25 + pulse * 0.30);
    }
    for (const fan of fans) {
      if (!inRealm(fan.x, fan.z)) continue;
      const col = fan.active ? (LINK_COLORS[fan.color] || [0.46, 0.94, 1.0]) : [0.46, 0.50, 0.58];
      drawWorldMesh(PREFABS.wind_fan, mat4TRS(fan.x, fan.y, fan.z, 0, 0, 0, 1, 1, 1), col, 1.0, fan.active ? 0.35 : 0.0);
      drawWorldMesh(PREFABS.fan_blades, mat4TRS(fan.x, fan.y, fan.z, fan.spin, 0, 0, 1, 1, 1), fan.active ? [0.92, 0.99, 1.0] : [0.55, 0.58, 0.65], 1.0, fan.active ? 0.50 : 0.0);
    }
    for (const pt of portals) {
      const baseCol = LINK_COLORS[pt.color] || LINK_COLORS.gold;
      const pulse = pt.active ? (0.85 + 0.15 * Math.sin(simTime * 6.5)) : 0.45;
      const col = pt.active ? [baseCol[0] * pulse, baseCol[1] * pulse, baseCol[2] * pulse] : [0.42, 0.46, 0.54];
      const sc = pt.active ? (1.0 + Math.sin(simTime * 4.5) * 0.04) : 0.92;
      if (inRealm(pt.a[0], pt.a[2])) {
        drawWorldMesh(PREFABS.warp_portal, mat4TRS(pt.a[0], pt.a[1], pt.a[2], 0, 0, 0, sc, sc, 1), col, 1.0, pt.active ? 0.72 : 0.0);
      }
      if (inRealm(pt.b[0], pt.b[2])) {
        drawWorldMesh(PREFABS.warp_portal, mat4TRS(pt.b[0], pt.b[1], pt.b[2], 0, 0, 0, sc, sc, 1), col, 1.0, pt.active ? 0.72 : 0.0);
      }
    }
    if (inRealm(goalPos[0], goalPos[2])) {
      const quotaMet = gameMode === "cozy" || starsCollected >= starQuota;
      drawWorldMesh(PREFABS.goal_pad_arch, mat4TRS(goalPos[0], goalPos[1], goalPos[2], 0, 0, 0, 1, 1, 1), quotaMet ? [1, 1, 1] : [0.74, 0.76, 0.82]);
      const gPadCol = !quotaMet ? [0.52, 0.54, 0.62] : (chars.girl.onGoalPad ? [0.32, 0.96, 0.62] : LINK_COLORS.pink);
      const bPadCol = !quotaMet ? [0.52, 0.54, 0.62] : (chars.boy.onGoalPad  ? [0.32, 0.96, 0.62] : LINK_COLORS.blue);
      drawWorldMesh(PREFABS.pressure_plate, mat4TRS(goalPos[0] - 1.5, goalPos[1], goalPos[2], 0, 0, 0, 1.15, chars.girl.onGoalPad ? 0.5 : 1.0, 1.15), gPadCol);
      drawWorldMesh(PREFABS.pressure_plate, mat4TRS(goalPos[0] + 1.5, goalPos[1], goalPos[2], 0, 0, 0, 1.15, chars.boy.onGoalPad  ? 0.5 : 1.0, 1.15), bPadCol);
    }
    for (const cr of crystals) {
      if (!inRealm(cr.x, cr.z)) continue;
      const bob = Math.sin(simTime * 2.8 + cr.z) * 0.22;
      const spin = simTime * (cr.activated ? 1.2 : (2.2 + cr.charge * 9.0));
      const sc = cr.activated ? 0.55 : (1.0 + cr.charge * 0.35);
      const col = cr.activated ? [0.34, 0.96, 0.66] : (cr.charge > 0.05 ? [1.0, 0.95, 0.50] : [0.98, 0.82, 0.34]);
      drawWorldMesh(PREFABS.resonance_crystal, mat4TRS(cr.x, cr.y + bob, cr.z, spin, 0, 0, sc, sc, sc), col, 1.0, cr.charge > 0.05 ? 0.85 : 0.25);
    }
    if (chars.boy.anchored && hideCharKey !== "boy" && inRealm(chars.boy.x, chars.boy.z)) {
      const aPulse = 1.0 + Math.sin(simTime * 8.0) * 0.06;
      drawWorldMesh(PREFABS.anchor_rune, mat4TRS(chars.boy.x, chars.boy.y + 0.03, chars.boy.z, simTime * 1.4, 0, 0, aPulse, 1.0, aPulse), [0.42, 0.90, 1.0], 1.0, 0.85);
    }
    for (const s of stars) {
      if (s.collected || !inRealm(s.x, s.z)) continue;
      drawWorldMesh(PREFABS.star, mat4TRS(s.x, s.y + Math.sin(simTime * 3.2 + s.phase) * 0.18, s.z, simTime * 2.2 + s.phase, 0, 0, 1, 1, 1));
    }
    for (const pr of props) {
      if (!inRealm(pr.x, pr.z) || (pr.meshKey && WORLD_MESHES[pr.meshKey])) continue;
      const m = PREFABS[pr.prefab] || PREFABS.pine_tree;
      const sway = (pr.prefab === "pine_tree" || pr.prefab === "blossom_tree") ? Math.sin(simTime * 1.4 + pr.x) * 0.03 : 0;
      drawWorldMesh(m, mat4TRS(pr.x, pr.y, pr.z, 0, 0, sway, pr.s, pr.s, pr.s));
    }
    // Rich Biome Micro-Detail Props (swaying Windwheel Asters/Sweet Flowers, carved lanterns, urns, agaves, braziers, snowmen, starfish, pearl clams!)
    for (const dtProp of details) {
      if (!inRealm(dtProp.x, dtProp.z)) continue;
      const m = PREFABS[dtProp.prefab];
      if (!m) continue;
      const unlitAmt = dtProp.glow ? (0.48 + 0.14 * Math.sin(simTime * 4.2 + dtProp.x)) : 0.0;
      const sway = dtProp.prefab === "det_flower_tuft" ? Math.sin(simTime * 2.2 + dtProp.x * 0.7 + dtProp.z * 0.4) * 0.09 : 0.0;
      drawWorldMesh(m, mat4TRS(dtProp.x, dtProp.y, dtProp.z, dtProp.yaw, 0, sway, dtProp.s, dtProp.s, dtProp.s, _mTRS), _v3One, 1.0, unlitAmt);
    }
    // Iconic Genshin World Landmarks (Rotating Mondstadt Windmills, Teleport Waypoint Spires & Ruin Archways)
    for (const lm of landmarks) {
      if (!inRealm(lm.x, lm.z, lm.kind === "windmill" ? 28.0 : 14.0)) continue;
      if (lm.kind === "windmill") {
        drawWorldMesh(PREFABS.genshin_windmill_tower, mat4TRS(lm.x, lm.y, lm.z, lm.yaw, 0, 0, lm.s, lm.s, lm.s, _mTRS));
        if (!PREFABS.genshin_windmill_tower.isForged) {
          const hubX = lm.x + Math.sin(lm.yaw) * 0.96 * lm.s;
          const hubY = lm.y + 3.85 * lm.s;
          const hubZ = lm.z + Math.cos(lm.yaw) * 0.96 * lm.s;
          const sailRoll = simTime * 0.65 + (lm.phase || 0);
          drawWorldMesh(PREFABS.genshin_windmill_sails, mat4TRS(hubX, hubY, hubZ, lm.yaw, 0, sailRoll, lm.s, lm.s, lm.s, _mTRS));
        }
      } else if (lm.kind === "waypoint") {
        const wpCol = lm.lit ? [1.0, 0.88, 0.44] : [0.66, 0.92, 1.0];
        const wpGlow = lm.lit ? (0.35 + 0.12 * Math.sin(simTime * 3.6 + lm.z)) : (0.16 + 0.08 * Math.sin(simTime * 2.6 + lm.z));
        drawWorldMesh(PREFABS.genshin_waypoint, mat4TRS(lm.x, lm.y, lm.z, lm.yaw || 0, 0, 0, lm.s, lm.s, lm.s, _mTRS), wpCol, 1.0, wpGlow);
      } else if (lm.kind === "arch") {
        drawWorldMesh(PREFABS.genshin_ruin_arch, mat4TRS(lm.x, lm.y, lm.z, lm.yaw || 0, 0, 0, lm.s, lm.s, lm.s, _mTRS));
      }
    }
    // Floating Cute 3D Heart Badges above interactive animals (gold when ready to pet, glowing pink when befriended & cheering!)
    for (const cr of critters) {
      if (!inRealm(cr.x, cr.z)) continue;
      if (!cr.inRange && cr.happyTimer <= 0 && !cr.befriended) continue;
      const showHeart = cr.inRange || cr.happyTimer > 0;
      if (!showHeart) continue;
      const hBob = Math.sin(simTime * 5.0 + cr.phase) * 0.12;
      const hSc = cr.happyTimer > 0 ? 0.92 : 0.68;
      const hCol = cr.befriended ? [1.0, 0.36, 0.58] : [1.0, 0.84, 0.28];
      drawWorldMesh(PREFABS.critter_heart, mat4TRS(cr.x, cr.baseY + cr.hopY + 1.38 + hBob, cr.z, simTime * 2.2, 0, 0, hSc, hSc, hSc), hCol, 1.0, 0.85);
    }
    // --- PASS 2.5: SCULPTED CHIBI 3D ENVIRONMENTS, CUTE ANIMALS & BIOME OBSTACLES (OPAQUE) ---
    gl.useProgram(propProg);
    gl.uniformMatrix4fv(pLoc.uProj, false, proj);
    gl.uniformMatrix4fv(pLoc.uView, false, view);
    gl.uniform3fv(pLoc.uCamPos, _v3Cam);
    gl.uniform3fv(pLoc.uFogCol, sky.fog);
    gl.uniform3fv(pLoc.uFogHorizonCol, atmoExt.fogHorizonCol);
    gl.uniform4fv(pLoc.uFogParams, atmoExt.fogParams);
    gl.uniform3fv(pLoc.uHemiSky, atmoExt.hemiSky);
    gl.uniform3fv(pLoc.uHemiGnd, atmoExt.hemiGnd);
    gl.uniform3fv(pLoc.uSunDir, atmoExt.sunDir);
    gl.uniform3fv(pLoc.uSunCol, sky.sun);

    for (const pr of props) {
      if (!inRealm(pr.x, pr.z, 6.5)) continue;
      const dProp = Math.hypot(pr.x - camX, pr.z - camZ);
      if (dProp > 76.0) continue;
      const m = pr.meshKey && WORLD_MESHES[pr.meshKey];
      if (!m) continue;
      const sc = m.worldH * pr.s;
      const sway = (pr.meshKey === "forest_tree" || pr.meshKey === "arctic_pine" || pr.meshKey === "ocean_coral")
        ? Math.sin(simTime * 1.45 + pr.x * 0.7 + pr.z * 0.3) * 0.025
        : 0.0;
      // Delicate distance-faded hairline outlines (zero black soot on sakura crowns!)
      const isFoliage = (pr.meshKey === "forest_tree" || pr.meshKey === "arctic_pine" || pr.meshKey === "ocean_coral") ? 1.0 : 0.0;
      const oThick = (isFoliage > 0.5 ? (dProp >= 18.0 ? 0.0 : 0.0024) : (dProp >= 22.0 ? 0.0 : 0.0036));
      drawChibiProp(m, mat4TRS(pr.x, pr.y - 0.03, pr.z, pr.yaw || 0, 0, sway, sc, sc, sc, _mTRS), _v3One, oThick, null, isFoliage);
    }
    for (const cr of critters) {
      if (!inRealm(cr.x, cr.z, 4.0)) continue;
      const m = cr.meshKey && WORLD_MESHES[cr.meshKey];
      if (!m) continue;
      const sc = m.worldH * cr.s;
      const wiggle = cr.happyTimer > 0 ? Math.sin(cr.happyTimer * 28.0) * 0.16 : Math.sin(simTime * 2.2 + cr.phase) * 0.03;
      const spinAdd = cr.spinTimer > 0 ? (1.0 - cr.spinTimer / 0.92) * Math.PI * 2.0 : 0.0;
      const dCr = Math.hypot(cr.x - camX, cr.z - camZ);
      drawChibiProp(
        m,
        mat4TRS(cr.x, cr.baseY + cr.hopY - 0.01, cr.z, cr.yaw + spinAdd, 0, wiggle, sc * cr.squashXZ, sc * cr.squashY, sc * cr.squashXZ, _mTRS),
        _v3One,
        dCr >= 24.0 ? 0.0 : 0.0044,
        null,
        0.0
      );
    }
    for (const bp of bumpers) {
      if (!inRealm(bp.x, bp.z, 4.0)) continue;
      const m = bp.meshKey && WORLD_MESHES[bp.meshKey];
      if (!m) continue;
      const stunned = bp.stunTimer > 0;
      const charging = !stunned && bp.wavePhase === "charge";
      const t = bp.animT || 0;
      const jx = stunned ? Math.sin(simTime * 75.0) * 0.06 : (charging ? Math.sin(simTime * 52.0) * 0.04 : 0.0);
      const waddle = stunned ? Math.sin(simTime * 42.0) * 0.08 : (charging ? 0.0 : Math.sin(t * 9.0 + (bp.phase || 0)) * 0.14);
      const hop = (stunned || charging) ? 0.0 : Math.abs(Math.sin(t * 4.5 + (bp.phase || 0))) * 0.12;
      const sc = m.worldH;
      const scXZ = charging ? sc * 1.12 : sc;
      const scY = charging ? sc * 0.86 : sc;
      const outlineTint = stunned && (Math.floor(simTime * 14) % 2 === 0)
        ? [0.40, 0.94, 1.0]
        : (charging && (Math.floor(simTime * 16) % 2 === 0) ? [1.0, 0.42, 0.22] : null);
      const tint = stunned ? [0.64, 0.94, 1.0] : (charging ? [1.0, 0.78, 0.54] : _v3One);
      const dBp = Math.hypot(bp.x - camX, bp.z - camZ);
      drawChibiProp(
        m,
        mat4TRS(bp.x + jx, bp.y + hop - 0.02, bp.z, bp.facingYaw || 0, 0, waddle, scXZ, scY, scXZ, _mTRS),
        tint,
        dBp >= 24.0 ? 0.0 : 0.0050,
        outlineTint,
        0.0
      );
    }

    // --- PASS 3: RIGGED CHIBI CHARACTERS (OPAQUE GENSHIN CEL-SHADED, NEVER DRAWS UNSEEN PARTNER!) ---
    gl.useProgram(chibiProg);
    gl.uniformMatrix4fv(cLoc.uProj, false, proj);
    gl.uniformMatrix4fv(cLoc.uView, false, view);
    gl.uniform3fv(cLoc.uCamPos, _v3Cam);
    gl.uniform1i(cLoc.uTexLinear, isWebGL2 ? 1 : 0);
    gl.uniform3fv(cLoc.uSunDir, atmoExt.sunDir);
    gl.uniform3fv(cLoc.uSunCol, sky.sun);
    gl.uniform3fv(cLoc.uHemiSky, atmoExt.hemiSky);
    gl.uniform3fv(cLoc.uHemiGnd, atmoExt.hemiGnd);
    gl.uniform3fv(cLoc.uFogCol, sky.fog);
    gl.uniform3fv(cLoc.uFogHorizonCol, atmoExt.fogHorizonCol);
    gl.uniform4fv(cLoc.uFogParams, atmoExt.fogParams);

    for (const ch of [chars.girl, chars.boy]) {
      if (ch.key === hideCharKey) continue;
      const pose = charPoseCache[ch.key];
      if (!pose) continue;
      // Dedicated hurtFlashTimer (ONLY triggered on real damage — never hot-pink on spawn!)
      const hurtFlash = ch.hurtFlashTimer > 0 && (Math.floor(ch.hurtFlashTimer * 16) % 2 === 0);
      drawChibi(pose.mesh, pose.model, pose.bones, hurtFlash);
    }
    // Prevent attrib state leakage on strict WebGL drivers before switching shaders
    if (cLoc.aUv >= 0) gl.disableVertexAttribArray(cLoc.aUv);
    if (cLoc.aOw >= 0) gl.disableVertexAttribArray(cLoc.aOw);
    if (cLoc.aBIdx >= 0) gl.disableVertexAttribArray(cLoc.aBIdx);
    if (cLoc.aBWgt >= 0) gl.disableVertexAttribArray(cLoc.aBWgt);

    // --- PASS 3.5: FULL EARLY-Z SKY DOME (LEQUAL at z=1.0 skips ALL terrain, tree, ruin & hero pixels!) ---
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyQuadBuf);
    gl.enableVertexAttribArray(skyLoc.aPos);
    gl.vertexAttribPointer(skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(skyLoc.uPitch, camPitch);
    gl.uniform1f(skyLoc.uYaw, camYaw);
    gl.uniform1f(skyLoc.uTime, simTime);
    gl.uniform1f(skyLoc.uAurora, viewBiome === "arctic" ? 1.0 : 0.0);
    gl.uniform3fv(skyLoc.uSkyBot, sky.bot);
    gl.uniform3fv(skyLoc.uSkyMid, sky.mid);
    gl.uniform3fv(skyLoc.uSkyTop, sky.top);
    gl.uniform3fv(skyLoc.uSunCol, sky.sun);
    gl.uniform3fv(skyLoc.uHorizonGlow, atmoExt.horizonGlow);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);

    // --- PASS 4: TRANSLUCENT SHADOWS, LUMINOUS PARTICLES, FORCEFIELDS, 3D PING BEACONS & MAGICAL RED STRING ---
    gl.useProgram(worldProg);
    gl.uniformMatrix4fv(wLoc.uProj, false, proj);
    gl.uniformMatrix4fv(wLoc.uView, false, view);
    gl.uniform3fv(wLoc.uCamPos, _v3Cam);
    gl.uniform3fv(wLoc.uFogCol, sky.fog);
    gl.uniform3fv(wLoc.uFogHorizonCol, atmoExt.fogHorizonCol);
    gl.uniform4fv(wLoc.uFogParams, atmoExt.fogParams);
    gl.uniform3fv(wLoc.uHemiSky, atmoExt.hemiSky);
    gl.uniform3fv(wLoc.uHemiGnd, atmoExt.hemiGnd);
    gl.uniform3fv(wLoc.uSunDir, atmoExt.sunDir);
    gl.uniform3fv(wLoc.uSunCol, sky.sun);
    gl.uniform1f(wLoc.uTime, simTime);
    gl.uniform1f(wLoc.uBiomeId, BIOME_ID_MAP[viewBiome] || 0.0);

    // Crisp 2-Layer Grounded Contact Drop Shadows + Active Selection Ring + Soft Luminous Particles!
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const ch of [chars.girl, chars.boy]) {
      if (ch.key === hideCharKey) continue;
      if (ch.shadowY > -500) {
        const h = Math.max(0, ch.y - ch.shadowY);
        const rad = Math.max(0.24, 0.58 - h * 0.032);
        const sCol = ch.overTrap ? _v3TrapShadow : _v3One;
        const penAlpha = ch.overTrap ? 0.36 : Math.max(0.10, 0.26 - h * 0.015);
        const umbAlpha = ch.overTrap ? 0.58 : Math.max(0.22, 0.56 - h * 0.030);
        // Outer soft penumbra + crisp inner contact umbra
        drawWorldMesh(PREFABS.shadow, mat4TRS(ch.x, ch.shadowY + 0.022, ch.z, 0, 0, 0, rad * 1.06, 1, rad * 1.06, _mTRS), sCol, penAlpha, 1.0);
        drawWorldMesh(PREFABS.shadow, mat4TRS(ch.x, ch.shadowY + 0.026, ch.z, 0, 0, 0, rad * 0.58, 1, rad * 0.58, _mTRS), sCol, umbAlpha, 1.0);
        if (ch.overTrap) {
          const wPulse = 0.72 + Math.sin(simTime * 12.0) * 0.14;
          drawWorldMesh(PREFABS.ring, mat4TRS(ch.x, ch.shadowY + 0.04, ch.z, simTime * 3.0, 0, 0, wPulse, 1, wPulse, _mTRS), _v3TrapRing, 0.85, 1.0);
        }
      }
      if (gameStarted && !coop2P && ch.key === activeChar) {
        const pulse = 1.0 + Math.sin(simTime * 5.0) * 0.08;
        drawWorldMesh(PREFABS.ring, mat4TRS(ch.x, ch.y + 0.04, ch.z, 0, 0, 0, pulse, 1, pulse, _mTRS), ch.key === "girl" ? LINK_COLORS.pink : LINK_COLORS.blue, 0.85, 1.0);
      }
    }
    for (const cr of critters) {
      if (!inRealm(cr.x, cr.z, 4.0) || !WORLD_MESHES[cr.meshKey]) continue;
      const rad = Math.max(0.28, (0.50 - cr.hopY * 0.20) * cr.s);
      drawWorldMesh(PREFABS.shadow, mat4TRS(cr.x, cr.baseY + 0.020, cr.z, 0, 0, 0, rad * 1.06, 1, rad * 1.06, _mTRS), _v3One, 0.22, 1.0);
      drawWorldMesh(PREFABS.shadow, mat4TRS(cr.x, cr.baseY + 0.024, cr.z, 0, 0, 0, rad * 0.58, 1, rad * 0.58, _mTRS), _v3One, 0.44, 1.0);
    }
    for (const bp of bumpers) {
      if (!inRealm(bp.x, bp.z, 4.0) || !WORLD_MESHES[bp.meshKey]) continue;
      drawWorldMesh(PREFABS.shadow, mat4TRS(bp.x, bp.y + 0.020, bp.z, 0, 0, 0, 0.72, 1, 0.72, _mTRS), _v3One, 0.22, 1.0);
      drawWorldMesh(PREFABS.shadow, mat4TRS(bp.x, bp.y + 0.024, bp.z, 0, 0, 0, 0.42, 1, 0.42, _mTRS), _v3One, 0.44, 1.0);
    }

    // Soft-Faded Genshin Particles — Pass A: Ambient Biome Petals / Flakes (SRC_ALPHA, ONE_MINUS_SRC_ALPHA)
    for (const pt of particles) {
      if (pt.kind !== "petal" || !inRealm(pt.x, pt.z, 4.0)) continue;
      const lifeT = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      const alpha = Math.min(1, (1 - lifeT) * 5.0) * lifeT * 0.82;
      if (alpha <= 0.01) continue;
      const sc = pt.scale * (0.65 + 0.35 * lifeT);
      const yaw = pt.phase + simTime * pt.spin;
      const pitch = pt.phase * 0.7 + simTime * pt.spin * 0.6;
      drawWorldMesh(PREFABS.petal_mote, mat4TRS(pt.x, pt.y, pt.z, yaw, pitch, 0, sc, sc, sc, _mTRS), pt.col, alpha, 1.0);
    }
    // Pass B: Luminous Elemental Sparks & Dash Wisps (Additive Glow: SRC_ALPHA, ONE)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    for (const pt of particles) {
      if (pt.kind === "petal" || !inRealm(pt.x, pt.z, 4.0)) continue;
      const lifeT = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      const alpha = Math.min(1, (1 - lifeT) * 6.0) * (lifeT * lifeT) * 0.76;
      if (alpha <= 0.01) continue;
      const sc = pt.scale * (0.40 + 0.60 * lifeT);
      const yaw = pt.phase + simTime * pt.spin;
      const pitch = pt.phase * 0.5 + simTime * pt.spin * 0.4;
      const sx = pt.kind === "wisp" ? sc * 0.85 : sc;
      const sy = pt.kind === "wisp" ? sc * 1.25 : sc;
      const sz = pt.kind === "wisp" ? sc * 0.85 : sc;
      drawWorldMesh(PREFABS.particle, mat4TRS(pt.x, pt.y, pt.z, yaw, pitch, 0, sx, sy, sz, _mTRS), pt.col, alpha, 1.0);
    }
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);

    // Render Guardian Radial Shockwave Rings, Low Non-Colliding Guard Halos & Surge Aura (ZERO lock_curtain walls!)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    // A. Patrolling Guardian Telegraphed Radial Shockwave Rings (Jump-overable above 0.62m / Anchor-blockable!)
    for (const bp of bumpers) {
      if (!inRealm(bp.x, bp.z, 6.0) || bp.stunTimer > 0) continue;
      if (bp.wavePhase === "charge") {
        const cRad = 0.85 + Math.sin(simTime * 24.0) * 0.14;
        const cSc = cRad / 0.74;
        drawWorldMesh(PREFABS.ring, mat4TRS(bp.x, bp.y + 0.12, bp.z, simTime * 4.2, 0, 0, cSc, 1.0, cSc, _mTRS), [1.0, 0.72, 0.24], 0.80, 1.0);
      } else if (bp.wavePhase === "expand") {
        const r = Math.max(0.75, bp.waveRadius || 0.75);
        const maxR = bp.waveMaxR || 3.4;
        const u = Math.max(0, Math.min(1, (r - 0.75) / Math.max(0.1, maxR - 0.75)));
        const wAlpha = 0.92 * (1.0 - u * 0.45);
        const outerSc = r / 0.74;
        const innerSc = (r * 0.90) / 0.74;
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        drawWorldMesh(PREFABS.ring, mat4TRS(bp.x, bp.y + 0.18, bp.z, simTime * 3.0, 0, 0, outerSc, 1.4, outerSc, _mTRS), [1.0, 0.24, 0.22], wAlpha, 1.0);
        drawWorldMesh(PREFABS.ring, mat4TRS(bp.x, bp.y + 0.22, bp.z, -simTime * 4.5, 0, 0, innerSc, 1.1, innerSc, _mTRS), [1.0, 0.86, 0.34], wAlpha * 0.85, 1.0);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }
    }

    // B. Low Non-Colliding 1.4m Glowing Energy Ring Halos over Levers & Crates guarded by an unbroken Cracked Barrier
    for (const lv of levers) {
      if (!lv.guardBarrier || lv.guardBarrier.broken || !inRealm(lv.x, lv.z)) continue;
      const col = LINK_COLORS[lv.guardBarrier.color] || LINK_COLORS.pink;
      const hPulse = 0.95 + Math.sin(simTime * 5.0 + lv.x) * 0.08;
      drawWorldMesh(PREFABS.ring, mat4TRS(lv.x, lv.y + 0.14, lv.z, simTime * 2.2, 0, 0, hPulse, 1.0, hPulse, _mTRS), col, 0.62, 1.0);
      drawWorldMesh(PREFABS.ring, mat4TRS(lv.x, lv.y + 0.68, lv.z, -simTime * 2.8, 0, 0, hPulse * 0.74, 1.0, hPulse * 0.74, _mTRS), col, 0.48, 1.0);
    }
    for (const cr of crates) {
      if (!cr.guardBarrier || cr.guardBarrier.broken || !inRealm(cr.x, cr.z)) continue;
      const col = LINK_COLORS[cr.guardBarrier.color] || LINK_COLORS.blue;
      const hPulse = 0.95 + Math.sin(simTime * 5.0 + cr.z) * 0.08;
      drawWorldMesh(PREFABS.ring, mat4TRS(cr.x, cr.y + 0.14, cr.z, simTime * 2.2, 0, 0, hPulse, 1.0, hPulse, _mTRS), col, 0.62, 1.0);
      drawWorldMesh(PREFABS.ring, mat4TRS(cr.x, cr.y + 0.68, cr.z, -simTime * 2.8, 0, 0, hPulse * 0.74, 1.0, hPulse * 0.74, _mTRS), col, 0.48, 1.0);
    }

    // E2. Harmonic Surge Golden Halo Aura beneath active characters when Surge is blazing!
    if (synergy.surgeActive) {
      for (const ch of [chars.girl, chars.boy]) {
        if (ch.key === hideCharKey) continue;
        const sr = 1.22 + Math.sin(simTime * 11.0) * 0.16;
        drawWorldMesh(PREFABS.ring, mat4TRS(ch.x, ch.y + 0.08, ch.z, simTime * 4.5, 0, 0, sr, 1, sr, _mTRS), LINK_COLORS.gold, 0.78, 1.0);
      }
    }

    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // F. Unmistakable Floating 3D Teammate-Help Markings (Pink=Hana, Blue=Ren, Gold=Sync) on ALL partner-blocked obstacles!
    const drawPartnerMark = (x, y, z, color) => {
      const mPref = color === "pink" ? PREFABS.partner_mark_girl
                  : (color === "blue" ? PREFABS.partner_mark_boy : PREFABS.partner_mark_both);
      const bob = Math.sin(simTime * 3.4 + x * 0.5 + z * 0.2) * 0.24;
      const sc = 1.0 + Math.sin(simTime * 5.2 + z) * 0.06;
      drawWorldMesh(mPref, mat4TRS(x, y + bob, z, simTime * 1.45, 0, 0, sc, sc, sc, _mTRS), _v3One, 1.0, 0.92);
    };
    for (const g of gates) {
      if (g.openT >= 0.85 || !inRealm(g.x, g.z)) continue;
      drawPartnerMark(g.x, g.y + 3.45, g.z, g.color);
    }
    for (const p of platforms) {
      if (p.fallen || !p.linkId || !inRealm(p.x, p.z)) continue;
      if (p.prefab === "drawbridge" && p.ext < 0.65) {
        drawPartnerMark(p.x, p.y + 2.65, p.z + p.sz * 0.42, p.color);
      } else if (p.prefab === "coop_lift" && p.liftT < 0.45) {
        drawPartnerMark(p.x, Math.min(p.baseY, p.baseY + p.liftY) + 2.85, p.z - p.sz * 0.5, p.color);
      }
    }
    for (const fan of fans) {
      if ((!fan.linkId && !fan.linkIds) || fan.active || !inRealm(fan.x, fan.z)) continue;
      drawPartnerMark(fan.x, fan.y + 2.75, fan.z, fan.color);
    }
    for (const pt of portals) {
      if (!pt.linkId || pt.active || !inRealm(pt.a[0], pt.a[2])) continue;
      drawPartnerMark(pt.a[0], pt.a[1] + 3.35, pt.a[2], pt.color);
    }

    // G. 3D Co-op Ping Beacons (glowing pillar + pulsing base ring, visible in realm!)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (let i = 0; i < pingBeacons.length; i++) {
      const b = pingBeacons[i];
      if (!b.active) continue;
      if (!inRealm(b.x, b.z, 32.0)) continue;
      const def = PING_CALLOUTS[b.callout] || PING_CALLOUTS.LOOK_HERE;
      const remRatio = Math.max(0, 1.0 - b.age / b.lifetime);
      const fade = Math.min(1.0, remRatio * 3.0);
      const bob = Math.sin(simTime * 6.5 + i) * 0.22;
      drawWorldMesh(
        PREFABS.ping_beacon,
        mat4TRS(b.x, b.y + bob * 0.2, b.z, simTime * 2.4, 0, 0, 1.0, 1.0 + bob * 0.08, 1.0, _mTRS),
        def.colorRgb,
        0.82 * fade,
        1.0
      );
      const ringSc = 0.85 + b.pulsePhase * 2.1;
      drawWorldMesh(
        PREFABS.ring,
        mat4TRS(b.x, b.y + 0.09, b.z, simTime * 2.0, 0, 0, ringSc, 1.0, ringSc, _mTRS),
        def.colorRgb,
        (1.0 - b.pulsePhase) * 0.85 * fade,
        1.0
      );
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    const STR_PAD = 0.032;
    const knotCol = synergy.surgeActive ? LINK_COLORS.gold : (tetherCharged ? [1.0, 0.24, 0.26] : [0.96, 0.08, 0.14]);
    const thick = tetherTaut ? 1.25 : ((tetherCharged || synergy.surgeActive) ? 1.15 + Math.sin(simTime * 14.0) * 0.12 : 0.92);

    if (hideCharKey === null && chars.girl.fingerPos && chars.boy.fingerPos) {
      // === REUNITED IN SECTOR 12: FULL 32-SEGMENT FINGER-TO-FINGER RED STRING ===
      const [gx, gy, gz] = chars.girl.fingerPos;
      const [bx, by, bz] = chars.boy.fingerPos;
      drawWorldMesh(PREFABS.red_knot, mat4TRS(gx, gy, gz, chars.girl.yaw, 0, 0, 1.0, 1.0, 1.0, _mTRS), knotCol, 1.0, 0.45);
      drawWorldMesh(PREFABS.red_knot, mat4TRS(bx, by, bz, chars.boy.yaw,  0, 0, 1.0, 1.0, 1.0, _mTRS), knotCol, 1.0, 0.45);

      const NSEG = 32;
      const sag = tetherTaut ? 0.04 : (tetherCharged ? 0.14 : Math.min(1.10, tetherDist * 0.068));
      const pts = new Array(NSEG + 1);
      pts[0] = [gx, gy, gz];
      pts[NSEG] = [bx, by, bz];
      for (let i = 1; i < NSEG; i++) {
        const t = i / NSEG;
        const arch = Math.sin(Math.PI * t);
        const breeze = tetherTaut
          ? Math.sin(simTime * 48.0 + t * 18.0) * 0.022 * arch
          : Math.sin(simTime * 3.0 + t * 5.0) * 0.050 * arch;
        pts[i] = [gx + (bx - gx) * t, gy + (by - gy) * t - arch * sag + breeze * 0.35, gz + (bz - gz) * t + breeze];
      }

      const strZMin = Math.min(gz, bz) - 18.0, strZMax = Math.max(gz, bz) + 18.0;
      const nearPlats    = platforms.filter((p) => !p.fallen && Math.abs(p.x - viewWorldX) <= 45 && p.z >= strZMin && p.z <= strZMax && (p.prefab !== "drawbridge" || p.ext >= 0.20));
      const nearGates    = gates.filter((g) => g.openT < 0.85 && Math.abs(g.x - viewWorldX) <= 45 && g.z >= strZMin && g.z <= strZMax);
      const nearBarriers = barriers.filter((br) => !br.broken && Math.abs(br.x - viewWorldX) <= 45 && br.z >= strZMin && br.z <= strZMax);
      const nearCrates   = crates.filter((cr) => Math.abs(cr.x - viewWorldX) <= 45 && cr.z >= strZMin && cr.z <= strZMax);
      const nearProps    = props.filter((pr) => Math.abs(pr.x - viewWorldX) <= 45 && pr.z >= strZMin && pr.z <= strZMax);
      const nearBounces  = bounces.filter((b) => Math.abs(b.x - viewWorldX) <= 45 && b.z >= strZMin && b.z <= strZMax);
      const nearBumpers  = bumpers.filter((bp) => Math.abs(bp.x - viewWorldX) <= 45 && bp.z >= strZMin && bp.z <= strZMax);

      function resolveNode(pt, checkChars) {
        for (const p of nearPlats) {
          const curSz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
          pushOutBoxStr(pt, p.x, p.y + STR_PAD, p.y - p.sy - STR_PAD, p.z, p.sx * 0.5 + STR_PAD, curSz * 0.5 + STR_PAD, true);
        }
        for (const g of nearGates) pushOutBoxStr(pt, g.x, g.y + 3.2 * (1 - g.openT) + STR_PAD, g.y - STR_PAD, g.z, g.sx * 0.5 + STR_PAD, 0.34, false);
        for (const br of nearBarriers) pushOutBoxStr(pt, br.x, br.y + 2.3 + STR_PAD, br.y - STR_PAD, br.z, br.sx * 0.5 + STR_PAD, br.sz * 0.46 + STR_PAD, false);
        for (const cr of nearCrates) pushOutBoxStr(pt, cr.x, cr.y + cr.h + STR_PAD, cr.y - STR_PAD, cr.z, cr.half + STR_PAD, cr.half + STR_PAD, true);
        for (const pr of nearProps) pushOutCylStr(pt, pr.x, pr.z, pr.y, pr.y + 2.25 * pr.s, 0.46 * pr.s + STR_PAD);
        if (goalPos[2] >= strZMin && goalPos[2] <= strZMax) {
          pushOutCylStr(pt, goalPos[0] - 2.6, goalPos[2], goalPos[1], goalPos[1] + 3.85, 0.34);
          pushOutCylStr(pt, goalPos[0] + 2.6, goalPos[2], goalPos[1], goalPos[1] + 3.85, 0.34);
          pushOutBoxStr(pt, goalPos[0], goalPos[1] + 4.04, goalPos[1] + 3.32, goalPos[2], 2.94, 0.30, false);
        }
        for (const b of nearBounces) pushOutCylStr(pt, b.x, b.z, b.y, b.y + 0.84, 0.88);
        for (const bp of nearBumpers) pushOutCylStr(pt, bp.x, bp.z, bp.y, bp.y + 1.24, 0.78);
        if (checkChars) {
          pushOutCylStr(pt, chars.girl.x, chars.girl.z, chars.girl.y + 0.05, chars.girl.y + 1.90, 0.36);
          pushOutCylStr(pt, chars.boy.x,  chars.boy.z,  chars.boy.y  + 0.05, chars.boy.y  + 1.90, 0.36);
        }
      }

      for (let pass = 0; pass < 3; pass++) {
        for (let i = 1; i < NSEG; i++) resolveNode(pts[i], i >= 2 && i <= NSEG - 2);
        for (let i = 0; i < NSEG; i++) {
          const a = pts[i], b = pts[i + 1];
          const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
          const ox = mid[0], oy = mid[1], oz = mid[2];
          for (const p of nearPlats) {
            const curSz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
            if (pushOutBoxStr(mid, p.x, p.y + STR_PAD, p.y - p.sy - STR_PAD, p.z, p.sx * 0.5 + STR_PAD, curSz * 0.5 + STR_PAD, true)) {
              const dx = mid[0] - ox, dy = mid[1] - oy, dz = mid[2] - oz;
              if (i > 0) { a[0] += dx; a[1] += dy; a[2] += dz; }
              if (i + 1 < NSEG) { b[0] += dx; b[1] += dy; b[2] += dz; }
            }
          }
        }
        if (pass < 2) {
          for (let i = 1; i < NSEG; i++) {
            const prev = pts[i - 1], cur = pts[i], next = pts[i + 1];
            cur[0] = cur[0] * 0.58 + (prev[0] + next[0]) * 0.21;
            cur[1] = cur[1] * 0.58 + (prev[1] + next[1]) * 0.21;
            cur[2] = cur[2] * 0.58 + (prev[2] + next[2]) * 0.21;
          }
        }
      }
      for (let i = 1; i < NSEG; i++) resolveNode(pts[i], i >= 2 && i <= NSEG - 2);

      const girlPlat = findCharPlatform(chars.girl);
      const boyPlat  = findCharPlatform(chars.boy);
      const samePlatform = !!(girlPlat && boyPlat && girlPlat === boyPlat);
      stringConnectBlend += ((samePlatform ? 1.0 : 0.0) - stringConnectBlend) * Math.min(1, dt * 4.2);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);

      for (let i = 1; i <= NSEG; i++) {
        const t = i / NSEG, tMid = (i - 0.5) / NSEG;
        const p0 = pts[i - 1], p1 = pts[i];
        const mx = (p0[0] + p1[0]) * 0.5, my = (p0[1] + p1[1]) * 0.5, mz = (p0[2] + p1[2]) * 0.5;
        let segAlpha = 1.0;
        if (stringConnectBlend < 0.995) {
          let girlA = 0.0, boyA = 0.0;
          if (tMid < 0.48) {
            const distG = Math.hypot(mx - gx, my - gy, mz - gz);
            if (girlPlat) {
              const curSz = girlPlat.prefab === "drawbridge" ? girlPlat.sz * girlPlat.ext : girlPlat.sz;
              const edgeClear = Math.min(girlPlat.sx * 0.5 - Math.abs(mx - girlPlat.x), curSz * 0.5 - Math.abs(mz - girlPlat.z));
              girlA = Math.max(smoothstep(-0.18, 1.15, edgeClear), smoothstep(0.48, 0.06, distG) * 0.9) * smoothstep(0.48, 0.36, tMid);
            } else {
              girlA = smoothstep(1.35, 0.08, distG);
            }
          }
          if (tMid > 0.52) {
            const distB = Math.hypot(mx - bx, my - by, mz - bz);
            if (boyPlat) {
              const curSz = boyPlat.prefab === "drawbridge" ? boyPlat.sz * boyPlat.ext : boyPlat.sz;
              const edgeClear = Math.min(boyPlat.sx * 0.5 - Math.abs(mx - boyPlat.x), curSz * 0.5 - Math.abs(mz - boyPlat.z));
              boyA = Math.max(smoothstep(-0.18, 1.15, edgeClear), smoothstep(0.48, 0.06, distB) * 0.9) * smoothstep(0.52, 0.64, tMid);
            } else {
              boyA = smoothstep(1.35, 0.08, distB);
            }
          }
          const sepAlpha = Math.max(girlA, boyA);
          segAlpha = sepAlpha + (1.0 - sepAlpha) * stringConnectBlend;
        }
        if (segAlpha < 0.015) continue;
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
        const slen = Math.hypot(dx, dy, dz) || 0.001, horiz = Math.hypot(dx, dz) || 0.0001;
        const yaw = Math.atan2(dx, dz), pitch = -Math.atan2(dy, horiz);
        const fadeGlow = 1.0 - segAlpha;
        let col, unlitAmt;
        if (synergy.surgeActive) {
          const fl = 0.5 + 0.5 * Math.sin(simTime * 14.0 - i * 0.55);
          col = [1.0, 0.72 + fl * 0.24, 0.22 + fl * 0.24];
          unlitAmt = 0.94;
        } else if (tetherTaut) {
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
        drawWorldMesh(PREFABS.tether_seg, mat4TRS(mx, my, mz, yaw, pitch, 0, thick, thick, slen * 1.08, _mTRS), col, segAlpha, unlitAmt);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);

    } else {
      // === SEPARATE UNSEEN REALMS: MAGICAL FADING FINGERTIP THREAD REACHING INTO THE UNSEEN ===
      const visChar = hideCharKey === "boy" ? chars.girl : chars.boy;
      const otherChar = visChar.key === "girl" ? chars.boy : chars.girl;
      if (visChar.fingerPos) {
        const [fx, fy, fz] = visChar.fingerPos;
        drawWorldMesh(PREFABS.red_knot, mat4TRS(fx, fy, fz, visChar.yaw, 0, 0, 1.0, 1.0, 1.0, _mTRS), knotCol, 1.0, 0.45);

        const NSEG = 16;
        const dirSide = visChar.key === "girl" ? 1.0 : -1.0;
        const relZ = Math.max(-4.0, Math.min(4.0, (otherChar.z - visChar.z) * 0.28));
        const relY = Math.max(-1.6, Math.min(1.6, (otherChar.y - visChar.y) * 0.18));
        const ex = fx + dirSide * 6.4;
        const ey = fy + relY * 0.55 - 0.15;
        const ez = fz + relZ;

        const pts = new Array(NSEG + 1);
        pts[0] = [fx, fy, fz];
        for (let i = 1; i <= NSEG; i++) {
          const t = i / NSEG;
          const arch = Math.sin(Math.PI * t);
          const wave = Math.sin(simTime * 3.2 - t * 5.2) * 0.085 * t;
          pts[i] = [
            fx + (ex - fx) * t,
            fy + (ey - fy) * t - arch * 0.36 + wave * 0.45,
            fz + (ez - fz) * t + wave,
          ];
        }

        const localPlats = platforms.filter((p) => !p.fallen && Math.abs(p.x - visChar.x) <= 22 && Math.abs(p.z - visChar.z) <= 22 && (p.prefab !== "drawbridge" || p.ext >= 0.20));
        const localCrates = crates.filter((cr) => Math.abs(cr.x - visChar.x) <= 16 && Math.abs(cr.z - visChar.z) <= 16);
        const localBarriers = barriers.filter((br) => !br.broken && Math.abs(br.x - visChar.x) <= 16 && Math.abs(br.z - visChar.z) <= 16);
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 1; i <= NSEG; i++) {
            for (const p of localPlats) {
              const curSz = p.prefab === "drawbridge" ? p.sz * p.ext : p.sz;
              pushOutBoxStr(pts[i], p.x, p.y + STR_PAD, p.y - p.sy - STR_PAD, p.z, p.sx * 0.5 + STR_PAD, curSz * 0.5 + STR_PAD, true);
            }
            for (const cr of localCrates) pushOutBoxStr(pts[i], cr.x, cr.y + cr.h + STR_PAD, cr.y - STR_PAD, cr.z, cr.half + STR_PAD, cr.half + STR_PAD, true);
            for (const br of localBarriers) pushOutBoxStr(pts[i], br.x, br.y + 2.3 + STR_PAD, br.y - STR_PAD, br.z, br.sx * 0.5 + STR_PAD, br.sz * 0.46 + STR_PAD, false);
            if (i >= 2) pushOutCylStr(pts[i], visChar.x, visChar.z, visChar.y + 0.05, visChar.y + 1.90, 0.36);
          }
        }

        const charPlat = findCharPlatform(visChar);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);

        for (let i = 1; i <= NSEG; i++) {
          const t = i / NSEG, tMid = (i - 0.5) / NSEG;
          const p0 = pts[i - 1], p1 = pts[i];
          const mx = (p0[0] + p1[0]) * 0.5, my = (p0[1] + p1[1]) * 0.5, mz = (p0[2] + p1[2]) * 0.5;
          const distF = Math.hypot(mx - fx, my - fy, mz - fz);
          let segAlpha = 0.0;
          if (charPlat) {
            const curSz = charPlat.prefab === "drawbridge" ? charPlat.sz * charPlat.ext : charPlat.sz;
            const edgeClear = Math.min(charPlat.sx * 0.5 - Math.abs(mx - charPlat.x), curSz * 0.5 - Math.abs(mz - charPlat.z));
            segAlpha = Math.max(smoothstep(-0.18, 1.15, edgeClear), smoothstep(0.48, 0.06, distF) * 0.9) * smoothstep(1.0, 0.72, tMid);
          } else {
            segAlpha = smoothstep(1.45, 0.08, distF);
          }
          if (segAlpha < 0.015) continue;
          const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
          const slen = Math.hypot(dx, dy, dz) || 0.001, horiz = Math.hypot(dx, dz) || 0.0001;
          const yaw = Math.atan2(dx, dz), pitch = -Math.atan2(dy, horiz);
          const fadeGlow = 1.0 - segAlpha;
          const sheen = 0.5 + 0.5 * Math.sin(t * Math.PI * 3.0 - simTime * 2.5);
          const col = synergy.surgeActive
            ? [1.0, 0.76 + sheen * 0.18, 0.24 + fadeGlow * 0.20]
            : (tetherTaut
              ? [1.0, 0.12 + fadeGlow * 0.24, 0.16 + fadeGlow * 0.25]
              : (tetherCharged ? [1.0, 0.24 + sheen * 0.22 + fadeGlow * 0.20, 0.22 + fadeGlow * 0.24] : [0.92 + sheen * 0.08, 0.08 + sheen * 0.06 + fadeGlow * 0.25, 0.13 + sheen * 0.06 + fadeGlow * 0.28]));
          drawWorldMesh(PREFABS.tether_seg, mat4TRS(mx, my, mz, yaw, pitch, 0, thick, thick, slen * 1.08, _mTRS), col, segAlpha, 0.62 + fadeGlow * 0.38);
        }
        // Diegetic Red String Telemetry Pulse (races from unseen partner into your hand on puzzle unlock / rescue!)
        if (stringPulseT > 0.02) {
          const pIdx = Math.max(0, Math.min(NSEG, Math.round(stringPulseT * NSEG)));
          const pp = pts[pIdx];
          const pSc = 0.55 + Math.sin(stringPulseT * Math.PI) * 0.45;
          drawWorldMesh(PREFABS.energy_orb, mat4TRS(pp[0], pp[1], pp[2], simTime * 6.0, 0, 0, pSc, pSc, pSc, _mTRS), stringPulseCol, Math.min(1.0, stringPulseT * 2.0), 1.0);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    }

    // --- PASS 5: ZERO-GC 3D-TO-2D PROJECTION FOR DIEGETIC GENSHIN STAMINA WHEEL & FLOATING WAYPOINT ---
    if (camState !== camStates.pip) {
      const dprProj = Math.min(window.devicePixelRatio || 1, 2);
      const cssX0 = vx / dprProj;
      const cssW = vw / dprProj;
      const cssH = vh / dprProj;
      mat4Mul(proj, view, _mVP);
      const stamMap = window.__chibiStaminaScreen;
      if (stamMap) {
        const toProj = camState === camStates.girl ? [chars.girl]
                     : (camState === camStates.boy ? [chars.boy] : [chars.girl, chars.boy]);
        for (const ch of toProj) {
          const slot = stamMap[ch.key];
          if (!slot) continue;
          if (ch.key === hideCharKey || !gameStarted) {
            slot.visible = false;
            slot.stamina = +ch.stamina.toFixed(1);
            slot.maxStamina = 100;
            slot.exhausted = !!ch.staminaExhausted;
            continue;
          }
          const inF = projectToScreen(ch.x, ch.y + 1.35, ch.z, _mVP, cssW, cssH, _projOut);
          slot.sx = Math.round(cssX0 + _projOut[0]);
          slot.sy = Math.round(_projOut[1]);
          slot.visible = !!(inF && _projOut[0] >= -40 && _projOut[0] <= cssW + 40 && _projOut[1] >= -40 && _projOut[1] <= cssH + 40);
          slot.stamina = +ch.stamina.toFixed(1);
          slot.maxStamina = 100;
          slot.exhausted = !!ch.staminaExhausted;
        }
      }
      if (camState === camStates.main || camState === camStates.girl) {
        const focusChar = camState === camStates.girl ? chars.girl : chars[gameStarted ? activeChar : "girl"];
        const drawerOpen = !!(DOM.gameWrap && DOM.gameWrap.classList.contains("drawer-open"));
        // 1. Character-Adjacent Curved Genshin Stamina Wheel
        if (DOM.tStaminaRing && DOM.tStaminaArc) {
          const stamNeed = gameStarted && !drawerOpen && !courseWon && !courseLost && (focusChar.stamina < 99.5 || focusChar.staminaFade > 0.02 || focusChar.staminaExhausted);
          if (stamNeed) {
            const inF = projectToScreen(focusChar.x, focusChar.y + 1.35, focusChar.z, _mVP, cssW, cssH, _projOut);
            if (inF) {
              const sx = Math.max(cssX0 + 24, Math.min(cssX0 + cssW - 24, cssX0 + _projOut[0] + 36));
              const sy = Math.max(64, Math.min(cssH - 86, _projOut[1] - 18));
              const op = (focusChar.stamina < 99.5 || focusChar.staminaExhausted) ? 1.0 : Math.max(0, Math.min(1, focusChar.staminaFade / 0.65));
              const frac = Math.max(0, Math.min(1, focusChar.stamina / 100));
              const dashOff = (81.68 * (1.0 - frac)).toFixed(2);
              const isLow = frac < 0.20 || focusChar.staminaExhausted;
              const isWarn = !isLow && frac < 0.45;
              const sxStr = `${Math.round(sx)}px`, syStr = `${Math.round(sy)}px`, opStr = op.toFixed(2);
              if (prevHud.stamShown !== true) { prevHud.stamShown = true; DOM.tStaminaRing.classList.remove("hidden"); }
              if (prevHud.stamX !== sxStr) { prevHud.stamX = sxStr; DOM.tStaminaRing.style.left = sxStr; }
              if (prevHud.stamY !== syStr) { prevHud.stamY = syStr; DOM.tStaminaRing.style.top = syStr; }
              if (prevHud.stamOp !== opStr) { prevHud.stamOp = opStr; DOM.tStaminaRing.style.opacity = opStr; }
              if (prevHud.stamOff !== dashOff) { prevHud.stamOff = dashOff; DOM.tStaminaArc.style.strokeDashoffset = dashOff; }
              if (prevHud.stamWarn !== isWarn) { prevHud.stamWarn = isWarn; DOM.tStaminaArc.classList.toggle("warn", isWarn); }
              if (prevHud.stamLow !== isLow) { prevHud.stamLow = isLow; DOM.tStaminaArc.classList.toggle("low", isLow); }
            } else if (prevHud.stamShown !== false) {
              prevHud.stamShown = false;
              prevHud.stamOp = "0";
              DOM.tStaminaRing.style.opacity = "0";
              DOM.tStaminaRing.classList.add("hidden");
            }
          } else if (prevHud.stamShown !== false) {
            prevHud.stamShown = false;
            prevHud.stamOp = "0";
            DOM.tStaminaRing.style.opacity = "0";
            DOM.tStaminaRing.classList.add("hidden");
          }
        }
        // 2. 3D-Projected Floating World-Space Waypoint Diamond (strictly clamped to open center canvas!)
        if (DOM.tWorldWaypoint) {
          getNextWaypointPos(focusChar, _wpOut);
          const wpDist = Math.hypot(_wpOut[0] - focusChar.x, _wpOut[2] - focusChar.z);
          const showWp = gameStarted && !drawerOpen && !courseWon && !courseLost && wpDist >= 4.5;
          if (showWp) {
            projectToScreen(_wpOut[0], _wpOut[1] + 2.2, _wpOut[2], _mVP, cssW, cssH, _projOut);
            let minX, maxX, minY, maxY;
            if (isCompactViewport) {
              minX = cssX0 + 36; maxX = cssX0 + cssW - 36; minY = 208; maxY = Math.max(208, cssH - 224);
            } else if (camState === camStates.girl) {
              minX = cssX0 + 352; maxX = cssX0 + cssW - 36; minY = 78; maxY = Math.max(78, cssH - 142);
              if (minX > maxX) { minX = cssX0 + cssW * 0.5; maxX = minX; }
            } else {
              const rightPad = (DOM.pipFrame && !DOM.pipFrame.classList.contains("hidden")) ? 320 : 232;
              minX = 352; maxX = Math.max(352, cssW - rightPad); minY = 78; maxY = Math.max(78, cssH - 142);
            }
            const wx = Math.max(minX, Math.min(maxX, cssX0 + _projOut[0]));
            const wy = Math.max(minY, Math.min(maxY, _projOut[1]));
            const wxStr = `${Math.round(wx)}px`, wyStr = `${Math.round(wy)}px`;
            const distStr = `${Math.round(wpDist)}m`;
            if (prevHud.wpShown !== true) { prevHud.wpShown = true; DOM.tWorldWaypoint.classList.remove("hidden"); }
            if (prevHud.wpX !== wxStr) { prevHud.wpX = wxStr; DOM.tWorldWaypoint.style.left = wxStr; }
            if (prevHud.wpY !== wyStr) { prevHud.wpY = wyStr; DOM.tWorldWaypoint.style.top = wyStr; }
            if (DOM.tWpDist && prevHud.wpDistTxt !== distStr) { prevHud.wpDistTxt = distStr; DOM.tWpDist.textContent = distStr; }
          } else if (prevHud.wpShown !== false) {
            prevHud.wpShown = false;
            DOM.tWorldWaypoint.classList.add("hidden");
          }
        }
      }
    }
  }

  let lastT = performance.now();
  function frame(now) {
    if (!isEmbedGameVisible()) {
      lastT = now;
      requestAnimationFrame(frame);
      return;
    }
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    updatePhysics(dt);

    // Pose BOTH characters ONCE per frame & extract exact animated fingertip coordinates (Zero-GC bone buffers!)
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
      const boneBuf = ch.key === "girl" ? _bonesBufGirl : _bonesBufBoy;
      const bones = computeSkinMatrices(mesh, ch.anim, boneBuf);
      const flipLift = ch.flipAngle > 0.001 ? 0.98 * (1.0 - Math.cos(ch.flipAngle)) : 0.0;
      const modelBuf = ch.key === "girl" ? _modelBufGirl : _modelBufBoy;
      const model = mat4TRS(ch.x, ch.y + flipLift, ch.z, ch.yaw, ch.flipAngle, 0, ch.squashXZ, ch.squashY, ch.squashXZ, modelBuf);
      const fBoneIdx = ch.key === "girl" ? 31 : 24;
      const fw = skinTmpWorld[fBoneIdx];
      if (fw) {
        const lx = fw[12], ly = fw[13], lz = fw[14];
        if (!ch.fingerPos) ch.fingerPos = [0, 0, 0];
        ch.fingerPos[0] = model[0]*lx + model[4]*ly + model[8]*lz  + model[12];
        ch.fingerPos[1] = model[1]*lx + model[5]*ly + model[9]*lz  + model[13];
        ch.fingerPos[2] = model[2]*lx + model[6]*ly + model[10]*lz + model[14];
      }
      charPoseCache[ch.key] = { mesh, bones, model };
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.floor(canvas.clientWidth * dpr), ch = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }

    const sameW = isSameWorld();
    const useSplit = gameStarted && coop2P && !sameW;
    if (DOM.splitDivider && prevHud.useSplit !== useSplit) {
      prevHud.useSplit = useSplit;
      DOM.splitDivider.classList.toggle("hidden", !useSplit);
    }

    if (useSplit) {
      // 2P LOCAL SPLIT-SCREEN WHILE IN SEPARATE UNSEEN REALMS (Independent per-viewport camStates!)
      const halfW = Math.floor(cw * 0.5);
      gl.enable(gl.SCISSOR_TEST);
      renderViewport(0,     0, halfW,      ch, chars.girl.x, chars.girl.y + 1.5, chars.girl.z, getCharSky(chars.girl), "boy",  chars.girl.x, false, dt, camStates.girl, getCharBiome(chars.girl));
      renderViewport(halfW, 0, cw - halfW, ch, chars.boy.x,  chars.boy.y  + 1.5, chars.boy.z,  getCharSky(chars.boy),  "girl", chars.boy.x,  false, dt, camStates.boy,  getCharBiome(chars.boy));
      gl.disable(gl.SCISSOR_TEST);
      if (DOM.pipFrame && prevHud.pipShown !== false) {
        prevHud.pipShown = false;
        DOM.pipFrame.classList.add("hidden");
      }
    } else {
      // FULL-SCREEN VIEWPORT: Solo-Swap, Online 2P, Title Screen, OR Reunited Sector 12!
      const focusChar = chars[gameStarted ? activeChar : "girl"];
      const focusBiome = sameW ? currentBiome.endBiome : getCharBiome(focusChar);
      const targetSky = sameW ? (currentBiome.skyEnd || currentBiome.sky) : getCharSky(focusChar);
      const skyBlend = Math.min(1, dt * 4.5);
      for (const k of ["bot", "mid", "top", "sun", "fog"]) {
        for (let c = 0; c < 3; c++) {
          curSky[k][c] += (targetSky[k][c] - curSky[k][c]) * skyBlend;
        }
      }
      const hideKey = sameW ? null : (focusChar.key === "girl" ? "boy" : "girl");
      gl.enable(gl.SCISSOR_TEST);
      renderViewport(0, 0, cw, ch, camTargetX, camTargetY, camTargetZ, curSky, hideKey, camTargetX, coop2P && sameW, dt, camStates.main, focusBiome);

      // LIVE PICTURE-IN-PICTURE "PARTNER PEEK" (Hold V / Gamepad Select, OR auto-pops on partner unlocks/pings/waves!)
      const showPip = gameStarted && !sameW && (keys.KeyV || gpPeekHeld || pipTimer > 0);
      if (showPip) {
        const pChar = focusChar.key === "girl" ? chars.boy : chars.girl;
        const pHide = focusChar.key;
        const pw = Math.max(152, Math.floor(cw * 0.21));
        const ph = Math.max(98, Math.floor(ch * 0.22));
        const pad = Math.floor(14 * dpr);
        const px = cw - pw - pad;
        const py = Math.floor((isCoarsePointer ? 156 : 112) * dpr);
        renderViewport(px, py, pw, ph, pChar.x, pChar.y + 1.5, pChar.z, getCharSky(pChar), pHide, pChar.x, false, dt, camStates.pip, getCharBiome(pChar));
        if (DOM.pipFrame) {
          if (prevHud.pipShown !== true) {
            prevHud.pipShown = true;
            DOM.pipFrame.classList.remove("hidden");
          }
          const wCss = `${Math.round(pw / dpr)}px`, hCss = `${Math.round(ph / dpr)}px`;
          if (prevHud.pipW !== wCss) { prevHud.pipW = wCss; DOM.pipFrame.style.width = wCss; }
          if (prevHud.pipH !== hCss) { prevHud.pipH = hCss; DOM.pipFrame.style.height = hCss; }
          const nextLbl = (pipTimer > 0 && pipLabel) ? pipLabel : (pChar.key === "girl" ? "👁 Hana's Realm (Hold V)" : "👁 Ren's Realm (Hold V)");
          if (DOM.pipLabel && prevHud.pipLbl !== nextLbl) {
            prevHud.pipLbl = nextLbl;
            DOM.pipLabel.textContent = nextLbl;
          }
        }
      } else if (DOM.pipFrame && prevHud.pipShown !== false) {
        prevHud.pipShown = false;
        DOM.pipFrame.classList.add("hidden");
      }
      gl.disable(gl.SCISSOR_TEST);
    }

    requestAnimationFrame(frame);
  }


  // =========================================================================
  // 11. ONLINE 2-PLAYER WEBRTC CO-OP (PeerJS Room Codes & Shareable Links)
  // =========================================================================
  let netRole = null; // null | "host" (Hana / Girl) | "guest" (Ren / Boy)
  let netPeer = null;
  let netConn = null;
  let netRoomCode = "";
  let netSendAccum = 0;
  let remoteTarget = null;
  let peerJsPromise = null;

  const PEER_ICE_CONFIG = {
    config: {
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun.cloudflare.com:3478" },
      ],
    },
  };

  function loadScriptOnce(url, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = url;
      s.async = true;
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        s.remove();
        reject(new Error("PeerJS script load timed out."));
      }, timeoutMs);
      s.onload = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (window.Peer) resolve();
        else { s.remove(); reject(new Error("PeerJS loaded without Peer global.")); }
      };
      s.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        s.remove();
        reject(new Error("Could not load PeerJS signaling library."));
      };
      document.head.appendChild(s);
    });
  }

  function loadPeerJS() {
    if (window.Peer) return Promise.resolve();
    if (peerJsPromise) return peerJsPromise;
    const cdns = [
      "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js",
      "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js",
    ];
    peerJsPromise = (async () => {
      let lastErr = new Error("Could not load PeerJS signaling library.");
      for (const url of cdns) {
        try {
          await loadScriptOnce(url);
          if (window.Peer) return;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr;
    })().catch((err) => {
      peerJsPromise = null;
      throw err;
    });
    return peerJsPromise;
  }

  function setOnlineStatus(txt) {
    const el = document.getElementById("online-status");
    if (el) el.textContent = txt;
  }

  function disconnectOnline() {
    if (netConn) { try { netConn.close(); } catch (e) {} netConn = null; }
    if (netPeer) { try { netPeer.destroy(); } catch (e) {} netPeer = null; }
    netRole = null;
    remoteTarget = null;
    remoteLinkState = {};
    document.getElementById("btn-online").textContent = "Online 2P";
    document.getElementById("btn-online").classList.remove("active-emerald");
    document.getElementById("online-room-box").classList.add("hidden");
    document.getElementById("online-actions").classList.remove("hidden");
    document.getElementById("btn-leave-room").classList.add("hidden");
    setOnlineStatus("Host a room as Hana (Left) or join a friend's room as Ren (Right).");
    syncCharButtons();
    syncHudLayout();
  }

  function wireConnection(conn, role) {
    netConn = conn;
    netRole = role;
    netRunEpoch = 1;
    netEventSeq = 0;
    netSeenEvents.clear();
    remoteLinkState = {};
    remoteTarget = null;
    activeChar = role === "host" ? "girl" : "boy";
    coop2P = false;
    gameStarted = true;
    document.getElementById("title-overlay").classList.add("hidden");
    if (DOM.gameWrap) DOM.gameWrap.classList.remove("on-title");
    loadLevel(currentLevelIdx, false, true);
    syncCharButtons();
    const btn = document.getElementById("btn-online");
    btn.textContent = role === "host" ? `Live: ${netRoomCode} (Hana)` : `Live: ${netRoomCode} (Ren)`;
    btn.classList.add("active-emerald");
    document.getElementById("btn-leave-room").classList.remove("hidden");
    document.getElementById("online-overlay").classList.add("hidden");
    showToast(role === "host" ? "Partner joined as Ren! Play together!" : "Connected as Ren! Help Hana reach the summit!");
    SFX.unlock();

    // Host immediately syncs current chapter, gameMode & 360-puzzle seed so both peers play identical rules
    if (role === "host") {
      sendNetEvent({ t: "ctrl", action: "init", epoch: netRunEpoch, lv: currentLevelIdx, seed: puzzleSeed, gm: gameMode });
    }

    conn.on("data", (msg) => {
      if (!msg || typeof msg !== "object") return;
      const msgEpoch = typeof msg.epoch === "number" ? msg.epoch : 0;

      // 1. Reliable Control RPCs (init / restart / resume / mode) — monotonically advances netRunEpoch!
      if (msg.t === "ctrl") {
        if (msg.action === "init") {
          if (msg.gm && VALID_MODES.has(msg.gm) && msg.gm !== gameMode) {
            setGameModeState(msg.gm, true);
          }
          if (typeof msg.seed === "number" && msg.seed !== puzzleSeed) {
            rebuildLevels(msg.seed);
          }
          netRunEpoch = Math.max(netRunEpoch, msgEpoch || 1);
          loadLevel(typeof msg.lv === "number" ? msg.lv : currentLevelIdx, false, true);
          return;
        }
        if (msg.action === "mode") {
          if (msg.gm && VALID_MODES.has(msg.gm)) {
            setGameModeState(msg.gm, true);
          }
          return;
        }
        if (msgEpoch < netRunEpoch) return;
        netRunEpoch = msgEpoch;
        if (msg.action === "resume") {
          if (courseLost) {
            retryFromCheckpoint(true);
            if (typeof msg.tm === "number") timeLeft = msg.tm;
          } else {
            hearts = getModeMaxHearts();
            document.getElementById("lose-overlay").classList.add("hidden");
            updateHud();
          }
        } else if (msg.action === "restart") {
          if (msg.gm && VALID_MODES.has(msg.gm) && msg.gm !== gameMode) {
            setGameModeState(msg.gm, true);
          }
          if (typeof msg.seed === "number" && msg.seed !== puzzleSeed) {
            rebuildLevels(msg.seed);
          }
          const targetLv = typeof msg.lv === "number" ? msg.lv : currentLevelIdx;
          loadLevel(targetLv, false, true);
          showToast(`Partner restarted ${currentBiome.name}!`);
        }
        return;
      }

      // Discard stale packets from an older runEpoch (permanently eliminates the 0-heart zombie loop!)
      if (msgEpoch < netRunEpoch) return;

      // 1b. Victory RPC (ensures both Host & Guest celebrate Summit clear simultaneously!)
      if (msg.t === "win") {
        if (!courseWon && !courseLost) {
          if (typeof msg.stars === "number") starsCollected = Math.max(starsCollected, msg.stars);
          if (typeof msg.tm === "number") timeLeft = msg.tm;
          if (typeof msg.ce === "number") cozyElapsed = msg.ce;
          completeCourseVictory(true);
        }
        return;
      }

      // 2. Deduplicated Damage RPC (each peer is authoritative for its own local character's falls/hits!)
      if (msg.t === "dmg") {
        if (msg.eid && netSeenEvents.has(msg.eid)) return;
        if (msg.eid) netSeenEvents.add(msg.eid);
        const tgt = chars[msg.charKey] || chars[netRole === "host" ? "boy" : "girl"];
        damageTeam(tgt, msg.cause || "Partner took damage!", !!msg.isFall, true);
        return;
      }

      // 3. Clutch Tether Rescue RPC (actually teleports the falling partner on their own machine!)
      if (msg.t === "rescue") {
        const target = chars[msg.targetKey];
        const saver = chars[msg.saverKey];
        if (target) applyTetherRescue(target, saver);
        return;
      }

      // 4. Deduplicated Bonus Star RPC (Desert Fennec +1 ★ etc.)
      if (msg.t === "bonusStar") {
        if (msg.eid && netSeenEvents.has(msg.eid)) return;
        if (msg.eid) netSeenEvents.add(msg.eid);
        starsCollected += (msg.delta || 1);
        SFX.star(starsCollected);
        if (starsCollected >= starQuota && !quotaAnnounced) {
          quotaAnnounced = true;
          SFX.quotaReady();
          showToast(`★ Quota Reached (${starQuota}/${totalStars})! Summit Goal Pads Unlocked!`);
        }
        updateHud();
        return;
      }

      // 4b. Expressive Partner Wave / High-Five Emote RPC (H / . key)
      if (msg.t === "emote") {
        const src = chars[msg.charKey];
        if (src) triggerEmote(src, true);
        return;
      }

      // 4c. Playful Red String Tug RPC (G key when safe)
      if (msg.t === "tug") {
        const localCh = chars[netRole === "host" ? "girl" : "boy"];
        const tugCol = msg.fromKey === "girl" ? LINK_COLORS.pink : LINK_COLORS.blue;
        const fromName = CHAR_NAMES[msg.fromKey] || "Partner";
        SFX.swap();
        triggerStringPulse(tugCol);
        triggerPipPeek(`🎀 ${fromName} tugged the string!`, 2.0);
        if (localCh.grounded && !localCh.anchored) { localCh.vy = 4.6; localCh.grounded = false; }
        localCh.squashY = 1.18; localCh.squashXZ = 0.86;
        spawnParticles(localCh.x, localCh.y + 1.0, localCh.z, 12, tugCol, 2.8, 2.4);
        showToast(`🎀 ${fromName} playfully tugged the Red String!`);
        return;
      }

      // 4d. 3D Co-op Ping Beacon RPC (P / 1-4 / Middle-Click / Gamepad RB)
      if (msg.t === "ping" || msg.type === "ping") {
        if (msg.eid && netSeenEvents.has(msg.eid)) return;
        if (msg.eid) netSeenEvents.add(msg.eid);
        const src = chars[msg.sender] || chars[netRole === "host" ? "boy" : "girl"];
        triggerPing(src, msg.callout || "LOOK_HERE", true, Array.isArray(msg.pos) ? msg.pos : null);
        return;
      }

      // 5. High-frequency State Sync (25 Hz)
      if (msg.t === "state") {
        if (netRole === "guest" && msg.gm && VALID_MODES.has(msg.gm) && msg.gm !== gameMode) {
          setGameModeState(msg.gm, true);
        }
        if (typeof msg.seed === "number" && msg.seed !== puzzleSeed) {
          rebuildLevels(msg.seed);
          loadLevel(typeof msg.lv === "number" ? msg.lv : currentLevelIdx, false, true);
          return;
        }
        if (msg.lv !== undefined && msg.lv !== currentLevelIdx) {
          loadLevel(msg.lv, false, true);
          return;
        }
        remoteTarget = msg.p;
        if (netRole === "guest" && typeof msg.tm === "number") {
          timeLeft = msg.tm;
        }
        // Sync Summit Victory state if RPC was missed
        if (msgEpoch === netRunEpoch && msg.won && !courseWon && !courseLost) {
          completeCourseVictory(true);
          return;
        }
        // Only accept lose transition for the CURRENT epoch (and never in Cozy Mode!)
        if (msgEpoch === netRunEpoch && msg.lost && gameMode !== "cozy" && !courseLost && !courseWon) {
          hearts = 0;
          triggerLose(msg.lt || "Run Failed", msg.lr || "Your co-op run ended!");
        }
        // Authoritative replacement of remote-owned link keys (fixes monotonic stuck levers/plates/timers!)
        if (Array.isArray(msg.links)) {
          const nextRemote = {};
          let newlyUnlocked = false;
          for (const lk of msg.links) {
            if (!lk) continue;
            nextRemote[lk] = true;
            if (!remoteLinkState[lk]) newlyUnlocked = true;
          }
          remoteLinkState = nextRemote;
          if (newlyUnlocked) {
            triggerStringPulse(netRole === "host" ? LINK_COLORS.blue : LINK_COLORS.pink);
            triggerPipPeek(`✨ ${netRole === "host" ? "Ren" : "Hana"} unlocked your path!`, 2.6);
          }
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
        // Partitioned Crate Sync Authority: Host owns Hana's realm (baseX < -40) & Sector 12 (|baseX| <= 40);
        // Guest owns Ren's realm (baseX > 40). Each peer ONLY lerps remote-owned crates!
        if (msg.crates) {
          msg.crates.forEach((cpos, i) => {
            const cr = crates[i];
            if (!cr || !cpos) return;
            const remoteOwns = netRole === "guest" ? (cr.baseX <= 40) : (cr.baseX > 40);
            if (!remoteOwns) return;
            cr.x += (cpos[0] - cr.x) * 0.45;
            cr.y += (cpos[1] - cr.y) * 0.45;
            cr.z += (cpos[2] - cr.z) * 0.45;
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
      netPeer = new Peer("chibi-skybound-" + netRoomCode, PEER_ICE_CONFIG);
      netPeer.on("open", () => {
        document.getElementById("online-code-display").textContent = netRoomCode;
        document.getElementById("online-room-box").classList.remove("hidden");
        document.getElementById("online-actions").classList.add("hidden");
        document.getElementById("btn-leave-room").classList.remove("hidden");
        setOnlineStatus("Waiting for Partner (Ren) to join with code " + netRoomCode + "...");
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
      netPeer = new Peer(PEER_ICE_CONFIG);
      netPeer.on("open", () => {
        const conn = netPeer.connect("chibi-skybound-" + code, { reliable: true });
        conn.on("open", () => wireConnection(conn, "guest"));
        conn.on("error", (err) => setOnlineStatus("Could not connect: " + err.message));
      });
      netPeer.on("error", (err) => setOnlineStatus("Room not found or error: " + err.message));
    } catch (e) {
      setOnlineStatus("Error: " + e.message);
    }
  }

  // Hook online sync + AAA hitstop/FOV/Red-String pulse decay into the render/physics cadence
  const _origUpdatePhysics = updatePhysics;
  updatePhysics = function(dt) {
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - dt);
      return;
    }
    if (fovKick > 0) fovKick = Math.max(0, fovKick - dt * 14.0);
    if (stringPulseT > 0) stringPulseT = Math.max(0, stringPulseT - dt * 1.15);
    updateBiomeMusic(dt, getCharBiome(chars[activeChar] || chars.girl), isSameWorld());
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
        rc.overTrap = !!remoteTarget.ot;
        if (typeof remoteTarget.st === "number") rc.stamina = remoteTarget.st;
        if (typeof remoteTarget.ex === "boolean") rc.staminaExhausted = remoteTarget.ex;
      }
      netSendAccum += dt;
      if (netSendAccum >= 0.04) {
        netSendAccum = 0;
        const lc = chars[localKey];
        // Broadcast ONLY locally-triggered links (never echoing remoteLinkState back!)
        const activeLocalLinks = Object.keys(localLinkState).filter((k) => !!localLinkState[k]);
        netConn.send({
          t: "state",
          epoch: netRunEpoch,
          seed: puzzleSeed,
          lv: currentLevelIdx,
          gm: gameMode,
          h: hearts,
          tm: +timeLeft.toFixed(2),
          won: courseWon,
          lost: courseLost,
          lt: loseTitle,
          lr: loseReason,
          p: {
            x: +lc.x.toFixed(3), y: +lc.y.toFixed(3), z: +lc.z.toFixed(3),
            vx: +lc.vx.toFixed(2), vy: +lc.vy.toFixed(2), vz: +lc.vz.toFixed(2),
            yaw: +lc.yaw.toFixed(3), g: lc.grounded, d: lc.dashing, f: +lc.flipAngle.toFixed(2), e: +lc.emoteTimer.toFixed(2), a: lc.anchored, ot: !!lc.overTrap,
            st: +lc.stamina.toFixed(1), ex: !!lc.staminaExhausted,
          },
          links: activeLocalLinks,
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
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => showToast("Invite link copied! Send it to your partner."),
        () => showToast(`Share code ${netRoomCode}: ${url}`)
      );
    } else {
      showToast(`Share code ${netRoomCode}: ${url}`);
    }
  });

  // Dynamic HUD Banner Layout Sync (prevents mobile & desktop top-bar overlap!)
  if (typeof ResizeObserver !== "undefined" && DOM.hudTop) {
    const ro = new ResizeObserver(() => syncHudLayout());
    ro.observe(DOM.hudTop);
  }
  window.addEventListener("resize", syncHudLayout);

  // =========================================================================
  // 12. REAL-TIME VILLAGE HOT-RELOAD & ZERO-RELOAD LIVE-PATCH BRIDGE
  // =========================================================================
  const HOT_RESUME_KEY = "chibi_hot_resume_v1";
  function captureHotState(buildTag = "") {
    const snap = {
      ts: Date.now(),
      buildTag,
      gameStarted,
      currentLevelIdx,
      puzzleSeed,
      gameMode,
      coop2P,
      activeChar,
      hearts,
      starsCollected,
      timeLeft,
      cozyElapsed,
      camYaw,
      camPitch,
      girl: { x: chars.girl.x, y: chars.girl.y, z: chars.girl.z, yaw: chars.girl.yaw, spawn: chars.girl.spawn.slice() },
      boy: { x: chars.boy.x, y: chars.boy.y, z: chars.boy.z, yaw: chars.boy.yaw, spawn: chars.boy.spawn.slice() },
      collectedStars: stars.map((s) => !!s.collected),
    };
    try { localStorage.setItem(HOT_RESUME_KEY, JSON.stringify(snap)); } catch (e) {}
    return snap;
  }

  function applyHotPatch(patch) {
    if (!patch || typeof patch !== "object") return false;
    if (patch.shadingMode === "lit" || patch.shadingMode === "unlit") {
      shadingMode = patch.shadingMode;
      const bSh = document.getElementById("btn-shading");
      if (bSh) {
        bSh.textContent = shadingMode === "lit" ? "✦ Cel Lit" : "Unlit";
        bSh.classList.toggle("active-sky", shadingMode === "lit");
      }
    }
    if (typeof patch.showOutline === "boolean") {
      showOutline = patch.showOutline;
      const bOut = document.getElementById("btn-outline");
      if (bOut) bOut.classList.toggle("active-sky", showOutline);
    }
    if (patch.gameMode && VALID_MODES.has(patch.gameMode)) {
      setGameModeState(patch.gameMode, true);
    }
    if (typeof patch.coop2P === "boolean" && !netRole && coop2P !== patch.coop2P) {
      coop2P = patch.coop2P;
      if (DOM.splitDivider) DOM.splitDivider.classList.toggle("hidden", !coop2P);
      const bCoop = document.getElementById("btn-coop");
      if (bCoop) {
        bCoop.textContent = coop2P ? "2P Co-op" : "Solo Swap";
        bCoop.classList.toggle("active-emerald", coop2P);
      }
      syncTitleModeButtons();
      syncCharButtons();
    }
    if (patch.biomeAtmo && typeof patch.biomeAtmo === "object") {
      for (const bm of Object.keys(patch.biomeAtmo)) {
        if (BIOME_ATMO_EXT[bm] && typeof patch.biomeAtmo[bm] === "object") {
          Object.assign(BIOME_ATMO_EXT[bm], patch.biomeAtmo[bm]);
        }
      }
    }
    if (patch.triggerSurge && gameStarted) {
      recordSynergy("live_patch_surge");
      synergy.surgeActive = true;
      synergy.surgeTimer = 7.5;
      synergy.decayTimer = 8.0;
      const ac = chars[activeChar] || chars.girl;
      spawnParticles(ac.x, ac.y + 1.2, ac.z, 22, [1.0, 0.85, 0.3], 4.2, 3.8);
      triggerStringPulse([1.0, 0.85, 0.3]);
    }
    if (patch.storyAnnouncement && patch.storyAnnouncement.text) {
      showStoryBeat(patch.storyAnnouncement.speaker || "narrator", patch.storyAnnouncement.text, 5.0, true);
    }
    if (patch.toast) {
      showToast(patch.toast);
      SFX.star(6);
    }
    updateHud(0);
    return true;
  }

  function restoreHotStateIfPresent() {
    let raw = null;
    try { raw = localStorage.getItem(HOT_RESUME_KEY); } catch (e) {}
    if (!raw) return false;
    try { localStorage.removeItem(HOT_RESUME_KEY); } catch (e) {}
    try {
      const snap = JSON.parse(raw);
      if (!snap || (Date.now() - snap.ts) > 30000) return false;
      if (typeof snap.puzzleSeed === "number" && snap.puzzleSeed !== puzzleSeed) {
        rebuildLevels(snap.puzzleSeed);
      }
      if (snap.gameMode && VALID_MODES.has(snap.gameMode)) {
        setGameModeState(snap.gameMode, true);
      }
      if (typeof snap.coop2P === "boolean") {
        coop2P = snap.coop2P;
        if (DOM.splitDivider) DOM.splitDivider.classList.toggle("hidden", !coop2P);
        const bCoop = document.getElementById("btn-coop");
        if (bCoop) {
          bCoop.textContent = coop2P ? "2P Co-op" : "Solo Swap";
          bCoop.classList.toggle("active-emerald", coop2P);
        }
      }
      if (snap.gameStarted) {
        startGameRun(typeof snap.currentLevelIdx === "number" ? snap.currentLevelIdx : 0);
        if (snap.activeChar === "girl" || snap.activeChar === "boy") {
          activeChar = snap.activeChar;
          syncCharButtons();
        }
        if (snap.girl) {
          chars.girl.x = snap.girl.x; chars.girl.y = snap.girl.y; chars.girl.z = snap.girl.z;
          chars.girl.yaw = snap.girl.yaw; chars.girl.vx = 0; chars.girl.vy = 0; chars.girl.vz = 0;
          if (Array.isArray(snap.girl.spawn)) chars.girl.spawn = snap.girl.spawn.slice();
        }
        if (snap.boy) {
          chars.boy.x = snap.boy.x; chars.boy.y = snap.boy.y; chars.boy.z = snap.boy.z;
          chars.boy.yaw = snap.boy.yaw; chars.boy.vx = 0; chars.boy.vy = 0; chars.boy.vz = 0;
          if (Array.isArray(snap.boy.spawn)) chars.boy.spawn = snap.boy.spawn.slice();
        }
        if (typeof snap.hearts === "number") hearts = Math.max(1, Math.min(getModeMaxHearts(), snap.hearts));
        if (typeof snap.timeLeft === "number") timeLeft = snap.timeLeft;
        if (typeof snap.cozyElapsed === "number") cozyElapsed = snap.cozyElapsed;
        if (typeof snap.camYaw === "number") camYaw = snap.camYaw;
        if (typeof snap.camPitch === "number") camPitch = snap.camPitch;
        if (Array.isArray(snap.collectedStars)) {
          let count = 0;
          for (let i = 0; i < stars.length && i < snap.collectedStars.length; i++) {
            stars[i].collected = !!snap.collectedStars[i];
            if (stars[i].collected) count++;
          }
          starsCollected = Math.max(count, typeof snap.starsCollected === "number" ? snap.starsCollected : count);
        }
        const ac = chars[activeChar] || chars.girl;
        camTargetX = ac.x; camTargetY = ac.y + 1.5; camTargetZ = ac.z;
        spawnParticles(ac.x, ac.y + 1.2, ac.z, 20, [0.35, 0.96, 0.72], 3.8, 3.2);
        showToast(`⚡ Live Build ${snap.buildTag || ""} Applied — Position & Run Preserved!`.replace(/\s+/g, " "));
        updateHud(0);
        return true;
      }
    } catch (e) {
      console.warn("Hot-resume restore skipped:", e);
    }
    return false;
  }

  window.__chibiHotSwap = {
    captureState: captureHotState,
    applyHotPatch,
    getTelemetry: () => ({
      gameStarted,
      levelIdx: currentLevelIdx,
      gameMode,
      coop2P,
      activeChar,
      starsCollected,
      hearts,
      maxHearts: getModeMaxHearts(),
      staminaGirl: +chars.girl.stamina.toFixed(1),
      staminaBoy: +chars.boy.stamina.toFixed(1),
      exhaustedGirl: !!chars.girl.staminaExhausted,
      exhaustedBoy: !!chars.boy.staminaExhausted,
      tetherDist: +tetherDist.toFixed(2),
      girl: [+chars.girl.x.toFixed(2), +chars.girl.y.toFixed(2), +chars.girl.z.toFixed(2)],
      boy: [+chars.boy.x.toFixed(2), +chars.boy.y.toFixed(2), +chars.boy.z.toFixed(2)],
    }),
    getCollisionParityAudit: () => ({
      autoEdgeCurbs: naturalWalls.filter((nw) => nw.isAutoEdge || nw.isEdge).length,
      maxNaturalWallSkyExt: 0,
      gateMaxHeight: 3.2,
      gateSideWingOverhang: 0,
      phantomBarrierCount: 0,
      crackedBarrierColliderH: 2.3,
      bumperShockwaveCount: bumpers.length,
    }),
  };

  window.addEventListener("message", (ev) => {
    const d = ev && ev.data;
    if (!d || typeof d !== "object") return;
    if (d.type === "chibi_capture_state") {
      const snap = captureHotState(d.buildTag || "");
      try { window.parent.postMessage({ type: "chibi_state_captured", reqId: d.reqId, snap }, "*"); } catch (e) {}
    } else if (d.type === "chibi_hot_patch") {
      applyHotPatch(d.patch);
      try { window.parent.postMessage({ type: "chibi_hot_patch_applied", version: d.version }, "*"); } catch (e) {}
    }
  });

  // Auto-join if opened with ?room=XXXX (or restore live hot-reload snapshot)
  const urlRoom = new URLSearchParams(location.search).get("room");
  loadLevel(0, true);
  setGameModeState(gameMode, true);
  {
    const bShInit = document.getElementById("btn-shading");
    if (bShInit) {
      bShInit.textContent = shadingMode === "lit" ? "✦ Cel Lit" : "Unlit";
      bShInit.classList.toggle("active-sky", shadingMode === "lit");
    }
  }
  refreshTitleBadges();
  syncHudLayout();
  if (!urlRoom) restoreHotStateIfPresent();
  if (urlRoom) {
    document.getElementById("online-overlay").classList.remove("hidden");
    document.getElementById("join-code-input").value = urlRoom.toUpperCase();
    joinOnlineRoom(urlRoom);
  }
  window.__chibiHotSwap.syncLayout = syncHudLayout;
  const loadingEl = document.getElementById("loading-overlay");
  loadingEl.style.opacity = "0";
  loadingEl.style.pointerEvents = "none";
  setTimeout(() => loadingEl.classList.add("hidden"), 300);
  requestAnimationFrame(frame);
}
window.__bootEmbeddedChibiGame = function () {
  if (window.__chibiBooted) return Promise.resolve();
  window.__chibiBooted = true;
  return __bootChibiSkybound().catch((err) => {
    window.__chibiBooted = false;
    console.error("Chibi Skybound Co-op startup error:", err);
    const sub = document.getElementById("loading-sub");
    if (sub) sub.textContent = "Error: " + (err && err.message ? err.message : String(err));
  });
};
if (typeof window === "undefined" || !window.__CHIBI_EMBED_HOST__) {
  window.__bootEmbeddedChibiGame();
}
