import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import './style.css'

document.querySelector('#app').innerHTML = `
  <canvas id="world"></canvas>
  <div class="vignette"></div>
  <div id="start-screen" class="screen">
    <div class="brand"><span class="brand-mark">W</span><span>WHISPERWIND</span></div>
    <h1>Echoes of the<br><em>Old Kingdom</em></h1>
    <p>Explore the moonlit capital of Asterra.<br>Move with the arrow keys or WASD.</p>
    <button id="enter-button">ENTER THE CITY <span>→</span></button>
  </div>
  <div id="hud" class="hidden">
    <div class="location">
      <span class="location-icon">◆</span>
      <div><small>DISCOVERED REGION</small><strong id="region-name">THE SILVER QUAY</strong></div>
    </div>
    <div class="map-shell">
      <canvas id="minimap" width="180" height="180"></canvas>
      <div class="map-heading">ASTERRA</div>
    </div>
    <div class="controls">
      <span><b>↑ ↓ ← →</b> MOVE</span><span><b>SHIFT</b> RUN</span><span><b>DRAG</b> LOOK</span>
    </div>
  </div>
  <button id="quality-button" class="quality-button" type="button" aria-label="Graphics settings">⚙</button>
  <div id="quality-panel" class="quality-panel">
    <div class="quality-title">GRAPHICS</div>
    <div class="quality-options" role="radiogroup">
      <button data-quality="low" role="radio">LOW</button>
      <button data-quality="medium" role="radio">MEDIUM</button>
      <button class="active" data-quality="high" role="radio">HIGH</button>
    </div>
    <div class="quality-detail"><span id="quality-detail">Cinematic rendering</span></div>
  </div>
`

const canvas = document.querySelector('#world')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05

function makePbrTexture(kind, size = 512) {
  const textureCanvas = document.createElement('canvas')
  textureCanvas.width = textureCanvas.height = size
  const ctx = textureCanvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  const colors = {
    stone: [154, 145, 126],
    grass: [76, 112, 58],
    dirt: [112, 82, 56],
    wood: [105, 69, 43],
    water: [48, 118, 132],
  }
  const base = colors[kind] || colors.stone
  let seed = kind.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0)
  const noise = (x, y) => {
    seed = (seed * 1664525 + 1013904223 + x * 374761393 + y * 668265263) >>> 0
    return (seed & 0xffff) / 0xffff
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = noise(x, y)
      const broad = Math.sin(x * 0.055) * 4 + Math.sin(y * 0.037) * 4
      const grain = (n - 0.5) * (kind === 'stone' ? 38 : 28)
      const i = (y * size + x) * 4
      image.data[i] = Math.max(0, Math.min(255, base[0] + grain + broad))
      image.data[i + 1] = Math.max(0, Math.min(255, base[1] + grain + broad))
      image.data[i + 2] = Math.max(0, Math.min(255, base[2] + grain * 0.7 + broad))
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  if (kind === 'stone') {
    ctx.strokeStyle = 'rgba(58,54,48,.42)'
    ctx.lineWidth = 2
    for (let y = 0; y < size; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke()
      for (let x = (y / 64) % 2 ? 32 : 0; x < size; x += 128) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 64); ctx.stroke()
      }
    }
  }
  if (kind === 'wood') {
    ctx.strokeStyle = 'rgba(55,31,18,.34)'
    ctx.lineWidth = 1
    for (let y = 8; y < size; y += 12) {
      ctx.beginPath()
      for (let x = 0; x <= size; x += 8) ctx.lineTo(x, y + Math.sin(x * 0.025 + y) * 3)
      ctx.stroke()
    }
  }
  if (kind === 'grass') {
    ctx.fillStyle = 'rgba(20,60,25,.25)'
    for (let i = 0; i < size * 2; i++) {
      const x = noise(i, i * 3) * size
      const y = noise(i * 5, i) * size
      ctx.fillRect(x, y, 1, 3 + noise(i, y) * 5)
    }
  }
  const texture = new THREE.CanvasTexture(textureCanvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

function makeNormalTexture(kind, size = 512) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  let seed = kind.length * 177
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      const n = (seed & 255) / 255
      const i = (y * size + x) * 4
      image.data[i] = 128 + (n - 0.5) * (kind === 'stone' ? 90 : 55)
      image.data[i + 1] = 128 + (n - 0.5) * (kind === 'stone' ? 90 : 55)
      image.data[i + 2] = 255
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

const textures = {
  stone: makePbrTexture('stone'),
  stoneNormal: makeNormalTexture('stone'),
  grass: makePbrTexture('grass'),
  grassNormal: makeNormalTexture('grass'),
  dirt: makePbrTexture('dirt'),
  wood: makePbrTexture('wood'),
  woodNormal: makeNormalTexture('wood'),
  water: makePbrTexture('water'),
}

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x91a8ba)
scene.fog = new THREE.FogExp2(0x91a8ba, 0.006)

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 260)
camera.position.set(0, 9, 15)

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(220, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color(0x4f7196) },
      horizonColor: { value: new THREE.Color(0xb9c6c7) },
      bottomColor: { value: new THREE.Color(0xead7af) },
      sunDirection: { value: new THREE.Vector3(-0.45, 0.74, 0.32).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDirection;
      varying vec3 vWorldPosition;
      void main() {
        vec3 direction = normalize(vWorldPosition);
        float h = clamp(direction.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 color = mix(horizonColor, topColor, smoothstep(0.42, 1.0, h));
        color = mix(bottomColor, color, smoothstep(0.0, 0.48, h));
        float sun = pow(max(dot(direction, sunDirection), 0.0), 256.0);
        float glow = pow(max(dot(direction, sunDirection), 0.0), 8.0);
        color += vec3(1.0, 0.72, 0.38) * (sun * 2.5 + glow * 0.22);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  })
)
scene.add(sky)

