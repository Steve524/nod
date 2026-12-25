export const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aKind;
layout(location=2) in vec3 aNormal;
layout(location=3) in vec2 aUv;
layout(location=4) in float aOpen;

uniform mat3 uRot, uCam;
uniform vec2 uOffset, uScale, uSway;
uniform vec3 uView, uLamp;
uniform float uGrow, uFloor, uPivot, uNear;
uniform vec2 uMood, uScrunch;
uniform vec4 uEye;
uniform float uFlow, uWide;
uniform int uPass;

out vec3 vNorm, vShade;
out vec2 vUv;
out vec3 vCast;
flat out float vKind;

vec3 lamp(vec3 p){
  vec3 lx = normalize(cross(vec3(0.0, 1.0, 0.0), uLamp));
  vec3 ly = cross(uLamp, lx);
  return vec3(dot(p, lx) / 0.98, dot(p, ly) / 0.98, -dot(p, uLamp) / 1.6);
}

void main(){
  vec3 p = aPos;
  float part = floor(aKind.x / 8.0);
  float kind = aKind.x - part * 8.0;
  float asleep = smoothstep(0.25, 0.85, -0.5 * (uMood.x + uMood.y));
  float happy = smoothstep(0.25, 0.85, 0.5 * (uMood.x + uMood.y));
  float stuck = min(uScrunch.x, uScrunch.y);
  float ponder = abs(uScrunch.x - uScrunch.y);
  float think = ponder * smoothstep(0.05, 0.4, abs(uEye.x));
  float asking = smoothstep(1.07, 1.18, uWide);
  float focus = smoothstep(0.45, 0.75, -uEye.y) * (1.0 - happy) * (1.0 - stuck);
  float toward = uEye.x < 0.0 ? -1.0 : 1.0;
  if(kind > 3.5 && kind < 4.5){
    float line = -0.325 + 0.62 * p.x * p.x;
    float tall = 1.0 + 0.24 * happy - 0.72 * asleep - 0.36 * stuck + 0.16 * asking - 0.52 * focus - 0.22 * ponder;
    float wide = 1.0 + 0.03 * happy - 0.42 * asleep - 0.20 * stuck - 0.36 * asking - 0.16 * focus - 0.26 * ponder;
    float curve = 0.62 + 0.30 * happy - 0.50 * asleep - 3.80 * stuck - 0.60 * asking - 0.55 * focus - 0.30 * ponder;
    float rise = 0.075 * stuck + 0.020 * asking + 0.020 * focus + 0.012 * ponder;
    float off = p.y - line;
    p.x = p.x * wide + 0.022 * think * toward;
    p.y = -0.325 + rise + curve * p.x * p.x + 0.30 * think * toward * p.x + off * tall + 0.010 * stuck * sin(p.x * 70.0);
    p.z -= 0.012 * asleep;
  }
  float jaw = 0.007 + 0.007 * sin(uFlow * 1.7) + 0.050 * happy + 0.040 * asking + 0.12 * abs(uSway.y);
  p.y -= jaw * (1.0 - asleep) * smoothstep(-0.27, -0.42, aPos.y);
  if(kind > 2.5 && kind < 3.5){
    float hang = aKind.y / 140.0;
    p.x += (uSway.x * 0.75 + 0.026 * sin(uFlow * 1.9 - aPos.y * 8.0 + aPos.z * 5.0)) * hang;
    p.y += (uSway.y * 0.5 + 0.018 * sin(uFlow * 1.5 + aPos.x * 9.0)) * hang;
  } else if(part > 2.5){
    p.x += uSway.x * 0.14 * max(aPos.y + 0.03, 0.0);
  } else {
    float side = aPos.x < 0.0 ? -1.0 : 1.0;
    float wing = smoothstep(0.20, 0.46, abs(aPos.x));
    float open = side < 0.0 ? uEye.z : uEye.w;
    float inner = 1.0 - smoothstep(0.02, 0.26, abs(aPos.x));
    float lift = 0.040 * happy - 0.012 * asleep + 0.052 * asking - 0.018 * (1.0 - open) * (1.0 - focus);
    lift += think * mix(0.052, 0.0, step(0.0, side * uEye.x)) + stuck * mix(-0.004, 0.050, inner) + focus * mix(0.022, -0.016, inner);
    if(part > 0.5) p.y += lift * (1.0 - 0.6 * wing);
    p.y += (0.5 * lift + uSway.y * 0.45 + side * uSway.x * 0.25 + 0.007 * sin(uFlow * 1.7 - 0.6)) * wing;
  }
  float turn = mix(0.227 + 0.2 * min(uEye.x, 0.0), 0.16 * uEye.x + 0.06, ponder);
  mat2 rest = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  p.xz = rest * p.xz;
  vec3 facing = aNormal;
  facing.xz = rest * facing.xz;
  vec3 pivot = vec3(0.0, uPivot, 0.0);
  p = pivot + (p - pivot) * uGrow;
  p.y = uFloor + (p.y - uFloor) * uScale.y;
  p.xz *= uScale.x;
  p = uRot * (p - pivot) + pivot;
  p.xy += uOffset;
  p = uCam * p;
  vec3 n = normalize(uCam * (uRot * facing));
  if(uPass == 1){
    gl_Position = vec4(lamp(p), 1.0);
    return;
  }
  vShade = lamp(p + n * 0.02) * 0.5 + 0.5;
  vNorm = n;
  vUv = aUv;
  vec3 mouth = vec3(0.0, -0.33, 0.36) - aPos;
  vec3 eye = vec3(aPos.x < 0.0 ? -0.135 : 0.112, -0.135, 0.31) - aPos;
  vCast.x = max(dot(aNormal, normalize(mouth)) + 0.15, 0.0) / (1.0 + 42.0 * dot(mouth, mouth))
    + 0.45 * max(dot(aNormal, normalize(eye)) + 0.1, 0.0) / (1.0 + 90.0 * dot(eye, eye));
  vCast.y = aOpen;
  vCast.z = part > 2.5 ? 1.0 : abs(aNormal.z);
  vKind = kind;
  float w = 1.0 - p.z * uNear;
  gl_Position = vec4((p.xy - uView.xy) / uView.z, -p.z * 0.5 * w, w);
}`;

export const FRAG = `#version 300 es
precision highp float;
in vec3 vNorm, vShade;
in vec2 vUv;
in vec3 vCast;
flat in float vKind;

