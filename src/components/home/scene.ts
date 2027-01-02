import {
  Box3,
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
  PointLight,
  Quaternion,
  Ray,
  Raycaster,
  RGBADepthPacking,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { createDeck } from "./deck";
import { ASPECT, createFaces } from "./faces";
import { BLOCKS, BOARD, boardColumn, CHART, COUNT, FLOOR, KEYFRAMES, LEAD, LOOSE, pageOf, SHEETS, SLOTS, STILLS } from "./formations";
import { createSlab, SLAB_POINT } from "./slab";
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
  /** Which blocks can be opened, by what is printed on them. */
  opens: (face: string | undefined) => boolean;
  /** Called with the block that was clicked, or null for a click beside them. */
  onOpen: (face: string | null, x: number, y: number) => void;
}

export interface SceneHandle {
  /** Settles once the scene can be drawn without holding up the page. */
  ready: Promise<void>;
  /** Starts the scene: the blocks come in from afar and assemble. */
  enter: () => void;
  setDark: (dark: boolean) => void;
  /** Prints the reader's own request on the lead card. */
  setRequest: (request: string) => void;
  /** How tall the blue bar of the chart is, where 1 is the example's own height. */
  setCost: (scale: number) => void;
  /** Raises the blocks with this print, until called with null. */
  raise: (face: string | null) => void;
  dispose: () => void;
}

const MAX_STAGGER = 0.45;
/** How far a block comes forward while its details are open. */
const RAISE = 0.16;
/** Seconds without input after which it only sways, and half the frames are enough. */
const CALM = 0.6;

/** Sizes each instance in the shader, so corners and edges stay the same instead of stretching with the block. */
function sizeInstances(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec3 aSize; attribute vec2 aOut;")
    .replace("#include <begin_vertex>", SLAB_POINT);
}

/**
 * A polished finish. What a photo studio's lights would look like in the surface is worked out per pixel,
 * which needs no environment map: making one would freeze the page while it loads.
 */
