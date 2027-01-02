/**
 * Draws the loader's logo while the camera flies through its plus. The slices are worked out for each pixel
 * from the front, and most pixels stop at the first one, so it costs little next to the 3D scene behind it.
 */

/** Same shape as LOGO_PATH in brand.tsx, given as distances so its edges are sharp at every size. */
const SHAPE = `
float box(vec2 p, vec2 half_) {
  vec2 d = abs(p) - half_;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
float holes(vec2 p) {
  float plus = min(box(p - vec2(14.0, 12.0), vec2(6.0, 2.0)), box(p - vec2(14.0, 12.0), vec2(2.0, 6.0)));
  return min(plus, box(p - vec2(14.0, 24.0), vec2(6.0, 2.0)));
}
float letter(vec2 p) {
  if (p.x > 15.0) return length(p - vec2(15.0, 16.0)) - 14.0;
  vec2 d = vec2(7.0 - p.x, abs(p.y - 16.0) - 11.0);
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 3.0;
}`;

const VERTEX = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

const fragment = (slices: number) => `
precision highp float;
uniform vec2 window_; uniform vec2 camera; uniform float eye; uniform float scale; uniform float gap;
uniform float near; uniform float closest; uniform vec3 accent; uniform vec3 paper;
${SHAPE}
void main() {
  vec2 at = vec2(gl_FragCoord.x, window_.y - gl_FragCoord.y) - window_ * 0.5;
  float back = -gap * ${((slices - 1) / 2).toFixed(1)};
  vec3 color = vec3(0.0);
  float cover = 0.0;
  for (int n = ${slices - 1}; n >= 0; n--) {
    float i = float(n);
    float away = eye - back - i * gap;
    // Behind the camera.
    if (away < closest) continue;
    // The plus looks the same after a quarter turn. Nearer slices are ahead in it.
    float roll = (1.5707963 + i * gap * 0.008) * near;
    float c = cos(roll);
    float s = sin(roll);
    float size = scale / away;
    vec2 p = vec2(c * at.x + s * at.y, c * at.y - s * at.x) / size + camera;
    float open = clamp(0.5 + holes(p) * size, 0.0, 1.0);
    float ink = min(clamp(0.5 - letter(p) * size, 0.0, 1.0), open);
    color += (1.0 - cover) * ink * accent * (0.45 + 0.55 * i / ${(slices - 1).toFixed(1)});
    cover += (1.0 - cover) * ink;
    // The page's own colour surrounds the last slice.
    if (n == 0) {
      color += (1.0 - cover) * open * paper;
      cover += (1.0 - cover) * open;
    }
    if (cover > 0.995) break;
  }
  gl_FragColor = vec4(color, cover);
}`;

export interface FlightFrame {
  /** Point of the logo in the middle of the window, in the logo's own units. */
  camera: [x: number, y: number];
  /** Distance from the camera to the middle of the logo. */
  eye: number;
  /** How far the flight has come, from 0 to 1. */
  near: number;
}

interface FlightOptions {
  gap: number;
  /** Pixels per logo unit at a distance of 1. */
  scale: number;
  closest: number;
  accent: string;
  paper: string;
}

/** Reads any CSS colour. */
function channels(color: string) {
  const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d")!;
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((c) => c / 255) as [number, number, number];
}

/** Null if the browser has no WebGL. Made early, so the shader is ready when the flight starts. */
export function createFlight(canvas: HTMLCanvasElement, slices: number) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, depth: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment(slices)],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  // One triangle that covers the window.
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  let draw: (frame: FlightFrame) => void = () => {};
  return {
    /** Takes the window's size and colours as they are now. */
    start({ gap, scale, closest, accent, paper }: FlightOptions) {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
      const ratio = Math.min(window.devicePixelRatio, 1.5);
      canvas.width = canvas.parentElement!.clientWidth * ratio;
      canvas.height = canvas.parentElement!.clientHeight * ratio;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      const corner = gl.getAttribLocation(program, "corner");
      gl.enableVertexAttribArray(corner);
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(uniform("window_"), canvas.width, canvas.height);
      gl.uniform1f(uniform("gap"), gap);
      gl.uniform1f(uniform("scale"), scale * ratio);
      gl.uniform1f(uniform("closest"), closest);
      gl.uniform3f(uniform("accent"), ...channels(accent));
      gl.uniform3f(uniform("paper"), ...channels(paper));
      const [camera, eye, near] = [uniform("camera"), uniform("eye"), uniform("near")];
      draw = (frame) => {
        gl.uniform2f(camera, ...frame.camera);
        gl.uniform1f(eye, frame.eye);
        gl.uniform1f(near, frame.near);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      return true;
    },
    draw: (frame: FlightFrame) => draw(frame),
    /** Gives the graphics memory back now instead of whenever the canvas is collected. */
    dispose: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}
