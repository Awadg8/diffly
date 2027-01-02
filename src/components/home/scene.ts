import {
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshDepthMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  RGBADepthPacking,
  Scene,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { createFaces } from "./faces";
import { BOARD, boardColumn, COUNT, KEYFRAMES, LEAD, LOOSE, STILLS } from "./formations";
import { createTurntable } from "./turntable";

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  /**
   * Where the reader is, read on every frame. Section n runs from 2n to 2n + 1 while it is
   * held on screen, and the next unit is the move to section n + 1.
   */
  progress: () => number;
  still: boolean;
  /** Called when the lead card enters another board column. */
  onColumn: (column: number) => void;
  /** Called whenever the reader turns the scene by dragging it. */
  onTurn: () => void;
}

export interface SceneHandle {
  /** Settles once the scene can be drawn without holding up the page. */
  ready: Promise<void>;
  setDark: (dark: boolean) => void;
  dispose: () => void;
}

const RADIUS = 0.07;
const MAX_STAGGER = 0.45;
/** Seconds without input after which it only sways, and half the frames are enough. */
const CALM = 0.6;

/** Sizes each instance in the shader, so corners stay round instead of stretching with the block. */
function sizeInstances(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec3 aSize;")
    .replace(
      "#include <begin_vertex>",
      `float corner = min(${RADIUS.toFixed(3)}, min(aSize.x, min(aSize.y, aSize.z)) * 0.5);
       vec3 transformed = sign(position) * (aSize * 0.5 - corner) + normal * corner;`,
    );
}

/**
 * Prints the faces on the front and back of each block, fading from one to the next. A face is centred and as
 * large as fits, so it keeps its proportions on a block of any shape.
 */
