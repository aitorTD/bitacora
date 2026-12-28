/*
 * The hero fish: one mesh from the album (pez.bin, written by scripts/assets.mjs) drawn with plain
 * WebGL 2, no library. The bend of the body, the light and the turn towards the pointer all happen in
 * the shaders, so a frame costs a handful of uniforms.
 */
const VERT = `#version 300 es
in vec3 p; in vec3 c; uniform float t, size, bend, half_; uniform vec2 turn, box; out vec3 vp, vc;
void main(){
  vec3 q = p * size;
  // the wave starts behind the gills and grows towards the tail; the head answers it a little
  float k = smoothstep(.45, -1.15, q.x);
  float w = sin(t * 3.1 + q.x * 2.4);
  q.z += bend * (k * k * .34 * w - (1. - k) * .03 * w);
  q.x += bend * k * k * .03 * abs(w);
  float a = turn.x + bend * .035 * sin(t * 3.1 + 1.2), b = turn.y;
  q = vec3(q.x * cos(a) - q.z * sin(a), q.y, q.x * sin(a) + q.z * cos(a));
  q = vec3(q.x, q.y * cos(b) - q.z * sin(b), q.y * sin(b) + q.z * cos(b));
  q.y += bend * .025 * sin(t * .9);
  vp = q; vc = c;
  float d = 5. - q.z;                       // the eye, five units away
  gl_Position = vec4(q.x * 5. / half_, q.y * 5. / half_ * box.x / box.y, -q.z * .2 * d, d);
}`;
const FRAG = `#version 300 es
precision highp float; in vec3 vp, vc; out vec4 o;
void main(){
  vec3 n = normalize(cross(dFdx(vp), dFdy(vp))); if (n.z < 0.) n = -n;
  vec3 base = pow(vc, vec3(2.2));
  vec3 l = mix(vec3(.10, .15, .19), vec3(.52, .56, .58), n.y * .5 + .5);
  l += vec3(.82, .80, .76) * max(dot(n, normalize(vec3(.45, .8, .6))), 0.);
  l += vec3(.10, .14, .17) * max(dot(n, normalize(vec3(-.8, .1, .3))), 0.);
  float s = pow(max(dot(n, normalize(vec3(.3, .55, 1.))), 0.), 26.) * .10;
  o = vec4(pow(base * l + s, vec3(1. / 2.2)), 1.);
}`;
export const HALF = 1.3;                   // half the width of the picture, in the fish's own units

export async function swim(canvas, data, { still = false } = {}){
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: still });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]){ const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 'c'); gl.linkProgram(prog);
  // let the browser finish the shader on its own time where it can
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  if (ext) while (!gl.getProgramParameter(prog, ext.COMPLETION_STATUS_KHR)) await new Promise(d => setTimeout(d, 20));
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, 4), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.UNSIGNED_BYTE, true, 12, 8);
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);
  const u = name => gl.getUniformLocation(prog, name), U = { t: u('t'), bend: u('bend'), turn: u('turn'), box: u('box') };
  gl.uniform1f(u('size'), new DataView(data).getFloat32(0, true)); gl.uniform1f(u('half_'), HALF);
  const count = (data.byteLength - 4) / 12;

  const look = { x: 0, y: 0 }, now = { x: 0, y: 0 };
  let raf = 0, last = 0, t = 0, bend = 0, on = false;
  function size(){
    const k = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k);
    if (w && (canvas.width !== w || canvas.height !== h)){ canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  }
  function draw(){
    gl.uniform1f(U.t, t); gl.uniform1f(U.bend, bend); gl.uniform2f(U.turn, .3 + now.x * .45, .1 + now.y * .22); gl.uniform2f(U.box, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, count);
  }
  function loop(ms){
    raf = requestAnimationFrame(loop);
    if (ms - last < 1000 / 62) return;
    const dt = last ? Math.min(.05, (ms - last) / 1000) : 0; last = ms; t += dt;
    bend += (1 - bend) * (1 - Math.exp(-dt * 1.2));        // it starts from the still picture and sets off
    const k = 1 - Math.exp(-dt * 3.2); now.x += (look.x - now.x) * k; now.y += (look.y - now.y) * k;
    draw();
  }
  size(); draw();
  new ResizeObserver(() => { size(); if (!on) draw(); }).observe(canvas);
  return {
    look(x, y){ look.x = x; look.y = y; },
    play(yes){ if (yes === on) return; on = yes; if (on){ last = 0; raf = requestAnimationFrame(loop); } else cancelAnimationFrame(raf); },
  };
}