function polish(shader: WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
       uniform float uSheen; uniform float uRim;
       vec2 studio(vec3 r) {
         // Long slanted lights beside the camera. Turning a block moves them over its face.
         float angle = atan(r.x, r.z) + r.y * 0.55;
         float band = 0.5 + 0.5 * cos(angle * 5.2 + 0.9);
         float sheen = smoothstep(0.35, 1.0, band) * 0.75 + smoothstep(0.9, 0.97, band) * 0.25;
         // One large light overhead and a narrow one at the side, which the edges catch.
         float rim = smoothstep(0.35, 0.95, r.y) + 0.7 * smoothstep(0.75, 0.98, -r.x) + 0.25 * smoothstep(0.8, 1.0, r.x);
         return vec2(sheen, rim);
       }`,
    )
    .replace(
      "#include <opaque_fragment>",
      `vec3 towards = normalize(vViewPosition);
       float facing = saturate(dot(normal, towards));
       vec2 lights = studio(reflect(-towards, normal));
       float flatness = smoothstep(0.9, 1.0, abs(vFront));
       float glance = pow(1.0 - facing, 4.0);
       vec3 cool = vec3(0.82, 0.93, 1.2) * (1.0 - vPrint);
       outgoingLight += cool * lights.x * uSheen * (0.35 + 0.65 * flatness) * (1.0 + 3.0 * glance);
       outgoingLight += cool * lights.y * uRim * (1.0 - flatness) * (0.5 + glance);
       #include <opaque_fragment>`,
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
       varying vec4 vFrom; varying vec4 vTo; varying float vMix; varying float vFront; varying vec2 vBackOnly; varying vec2 vSpot; varying float vPrint;
       // Where the face is in the texture, then where this is on the face, from 0 to 1.
       vec4 printed(vec4 rect, vec2 at, vec2 size) {
         vec2 face = max(rect.zw * vec2(${ASPECT.toFixed(1)}, 1.0), vec2(0.0001));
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
       vSpot = transformed.xy / front + 0.5;
       vPrint = 1.0 - smoothstep(0.01, 0.04, aSize.z);
       vFront = normal.z;
       #include <project_vertex>`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
       uniform sampler2D uFaces; uniform vec3 uText; uniform vec3 uAccent;
       varying vec4 vFrom; varying vec4 vTo; varying float vMix; varying float vFront; varying vec2 vBackOnly; varying vec2 vSpot; varying float vPrint;
       // Nothing beyond the face's own edges, where the texture holds other faces.
       vec3 inksAt(vec4 at, float backOnly) {
         vec2 inside = step(vec2(0.0), at.zw) * step(at.zw, vec2(1.0));
         return texture2D(uFaces, at.xy).rgb * inside.x * inside.y * (1.0 - backOnly * step(0.0, vFront));
       }`,
    )
    .replace(
      "#include <color_fragment>",
      `#include <color_fragment>
       // Lit from above. Coloured blocks also run from a brighter to a deeper tone.
       float fall = dot(vSpot, vec2(-0.35, 0.65)) + 0.35;
       float tint = saturate((diffuseColor.b - diffuseColor.r) * 2.0);
       diffuseColor.rgb *= mix(vec3(mix(0.86, 1.1, fall)), mix(vec3(0.5, 0.55, 0.82), vec3(1.5, 1.35, 1.12), fall), tint);
       vec3 inks = inksAt(vFrom, vBackOnly.x) * (1.0 - smoothstep(0.0, 0.45, vMix))
                 + inksAt(vTo, vBackOnly.y) * smoothstep(0.55, 1.0, vMix);
       // The flat side and its rounded edge, so nothing printed near the edge is cut off.
       inks *= step(0.15, abs(vFront));
       diffuseColor.rgb = diffuseColor.rgb * (1.0 - min(inks.r + inks.g + inks.b, 1.0))
                        + vec3(1.0) * inks.r + uText * inks.g + uAccent * inks.b;
       // Of a block too thin to be a card only the print itself is there.
       float inked = min(inks.r + inks.g + inks.b, 1.0);
       vec3 pure = (vec3(1.0) * inks.r + uText * inks.g + uAccent * inks.b) / max(inked, 0.001);
       diffuseColor = mix(diffuseColor, vec4(pure, inked), vPrint);`,
    );
}

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Throws if the browser has no WebGL. The page reads fine without the scene. */
export function createScene({ canvas, progress, still, onColumn, onTurn, opens, onOpen }: SceneOptions): SceneHandle {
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
  // The lead block's own colour, falling on what is around it. It sits inside the block, so its face stays even.
  const glow = new PointLight(0xffffff, 0, 4, 1.2);

  const camera = new PerspectiveCamera(26, 1, 1, 80);
  const group = new Group();
  scene.add(group);

  const geometry = createSlab();
  const material = new MeshStandardMaterial({ roughness: 0.5, metalness: 0, transparent: true });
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
  const sheen = { value: 0 };
  const rim = { value: 0 };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uFaces: { value: faces.texture }, uText: { value: inkText }, uAccent: { value: inkAccent }, uSheen: sheen, uRim: rim });
    sizeInstances(shader);
    printFaces(shader);
    polish(shader);
  };
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  depth.onBeforeCompile = sizeInstances;
  const mesh = new InstancedMesh(geometry, material, COUNT);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh, glow);

  /** Colours of a card and of the page it lies on. */
  const card = new Color();
  const page = new Color();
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
  }, (event) => {
    const hit = blockAt(event.clientX, event.clientY);
    if (hit >= 0 && onDeck()) {
      deck.deal(pageOf(hit), still);
      onOpen(null, event.clientX, event.clientY);
      onTurn();
      if (still) draw();
      return;
    }
    onOpen(hit < 0 ? null : faceOf(hit)!, event.clientX, event.clientY);
  });
  const deck = createDeck();
  /** In the first section a click deals the pages. Elsewhere it opens a block. */
  const onDeck = () => shown < 1.4;
  const step = new Vector3();
  const start = { position: new Vector3(), rotation: new Quaternion(), size: new Vector3() };
  const raycaster = new Raycaster();
  const ray = new Ray();
  const box = new Box3();
  const point = new Vector3();
  const forward = new Vector3();
  /** How far each block has come forward, 0 to 1. */
  const raised = new Float32Array(COUNT);
  let raisedFace: string | null = null;
  let mouse: Vector2 | null = null;
  let glowing = 0;
  let cost = 1;
  let shownCost = 1;
  const pointer = { x: 0, y: 0, easedX: 0, easedY: 0 };

  let aspect = 1;
  /** On small screens the scene is a strip above the text, with no room below it. */
  let low = false;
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
  let entered = false;
  /** How far the scene still has to come in, from 1 to 0. */
  let away = still ? 0 : 1;
  let disposed = false;

  /** With reduced motion each section shows one fixed arrangement, until the next one is halfway in. */
  function stillFrame() {
    return STILLS[MathUtils.clamp(Math.floor((progress() + 0.5) / 2), 0, STILLS.length - 1)]!;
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

  /** What is printed on a block right now. */
  function faceOf(i: number) {
    const index = MathUtils.clamp(Math.round(shown), 0, KEYFRAMES.length - 1);
    return KEYFRAMES[index]!.poses[i]!.face;
  }

  /** The block at a point of the window, or -1. Their sizes are set in the shader, so three.js cannot tell. */
  function blockAt(x: number, y: number) {
    const rect = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2), camera);
    let nearest = Infinity;
    let hit = -1;
    for (let i = 0; i < COUNT; i++) {
      size.fromBufferAttribute(sizes, i);
      if (size.x < 0.05 || size.y < 0.05) continue;
      mesh.getMatrixAt(i, matrix);
      ray.copy(raycaster.ray).applyMatrix4(matrix.premultiply(group.matrixWorld).invert());
      if (!ray.intersectBox(box.setFromCenterAndSize(point.set(0, 0, 0), size), point)) continue;
      const distance = point.distanceTo(ray.origin);
      if (distance < nearest) {
        nearest = distance;
        hit = i;
      }
    }
    if (hit >= 0 && onDeck()) return pageOf(hit) >= 0 ? hit : -1;
    return hit >= 0 && opens(faceOf(hit)) ? hit : -1;
  }

  function pointAtBlocks(delta: number) {
    const held = canvas.dataset.dragging !== undefined;
    canvas.style.cursor = mouse && !held && blockAt(mouse.x, mouse.y) >= 0 ? "pointer" : "";
    for (let i = 0; i < COUNT; i++) {
      const target = raisedFace !== null && faceOf(i) === raisedFace ? 1 : 0;
      if (Math.abs(target - raised[i]!) > 0.002) busyAt = Math.max(busyAt, time);
      raised[i] = still ? target : MathUtils.damp(raised[i]!, target, 12, delta);
    }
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

    if (from.step) step.copy(from.step).lerp(to.step ?? from.step, mix);
    let front = Infinity;
    for (let i = 0; i < COUNT; i++) {
      const a = from.poses[i]!;
      const b = to.poses[i]!;
      const sheet = pageOf(i);
      const dealt = from.step !== undefined && sheet >= 0;
      const isFeature = sheet >= 0 && i >= SHEETS && (i - SHEETS) % SLOTS === 0;
      // The lead goes first and the rest follow, each at its own moment.
      const delay = i === LEAD ? 0 : ((i * 37) % COUNT) / COUNT;
      const part = MathUtils.clamp(mix * (1 + MAX_STAGGER) - delay * MAX_STAGGER, 0, 1);
      const t = moving || index === LOOSE ? ease(part) : mix;
      if (onBoard && i === LEAD) position.copy(cardFrom);
      else if (dealt && !to.step) {
        // Leaves for the next section from wherever its page has been dealt to.
        start.position.copy(a.position);
        start.rotation.copy(a.rotation);
        start.size.copy(a.size);
        deck.carry(sheet, step, start.position, start.rotation, start.size);
        position.lerpVectors(start.position, b.position, t);
      } else position.lerpVectors(a.position, b.position, t);
      if (moving) position.z += Math.sin(t * Math.PI) * (0.4 + delay * 1.6);
      const loose = index === LOOSE ? 1 - t : index + 1 === LOOSE ? t : 0;
      if (!still && loose > 0 && i >= LEAD) position.y += Math.sin(time * 0.7 + i * 1.7) * 0.13 * loose;
      const leaving = dealt && !to.step;
      rotation.slerpQuaternions(leaving ? start.rotation : a.rotation, b.rotation, t);
      size.lerpVectors(leaving ? start.size : a.size, b.size, t);
      if (dealt && to.step) deck.carry(sheet, step, position, rotation, size);
      // The blue bar follows the reader's numbers, as far as the chart has formed.
      if (index === CHART && shownCost !== 1 && (i - LEAD) % SLOTS === 0 && i >= LEAD && i < LEAD + BLOCKS) {
        const scale = MathUtils.lerp(1, shownCost, t);
        position.y = FLOOR + (position.y - FLOOR) * scale;
        size.y *= scale;
      }
      const lift = raised[i]!;
      if (lift > 0) position.add(forward.set(0, 0, RAISE * lift).applyQuaternion(rotation));
      // The light goes with the lead block, or with the feature of whichever page is in front.
      const place = dealt && isFeature ? deck.placeOf(sheet) * (to.step ? 1 : 1 - t) : i === LEAD ? 0 : Infinity;
      if (dealt ? isFeature && place < front : i === LEAD) {
        front = place;
        glow.position.copy(position).add(forward.set(0, 0, size.z / 2 - 0.02).applyQuaternion(rotation));
      }
      matrix.compose(position, rotation, one);
      mesh.setMatrixAt(i, matrix);
      sizes.setXYZ(i, size.x, size.y, size.z);
      // The same print on both sides needs no fade.
      facesMix.setX(i, a.face === b.face ? 0 : t);
      // What is too thin to be a card is print on the page itself.
      color.lerpColors(page, card, i < SHEETS ? 0 : MathUtils.smoothstep(size.z, 0.01, 0.04));
      color.lerp(accent, MathUtils.lerp(dealt && isFeature ? deck.accentOf(sheet) : a.accent, b.accent, t));
      mesh.setColorAt(i, color);
    }
    glow.intensity = glowing * (1 - Math.min(front, 1) * 0.8);
    facesMix.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
    sizes.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;

    const turn = moving ? ease(mix) : mix;
    group.position.y = MathUtils.lerp(from.lift, to.lift, turn);
    group.rotation.x = MathUtils.lerp(from.tilt[0], to.tilt[0], turn) + pointer.easedY * 0.07 + turntable.pitch;
    group.rotation.y = MathUtils.lerp(from.tilt[1], to.tilt[1], turn) + pointer.easedX * 0.12 + turntable.yaw;
    if (!still) group.rotation.y += Math.sin(time * 0.35) * 0.03 - away * 2.4;

    // Back off until the formation fits, whichever way the canvas is narrower.
    const height = MathUtils.lerp(from.height, to.height, turn);
    const width = MathUtils.lerp(from.width, to.width, turn);
    camera.position.z = Math.max(height, width / aspect) / 2 / Math.tan(MathUtils.degToRad(camera.fov / 2)) + 2;
    camera.position.z *= (1 + away * 1.5) * (1 + deck.room * (low ? 0.42 : 0.16));
    renderer.render(scene, camera);
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const target = progress();
    if (Math.abs(target - shown) > 0.001 || away > 0.001) busyAt = time;
    if (time - busyAt > CALM && now - last < 30) return;
    const delta = Math.min((now - last) / 1000, 0.1);
    last = now;
    time += delta;
    // Slow while the page first assembles, then close behind the scroll, which is already smooth.
    // It starts behind the loader, so the blocks stay loose until they can be seen.
    const rate = time < 0.35 ? 0 : MathUtils.lerp(2.2, 9, MathUtils.clamp((time - 1.6) / 1.5, 0, 1));
    away = MathUtils.damp(away, 0, 2.2, delta);
    const before = shown;
    shown = MathUtils.damp(shown, target, rate, delta);
    turntable.update(delta, shown - before);
    if (Math.abs(cost - shownCost) > 0.001) busyAt = time;
    shownCost = MathUtils.damp(shownCost, cost, 8, delta);
    if (deck.moving) busyAt = time;
    deck.update(delta);
    pointAtBlocks(delta);
    pointer.easedX = MathUtils.damp(pointer.easedX, pointer.x, 3, delta);
    pointer.easedY = MathUtils.damp(pointer.easedY, pointer.y, 3, delta);
    draw();
  }

  /** Runs only while the scene can be seen. */
  function schedule() {
    cancelAnimationFrame(frame);
    if (still || !compiled || !entered || !visible || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    aspect = clientWidth / clientHeight;
    low = clientHeight < window.innerHeight * 0.7;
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

  const onMouse = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    mouse = (mouse ?? new Vector2()).set(event.clientX, event.clientY);
    if (still) {
      pointAtBlocks(0);
      draw();
    }
  };
  const onMouseLeave = () => {
    mouse = null;
  };

  function setDark(dark: boolean) {
    card.set(dark ? "#30343d" : "#ffffff");
    page.set(dark ? "#1b1e24" : "#eceff4");
    accent.set(dark ? "#2f74f5" : "#2563eb");
    glow.color.copy(accent);
    glowing = dark ? 9 : 2.5;
    sheen.value = dark ? 0.045 : 0.05;
    rim.value = dark ? 0.5 : 0.35;
    inkAccent.set(dark ? "#4d8dff" : "#2563eb");
    inkText.set(dark ? "#f4f5f7" : "#14161b");
    ambient.intensity = dark ? 2.2 : 3.1;
    key.intensity = dark ? 2.6 : 1.7;
    draw();
  }

  const resizing = new ResizeObserver(resize);
  const seeing = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    schedule();
  });
  resizing.observe(canvas);
  seeing.observe(canvas);
  canvas.addEventListener("pointermove", onMouse);
  canvas.addEventListener("pointerleave", onMouseLeave);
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
    enter() {
      entered = true;
      schedule();
    },
    setDark,
    setRequest(request) {
      faces.setRequest(request);
      if (still) draw();
    },
    setCost(scale) {
      cost = scale;
      if (!still) return;
      shownCost = scale;
      draw();
    },
    raise(face) {
      raisedFace = face;
      if (!still) return;
      pointAtBlocks(0);
      draw();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      turntable.dispose();
      resizing.disconnect();
      canvas.removeEventListener("pointermove", onMouse);
      canvas.removeEventListener("pointerleave", onMouseLeave);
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