uniform sampler2D uAtlas;
uniform highp sampler2DShadow uShade;
uniform vec3 uLamp;
uniform vec2 uLamp2;
uniform vec3 uRamp[4];
uniform vec4 uHeadAt, uHeadBox, uGlowAt, uGlowBox, uEyeL, uEyeR;
uniform vec2 uHalf;
uniform vec4 uEye;
uniform vec2 uMood, uScrunch;
uniform float uEyeScale, uFlat, uFade, uFlow, uWide;
out vec4 outColor;

vec3 energy(){
  vec3 c = uRamp[2];
  c = max(mix(vec3(dot(c, vec3(0.33))), c, 1.75), 0.0);
  return c / max(max(c.r, c.g), max(c.b, 0.01));
}

vec3 tint(vec3 c, vec3 hue){
  float top = max(c.r, max(c.g, c.b));
  vec3 lit = top * mix(hue, vec3(1.0), smoothstep(0.12, 1.0, c.r / max(top, 0.01)));
  return mix(c, lit, smoothstep(0.025, 0.1, c.g - c.r));
}

vec4 glowAt(vec2 at, float blur){
  vec2 k = (at - uGlowBox.xy) / uGlowBox.zw;
  vec2 inside = step(vec2(0.01), k) * step(k, vec2(0.99));
  return textureLod(uAtlas, uGlowAt.xy + clamp(k, 0.01, 0.99) * uGlowAt.zw, blur) * inside.x * inside.y;
}

float stroke(vec2 p, vec2 a, vec2 b, float wide){
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - wide;
}

