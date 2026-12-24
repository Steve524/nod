export const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aKind;
layout(location=2) in vec3 aNormal;
layout(location=3) in float aTone;
layout(location=4) in vec2 aUv;
layout(location=5) in vec2 aHang;
layout(location=6) in vec2 aRun;

uniform mat3 uRot, uCam;
uniform vec2 uOffset, uScale, uSway;
uniform vec3 uView, uLamp;
uniform float uGrow, uFloor, uPivot, uNear;
uniform int uPass;

out vec3 vNorm, vShade, vRun;
out vec2 vUv;
out vec4 vLook;
out float vHigh;

vec3 lamp(vec3 p){
  vec3 lx = normalize(cross(vec3(0.0, 1.0, 0.0), uLamp));
  vec3 ly = cross(uLamp, lx);
  return vec3(dot(p, lx) / 0.98, dot(p, ly) / 0.98, -dot(p, uLamp) / 1.6);
}

void main(){
  vec3 p = aPos;
  p.x += uSway.x * aHang.y;
  p.y += uSway.y * aHang.y * 0.6;
  vec3 pivot = vec3(0.0, uPivot, 0.0);
  p = pivot + (p - pivot) * uGrow;
  p.y = uFloor + (p.y - uFloor) * uScale.y;
  p.xz *= uScale.x;
  p = uRot * (p - pivot) + pivot;
  p.xy += uOffset;
  p = uCam * p;
  vec3 n = normalize(uCam * (uRot * aNormal));
  if(uPass == 1){
    gl_Position = vec4(lamp(p), 1.0);
    return;
  }
  vShade = lamp(p + n * 0.014) * 0.5 + 0.5;
  vNorm = n;
  vec3 run = vec3(aRun, 1.0 - abs(aRun.x) - abs(aRun.y));
  if(run.z < 0.0) run.xy = (1.0 - abs(run.yx)) * vec2(run.x < 0.0 ? -1.0 : 1.0, run.y < 0.0 ? -1.0 : 1.0);
  vRun = uCam * (uRot * normalize(run));
  vUv = aUv;
  vHigh = aPos.y;
  vLook = vec4(aKind.x, aKind.y / 255.0, aTone, aHang.x);
  float w = 1.0 - p.z * uNear;
  gl_Position = vec4((p.xy - uView.xy) / uView.z, -p.z * 0.5 * w, w);
}`;

export const FRAG = `#version 300 es
precision highp float;
in vec3 vNorm, vShade, vRun;
in vec2 vUv;
in vec4 vLook;
in float vHigh;

uniform sampler2D uAtlas;
uniform highp sampler2DShadow uShade;
uniform vec3 uLamp;
uniform vec2 uLamp2;
uniform vec3 uTips[2];
uniform vec4 uFace, uFaceAt, uClosedAt, uMoodsAt, uIrisAt, uEyes[2];
uniform vec2 uHalf;
uniform vec4 uEye;
uniform vec2 uMood, uScrunch, uThink;
uniform float uEyeScale, uFlat, uFade, uBrows;
out vec4 outColor;

const vec3 RIM = normalize(vec3(-0.85, 0.35, -0.25));

vec4 region(vec4 at, vec2 p){
  return texture(uAtlas, at.xy + clamp(p, 0.004, 0.996) * at.zw);
}

vec4 brows(){
  vec2 f = (vUv - uFaceAt.xy) / uFaceAt.zw * uFace.z;
  f = vec2(uFace.x + f.x, uFace.y - f.y);
  vec4 e = uEyes[f.x < 0.0 ? 0 : 1];
  float think = abs(uScrunch.x - uScrunch.y);
  float raised = uScrunch.x > uScrunch.y ? -1.0 : 1.0;
  bool arched = f.x * raised > 0.0;
  vec2 c = vec2(-raised * f.x - uFace.x, uFace.y - f.y) / uFace.z;
  c.y = (c.y - uThink.x) / (uThink.y / uFaceAt.w);
  vec3 col = region(vec4(uMoodsAt.xy, uFaceAt.z, uThink.y), c).rgb;
  float middle = arched ? 44.0 : 6.0;
  float area = 1.0 - smoothstep(0.80, 1.0, abs(abs(f.x) - 148.0) / 118.0);
  area *= 1.0 - smoothstep(26.0, 34.0, abs(f.y - middle));
  float hair = smoothstep(0.60, 0.44, dot(col, vec3(0.3, 0.5, 0.2)));
  return vec4(col * 0.42, think * area * hair * 0.88);
}