function printFaces(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
       attribute vec4 aFrom; attribute vec4 aTo; attribute float aMix;
       varying vec4 vFrom; varying vec4 vTo; varying float vMix; varying float vFront; varying vec2 vBackOnly;
       // Where the face is in the texture, then where this is on the face, from 0 to 1.
       vec4 printed(vec4 rect, vec2 at, vec2 size) {
         vec2 face = max(rect.zw, vec2(0.0001));
         vec2 spot = at / (face * min(size.x / face.x, size.y / face.y)) + 0.5;
         return vec4(rect.xy + spot * rect.zw, spot);
       }`,
    )
    .replace(
      "#include <project_vertex>",
      `vec2 front = max(aSize.xy, vec2(0.001));
       // Mirrored on the back, so it reads the right way round from there.
       vec2 at = vec2(normal.z < 0.0 ? -transformed.x : transformed.x, transformed.y);
       vFrom = printed(vec4(aFrom.xy, abs(aFrom.z), aFrom.w), at, front);
       vTo = printed(vec4(aTo.xy, abs(aTo.z), aTo.w), at, front);
       vBackOnly = vec2(aFrom.z < 0.0, aTo.z < 0.0);
       vMix = aMix;
       vFront = normal.z;
       #include <project_vertex>`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
       uniform sampler2D uFaces; uniform vec3 uText; uniform vec3 uAccent;
       varying vec4 vFrom; varying vec4 vTo; varying float vMix; varying float vFront; varying vec2 vBackOnly;
       // Nothing beyond the face's own edges, where the texture holds other faces.
       vec3 inksAt(vec4 at, float backOnly) {
         vec2 inside = step(vec2(0.0), at.zw) * step(at.zw, vec2(1.0));
         return texture2D(uFaces, at.xy).rgb * inside.x * inside.y * (1.0 - backOnly * step(0.0, vFront));
       }`,
    )
    .replace(
      "#include <color_fragment>",
      `#include <color_fragment>
       vec3 inks = inksAt(vFrom, vBackOnly.x) * (1.0 - smoothstep(0.0, 0.45, vMix))
                 + inksAt(vTo, vBackOnly.y) * smoothstep(0.55, 1.0, vMix);
       // The flat side and its rounded edge, so nothing printed near the edge is cut off.
       inks *= step(0.15, abs(vFront));
       diffuseColor.rgb = diffuseColor.rgb * (1.0 - min(inks.r + inks.g + inks.b, 1.0))
                        + vec3(1.0) * inks.r + uText * inks.g + uAccent * inks.b;`,
    );
}

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Throws if the browser has no WebGL. The page reads fine without the scene. */
export function createScene({ canvas, progress, still, onColumn, onTurn }: SceneOptions): SceneHandle {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = NeutralToneMapping;
  // Asking for errors makes the browser wait for each shader.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV === "development";
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  // Plain lights. An environment map would look much the same here, and freezes the page while it is made.
  const ambient = new HemisphereLight(0xffffff, 0x9a9da3);
  scene.add(ambient);

  const key = new DirectionalLight(0xffffff, 2);
  key.position.set(-5, 9, 10);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 32 });
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 2.5;
  scene.add(key);

  const camera = new PerspectiveCamera(26, 1, 1, 80);
  const group = new Group();
  scene.add(group);

  const geometry = new RoundedBoxGeometry(1, 1, 1, 3, RADIUS);
  const material = new MeshStandardMaterial({ roughness: 0.42, metalness: 0 });
  const attribute = (itemSize: number) =>
    new InstancedBufferAttribute(new Float32Array(COUNT * itemSize), itemSize).setUsage(DynamicDrawUsage);
  const sizes = attribute(3);
  geometry.setAttribute("aSize", sizes);
  const facesFrom = attribute(4);
  const facesTo = attribute(4);
  const facesMix = attribute(1);
  geometry.setAttribute("aFrom", facesFrom);
  geometry.setAttribute("aTo", facesTo);
  geometry.setAttribute("aMix", facesMix);
  const faces = createFaces(getComputedStyle(canvas).fontFamily, renderer.capabilities.getMaxAnisotropy());
  const inkText = new Color();
  const inkAccent = new Color();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uFaces: { value: faces.texture }, uText: { value: inkText }, uAccent: { value: inkAccent } });
    sizeInstances(shader);
    printFaces(shader);
  };
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  depth.onBeforeCompile = sizeInstances;
  const mesh = new InstancedMesh(geometry, material, COUNT);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);

  const neutral = new Color();
  const accent = new Color();
  const color = new Color();
  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const size = new Vector3();
  const one = new Vector3(1, 1, 1);
  const cardFrom = new Vector3();
  const cardTo = new Vector3();
  const turntable = createTurntable(canvas, () => {
    onTurn();
    busyAt = time + 2;
    if (still) draw();
  });
  const pointer = { x: 0, y: 0, easedX: 0, easedY: 0 };

  let aspect = 1;
  // Starting scattered makes the page assemble itself when it first appears.
  let shown = still ? stillFrame() : Math.max(progress(), LOOSE);
  let segment = -1;
  let column = -1;
  let frame = 0;
  let last = 0;
  let time = 0;
  let busyAt = 0;
  let visible = true;
  let compiled = false;
  let disposed = false;

  /** With reduced motion each section shows one fixed arrangement. */
  function stillFrame() {
    return STILLS[MathUtils.clamp(Math.round(progress() / 2), 0, STILLS.length - 1)]!;
  }

  /** Scrolling carries the lead card over the board. It rests in each column, then hops to the next. */
  function moveCard(through: number) {
    const at = through * 4;
    const from = Math.min(Math.floor(at), 3);
    const t = ease(MathUtils.clamp((at - from - 0.25) / 0.5, 0, 1));
    boardColumn(from, cardFrom);
    boardColumn(from + 1, cardTo);
    cardFrom.lerp(cardTo, t);
    cardFrom.z += Math.sin(t * Math.PI) * 0.9;
  }

  function reportColumn() {
    const next = Math.round(MathUtils.clamp(shown - BOARD, 0, 1) * 4);
    if (next !== column) onColumn((column = next));
  }

  function printSegment(from: (typeof KEYFRAMES)[number], to: (typeof KEYFRAMES)[number]) {
    for (let i = 0; i < COUNT; i++) {
      const a = faces.rect(from.poses[i]!.face);
      const b = faces.rect(to.poses[i]!.face);
      facesFrom.setXYZW(i, a.x, a.y, a.z, a.w);
      facesTo.setXYZW(i, b.x, b.y, b.z, b.w);
    }
    facesFrom.needsUpdate = facesTo.needsUpdate = true;
  }

  function draw() {
    if (!compiled) return;
    const index = MathUtils.clamp(Math.floor(shown), 0, KEYFRAMES.length - 2);
    const from = KEYFRAMES[index]!;
    const to = KEYFRAMES[index + 1]!;
    const mix = MathUtils.clamp(shown - index, 0, 1);
    /** Moving to another section, as opposed to scrolling through one. */
    const moving = index % 2 === 1;
    if (index !== segment) printSegment(from, to);
    segment = index;
    const onBoard = index === BOARD;
    if (onBoard) moveCard(mix);
    reportColumn();

    for (let i = 0; i < COUNT; i++) {
      const a = from.poses[i]!;
      const b = to.poses[i]!;
      // The lead goes first and the rest follow, each at its own moment.
      const delay = i === LEAD ? 0 : ((i * 37) % COUNT) / COUNT;
      const part = MathUtils.clamp(mix * (1 + MAX_STAGGER) - delay * MAX_STAGGER, 0, 1);
      const t = moving || index === LOOSE ? ease(part) : mix;
      if (onBoard && i === LEAD) position.copy(cardFrom);
      else position.lerpVectors(a.position, b.position, t);
      if (moving) position.z += Math.sin(t * Math.PI) * (0.4 + delay * 1.6);
      const loose = index === LOOSE ? 1 - t : index + 1 === LOOSE ? t : 0;
      if (!still && loose > 0 && i >= LEAD) position.y += Math.sin(time * 0.7 + i * 1.7) * 0.13 * loose;
      rotation.slerpQuaternions(a.rotation, b.rotation, t);
      size.lerpVectors(a.size, b.size, t);
      matrix.compose(position, rotation, one);
      mesh.setMatrixAt(i, matrix);
      sizes.setXYZ(i, size.x, size.y, size.z);
      // The same print on both sides needs no fade.
      facesMix.setX(i, a.face === b.face ? 0 : t);
      mesh.setColorAt(i, color.lerpColors(neutral, accent, MathUtils.lerp(a.accent, b.accent, t)));
    }
    facesMix.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
    sizes.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;

    const turn = moving ? ease(mix) : mix;
    group.position.y = MathUtils.lerp(from.lift, to.lift, turn);
    group.rotation.x = MathUtils.lerp(from.tilt[0], to.tilt[0], turn) + pointer.easedY * 0.07 + turntable.pitch;
    group.rotation.y = MathUtils.lerp(from.tilt[1], to.tilt[1], turn) + pointer.easedX * 0.12 + turntable.yaw;
    if (!still) group.rotation.y += Math.sin(time * 0.35) * 0.03;

    // Back off until the formation fits, whichever way the canvas is narrower.
    const height = MathUtils.lerp(from.height, to.height, turn);
    const width = MathUtils.lerp(from.width, to.width, turn);
    camera.position.z = Math.max(height, width / aspect) / 2 / Math.tan(MathUtils.degToRad(camera.fov / 2)) + 2;
    renderer.render(scene, camera);
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const target = progress();
    if (Math.abs(target - shown) > 0.001) busyAt = time;
    if (time - busyAt > CALM && now - last < 30) return;
    const delta = Math.min((now - last) / 1000, 0.1);
    last = now;
    time += delta;
    // Slow while the page first assembles, then close behind the scroll, which is already smooth.
    const rate = MathUtils.lerp(2.5, 9, MathUtils.clamp((time - 1.2) / 1.5, 0, 1));
    const before = shown;
    shown = MathUtils.damp(shown, target, rate, delta);
    turntable.update(delta, shown - before);
    pointer.easedX = MathUtils.damp(pointer.easedX, pointer.x, 3, delta);
    pointer.easedY = MathUtils.damp(pointer.easedY, pointer.y, 3, delta);
    draw();
  }

  /** Runs only while the scene can be seen. */
  function schedule() {
    cancelAnimationFrame(frame);
    if (still || !compiled || !visible || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    aspect = clientWidth / clientHeight;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight, false);
    draw();
  }

  /** With reduced motion there is no loop: each section simply shows its own arrangement. */
  function onScroll() {
    const next = stillFrame();
    if (next === shown) return;
    turntable.update(0, next - shown);
    shown = next;
    draw();
  }
  function onPointer(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    busyAt = Math.max(busyAt, time);
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  }

  function setDark(dark: boolean) {
    neutral.set(dark ? "#4a4d53" : "#eceef1");
    accent.set(dark ? "#3b82f6" : "#2563eb");
    inkAccent.copy(accent);
    inkText.set(dark ? "#f4f5f7" : "#14161b");
    ambient.intensity = dark ? 2.2 : 3.6;
    key.intensity = dark ? 2.4 : 1.9;
    draw();
  }

  const resizing = new ResizeObserver(resize);
  const seeing = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    schedule();
  });
  resizing.observe(canvas);
  seeing.observe(canvas);
  document.addEventListener("visibilitychange", schedule);
  if (still) window.addEventListener("scroll", onScroll, { passive: true });
  else window.addEventListener("pointermove", onPointer, { passive: true });

  /** Both shaders are made in the background: drawing would make them too, but with the page on hold. */
  async function compile() {
    const compiling = [renderer.compileAsync(scene, camera)];
    // Shadows are drawn to a texture, which needs another version of the shader than the screen does.
    const texture = new WebGLRenderTarget(1, 1);
    const caster = new InstancedMesh(geometry, depth, 1);
    renderer.setRenderTarget(texture);
    compiling.push(renderer.compileAsync(caster, camera, scene));
    renderer.setRenderTarget(null);
    await Promise.all(compiling);
    caster.dispose();
    texture.dispose();
  }
  const ready = compile().then(() => {
    if (disposed) return;
    compiled = true;
    draw();
    schedule();
  });

  return {
    ready,
    setDark,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      turntable.dispose();
      resizing.disconnect();
      seeing.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      mesh.dispose();
      faces.texture.dispose();
      geometry.dispose();
      material.dispose();
      depth.dispose();
      key.dispose();
      renderer.dispose();
    },
  };
}