vec3 face(vec2 at, vec3 hue){
  bool left = at.x < uHeadBox.x + uHeadBox.z * 0.5;
  vec4 eye = left ? uEyeL : uEyeR;
  float side = left ? -1.0 : 1.0;
  float mood = left ? uMood.x : uMood.y;
  float open = left ? uEye.z : uEye.w;
  float both = min(uScrunch.x, uScrunch.y);
  float think = abs(uScrunch.x - uScrunch.y) * smoothstep(0.05, 0.4, abs(uEye.x));
  float asking = smoothstep(1.07, 1.18, uWide);
  open *= (1.0 + think * mix(0.45, -0.38, step(0.0, side * uEye.x))) * (1.0 + 0.75 * asking);
  float asleep = smoothstep(0.25, 0.85, -0.5 * (uMood.x + uMood.y));
  float happy = smoothstep(0.25, 0.85, 0.5 * (uMood.x + uMood.y));

  vec2 rel = at - eye.xy - vec2(uEye.x * 5.0, -uEye.y * 4.0) - think * vec2(uEye.x * 5.0, -3.0);
  float grow = 1.0 + 0.35 * clamp(uEyeScale - 1.0, 0.0, 0.5) + 0.10 * asking;
  float value = 0.0, halo = 0.0;
  if(both > 0.45 || abs(mood) > 0.45){
    float d;
    if(both > 0.45){
      vec2 q = vec2(rel.x * side, abs(rel.y));
      d = stroke(q, vec2(-28.0, 0.0), vec2(26.0, 22.0), 6.5);
    } else {
      float k = rel.x / 46.0;
      float bow = (1.0 - k * k) * (mood > 0.0 ? -28.0 : 13.0) + (mood > 0.0 ? 13.0 : 0.0);
      d = max(abs(rel.y - bow) * 0.82 - 7.5 * sqrt(max(1.0 - k * k, 0.0)), (abs(k) - 1.0) * 46.0);
    }
    float dim = mood < -0.45 ? 0.55 : 1.0;
    value = (1.0 - smoothstep(-1.5, 1.5, d)) * dim;
    halo = exp(-max(d, 0.0) * 0.11) * 0.4 * dim;
  } else {
    vec2 e = vec2(dot(rel, eye.zw), dot(rel, vec2(-eye.w, eye.z))) / grow;
    e.y /= max(open, 0.13);
    vec2 from = eye.xy + eye.zw * e.x + vec2(-eye.w, eye.z) * e.y;
    vec4 g = glowAt(from, 0.0);
    vec2 core = (e - vec2(uEye.x * 14.0, 0.0)) / uHalf;
    value = g.r * mix(g.b, 1.0, 0.75 * exp(-dot(core, core) * 2.2));
    halo = exp(-max(length(e / uHalf) - 0.8, 0.0) * 2.6) * 0.32 * (0.35 + 0.65 * open);
  }

  float across = (at.x - uGlowBox.x) / uGlowBox.z * 2.0 - 1.0;
  float line = uGlowBox.y + uGlowBox.w * (0.66 - 0.40 * across * across);
  vec2 bite = vec2(at.x, line + (at.y - line) / (1.0 - 0.6 * asleep + 0.07 * happy));
  float spill = glowAt(bite, 4.0).g * 0.12 * mix(1.0, 0.45, asleep);

  float hot = value;
  vec3 core = hot * mix(hue, vec3(1.0), smoothstep(0.55, 1.0, hot) * 0.7);
  return core * 1.08 + hue * max(halo * (1.0 - value), spill);
}