vec3 face(){
  vec2 f = (vUv - uFaceAt.xy) / uFaceAt.zw * uFace.z;
  f = vec2(uFace.x + f.x, uFace.y - f.y);
  int side = f.x < 0.0 ? 0 : 1;
  vec4 e = uEyes[side];
  float mood = side == 0 ? uMood.x : uMood.y;
  float both = min(uScrunch.x, uScrunch.y);
  float think = abs(uScrunch.x - uScrunch.y);
  float raised = uScrunch.x > uScrunch.y ? -1.0 : 1.0;
  float arched = step(0.0, f.x * raised);
  float open = (side == 0 ? uEye.z : uEye.w) * (1.0 - 0.5 * both) * (1.0 + think * mix(-0.12, 0.10, arched)) * (1.0 - abs(mood));
  open *= 1.0 + (uEyeScale - 1.0) * 0.7;
  float across = (f.x - e.x) / uHalf.x;
  float bow = max(0.0, 1.0 - across * across);
  float tall = e.z - e.w;
  float drop = (1.0 - max(open, 0.12)) * tall * bow;
  float lid = e.z - drop;
  float pull = f.y < lid ? clamp((f.y - e.w) / max(lid - e.w, 0.5), 0.0, 1.0) : 1.0 - smoothstep(lid, e.z + 46.0, f.y);
  vec2 from = vec2(f.x, f.y + drop * pull);
  vec4 skin = region(uFaceAt, vec2(from.x - uFace.x, uFace.y - from.y) / uFace.z);
  vec3 col = skin.rgb;

  vec2 iris = (f - vec2(e.x, e.y) - uEye.xy * vec2(15.0, 8.0)) / uHalf.y;
  vec4 ring = region(uIrisAt, vec2(iris.x, -iris.y) * 0.5 + 0.5);
  float inside = 1.0 - smoothstep(0.93, 1.03, length(iris));
  float under = mix(0.5, 1.0, smoothstep(0.0, tall * 0.55, lid - f.y));
  vec3 gem = ring.rgb * vec3(1.08, 1.06, 1.14) * mix(1.0, 0.42, smoothstep(0.66, 0.98, length(iris)));
  vec3 ball = mix(col, gem * under, inside * ring.a);
  float spark = 1.0 - smoothstep(0.12, 0.22, length(iris - vec2(-0.16, 0.30)));
  spark += 0.25 * (1.0 - smoothstep(0.06, 0.20, length(iris - vec2(0.30, -0.42))));
  ball += spark * 0.9 * inside;
  col = mix(col, ball, 1.0 - skin.a);

  if(think > 0.0){
    vec2 c = vec2(-raised * f.x - uFace.x, uFace.y - f.y) / uFace.z;
    c.y = (c.y - uThink.x) / (uThink.y / uFaceAt.w);
    float eyes = smoothstep(e.w - 36.0, e.w - 20.0, f.y) * (1.0 - smoothstep(e.z + 9.0, e.z + 21.0, f.y));
    float edge = smoothstep(0.0, 0.04, c.y) * (1.0 - smoothstep(0.97, 1.0, c.y));
    col = mix(col, region(vec4(uMoodsAt.xy, uFaceAt.z, uThink.y), c).rgb, think * (1.0 - eyes) * edge);
  }

  float shut = smoothstep(0.36, 0.26, open);
  if(shut > 0.0){
    vec2 c = vec2(f.x - uFace.x, uFace.y - f.y) / uFace.z;
    c.y = (c.y - uFace.w) / (uClosedAt.w / uFaceAt.w);
    float edge = smoothstep(0.0, 0.08, c.y) * (1.0 - smoothstep(0.92, 1.0, c.y));
    vec3 lids = region(uClosedAt, c).rgb;
    c.x = (-abs(f.x) - uFace.x) / uFace.z;
    vec3 smile = region(vec4(uMoodsAt.zw, uClosedAt.zw), c).rgb;
    float around = 1.0 - smoothstep(0.82, 1.0, length((f - vec2(e.x, e.y + 4.0)) / vec2(112.0, 62.0)));
    around *= 1.0 - smoothstep(e.z + 14.0, e.z + 28.0, f.y);
    col = mix(col, mix(lids, smile, smoothstep(0.35, 0.65, mood) * around), shut * edge);
  }
  return col;
}