scene.add(new THREE.HemisphereLight(0xcbdcff, 0x4a583a, 1.7))
const sun = new THREE.DirectionalLight(0xffdba0, 3.8)
sun.position.set(-55, 72, 38)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.camera.left = sun.shadow.camera.bottom = -55
sun.shadow.camera.right = sun.shadow.camera.top = 55
scene.add(sun)

const world = new THREE.Group()
scene.add(world)

textures.grass.repeat.set(32, 32)
textures.grassNormal.repeat.set(32, 32)
textures.dirt.repeat.set(18, 18)
textures.stone.repeat.set(8, 8)
textures.stoneNormal.repeat.set(8, 8)
textures.wood.repeat.set(4, 4)
textures.woodNormal.repeat.set(4, 4)

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(180, 180),
  new THREE.MeshStandardMaterial({
    map: textures.grass,
    normalMap: textures.grassNormal,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.92,
    metalness: 0.02,
    color: 0xdce8d4,
  })
)
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
world.add(ground)

function box(w, h, d, color, x, y, z, cast = true) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.82 })
  )
  mesh.position.set(x, y, z)
  mesh.castShadow = cast
  mesh.receiveShadow = true
  world.add(mesh)
  return mesh
}

const roadMaterial = new THREE.MeshStandardMaterial({
  map: textures.dirt,
  normalMap: textures.stoneNormal,
  normalScale: new THREE.Vector2(0.16, 0.16),
  roughness: 0.82,
  metalness: 0.02,
  color: 0xded5bd,
})
function road(w, d, x, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.11, d), roadMaterial)
  mesh.position.set(x, 0.04, z)
  mesh.receiveShadow = true
  world.add(mesh)
  return mesh
}
road(180, 12, 0, 0)
road(12, 180, 0, 0)
road(5, 180, 34, 0)
const water = new THREE.Mesh(
  new THREE.PlaneGeometry(22, 180, 32, 96),
  new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      time: { value: 0 },
      sunDirection: { value: new THREE.Vector3(-0.45, 0.74, 0.32).normalize() },
      skyColor: { value: new THREE.Color(0x91a8ba) },
    },
    vertexShader: `
      uniform float time;
      varying vec3 vWorldPosition;
      varying vec3 vNormal;
      void main() {
        vec3 p = position;
        p.z += sin(p.x * 0.35 + time) * 0.08 + sin(p.y * 0.22 - time * 0.7) * 0.05;
        vec4 worldPosition = modelMatrix * vec4(p, 1.0);
        vWorldPosition = worldPosition.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform vec3 sunDirection;
      uniform vec3 skyColor;
      varying vec3 vWorldPosition;
      varying vec3 vNormal;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPosition);
        float fresnel = pow(1.0 - max(dot(viewDir, normalize(vNormal)), 0.0), 3.0);
        float ripple = sin(vWorldPosition.x * 1.4 + time * 1.3) * 0.5 + 0.5;
        vec3 deep = vec3(0.025, 0.19, 0.23);
        vec3 shallow = vec3(0.12, 0.42, 0.46);
        vec3 color = mix(deep, shallow, ripple * 0.28 + fresnel * 0.45);
        float specular = pow(max(dot(reflect(-sunDirection, normalize(vNormal)), viewDir), 0.0), 180.0);
        color += vec3(1.0, 0.82, 0.55) * specular * 1.8;
        color = mix(color, skyColor, fresnel * 0.34);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  })
)
water.rotation.x = -Math.PI / 2
water.position.set(-78, -0.18, 0)
water.receiveShadow = true
world.add(water)
box(4, 0.5, 180, 0xded5bd, -66, 0.22, 0)

function roof(x, z, w, d, color) {
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(w, d) * 0.72, 5, 4),
    new THREE.MeshStandardMaterial({
      map: textures.wood,
      normalMap: textures.woodNormal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.68,
      metalness: 0.04,
      color,
    })
  )
  mesh.position.set(x, 12.5, z)
  mesh.rotation.y = Math.PI / 4
  mesh.scale.set(w / d, 1, d / w)
  mesh.castShadow = true
  world.add(mesh)
}

function building(x, z, w, d, h, color) {
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({
      map: textures.stone,
      normalMap: textures.stoneNormal,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughness: 0.78,
      metalness: 0.03,
      color,
    })
  )
  wall.position.set(x, h / 2, z)
  wall.castShadow = true
  wall.receiveShadow = true
  world.add(wall)
  roof(x, z, w, d, h > 13 ? 0x4d5d73 : 0x76586a)
  for (const side of [-1, 1]) {
    for (let yy = 3; yy < h - 1; yy += 4) {
      const pane = box(0.12, 1.25, 1.25, 0xffc86b, x + side * w / 2, yy, z, false)
      pane.rotation.y = Math.PI / 2
    }
  }
}

const buildings = [
  [-44,-30,16,14,12],[-22,-34,12,18,16],[22,-32,18,15,10],
  [48,-28,14,20,15],[-42,28,18,16,14],[-20,34,14,14,11],
  [22,30,16,16,16],[48,34,20,14,12],[54,8,12,14,17],[-38,8,13,14,10]
]
buildings.forEach((b, i) => building(...b, [0xd0b98c,0xb7ad96,0xc9b39f,0xaeb99b][i % 4]))

box(24, 16, 14, 0xaeb9b1, 0, 8, 66)
box(28, 3, 18, 0xc5cbbb, 0, 17.5, 66)
;[[-10,58],[10,58],[-10,74],[10,74]].forEach(([x,z]) => {
  box(8, 24, 8, 0xadb7ad, x, 12, z)
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(7, 11, 8),
    new THREE.MeshStandardMaterial({ color: 0x627c83, roughness: 0.8 })
  )
  cone.position.set(x, 29.5, z)
  cone.castShadow = true
  world.add(cone)
})
box(6, 8, 0.5, 0x594333, 0, 4, 58.8)

function tree(x, z, scale = 1) {
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35 * scale, 0.55 * scale, 4 * scale, 7),
    new THREE.MeshStandardMaterial({ color: 0x67452f, roughness: 1 })
  )
  trunk.position.set(x, 2 * scale, z)
  trunk.castShadow = true
  world.add(trunk)
  const crown = new THREE.Mesh(
    new THREE.ConeGeometry(2.7 * scale, 6 * scale, 8),
    new THREE.MeshStandardMaterial({ color: 0x3f7051, roughness: 1 })
  )
  crown.position.set(x, 6 * scale, z)
  crown.castShadow = true
  world.add(crown)
}

;[[-52,-52],[-54,-22],[-52,18],[-54,48],[-22,-58],[18,-58],[52,-52],[58,-18],[58,48],[46,58],[-20,58],[18,20],[42,20]].forEach((p,i) => tree(p[0],p[1],i % 3 === 0 ? 1.15 : 0.85))

function lamppost(x, z) {
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 5, 8),
    new THREE.MeshStandardMaterial({ color: 0x302e35, metalness: 0.7, roughness: 0.4 })
  )
  pole.position.set(x, 2.5, z)
  pole.castShadow = true
  world.add(pole)
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd78a, emissive: 0xffc45b, emissiveIntensity: 2 })
  )
  lamp.position.set(x, 5.25, z)
  world.add(lamp)
  const light = new THREE.PointLight(0xffc66b, 1.5, 12)
  light.position.copy(lamp.position)
  world.add(light)
}
for (let z = -48; z <= 48; z += 16) {
  lamppost(-8, z)
  lamppost(8, z)
}

const player = new THREE.Group()
const armorMaterial = new THREE.MeshStandardMaterial({
  color: 0xaeb6b8,
  metalness: 0.92,
  roughness: 0.24,
  envMapIntensity: 1.8,
})
const cloak = new THREE.Mesh(
  new THREE.CylinderGeometry(0.72, 1.12, 2.8, 10, 3),
  new THREE.MeshStandardMaterial({ color: 0x6f1f25, roughness: 0.72, metalness: 0.03, side: THREE.DoubleSide })
)
cloak.position.set(0, 1.55, 0.18)
cloak.castShadow = true
player.add(cloak)
const cuirass = new THREE.Mesh(new THREE.SphereGeometry(0.92, 16, 10), armorMaterial)
cuirass.scale.set(0.82, 1.08, 0.58)
cuirass.position.set(0, 2.18, 0)
cuirass.castShadow = true
player.add(cuirass)
for (const side of [-1, 1]) {
  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), armorMaterial)
  shoulder.scale.set(1.2, 0.52, 0.75)
  shoulder.position.set(side * 0.82, 2.7, 0)
  shoulder.castShadow = true
  player.add(shoulder)
}
// Medieval great-helm and crowned plume
const helm = new THREE.Mesh(
  new THREE.SphereGeometry(0.62, 16, 10),
  new THREE.MeshStandardMaterial({ color: 0xbfc6c7, metalness: 0.92, roughness: 0.18, envMapIntensity: 2 })
)
helm.position.y = 3.38
helm.scale.set(0.92, 1.12, 0.92)
helm.castShadow = true
player.add(helm)
const facePlate = new THREE.Mesh(
  new THREE.BoxGeometry(0.72, 0.42, 0.12),
  new THREE.MeshStandardMaterial({ color: 0x8d989a, metalness: 0.88, roughness: 0.21 })
)
facePlate.position.set(0, 3.32, 0.56)
facePlate.castShadow = true
player.add(facePlate)
for (const side of [-1, 1]) {
  const slit = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.055, 0.025),
    new THREE.MeshBasicMaterial({ color: 0x15191b })
  )
  slit.position.set(side * 0.18, 3.44, 0.625)
  player.add(slit)
}
const plume = new THREE.Mesh(
  new THREE.BoxGeometry(0.18, 1.1, 0.42),
  new THREE.MeshStandardMaterial({ color: 0x8e1d27, roughness: 0.82, metalness: 0.02 })
)
plume.position.set(0, 4.18, -0.02)
plume.rotation.z = -0.12
plume.castShadow = true
player.add(plume)

// Armored bracers and legs
for (const side of [-1, 1]) {
  const bracer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 1.1, 10),
    armorMaterial
  )
  bracer.position.set(side * 0.9, 1.65, 0)
  bracer.rotation.z = side * -0.12
  bracer.castShadow = true
  player.add(bracer)
  const greave = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.28, 1.7, 10),
    armorMaterial
  )
  greave.position.set(side * 0.42, 0.85, 0)
  greave.castShadow = true
  player.add(greave)
  const boot = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.34, 0.82),
    armorMaterial
  )
  boot.position.set(side * 0.42, 0.17, 0.12)
  boot.castShadow = true
  player.add(boot)
}

// Tower shield
const shield = new THREE.Group()
const shieldBody = new THREE.Mesh(
  new THREE.CylinderGeometry(0.78, 0.78, 0.12, 18),
  new THREE.MeshStandardMaterial({ color: 0x6d2426, metalness: 0.55, roughness: 0.32 })
)
shieldBody.rotation.x = Math.PI / 2
shield.add(shieldBody)
const shieldBoss = new THREE.Mesh(
  new THREE.SphereGeometry(0.15, 12, 8),
  armorMaterial
)
shieldBoss.position.z = 0.11
shield.add(shieldBoss)
const shieldCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.35, 0.08), armorMaterial)
const shieldCrossH = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.11, 0.08), armorMaterial)
shieldCrossV.position.z = 0.08
shieldCrossH.position.z = 0.08
shield.add(shieldCrossV, shieldCrossH)
shield.position.set(-1.05, 1.72, 0.55)
shield.rotation.y = -0.18
player.add(shield)

// Two-handed longsword
const sword = new THREE.Group()
const blade = new THREE.Mesh(
  new THREE.BoxGeometry(0.12, 2.25, 0.055),
  new THREE.MeshStandardMaterial({ color: 0xdce1df, metalness: 1, roughness: 0.12, envMapIntensity: 2 })
)
blade.position.y = 1.25
blade.castShadow = true
sword.add(blade)
const guard = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.12), armorMaterial)
guard.position.y = 0.1
sword.add(guard)
const grip = new THREE.Mesh(
  new THREE.CylinderGeometry(0.09, 0.09, 0.48, 8),
  new THREE.MeshStandardMaterial({ color: 0x553527, roughness: 0.84 })
)
grip.position.y = -0.32
sword.add(grip)
sword.position.set(1.08, 1.62, 0.25)
sword.rotation.z = -0.18
sword.castShadow = true
player.add(sword)
player.position.set(0, 0, 38)
world.add(player)

const keys = {}
let cameraYaw = 0
let cameraPitch = 0.28
let dragging = false
let lastX = 0
let lastY = 0
let started = false
let walkPhase = 0

window.addEventListener('keydown', event => {
  keys[event.code] = true
  if (started && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault()
  }
  if (!started && event.code === 'Enter') document.querySelector('#enter-button').click()
})
window.addEventListener('keyup', event => { keys[event.code] = false })
window.addEventListener('blur', () => {
  Object.keys(keys).forEach(key => { keys[key] = false })
})
canvas.addEventListener('pointerdown', event => {
  if (!started) return
  dragging = true
  lastX = event.clientX
  lastY = event.clientY
})
window.addEventListener('pointerup', () => { dragging = false })
window.addEventListener('pointermove', event => {
  if (!dragging) return
  cameraYaw -= (event.clientX - lastX) * 0.004
  cameraPitch = THREE.MathUtils.clamp(cameraPitch + (event.clientY - lastY) * 0.003, 0.08, 0.75)
  lastX = event.clientX
  lastY = event.clientY
})

document.querySelector('#enter-button').addEventListener('click', () => {
  started = true
  document.querySelector('#start-screen').classList.add('fade-out')
  document.querySelector('#hud').classList.remove('hidden')
})

const minimap = document.querySelector('#minimap')
const mapContext = minimap.getContext('2d')
function drawMinimap() {
  const ctx = mapContext
  ctx.clearRect(0, 0, 180, 180)
  ctx.fillStyle = '#738c78'
  ctx.beginPath()
  ctx.arc(90, 90, 82, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#b2a788'
  ctx.fillRect(84, 8, 12, 164)
  ctx.fillRect(8, 84, 164, 12)
  ctx.fillStyle = '#6f9aa1'
  ctx.fillRect(10, 8, 18, 164)
  ctx.strokeStyle = 'rgba(255,255,255,.35)'
  ctx.strokeRect(1, 1, 178, 178)
  ctx.save()
  ctx.translate(90 + player.position.x, 90 - player.position.z)
  ctx.rotate(-cameraYaw)
  ctx.fillStyle = '#ffe899'
  ctx.beginPath()
  ctx.moveTo(0, 7)
  ctx.lineTo(-5, -5)
  ctx.lineTo(5, -5)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

const composer = new EffectComposer(renderer)
composer.addPass(new RenderPass(scene, camera))
const smaa = new SMAAPass(window.innerWidth, window.innerHeight)
const outputPass = new OutputPass()
composer.addPass(smaa)
composer.addPass(outputPass)

let activeQuality = 'high'
function applyQuality(quality) {
  activeQuality = quality
  const settings = {
    low: {
      pixelRatio: 1,
      shadows: 1024,
      smaa: false,
      detail: 'Balanced performance',
    },
    medium: {
      pixelRatio: 1.25,
      shadows: 1536,
      smaa: false,
      detail: 'Refined cinematic rendering',
    },
    high: {
      pixelRatio: Math.min(window.devicePixelRatio, 2),
      shadows: 2048,
      smaa: true,
      detail: 'Cinematic rendering',
    },
  }[quality]
  renderer.setPixelRatio(settings.pixelRatio)
  renderer.setSize(window.innerWidth, window.innerHeight)
  composer.setPixelRatio(settings.pixelRatio)
  composer.setSize(window.innerWidth, window.innerHeight)
  sun.shadow.mapSize.set(settings.shadows, settings.shadows)
  sun.shadow.map?.dispose()
  sun.shadow.map = null
  smaa.enabled = settings.smaa
  renderer.shadowMap.autoUpdate = true
  textures.stone.anisotropy = quality === 'low' ? 2 : quality === 'medium' ? 4 : 8
  textures.grass.anisotropy = textures.stone.anisotropy
  document.querySelector('#quality-detail').textContent = settings.detail
  document.querySelectorAll('[data-quality]').forEach(button => {
    button.classList.toggle('active', button.dataset.quality === quality)
  })
}

document.querySelector('#quality-button').addEventListener('click', () => {
  document.querySelector('#quality-panel').classList.toggle('open')
})
document.querySelectorAll('[data-quality]').forEach(button => {
  button.addEventListener('click', () => {
    applyQuality(button.dataset.quality)
  })
})
applyQuality('high')

let lastFrameTime = performance.now()
function animate() {
  requestAnimationFrame(animate)
  const now = performance.now()
  const delta = Math.min((now - lastFrameTime) / 1000, 0.05)
  lastFrameTime = now
  water.material.uniforms.time.value += delta
  const cycle = 0.62 + Math.sin(performance.now() * 0.00008) * 0.38
  sun.intensity = THREE.MathUtils.clamp(2.6 + cycle * 1.8, 2.4, 4.4)
  sun.color.set(cycle < 0.22 ? 0xff9d72 : 0xffdfaa)
  sky.material.uniforms.sunDirection.value.copy(sun.position).normalize()
  if (started) {
    const forward = new THREE.Vector3(Math.sin(cameraYaw), 0, Math.cos(cameraYaw))
    const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw))
    const move = new THREE.Vector3()
    if (keys.KeyW || keys.ArrowUp) move.add(forward)
    if (keys.KeyS || keys.ArrowDown) move.sub(forward)
    if (keys.KeyD || keys.ArrowRight) move.add(right)
    if (keys.KeyA || keys.ArrowLeft) move.sub(right)
    if (move.lengthSq() > 0) {
      move.normalize()
      const speed = keys.ShiftLeft || keys.ShiftRight ? 9 : 5.5
      player.position.x = THREE.MathUtils.clamp(player.position.x + move.x * speed * delta, -62, 62)
      player.position.z = THREE.MathUtils.clamp(player.position.z + move.z * speed * delta, -78, 78)
      player.rotation.y = Math.atan2(move.x, move.z)
      walkPhase += delta * speed * 1.4
      cloak.scale.y = 1 + Math.sin(walkPhase) * 0.035
    }
    const target = player.position.clone().add(new THREE.Vector3(0, 2.7, 0))
    const offset = new THREE.Vector3(
      -Math.sin(cameraYaw) * 11,
      5.5 + cameraPitch * 9,
      -Math.cos(cameraYaw) * 11
    )
    camera.position.lerp(target.clone().add(offset), 1 - Math.pow(0.02, delta))
    camera.lookAt(target)

    let region = 'THE SILVER QUAY'
    if (player.position.z > 48) region = 'THE OLD CITADEL'
    else if (player.position.z < -48) region = 'THE HUSHWOOD'
    else if (player.position.x > 38) region = 'GOLDEN MARKET'
    else if (player.position.x < -38) region = 'THE WESTERN DOCKS'
    document.querySelector('#region-name').textContent = region
  }
  sun.position.x = -35 + Math.sin(performance.now() * 0.00008) * 12
  drawMinimap()
  if (activeQuality === 'low') renderer.render(scene, camera)
  else composer.render()
}
animate()

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
  composer.setSize(window.innerWidth, window.innerHeight)
})
