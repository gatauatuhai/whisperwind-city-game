import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { createFantasyWorld } from './world.js'
import './style.css'

document.querySelector('#app').innerHTML = `
  <canvas id="world"></canvas>
  <div class="vignette"></div>
  <div id="start-screen" class="screen">
    <div class="brand"><span class="brand-mark">W</span><span>WHISPERWIND</span></div>
    <h1>Echoes of the<br><em>Old Kingdom</em></h1>
    <p>Explore the sunlit wilds of Asterra.<br>Move with the arrow keys.</p>
    <button id="enter-button">ENTER THE CITY <span>→</span></button>
  </div>
  <div id="hud" class="hidden">
    <div class="location">
      <span class="location-icon">◆</span>
      <div><small>DISCOVERED REGION</small><strong id="region-name">WILLOWGLEN HAMLET</strong></div>
    </div>
    <div class="map-shell">
      <canvas id="minimap" width="180" height="180"></canvas>
      <div class="map-heading">ASTERRA</div>
    </div>
    <div class="controls">
      <span><b>↑ ↓ ← →</b> MOVE</span><span><b>SHIFT</b> RUN</span><span><b>LEFT MOUSE</b> LOOK</span>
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
    <div class="quality-detail"><span id="quality-detail">Refined rendering</span></div>
  </div>
`

const canvas = document.querySelector('#world')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.08
const webglContext = renderer.getContext()
const debugRendererInfo = webglContext.getExtension('WEBGL_debug_renderer_info')
const gpuRenderer = debugRendererInfo
  ? webglContext.getParameter(debugRendererInfo.UNMASKED_RENDERER_WEBGL)
  : ''
const softwareRenderer = /swiftshader|llvmpipe|software raster/i.test(gpuRenderer)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9ab6c8)
scene.fog = new THREE.FogExp2(0x9ab6c8, 0.0048)

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 300)
camera.position.set(0, 9, 15)

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(260, 40, 24),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color(0x4b6e98) },
      horizonColor: { value: new THREE.Color(0xc6d1cf) },
      bottomColor: { value: new THREE.Color(0xf0d9ad) },
      sunDirection: { value: new THREE.Vector3(-0.45, 0.74, 0.32).normalize() },
      cloudTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      varying vec3 vDirection;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        vDirection = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDirection;
      uniform float cloudTime;
      varying vec3 vWorldPosition;
      varying vec3 vDirection;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0,0.0)), f.x),
                   mix(hash(i + vec2(0.0,1.0)), hash(i + vec2(1.0,1.0)), f.x), f.y);
      }
      void main() {
        vec3 direction = normalize(vDirection);
        float h = clamp(direction.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 color = mix(horizonColor, topColor, smoothstep(0.43, 0.98, h));
        color = mix(bottomColor, color, smoothstep(0.0, 0.48, h));
        vec2 cloudUv = direction.xz / max(0.22, direction.y + 0.32);
        cloudUv = cloudUv * 0.64 + vec2(cloudTime * 0.003, 0.0);
        float clouds = noise(cloudUv * 3.0) * 0.68 + noise(cloudUv * 7.0) * 0.32;
        float cloudMask = smoothstep(0.65, 0.8, clouds) * smoothstep(0.24, 0.42, direction.y);
        color = mix(color, vec3(0.93,0.91,0.83), cloudMask * 0.58);
        float sunDot = max(dot(direction, sunDirection), 0.0);
        float sunDisc = pow(sunDot, 320.0);
        float sunGlow = pow(sunDot, 10.0);
        color += vec3(1.0,0.72,0.42) * (sunDisc * 2.3 + sunGlow * 0.23);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  })
)
scene.add(sky)

const hemiLight = new THREE.HemisphereLight(0xd7ebff, 0x68744c, 1.45)
scene.add(hemiLight)
const sun = new THREE.DirectionalLight(0xffe4b5, 3.1)
sun.position.set(-48, 68, 35)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.camera.left = -105
sun.shadow.camera.right = 105
sun.shadow.camera.top = 105
sun.shadow.camera.bottom = -105
sun.shadow.camera.near = 1
sun.shadow.camera.far = 220
sun.shadow.bias = -0.00018
sun.shadow.normalBias = 0.035
scene.add(sun)

const worldEnvironment = createFantasyWorld(scene, sun)
const world = worldEnvironment.group

const player = new THREE.Group()
const armorMaterial = new THREE.MeshStandardMaterial({
  color: 0xaebfc2, metalness: 0.88, roughness: 0.27, envMapIntensity: 1.6,
})
const cloak = new THREE.Mesh(
  new THREE.CylinderGeometry(0.72, 1.12, 2.8, 10, 3),
  new THREE.MeshStandardMaterial({ color: 0x762c37, roughness: 0.76, side: THREE.DoubleSide })
)
cloak.position.set(0, 1.55, 0.18)
cloak.castShadow = true
player.add(cloak)