void main(){
  vec3 n = normalize(vNorm);
  if(uBrows > 0.5){
    vec4 brow = brows();
    if(brow.a < 0.01 || n.z < 0.1) discard;
    outColor = vec4(brow.rgb, 1.0) * brow.a * uFade;
    return;
  }
  bool hair = vLook.x > 0.5 && vLook.x < 1.5;
  bool inside = hair && n.z < -0.05;
  if(!hair && n.z < 0.0) n = -n;
  float lit = 1.0;
  if(uFlat < 0.5){
    lit = 0.0;
    int taps = vLook.x < 0.5 ? 4 : 2;
    float step_ = uLamp2.x * 4.0 / float(taps);
    for(int i = 0; i < taps; i++) for(int j = 0; j < taps; j++)
      lit += texture(uShade, vec3(vShade.xy + (vec2(float(i), float(j)) - float(taps - 1) * 0.5) * step_, vShade.z - uLamp2.y));
    lit /= float(taps * taps);
  }
  float ao = vLook.y;
  float key = max(dot(n, uLamp), 0.0) * lit;
  float sky = 0.5 + 0.5 * n.y;
  float rim = pow(clamp(1.0 - n.z, 0.0, 1.0), 2.0) * max(dot(n, RIM) + 0.25, 0.0) * smoothstep(0.0, 0.3, n.z);
  vec3 h = normalize(uLamp + vec3(0.0, 0.0, 1.0));
  float alpha = 1.0;
  vec3 col;

  if(vLook.x < 0.5){
    float soft = 0.70 + 0.30 * mix(0.35, 1.0, lit) * smoothstep(-0.3, 0.6, dot(n, uLamp));
    col = face() * mix(vec3(0.80, 0.62, 0.62), vec3(1.06, 1.05, 1.04), soft * mix(0.72, 1.0, ao));
    col += vec3(0.30, 0.16, 0.10) * rim * 0.5;
  } else if(vLook.x < 1.5){
    vec3 strand = texture(uAtlas, vUv).rgb;
    float grain = clamp((dot(strand, vec3(0.3, 0.5, 0.2)) - 0.17) * 6.0 + 0.5, 0.0, 1.0);
    vec3 tip = mix(uTips[1] * uTips[1], uTips[1], 0.18) * mix(0.80, 1.30, grain);
    vec3 brown = mix(vec3(0.090, 0.062, 0.058), vec3(0.315, 0.218, 0.186), grain) * (0.66 + 0.68 * vLook.z);
    vec3 base = mix(brown, tip, vLook.w);
    float light = 0.42 + 0.70 * key + 0.30 * sky + 0.30 * vLook.w * (1.0 - lit * 0.7);
    float deep = smoothstep(0.1, 0.8, ao);
    col = base * light * mix(0.26, 1.0, deep);
    vec3 run = normalize(vRun);
    float near = dot(normalize(run + n * (0.10 + (grain - 0.5) * 0.30)), h);
    float far = dot(normalize(run + n * (-0.16 + (grain - 0.5) * 0.45)), h);
    float faces = smoothstep(0.0, 0.7, dot(n, h)) * (0.30 + 0.70 * lit) * deep * mix(0.28, 1.0, smoothstep(-0.02, 0.16, vHigh));
    float gloss = pow(max(1.0 - near * near, 0.0), 90.0) * 0.42;
    float glow = pow(max(1.0 - far * far, 0.0), 16.0) * 0.38 * mix(0.35, 1.0, grain);
    col += (mix(vec3(0.62, 0.50, 0.44), uTips[1] * 0.55, vLook.w) * gloss + mix(vec3(0.40, 0.235, 0.165), uTips[1] * 0.7, vLook.w) * glow) * faces;
    col += vec3(0.70, 0.36, 0.21) * rim * ao * mix(0.4, 0.9, grain);
    if(inside) col = base * 0.42;
  } else if(vLook.x < 2.5){
    float sheen = pow(max(dot(n, h), 0.0), 7.0);
    col = vec3(0.112, 0.102, 0.108) * (0.45 + 0.75 * key + 0.5 * sky) * (0.6 + 0.8 * vLook.z);
    col += vec3(0.30, 0.27, 0.30) * sheen * (0.35 + 0.65 * lit) * 0.42;
    col += vec3(0.36, 0.30, 0.33) * pow(clamp(1.0 - n.z, 0.0, 1.0), 2.5) * 0.6;
    col *= mix(0.45, 1.0, ao);
  } else {
    vec4 lace = texture(uAtlas, vUv);
    alpha = lace.a;
    if(alpha < 0.03) discard;
    col = lace.rgb * vec3(1.03, 0.97, 0.985) * (0.66 + 0.38 * key + 0.16 * sky) * mix(0.62, 1.0, ao);
    col += vec3(0.32, 0.18, 0.11) * rim * 0.5;
  }
  outColor = vec4(col, 1.0) * alpha * uFade;
}`;

const HEAD = 16;
const NUMBERS = 36;

export function upload(gl, data, picture) {
  const [vertices, indices, solid, stride] = new Uint32Array(data, 0, 4);
  const start = HEAD + NUMBERS * 4;
  const n = new Float32Array(data, HEAD, NUMBERS);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, start, vertices * stride), gl.STATIC_DRAW);
  [
    [3, gl.SHORT, true, 0],
    [2, gl.UNSIGNED_BYTE, false, 6],
    [3, gl.BYTE, true, 8],
    [1, gl.UNSIGNED_BYTE, true, 11],
    [2, gl.UNSIGNED_SHORT, true, 12],
    [2, gl.UNSIGNED_BYTE, true, 16],
    [2, gl.BYTE, true, 18],
  ].forEach(([size, type, normalized, offset], at) => {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, type, normalized, stride, offset);
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data, start + vertices * stride, indices), gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  return {
    vao,
    solid,
    indices,
    face: n.slice(0, 4),
    faceAt: n.slice(4, 8),
    closedAt: n.slice(8, 12),
    irisAt: n.slice(12, 16),
    eyes: n.slice(16, 24),
    half: n.slice(24, 26),
    moodsAt: n.slice(26, 30),
    think: [n[32], n[30]],
    front: n[31],
  };
}