void main(){
  vec3 hue = energy();
  bool smoke = vKind > 2.5 && vKind < 3.5;
  vec2 drift = smoke ? 0.0035 * vec2(sin(vUv.y * 62.0 + uFlow * 2.1), cos(vUv.x * 54.0 - uFlow * 1.6)) : vec2(0.0);
  vec4 tex = texture(uAtlas, vUv + drift);
  if(smoke){
    if(tex.a < 0.02) discard;
    float a = tex.a * uFade * (0.96 + 0.08 * sin(uFlow * 2.3 + vUv.y * 44.0)) * smoothstep(0.3, 0.75, abs(normalize(vNorm).z));
    outColor = vec4(tint(tex.rgb, hue), 1.0) * a;
    return;
  }
  vec3 n = normalize(vNorm);
  float lit = 1.0;
  if(uFlat < 0.5){
    lit = 0.0;
    for(int i = 0; i < 2; i++) for(int j = 0; j < 2; j++)
      lit += texture(uShade, vec3(vShade.xy + (vec2(float(i), float(j)) - 0.5) * uLamp2.x * 2.0, vShade.z - uLamp2.y));
    lit *= 0.25;
  }
  float asleep = smoothstep(0.25, 0.85, -0.5 * (uMood.x + uMood.y));
  float power = mix(1.0, 0.35, asleep) * (0.92 + 0.10 * sin(uFlow * 1.7));
  vec3 col;
  if(vKind > 3.5 && vKind < 4.5){
    float heat = mix(0.35, 1.12, smoothstep(0.35, 0.85, tex.b)) * (0.5 + 0.5 * smoothstep(0.35, 1.0, n.z)) + 0.16 * pow(max(dot(n, uLamp), 0.0), 3.0);
    col = mix(hue * mix(0.55, 0.95, smoothstep(0.15, 0.6, heat)), mix(hue, vec3(1.0), 0.72), smoothstep(0.58, 1.15, heat) * (1.0 - 0.8 * asleep)) * mix(1.0, 0.55, asleep);
    outColor = vec4(min(col, 1.0), 1.0) * uFade;
    return;
  }
  if(n.z < 0.0) n.z = -n.z;
  float open = vCast.y;
  float key = max(dot(n, uLamp), 0.0) * lit;
  bool worn = vKind > 4.5;
  vec3 base = mix(vec3(0.17, 0.18, 0.205), tint(tex.rgb, hue), smoothstep(0.12, 0.5, vCast.z));
  if(vKind > 1.5 && vKind < 2.5) base *= 1.5;
  if(worn) base = base * 1.45 + 0.03;
  float sky = 0.5 + 0.5 * n.y;
  col = base * (0.15 + 1.02 * key + 0.38 * sky * open);
  vec3 r = vec3(2.0 * n.z * n.xy, 2.0 * n.z * n.z - 1.0);
  float gloss = pow(max(dot(r, uLamp), 0.0), 9.0) + 0.45 * smoothstep(0.45, 1.0, dot(r, normalize(vec3(-0.35, 0.75, 0.55))));
  col += vec3(0.62, 0.68, 0.80) * gloss * mix(0.3, 1.0, lit) * open * (0.10 + 0.78 * base) * (worn ? 0.9 : vKind > 1.5 && vKind < 2.5 ? 0.3 : 1.0);
  float edge = pow(clamp(1.0 - n.z, 0.0, 1.0), 2.8);
  col += hue * 0.07 * max(-n.y, 0.0) * open;
  float left = smoothstep(0.05, -0.9, n.x) * (vKind > 1.5 && vKind < 2.5 ? 0.7 : 1.0);
  col += base * open * (vec3(0.42, 0.50, 0.72) * smoothstep(0.0, 0.8, n.x) + vec3(0.20) * smoothstep(0.0, -0.9, n.x));
  col += hue * open * (0.16 * left * left + edge * (0.42 * left + 0.34 * max(n.x, 0.0) + 0.12 * max(-n.y, 0.0)) * (worn ? 0.5 : 1.0));
  col *= mix(0.16, 1.0, open);
  col = mix(col, col * col * (3.0 - 2.0 * min(col, 1.0)), 0.30) * 1.08;
  col += hue * vCast.x * power * (0.18 + 1.1 * base) * 1.15;
  if(vKind < 0.5) col = col * 0.62 + face(uHeadBox.xy + (vUv - uHeadAt.xy) / uHeadAt.zw * uHeadBox.zw, hue);
  outColor = vec4(min(col, 1.0), 1.0) * uFade;
}`;

const HEAD = 16;
const NUMBERS = 26;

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
    [2, gl.UNSIGNED_SHORT, true, 12],
    [1, gl.UNSIGNED_BYTE, true, 11],
  ].forEach(([size, type, normalized, offset], at) => {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, type, normalized, stride, offset);
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data, start + vertices * stride, indices), gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  return {
    vao,
    tex,
    solid,
    indices,
    headAt: n.slice(0, 4),
    headBox: n.slice(4, 8),
    glowAt: n.slice(8, 12),
    glowBox: n.slice(12, 16),
    eyeL: n.slice(16, 20),
    eyeR: n.slice(20, 24),
    half: n.slice(24, 26),
  };
}