function addArmorPart(geometry, material, position, scale = [1,1,1], rotation = [0,0,0]) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(...position)
  mesh.scale.set(...scale)
  mesh.rotation.set(...rotation)
  mesh.castShadow = true
  mesh.receiveShadow = true
  player.add(mesh)
  return mesh
}

addArmorPart(new THREE.SphereGeometry(0.92, 16, 10), armorMaterial, [0,2.18,0], [0.82,1.08,0.58])
for (const side of [-1,1]) {
  addArmorPart(new THREE.SphereGeometry(0.38, 12, 8), armorMaterial, [side * 0.82,2.7,0], [1.2,0.52,0.75])
  addArmorPart(new THREE.CylinderGeometry(0.18,0.24,1.1,10), armorMaterial, [side * 0.9,1.65,0], [1,1,1], [0,0,side * -0.12])
  addArmorPart(new THREE.CylinderGeometry(0.22,0.28,1.7,10), armorMaterial, [side * 0.42,0.85,0])
  addArmorPart(new THREE.BoxGeometry(0.48,0.34,0.82), armorMaterial, [side * 0.42,0.17,0.12])
}
addArmorPart(
  new THREE.SphereGeometry(0.62,16,10),
  new THREE.MeshStandardMaterial({ color:0xc5ced0, metalness:0.92, roughness:0.19 }),
  [0,3.38,0],
  [0.92,1.12,0.92]
)
addArmorPart(
  new THREE.BoxGeometry(0.72,0.42,0.12),
  new THREE.MeshStandardMaterial({ color:0x89999b, metalness:0.88, roughness:0.22 }),
  [0,3.32,0.56]
)
for (const side of [-1,1]) {
  addArmorPart(new THREE.BoxGeometry(0.25,0.055,0.025), new THREE.MeshBasicMaterial({ color:0x15191b }), [side * 0.18,3.44,0.625])
}
addArmorPart(
  new THREE.BoxGeometry(0.18,1.1,0.42),
  new THREE.MeshStandardMaterial({ color:0x9c3039, roughness:0.8 }),
  [0,4.18,-0.02],
  [1,1,1],
  [0,0,-0.12]
)

const shield = new THREE.Group()
const shieldBody = new THREE.Mesh(
  new THREE.CylinderGeometry(0.78,0.78,0.12,18),
  new THREE.MeshStandardMaterial({ color:0x7b2c31, metalness:0.48, roughness:0.36 })
)
shieldBody.rotation.x = Math.PI / 2
shield.add(shieldBody)
const shieldBoss = new THREE.Mesh(new THREE.SphereGeometry(0.15,12,8), armorMaterial)
shieldBoss.position.z = 0.11
shield.add(shieldBoss)
const shieldCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.11,1.35,0.08), armorMaterial)
const shieldCrossH = new THREE.Mesh(new THREE.BoxGeometry(1.35,0.11,0.08), armorMaterial)
shieldCrossV.position.z = shieldCrossH.position.z = 0.08
shield.add(shieldCrossV,shieldCrossH)
shield.position.set(-1.05,1.72,0.55)
shield.rotation.y = -0.18
shield.traverse((object) => { if (object.isMesh) object.castShadow = true })
player.add(shield)

const sword = new THREE.Group()
const blade = new THREE.Mesh(
  new THREE.BoxGeometry(0.12,2.25,0.055),
  new THREE.MeshStandardMaterial({ color:0xe1e5e3, metalness:0.98, roughness:0.15 })
)
blade.position.y = 1.25
blade.castShadow = true
sword.add(blade)
const guard = new THREE.Mesh(new THREE.BoxGeometry(0.7,0.12,0.12), armorMaterial)
guard.position.y = 0.1
sword.add(guard)
const grip = new THREE.Mesh(
  new THREE.CylinderGeometry(0.09,0.09,0.48,8),
  new THREE.MeshStandardMaterial({ color:0x573d2e, roughness:0.84 })
)
grip.position.y = -0.32
sword.add(grip)
sword.position.set(1.08,1.62,0.25)
sword.rotation.z = -0.18
sword.traverse((object) => { if (object.isMesh) object.castShadow = true })
player.add(sword)

player.position.set(0, worldEnvironment.heightAt(0,38), 38)
camera.position.set(0,player.position.y + 6.7,27)
camera.lookAt(0,player.position.y + 2.7,38)
player.traverse((object) => {
  if (object.isMesh) {
    object.castShadow = true
    object.receiveShadow = true
  }
})
world.add(player)

const keys = Object.create(null)
const velocity = new THREE.Vector3()
const moveIntent = new THREE.Vector3()
let cameraYaw = 0
let cameraPitch = 0.12
let dragging = false
let previousMouseX = 0
let previousMouseY = 0
let started = false
let walkPhase = 0
let frameCount = 0

window.addEventListener('keydown', (event) => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code)) event.preventDefault()
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') event.preventDefault()
  keys[event.code] = true
  if (!started && event.code === 'Enter') document.querySelector('#enter-button').click()
})
window.addEventListener('keyup', (event) => { keys[event.code] = false })
window.addEventListener('blur', () => {
  for (const key of Object.keys(keys)) keys[key] = false
  velocity.set(0,0,0)
})

canvas.addEventListener('pointerdown', (event) => {
  if (!started || event.button !== 0) return
  dragging = true
  previousMouseX = event.clientX
  previousMouseY = event.clientY
  canvas.setPointerCapture(event.pointerId)
})
canvas.addEventListener('pointerup', () => { dragging = false })
canvas.addEventListener('pointercancel', () => { dragging = false })
canvas.addEventListener('pointermove', (event) => {
  if (!dragging) return
  cameraYaw -= (event.clientX - previousMouseX) * 0.004
  cameraPitch = THREE.MathUtils.clamp(cameraPitch + (event.clientY - previousMouseY) * 0.003, 0.08, 0.78)
  previousMouseX = event.clientX
  previousMouseY = event.clientY
})

document.querySelector('#enter-button').addEventListener('click', () => {
  started = true
  document.querySelector('#start-screen').classList.add('fade-out')
  document.querySelector('#hud').classList.remove('hidden')
  canvas.focus()
})

const minimap = document.querySelector('#minimap')
const mapContext = minimap.getContext('2d')
function drawMinimap() {
  const ctx = mapContext
  ctx.clearRect(0,0,180,180)
  ctx.fillStyle = '#738c78'
  ctx.beginPath()
  ctx.arc(90,90,82,0,Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#b2a788'
  ctx.fillRect(84,8,12,164)
  ctx.fillRect(8,84,164,12)
  ctx.fillStyle = '#6f9aa1'
  ctx.fillRect(10,8,18,164)
  ctx.strokeStyle = 'rgba(255,255,255,.35)'
  ctx.strokeRect(1,1,178,178)
  ctx.save()
  ctx.translate(90 + player.position.x,90 - player.position.z)
  ctx.rotate(-cameraYaw)
  ctx.fillStyle = '#ffe899'
  ctx.beginPath()
  ctx.moveTo(0,7)
  ctx.lineTo(-5,-5)
  ctx.lineTo(5,-5)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

const composer = new EffectComposer(renderer)
composer.addPass(new RenderPass(scene,camera))
const smaa = new SMAAPass(window.innerWidth,window.innerHeight)
composer.addPass(smaa)
composer.addPass(new OutputPass())

let activeQuality = 'medium'
let shadowRefreshInterval = 0
let nextShadowUpdate = 0
function applyQuality(quality) {
  activeQuality = quality
  const settings = {
    low: { pixelRatio:0.75, shadows:512, antialias:false, detail:'Balanced performance' },
    medium: { pixelRatio:Math.min(window.devicePixelRatio,1), shadows:1024, antialias:false, detail:'Refined rendering' },
    high: { pixelRatio:Math.min(window.devicePixelRatio,1.5), shadows:2048, antialias:true, detail:'Cinematic rendering' },
  }[quality]
  renderer.setPixelRatio(settings.pixelRatio)
  renderer.setSize(window.innerWidth,window.innerHeight)
  composer.setPixelRatio(settings.pixelRatio)
  composer.setSize(window.innerWidth,window.innerHeight)
  sun.shadow.mapSize.set(settings.shadows,settings.shadows)
  sun.shadow.map?.dispose()
  sun.shadow.map = null
  renderer.shadowMap.autoUpdate = quality === 'high'
  if (quality !== 'high') {
    renderer.shadowMap.needsUpdate = true
    shadowRefreshInterval = quality === 'low' ? 900 : 400
    nextShadowUpdate = performance.now() + shadowRefreshInterval
  }
  smaa.enabled = settings.antialias
  worldEnvironment.setQuality(quality)
  document.querySelector('#quality-detail').textContent = settings.detail
  document.querySelectorAll('[data-quality]').forEach((button) => {
    button.classList.toggle('active',button.dataset.quality === quality)
  })
}
document.querySelector('#quality-button').addEventListener('click', () => {
  document.querySelector('#quality-panel').classList.toggle('open')
})
document.querySelectorAll('[data-quality]').forEach((button) => {
  button.addEventListener('click', () => applyQuality(button.dataset.quality))
})
applyQuality(softwareRenderer ? 'low' : 'medium')

let previousTime = performance.now()
let gameTime = 0
function animate() {
  requestAnimationFrame(animate)
  frameCount++
  const now = performance.now()
  const delta = Math.min((now - previousTime) / 1000,0.25)
  previousTime = now
  gameTime += delta
  const elapsed = gameTime
  worldEnvironment.update(elapsed)
  sky.material.uniforms.cloudTime.value = now

  const dayAngle = elapsed * 0.012 + 1.1
  const daylight = Math.max(0,Math.sin(dayAngle))
  sun.position.set(Math.cos(dayAngle) * 75,Math.max(8,daylight * 88),Math.sin(dayAngle) * 75)
  sun.intensity = 0.6 + daylight * 2.8
  sun.color.setHSL(0.1 + daylight * 0.015,0.58,0.66 + daylight * 0.12)
  hemiLight.intensity = 0.55 + daylight * 1.15
  sky.material.uniforms.sunDirection.value.copy(sun.position).normalize()
  if (activeQuality !== 'high' && now >= nextShadowUpdate) {
    renderer.shadowMap.needsUpdate = true
    nextShadowUpdate = now + shadowRefreshInterval
  }

  if (started) {
    const forward = new THREE.Vector3(Math.sin(cameraYaw),0,Math.cos(cameraYaw))
    const right = new THREE.Vector3(Math.cos(cameraYaw),0,-Math.sin(cameraYaw))
    moveIntent.set(0,0,0)
    if (keys.ArrowUp) moveIntent.add(forward)
    if (keys.ArrowDown) moveIntent.sub(forward)
    if (keys.ArrowRight) moveIntent.add(right)
    if (keys.ArrowLeft) moveIntent.sub(right)
    if (moveIntent.lengthSq() > 1) moveIntent.normalize()

    const running = keys.ShiftLeft || keys.ShiftRight
    const maxSpeed = running ? 9 : 5.5
    const desiredVelocity = moveIntent.multiplyScalar(maxSpeed)
    const acceleration = desiredVelocity.lengthSq() > 0 ? 24 : 30
    const velocityChange = desiredVelocity.sub(velocity)
    const changeLength = velocityChange.length()
    if (changeLength > 0) velocity.addScaledVector(velocityChange,Math.min(1,acceleration * delta / changeLength))

    if (velocity.lengthSq() > 0.02) {
      player.position.x = THREE.MathUtils.clamp(player.position.x + velocity.x * delta,-88,88)
      player.position.z = THREE.MathUtils.clamp(player.position.z + velocity.z * delta,-88,88)
      const nextGround = worldEnvironment.heightAt(player.position.x,player.position.z)
      player.position.y = THREE.MathUtils.damp(player.position.y,nextGround,12,delta)
      const targetYaw = Math.atan2(velocity.x,velocity.z)
      const yawDifference = Math.atan2(
        Math.sin(targetYaw - player.rotation.y),
        Math.cos(targetYaw - player.rotation.y)
      )
      player.rotation.y += yawDifference * (1 - Math.exp(-12 * delta))
      walkPhase += delta * velocity.length() * 1.6
      cloak.scale.y = 1 + Math.sin(walkPhase) * 0.035
    } else {
      const groundY = worldEnvironment.heightAt(player.position.x,player.position.z)
      player.position.y = THREE.MathUtils.damp(player.position.y,groundY,12,delta)
    }

    const target = player.position.clone().add(new THREE.Vector3(0,2.7,0))
    const offset = new THREE.Vector3(
      -Math.sin(cameraYaw) * 11,
      4 + cameraPitch * 7,
      -Math.cos(cameraYaw) * 11
    )
    camera.position.lerp(target.clone().add(offset),1 - Math.pow(0.02,delta))
    camera.lookAt(target)

    let region = 'WILLOWGLEN HAMLET'
    if (player.position.z > 94) region = 'THE OLD CITADEL'
    else if (player.position.z < -48) region = 'THE HUSHWOOD'
    else if (player.position.x > 38) region = 'GOLDEN MARKET'
    else if (player.position.x < -38) region = 'THE WESTERN DOCKS'
    document.querySelector('#region-name').textContent = region
  }

  drawMinimap()
  if (activeQuality === 'high') composer.render()
  else renderer.render(scene,camera)
}
animate()

window.addEventListener('resize',() => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth,window.innerHeight)
  composer.setSize(window.innerWidth,window.innerHeight)
})
