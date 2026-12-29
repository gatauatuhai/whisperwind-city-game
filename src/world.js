import * as THREE from 'three'

const clamp01 = (value) => Math.max(0, Math.min(1, value))
const smoothstep = (edge0, edge1, value) => {
  const t = clamp01((value - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function seededRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function makeSurfaceTexture(kind, size = 512) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  const palette = {
    turf: ['#719b61', '#496f4a', '#a0af67', '#557b4b'],
    stone: ['#a9a48e', '#817f72', '#cbc3a7', '#77776d'],
    roof: ['#a9564a', '#743e48', '#d27a57', '#81484a'],
    wood: ['#805534', '#4f382a', '#b47c49', '#67472f'],
    dirt: ['#c9ad7b', '#aa865c', '#dec68b', '#b69a69'],
  }[kind]
  context.fillStyle = palette[0]
  context.fillRect(0, 0, size, size)
  const random = seededRandom(kind.length * 171 + size)

  if (kind === 'stone' || kind === 'roof') {
    const rowHeight = kind === 'stone' ? 42 : 30
    for (let row = 0; row < size / rowHeight + 1; row++) {
      const offset = row % 2 ? -42 : 0
      for (let x = offset; x < size + 50; x += kind === 'stone' ? 94 : 64) {
        const left = x + random() * 8
        const top = row * rowHeight + random() * 3
        const width = (kind === 'stone' ? 86 : 58) + random() * 8
        const height = rowHeight - 4
        context.fillStyle = palette[1 + Math.floor(random() * (palette.length - 1))]
        context.beginPath()
        context.moveTo(left + 3, top)
        context.lineTo(left + width - 4, top + 1)
        context.lineTo(left + width, top + height * 0.45)
        context.lineTo(left + width - 3, top + height - 2)
        context.lineTo(left + 4, top + height)
        context.lineTo(left, top + height * 0.55)
        context.closePath()
        context.fill()
        context.fillStyle = 'rgba(255,239,196,.12)'
        context.fillRect(left + 4, top + 3, width - 12, 2)
      }
    }
  } else if (kind === 'wood') {
    for (let y = 0; y < size; y += 46) {
      context.fillStyle = palette[1 + Math.floor(random() * 3)]
      context.fillRect(0, y, size, 40)
      context.strokeStyle = 'rgba(36,23,17,.34)'
      context.lineWidth = 2
      for (let line = 0; line < 5; line++) {
        context.beginPath()
        context.moveTo(0, y + line * 8 + 2)
        context.bezierCurveTo(size * 0.3, y + line * 8 - 3, size * 0.65, y + line * 8 + 5, size, y + line * 8)
        context.stroke()
      }
    }
  } else {
    for (let i = 0; i < 26000; i++) {
      const x = random() * size
      const y = random() * size
      context.fillStyle = palette[Math.floor(random() * palette.length)]
      context.globalAlpha = 0.12 + random() * 0.35
      context.fillRect(x, y, 1 + random() * 3, 1 + random() * 4)
    }
    context.globalAlpha = 1
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

function makeMaterialMap(kind, size = 256) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  const image = context.createImageData(size, size)
  const random = seededRandom(kind.length * 83)
  for (let i = 0; i < image.data.length; i += 4) {
    const value = 116 + random() * 24
    image.data[i] = value
    image.data[i + 1] = value
    image.data[i + 2] = value
    image.data[i + 3] = 255
  }
  context.putImageData(image, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

function makeNormalMap(size = 256) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  const image = context.createImageData(size, size)
  const random = seededRandom(2291)
  const heights = new Float32Array(size * size)
  for (let i = 0; i < heights.length; i++) heights[i] = random()
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const left = heights[y * size + (x + size - 1) % size]
      const right = heights[y * size + (x + 1) % size]
      const up = heights[((y + size - 1) % size) * size + x]
      const down = heights[((y + 1) % size) * size + x]
      const dx = (right - left) * 26
      const dy = (down - up) * 26
      const normal = new THREE.Vector3(-dx, -dy, 1).normalize()
      const i = (y * size + x) * 4
      image.data[i] = (normal.x * 0.5 + 0.5) * 255
      image.data[i + 1] = (normal.y * 0.5 + 0.5) * 255
      image.data[i + 2] = (normal.z * 0.5 + 0.5) * 255
      image.data[i + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

function extrudedShape(points, depth, material, bevel = 0) {
  const shape = new THREE.Shape()
  shape.moveTo(points[0][0], points[0][1])
  points.slice(1).forEach(([x, y]) => shape.lineTo(x, y))
  shape.closePath()
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSegments: 1,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 5,
  })
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function taperedBranch(start, end, radius, material, radialSegments = 6) {
  const direction = new THREE.Vector3().subVectors(end, start)
  const length = direction.length()
  const geometry = new THREE.BufferGeometry()
  const positions = []
  const indices = []
  const axis = direction.clone().normalize()
  const tangent = new THREE.Vector3(0, 0, 1)
  if (Math.abs(axis.dot(tangent)) > 0.92) tangent.set(0, 1, 0)
  const normal = new THREE.Vector3().crossVectors(axis, tangent).normalize()
  const bitangent = new THREE.Vector3().crossVectors(axis, normal).normalize()
  for (let ring = 0; ring < 3; ring++) {
    const t = ring * 0.5
    const center = start.clone().addScaledVector(direction, t)
    const ringRadius = radius * (1 - t * 0.82)
    for (let i = 0; i < radialSegments; i++) {
      const angle = (i / radialSegments) * Math.PI * 2
      const point = center.clone()
        .addScaledVector(normal, Math.cos(angle) * ringRadius)
        .addScaledVector(bitangent, Math.sin(angle) * ringRadius)
      positions.push(point.x, point.y, point.z)
    }
  }
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < radialSegments; i++) {
      const a = ring * radialSegments + i
      const b = ring * radialSegments + ((i + 1) % radialSegments)
      const c = (ring + 1) * radialSegments + i
      const d = (ring + 1) * radialSegments + ((i + 1) % radialSegments)
      indices.push(a, c, b, b, c, d)
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = true
  mesh.userData.length = length
  return mesh
}

function createBladeGeometry() {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0,0,0, -0.07,0.35,0, 0,0.95,0.05,
    0,0,0, 0,0.95,0.05, 0.07,0.35,0,
  ], 3))
  geometry.setIndex([0,1,2,3,4,5])
  geometry.computeVertexNormals()
  return geometry
}

function createLeafGeometry() {
  const points = []
  const indices = []
  const segments = 7
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const width = Math.sin(t * Math.PI) * 0.13
    points.push(-width, t * 0.7, Math.sin(t * Math.PI) * 0.04)
    points.push(width, t * 0.7, Math.sin(t * Math.PI) * 0.04)
    if (i < segments) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function createCanopyGeometry(seed) {
  const segments = 18
  const profile = [
    [-0.58,0.24],[-0.4,0.66],[-0.12,0.9],[0.18,1],[0.46,0.7],[0.62,0.3],
  ]
  const positions = []
  const indices = []
  for (const [height,radius] of profile) {
    for (let i = 0; i < segments; i++) {
      const angle = i / segments * Math.PI * 2
      const lobes = 1 + Math.sin(angle * 3 + seed) * 0.09 + Math.cos(angle * 5 - seed) * 0.045
      positions.push(
        Math.cos(angle) * radius * lobes,
        height + Math.sin(angle * 2 + seed) * 0.035,
        Math.sin(angle) * radius * lobes * 0.84
      )
    }
  }
  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let i = 0; i < segments; i++) {
      const a = ring * segments + i
      const b = ring * segments + (i + 1) % segments
      const c = (ring + 1) * segments + i
      const d = (ring + 1) * segments + (i + 1) % segments
      indices.push(a,c,b,b,c,d)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function createBranchGeometry(sides = 7) {
  const positions = []
  const indices = []
  const rings = [[-0.5,1],[-0.42,0.82],[0.34,0.38],[0.5,0.22]]
  rings.forEach(([y,radius]) => {
    for (let i = 0; i < sides; i++) {
      const angle = i / sides * Math.PI * 2
      positions.push(Math.cos(angle) * radius,y,Math.sin(angle) * radius)
    }
  })
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let i = 0; i < sides; i++) {
      const a = ring * sides + i
      const b = ring * sides + (i + 1) % sides
      const c = (ring + 1) * sides + i
      const d = (ring + 1) * sides + (i + 1) % sides
      indices.push(a,c,b,b,c,d)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function createFlowerGeometry() {
  const positions = []
  const indices = []
  const sides = 6
  for (const [ring, y] of [[0,0],[0.027,0.12],[0.019,0.44]]) {
    for (let i = 0; i < sides; i++) {
      const angle = i / sides * Math.PI * 2
      positions.push(Math.cos(angle) * ring, y, Math.sin(angle) * ring)
    }
  }
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < sides; i++) {
      const a = ring * sides + i
      const b = ring * sides + (i + 1) % sides
      const c = (ring + 1) * sides + i
      const d = (ring + 1) * sides + (i + 1) % sides
      indices.push(a,b,c,b,d,c)
    }
  }
  for (let petal = 0; petal < 6; petal++) {
    const angle = petal / 6 * Math.PI * 2
    const tangentX = -Math.sin(angle)
    const tangentZ = Math.cos(angle)
    const directionX = Math.cos(angle)
    const directionZ = Math.sin(angle)
    const base = positions.length / 3
    for (let row = 0; row < 4; row++) {
      const t = row / 3
      const width = Math.sin(t * Math.PI * 0.82) * 0.115 + 0.018
      for (const side of [-1,1]) {
        positions.push(
          directionX * (0.08 + t * 0.25) + tangentX * width * side,
          0.45 + Math.sin(t * Math.PI) * 0.08 - t * 0.03,
          directionZ * (0.08 + t * 0.25) + tangentZ * width * side
        )
      }
    }
    for (let row = 0; row < 3; row++) {
      const a = base + row * 2
      indices.push(a,a + 1,a + 2,a + 1,a + 3,a + 2)
    }
  }
  const center = positions.length / 3
  positions.push(0,0.49,0)
  const centerRadius = 0.075
  for (let i = 0; i < sides; i++) {
    const angle = i / sides * Math.PI * 2
    positions.push(Math.cos(angle) * centerRadius,0.49,Math.sin(angle) * centerRadius)
    const next = center + 1 + (i + 1) % sides
    indices.push(center,center + i + 1,next)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function createCobbleGeometry(seed) {
  const random = seededRandom(seed)
  const sides = 5 + Math.floor(random() * 3)
  const radius = 0.23 + random() * 0.1
  const points = []
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2
      const variation = 0.8 + random() * 0.35
      points.push(Math.cos(angle) * radius * variation, ring * 0.12, Math.sin(angle) * radius * variation)
    }
  }
  const positions = points.slice()
  const indices = []
  for (let i = 1; i < sides - 1; i++) indices.push(0, i + 1, i)
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides
    const lowerA = i
    const lowerB = next
    const upperA = i + sides
    const upperB = next + sides
    indices.push(lowerA, lowerB, upperA, lowerB, upperB, upperA)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function createFantasyWorld(scene, sun) {
  const group = new THREE.Group()
  scene.add(group)

  const maps = {
    turf: makeSurfaceTexture('turf'),
    stone: makeSurfaceTexture('stone'),
    roof: makeSurfaceTexture('roof'),
    wood: makeSurfaceTexture('wood'),
    dirt: makeSurfaceTexture('dirt'),
    normal: makeNormalMap(),
    roughness: makeMaterialMap('roughness'),
  }
  maps.turf.repeat.set(20, 20)
  maps.stone.repeat.set(2, 2)
  maps.roof.repeat.set(2, 1)
  maps.wood.repeat.set(2, 1)
  maps.dirt.repeat.set(10, 10)

  const materials = {
    turf: new THREE.MeshStandardMaterial({
      map: maps.turf, normalMap: maps.normal, roughnessMap: maps.roughness,
      color: 0xe8f0cf, roughness: 0.94, metalness: 0, vertexColors: true,
    }),
    stone: new THREE.MeshStandardMaterial({
      map: maps.stone, normalMap: maps.normal, roughnessMap: maps.roughness,
      color: 0xe8e0c7, roughness: 0.84, metalness: 0.02,
    }),
    roof: new THREE.MeshStandardMaterial({
      map: maps.roof, normalMap: maps.normal, color: 0xf0d3b1, roughness: 0.72,
    }),
    wood: new THREE.MeshStandardMaterial({
      map: maps.wood, normalMap: maps.normal, color: 0xf0d9ad, roughness: 0.8,
    }),
    dirt: new THREE.MeshStandardMaterial({
      map: maps.dirt, normalMap: maps.normal, color: 0xe4d0ae, roughness: 0.93,
    }),
  }

  const branchMaterial = new THREE.MeshStandardMaterial({
    color:0xffffff,vertexColors:true,roughness:0.78,metalness:0.06,
  })
  const branchInstances = new THREE.InstancedMesh(createBranchGeometry(),branchMaterial,1200)
  branchInstances.castShadow = true
  branchInstances.receiveShadow = true
  group.add(branchInstances)
  const branchTransform = new THREE.Object3D()
  const branchAxis = new THREE.Vector3(0,1,0)
  let branchCount = 0
  function addBranch(start,end,radius,material) {
    if (branchCount >= branchInstances.count) return
    const direction = new THREE.Vector3().subVectors(end,start)
    const length = direction.length()
    branchTransform.position.copy(start).add(end).multiplyScalar(0.5)
    branchTransform.quaternion.setFromUnitVectors(branchAxis,direction.normalize())
    branchTransform.scale.set(radius,length,radius)
    branchTransform.updateMatrix()
    branchInstances.setMatrixAt(branchCount,branchTransform.matrix)
    branchInstances.setColorAt(branchCount,material.color)
    branchCount++
  }

  function heightAt(x, z) {
    const flattenCity = 1 - smoothstep(45, 76, Math.max(Math.abs(x), Math.abs(z)))
    const rollingGround =
      0.85 * Math.sin(x * 0.12 + z * 0.08) +
      0.55 * Math.sin(z * 0.17 - x * 0.035)
    const hills =
      18 * Math.exp(-((x - 74) ** 2 + (z - 34) ** 2) / 950) +
      24 * Math.exp(-((x + 68) ** 2 + (z + 57) ** 2) / 1100) +
      16 * Math.exp(-((x - 58) ** 2 + (z + 77) ** 2) / 820) +
      25 * Math.exp(-((x + 83) ** 2 + (z - 38) ** 2) / 900) +
      3.2 * Math.sin(x * 0.08 + z * 0.035) * Math.sin(z * 0.06)
    let elevation = hills * (1 - flattenCity * 0.94) + rollingGround * (0.4 + (1 - flattenCity) * 0.6)
    const riverBank = Math.exp(-((x + 72) ** 2) / 42)
    elevation -= riverBank * (2.2 + 1.2 * Math.sin(z * 0.045))
    return elevation
  }

  const terrainSize = 190
  const terrainSegments = 128
  const terrainPositions = []
  const terrainColors = []
  const terrainIndices = []
  for (let row = 0; row <= terrainSegments; row++) {
    const z = -terrainSize / 2 + (row / terrainSegments) * terrainSize
    for (let column = 0; column <= terrainSegments; column++) {
      const x = -terrainSize / 2 + (column / terrainSegments) * terrainSize
      const y = heightAt(x, z)
      terrainPositions.push(x, y, z)
      const random = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
      const variation = random - Math.floor(random)
      const rock = smoothstep(13, 24, y)
      const low = new THREE.Color().setHSL(0.29 + variation * 0.025, 0.35 + variation * 0.1, 0.38 + variation * 0.08)
      const high = new THREE.Color(0x756d62).lerp(new THREE.Color(0x9b8c77), variation * 0.5)
      low.lerp(high, rock)
      terrainColors.push(low.r, low.g, low.b)
      if (row < terrainSegments && column < terrainSegments) {
        const a = row * (terrainSegments + 1) + column
        const b = a + terrainSegments + 1
        terrainIndices.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }
  const terrainGeometry = new THREE.BufferGeometry()
  terrainGeometry.setAttribute('position', new THREE.Float32BufferAttribute(terrainPositions, 3))
  terrainGeometry.setAttribute('color', new THREE.Float32BufferAttribute(terrainColors, 3))
  terrainGeometry.setIndex(terrainIndices)
  terrainGeometry.computeVertexNormals()
  const terrain = new THREE.Mesh(terrainGeometry, materials.turf)
  terrain.receiveShadow = true
  group.add(terrain)

  function addMesh(mesh, x = 0, y = 0, z = 0) {
    mesh.position.set(x, y, z)
    group.add(mesh)
    return mesh
  }

  const glassShape = new THREE.Shape()
  glassShape.moveTo(-0.38,0)
  glassShape.lineTo(0.38,0)
  glassShape.lineTo(0.38,0.76)
  glassShape.absarc(0,0.76,0.38,0,Math.PI,false)
  glassShape.lineTo(-0.38,0)
  const glassMaterial = new THREE.MeshStandardMaterial({
    color:0xf5c77c,emissive:0xd88c4b,emissiveIntensity:0.22,
    roughness:0.32,metalness:0.08,side:THREE.DoubleSide,
  })
  const windowGlassInstances = new THREE.InstancedMesh(
    new THREE.ShapeGeometry(glassShape),glassMaterial,180
  )
  const frameShape = new THREE.Shape()
  frameShape.moveTo(-0.46,0)
  frameShape.lineTo(0.46,0)
  frameShape.lineTo(0.46,0.76)
  frameShape.absarc(0,0.76,0.46,0,Math.PI,false)
  frameShape.lineTo(-0.46,0)
  const frameHole = new THREE.Path()
  frameHole.moveTo(-0.365,0.1)
  frameHole.lineTo(0.365,0.1)
  frameHole.lineTo(0.365,0.76)
  frameHole.absarc(0,0.76,0.365,0,Math.PI,false)
  frameHole.lineTo(-0.365,0.1)
  frameShape.holes.push(frameHole)
  const windowFrameInstances = new THREE.InstancedMesh(
    new THREE.ExtrudeGeometry(frameShape,{depth:0.075,bevelEnabled:true,bevelSegments:1,bevelSize:0.018,bevelThickness:0.018}),
    materials.wood,180
  )
  const windowMullionInstances = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.045,0.95,0.045),materials.wood,180
  )
  for (const instances of [windowGlassInstances,windowFrameInstances,windowMullionInstances]) {
    instances.castShadow = true
    instances.receiveShadow = true
    group.add(instances)
  }
  let windowCount = 0
  const windowPosition = new THREE.Vector3()
  const windowScale = new THREE.Vector3()
  const windowQuaternion = new THREE.Quaternion()
  const windowMatrix = new THREE.Matrix4()

  function roofMesh(width, depth, rise, material = materials.roof) {
    const half = width / 2
    const eave = 0
    const geometry = new THREE.BufferGeometry()
    const positions = [
      -half, eave, -depth / 2, 0, rise, -depth / 2, 0, rise, depth / 2,
      -half, eave, -depth / 2, 0, rise, depth / 2, -half, eave, depth / 2,
      0, rise, -depth / 2, half, eave, -depth / 2, half, eave, depth / 2,
      0, rise, -depth / 2, half, eave, depth / 2, 0, rise, depth / 2,
    ]
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.computeVertexNormals()
    const roof = new THREE.Mesh(geometry, material)
    roof.material.side = THREE.DoubleSide
    roof.castShadow = true
    roof.receiveShadow = true
    return roof
  }

  function addArchWindow(x,y,z,scale) {
    if (windowCount >= windowGlassInstances.count) return
    const index = windowCount++
    windowPosition.set(x,y,z)
    windowScale.set(scale,scale,1)
    windowMatrix.compose(windowPosition,windowQuaternion,windowScale)
    windowGlassInstances.setMatrixAt(index,windowMatrix)
    windowPosition.z = z - 0.035
    windowMatrix.compose(windowPosition,windowQuaternion,windowScale)
    windowFrameInstances.setMatrixAt(index,windowMatrix)
    windowPosition.set(x,y + 0.46 * scale,z - 0.075)
    windowScale.set(scale,scale,scale)
    windowMatrix.compose(windowPosition,windowQuaternion,windowScale)
    windowMullionInstances.setMatrixAt(index,windowMatrix)
    windowScale.set(scale,scale,1)
  }

  function finishWindows() {
    for (const instances of [windowGlassInstances,windowFrameInstances,windowMullionInstances]) {
      instances.count = windowCount
      instances.instanceMatrix.needsUpdate = true
    }
  }

  function buildHouse(x, z, width, depth, height, paletteIndex, style = 0) {
    const ground = heightAt(x, z)
    const palettes = [
      { wall: 0xe9d8b6, roof: 0x904d48, trim: 0x624733 },
      { wall: 0xd9d0b6, roof: 0x526c74, trim: 0x544434 },
      { wall: 0xe0c49b, roof: 0x9b584c, trim: 0x563f34 },
      { wall: 0xc8cbb7, roof: 0x556a5c, trim: 0x4b4438 },
    ]
    const palette = palettes[paletteIndex % palettes.length]
    const wallMat = materials.stone.clone()
    wallMat.color.setHex(palette.wall)
    const roofMat = materials.roof.clone()
    roofMat.color.setHex(palette.roof)
    const woodMat = materials.wood.clone()
    woodMat.color.setHex(palette.trim)

    const base = extrudedShape([
      [-width * 0.55, 0], [width * 0.55, 0], [width * 0.55, height * 0.68],
      [0, height], [-width * 0.55, height * 0.68],
    ], depth, wallMat, 0.08)
    addMesh(base, x, ground + 0.35, z - depth / 2)

    const plinth = extrudedShape([
      [-width * 0.58, 0], [width * 0.58, 0], [width * 0.58, 0.65],
      [width * 0.45, 0.8], [-width * 0.45, 0.8], [-width * 0.58, 0.65],
    ], depth + 0.35, materials.stone, 0.05)
    addMesh(plinth, x, ground, z - depth / 2 - 0.17)

    const roof = roofMesh(width * 1.34, depth * 1.4, height * 0.43, roofMat)
    addMesh(roof, x, ground + height * 0.63 + 0.35, z)

    const eave = height * 0.68
    for (let floor = 0; floor < (height > 13 ? 2 : 1); floor++) {
      const windowY = ground + 2.5 + floor * 4
      addArchWindow(x - width * 0.23,windowY,z - depth / 2 - 0.06,0.75)
      addArchWindow(x + width * 0.23,windowY,z - depth / 2 - 0.06,0.75)
      addArchWindow(x - width * 0.23,windowY,z + depth / 2 + 0.06,0.75)
      addArchWindow(x + width * 0.23,windowY,z + depth / 2 + 0.06,0.75)
    }
    for (const side of [-1, 1]) {
      for (const front of [-1, 1]) {
        const beam = extrudedShape([
          [-0.11, 0], [0.11, 0], [0.11, height * 0.48], [0, height * 0.55], [-0.11, height * 0.48],
        ], 0.18, woodMat, 0.025)
        beam.scale.x = side
        addMesh(beam, x + side * width * 0.49, ground + 0.45, z + front * (depth / 2 + 0.03))
      }
      const crossbeam = extrudedShape([
        [-width * 0.47, 0], [width * 0.47, 0], [width * 0.47, 0.17],
        [0, 0.25], [-width * 0.47, 0.17],
      ], 0.15, woodMat, 0.02)
      addMesh(crossbeam, x, ground + eave, z + side * (depth / 2 + 0.04))
    }

    const door = extrudedShape([
      [-0.62,0],[0.62,0],[0.62,1.65],[0.48,2.02],[0,2.2],[-0.48,2.02],[-0.62,1.65],
    ], 0.11, woodMat, 0.04)
    door.scale.set(0.8, 0.95, 1)
    addMesh(door, x, ground + 0.45, z - depth / 2 - 0.12)
    const doorInset = extrudedShape([
      [-0.4,0.14],[0.4,0.14],[0.4,1.52],[0.28,1.78],[0,1.9],[-0.28,1.78],[-0.4,1.52],
    ], 0.025, materials.wood)
    doorInset.scale.set(0.8, 0.95, 1)
    addMesh(doorInset, x, ground + 0.57, z - depth / 2 - 0.25)

    const gableWindow = extrudedShape([
      [-0.4,0],[0.4,0],[0.4,0.6],[0,0.98],[-0.4,0.6],
    ], 0.04, new THREE.MeshStandardMaterial({
      color: 0xf8dca0, emissive: 0xeeb764, emissiveIntensity: 0.16, roughness: 0.35,
    }))
    gableWindow.scale.set(0.82, 0.82, 1)
    addMesh(gableWindow, x, ground + height * 0.71, z - depth / 2 - 0.055)

    if (style % 2 === 0) {
      const awning = extrudedShape([
        [-width * 0.38,0],[width * 0.38,0],[width * 0.3,0.68],[-width * 0.3,0.68],
      ], 0.12, new THREE.MeshStandardMaterial({
        color: style === 0 ? 0xb9554b : 0xd39a54, roughness: 0.82,
      }))
      awning.rotation.x = -0.16
      addMesh(awning, x, ground + 3.5, z - depth / 2 - 0.18)
      for (const side of [-1, 1]) {
        addBranch(
          new THREE.Vector3(x + side * width * 0.37, ground + 0.8, z - depth / 2 - 0.24),
          new THREE.Vector3(x + side * width * 0.37, ground + 3.7, z - depth / 2 - 0.24),
          0.11,woodMat
        )
      }
    }
  }

  const houses = [
    [-44,-30,14,13,12,0,0],[-22,-34,12,15,14,1,1],[22,-32,15,14,10,2,0],
    [48,-28,13,16,14,3,1],[-42,28,16,15,13,1,0],[-20,34,13,13,10,0,1],
    [22,30,15,15,15,2,0],[48,34,16,14,11,3,1],[54,8,13,14,16,1,0],
    [-38,8,14,13,10,2,1],
  ]
  houses.forEach((args) => buildHouse(...args))
  buildHouse(-14,84,12,11,10,2,0)
  buildHouse(14,84,13,12,11,0,1)
  finishWindows()

  function buildLantern(x,z) {
    const y = heightAt(x,z)
    const bronze = new THREE.MeshStandardMaterial({
      color:0x826342,metalness:0.72,roughness:0.34,
    })
    addBranch(
      new THREE.Vector3(x,y,z),
      new THREE.Vector3(x,y + 4.1,z),
      0.14,bronze
    )
    addBranch(
      new THREE.Vector3(x,y + 3.5,z),
      new THREE.Vector3(x + 0.66,y + 4.15,z),
      0.095,bronze
    )
    const lanternFrame = extrudedShape([
      [-0.43,0],[-0.34,-0.13],[-0.31,-0.8],[-0.15,-1.02],
      [0.15,-1.02],[0.31,-0.8],[0.34,-0.13],[0.43,0],
      [0.3,0.12],[-0.3,0.12],
    ],0.46,bronze,0.035)
    addMesh(lanternFrame,x + 0.67,y + 4.05,z - 0.23)
    const glow = new THREE.Mesh(
      new THREE.ShapeGeometry(new THREE.Shape()
        .moveTo(-0.22,-0.12).lineTo(0.22,-0.12).lineTo(0.2,-0.73)
        .lineTo(0,-0.91).lineTo(-0.2,-0.73)),
      new THREE.MeshStandardMaterial({
        color:0xffd38b,emissive:0xffa94f,emissiveIntensity:1.4,
        transparent:true,opacity:0.88,roughness:0.25,
      })
    )
    glow.position.set(x + 0.68,y + 3.95,z - 0.28)
    group.add(glow)
    const lampLight = new THREE.PointLight(0xffb865,0.8,12,2)
    lampLight.position.set(x + 0.65,y + 3.55,z)
    group.add(lampLight)
  }
  for (const z of [-34,-12,14,38]) {
    buildLantern(-7,z)
    buildLantern(7,z)
  }

  function buildMarketStall(x,z,clothColor) {
    const y = heightAt(x,z)
    const wood = materials.wood.clone()
    wood.color.setHex(0x6c4b33)
    for (const side of [-1,1]) {
      for (const front of [-1,1]) {
        addBranch(
          new THREE.Vector3(x + side * 2.2,y,z + front * 1.25),
          new THREE.Vector3(x + side * 2.2,y + 3.2,z + front * 1.25),
          0.12,wood
        )
      }
    }
    const counter = extrudedShape([
      [-2.35,0],[2.35,0],[2.35,1.15],[2.05,1.38],[-2.05,1.38],[-2.35,1.15],
    ],2.55,wood,0.04)
    addMesh(counter,x,y + 0.1,z - 1.28)
    const canopyMaterial = new THREE.MeshStandardMaterial({
      color:clothColor,roughness:0.89,side:THREE.DoubleSide,
    })
    const canopy = roofMesh(5.7,3.5,0.6,canopyMaterial)
    addMesh(canopy,x,y + 3.15,z)
    for (let stripe = -2; stripe <= 2; stripe++) {
      const valance = extrudedShape([
        [-0.48,0],[0.48,0],[0.4,-0.45],[0,-0.55],[-0.4,-0.45],
      ],0.08,new THREE.MeshStandardMaterial({
        color:stripe % 2 ? 0xf0dfbc : clothColor,roughness:0.9,
      }))
      addMesh(valance,x + stripe * 0.91,y + 2.88,z - 1.66)
    }
  }
  buildMarketStall(7,-13,0xb9564b)
  buildMarketStall(-7,-13,0x527e78)

  function buildFountain(x,z) {
    const y = heightAt(x,z)
    const stone = new THREE.MeshStandardMaterial({
      map:maps.stone,normalMap:maps.normal,color:0xd1c8ae,roughness:0.76,
    })
    const basin = new THREE.LatheGeometry([
      new THREE.Vector2(0.55,0),new THREE.Vector2(2.5,0),
      new THREE.Vector2(2.8,0.24),new THREE.Vector2(2.65,0.42),
      new THREE.Vector2(2.32,0.48),new THREE.Vector2(2.12,0.3),
      new THREE.Vector2(1.8,0.16),new THREE.Vector2(0.55,0.16),
    ],16)
    const basinMesh = new THREE.Mesh(basin,stone)
    basinMesh.position.set(x,y + 0.32,z)
    basinMesh.castShadow = true
    basinMesh.receiveShadow = true
    group.add(basinMesh)
    const pedestal = extrudedShape([
      [-0.9,0],[-0.62,0.2],[-0.52,1.6],[-0.28,1.95],
      [0.28,1.95],[0.52,1.6],[0.62,0.2],[0.9,0],
    ],0.85,stone,0.04)
    addMesh(pedestal,x,y + 0.55,z - 0.42)
    const bud = extrudedShape([
      [-0.45,0],[-0.35,0.62],[0,1.4],[0.35,0.62],[0.45,0],
    ],0.58,new THREE.MeshStandardMaterial({color:0x7f9c8d,roughness:0.62}),0.06)
    addMesh(bud,x,y + 2.25,z - 0.28)
    const waterSurface = new THREE.Mesh(
      new THREE.CircleGeometry(2.2,32),
      new THREE.MeshStandardMaterial({
        color:0x66b1b0,roughness:0.18,metalness:0.18,
        emissive:0x103f45,emissiveIntensity:0.2,
      })
    )
    waterSurface.rotation.x = -Math.PI / 2
    waterSurface.position.set(x,y + 0.75,z)
    group.add(waterSurface)
  }
  buildFountain(13,9)

  function customRockGeometry(seed) {
    const geometry = new THREE.DodecahedronGeometry(1,1)
    const position = geometry.attributes.position
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i)
      const y = position.getY(i)
      const z = position.getZ(i)
      const coordinateHash = Math.sin(
        Math.round(x * 1000) * 127.1 + Math.round(y * 1000) * 311.7 +
        Math.round(z * 1000) * 74.7 + seed * 19.19
      ) * 43758.5453
      const wobble = 0.78 + (coordinateHash - Math.floor(coordinateHash)) * 0.46
      const verticalHash = Math.sin(coordinateHash * 0.78 + 18.2) * 11317.7
      const depthHash = Math.sin(coordinateHash * 0.93 + 4.1) * 9173.4
      position.setXYZ(
        i,
        x * wobble,
        y * (0.68 + (verticalHash - Math.floor(verticalHash)) * 0.5),
        z * (0.76 + (depthHash - Math.floor(depthHash)) * 0.52)
      )
    }
    geometry.computeVertexNormals()
    return geometry
  }
  const rockMaterial = new THREE.MeshStandardMaterial({
    map:maps.stone,normalMap:maps.normal,color:0xb6aa94,roughness:0.94,
  })
  const rockRandom = seededRandom(518)
  const rockVariations = Array.from({length:8},(_,i) => new THREE.InstancedMesh(
    customRockGeometry(811 + i),rockMaterial,8
  ))
  const rockCounts = rockVariations.map(() => 0)
  const rockMatrix = new THREE.Matrix4()
  const rockPosition = new THREE.Vector3()
  const rockQuaternion = new THREE.Quaternion()
  const rockScale = new THREE.Vector3()
  rockVariations.forEach((rocks) => {
    rocks.castShadow = true
    rocks.receiveShadow = true
    group.add(rocks)
  })
  for (let i = 0; i < 38; i++) {
    const x = (rockRandom() - 0.5) * 174
    const z = (rockRandom() - 0.5) * 174
    const ground = heightAt(x,z)
    if (ground < 3 || (Math.max(Math.abs(x),Math.abs(z)) < 61 && rockRandom() > 0.15)) continue
    const variation = Math.floor(rockRandom() * rockVariations.length)
    const rocks = rockVariations[variation]
    const index = rockCounts[variation]
    if (index >= rocks.count) continue
    rockPosition.set(x,ground + 0.25,z)
    rockQuaternion.setFromEuler(new THREE.Euler(
      (rockRandom() - 0.5) * 0.2,rockRandom() * Math.PI,(rockRandom() - 0.5) * 0.2
    ))
    rockScale.set(0.6 + rockRandom() * 2,0.7 + rockRandom() * 2.1,0.7 + rockRandom() * 1.8)
    rockMatrix.compose(rockPosition,rockQuaternion,rockScale)
    rocks.setMatrixAt(index,rockMatrix)
    rockCounts[variation]++
  }
  rockVariations.forEach((rocks,index) => {
    rocks.count = rockCounts[index]
    rocks.instanceMatrix.needsUpdate = true
  })

  const pathGeometry = new THREE.BufferGeometry()
  const pathPositions = []
  const pathUvs = []
  const pathIndices = []
  const pathRows = 156
  const pathColumns = 8
  const pathStart = -74
  const pathEnd = 92
  for (let row = 0; row <= pathRows; row++) {
    const v = row / pathRows
    const z = pathStart + (pathEnd - pathStart) * v
    const center = Math.sin(z * 0.045) * 0.7
    const width = 5.5 + Math.sin(z * 0.13) * 0.35
    for (let column = 0; column <= pathColumns; column++) {
      const u = column / pathColumns
      const x = center + (u - 0.5) * width
      pathPositions.push(x,heightAt(x,z) + 0.13,z)
      pathUvs.push(u * 1.7,v * 24)
      if (row < pathRows && column < pathColumns) {
        const a = row * (pathColumns + 1) + column
        const b = a + pathColumns + 1
        pathIndices.push(a,b,a + 1,b,b + 1,a + 1)
      }
    }
  }
  pathGeometry.setAttribute('position',new THREE.Float32BufferAttribute(pathPositions,3))
  pathGeometry.setAttribute('uv',new THREE.Float32BufferAttribute(pathUvs,2))
  pathGeometry.setIndex(pathIndices)
  pathGeometry.computeVertexNormals()
  const pathTexture = maps.dirt.clone()
  pathTexture.repeat.set(1,1)
  const footpath = new THREE.Mesh(pathGeometry,new THREE.MeshStandardMaterial({
    map:pathTexture,normalMap:maps.normal,roughnessMap:maps.roughness,
    color:0xf4e1b8,roughness:0.98,
  }))
  footpath.receiveShadow = true
  group.add(footpath)

  function buildRuinArch(x,z) {
    const y = heightAt(x,z)
    const ruinStone = materials.stone.clone()
    ruinStone.color.setHex(0x958d79)
    for (const side of [-1,1]) {
      const pillar = extrudedShape([
        [-0.8,0],[-0.58,0.22],[-0.63,5.4],[-0.92,5.8],[-1.16,5.4],[-1.11,0.22],
      ],1.2,ruinStone,0.045)
      addMesh(pillar,x + side * 3.3,y,z - 0.6)
      const crack = extrudedShape([
        [-0.32,0],[-0.08,0.2],[0.08,1.3],[-0.16,2.1],[0.12,3.2],
        [-0.04,4.6],[0.26,5.2],[0.43,5.05],[0.2,3.15],[0.4,2.08],
        [0.18,1.23],[0.07,0.15],
      ],0.045,new THREE.MeshStandardMaterial({color:0x665f53,roughness:1}))
      addMesh(crack,x + side * 3.3,y + 0.25,z - 0.66)
    }
    const lintel = extrudedShape([
      [-4.2,0],[-4.35,0.35],[-4.05,1.5],[-3.52,1.2],[-2.7,1.43],
      [-1.9,1.18],[-0.7,1.55],[0.5,1.2],[1.8,1.44],[2.5,1.12],
      [3.35,1.48],[4.1,1.22],[4.28,0],
    ],1.25,ruinStone,0.05)
    addMesh(lintel,x,y + 5.15,z - 0.62)
  }
  buildRuinArch(-29,72)
  buildRuinArch(68,-53)

  function castleTower(x, z, radius, height, tint) {
    const towerMaterial = materials.stone.clone()
    towerMaterial.color.setHex(tint)
    const sides = 9
    const profile = [
      [radius * 0.92, 0], [radius, 1.3], [radius * 0.86, height * 0.58],
      [radius * 1.08, height * 0.62], [radius * 0.94, height * 0.7],
      [radius * 0.94, height],
    ]
    const points = []
    const indices = []
    for (const [r, y] of profile) {
      for (let i = 0; i < sides; i++) {
        const angle = i / sides * Math.PI * 2
        points.push(Math.cos(angle) * r, y, Math.sin(angle) * r)
      }
    }
    for (let ring = 0; ring < profile.length - 1; ring++) {
      for (let i = 0; i < sides; i++) {
        const a = ring * sides + i
        const b = ring * sides + (i + 1) % sides
        const c = (ring + 1) * sides + i
        const d = (ring + 1) * sides + (i + 1) % sides
        indices.push(a, b, c, b, d, c)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const tower = new THREE.Mesh(geometry, towerMaterial)
    tower.castShadow = true
    tower.receiveShadow = true
    addMesh(tower, x, heightAt(x, z), z)

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.82, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshStandardMaterial({ color: 0x557b7f, roughness: 0.68, metalness: 0.08 })
    )
    cap.scale.set(1, 1.15, 1)
    cap.position.set(x, heightAt(x, z) + height, z)
    cap.castShadow = true
    group.add(cap)
  }

  function buildCastle() {
    const x = 72
    const z = 72
    const baseY = heightAt(x, z)
    const wallMat = materials.stone.clone()
    wallMat.color.setHex(0xc3c8b6)
    const mainWall = extrudedShape([
      [-15,0], [15,0], [15,15], [11,17], [-11,17], [-15,15],
    ], 16, wallMat, 0.1)
    addMesh(mainWall, x, baseY, z - 8)
    const keep = extrudedShape([
      [-8,0],[8,0],[8,19],[5,23],[-5,23],[-8,19],
    ], 14, wallMat, 0.08)
    addMesh(keep, x, baseY, z + 4)
    for (const side of [-1,1]) {
      for (const front of [-1,1]) {
        castleTower(x + side * 13, z + front * 8, 4.2, 23, 0xc5c9b7)
      }
    }
    for (let i = -5; i <= 5; i++) {
      const battlement = extrudedShape([
        [-0.75,0],[0.75,0],[0.75,1.65],[-0.75,1.65],
      ], 0.8, wallMat, 0.035)
      addMesh(battlement, x + i * 2.5, baseY + 17, z - 8.2)
    }
    const arch = extrudedShape([
      [-4.2,0],[4.2,0],[4.2,7],[3.2,8.7],[1.8,9.7],[0,10.1],
      [-1.8,9.7],[-3.2,8.7],[-4.2,7],
    ], 0.45, materials.wood, 0.07)
    addMesh(arch, x, baseY, z - 8.4)
    const gate = extrudedShape([
      [-2.35,0],[2.35,0],[2.35,5.6],[1.7,7],[0,7.7],[-1.7,7],[-2.35,5.6],
    ], 0.12, materials.wood)
    addMesh(gate, x, baseY + 0.2, z - 8.9)
  }
  function buildVillageGate() {
    const z = 72
    const ground = heightAt(0,z)
    const timber = materials.wood.clone()
    timber.color.setHex(0xf2d2a0)
    const paleTimber = materials.wood.clone()
    paleTimber.color.setHex(0xf6d697)
    for (const side of [-1,1]) {
      const footing = extrudedShape([
        [-0.95,0],[-0.72,0.18],[-0.66,0.72],[0.66,0.72],[0.72,0.18],[0.95,0],
      ],1.55,materials.stone,0.06)
      addMesh(footing,side * 5.1,ground,z - 0.78)
      const post = extrudedShape([
        [-0.62,0],[-0.48,0.24],[-0.54,6.35],[-0.72,6.68],
        [0.72,6.68],[0.54,6.35],[0.48,0.24],[0.62,0],
      ],0.9,timber,0.045)
      addMesh(post,side * 5.1,ground + 0.65,z - 0.45)
      const brace = taperedBranch(
        new THREE.Vector3(side * 4.7,ground + 5.9,z - 0.5),
        new THREE.Vector3(side * 2.6,ground + 8.2,z - 0.5),
        0.2,timber,8
      )
      group.add(brace)
    }
    const crossbeam = extrudedShape([
      [-6.6,0],[-6.9,0.25],[-6.55,1.15],[-5.9,0.94],
      [0,1.2],[5.9,0.94],[6.55,1.15],[6.9,0.25],[6.6,0],
    ],1.05,timber,0.045)
    addMesh(crossbeam,0,ground + 7.1,z - 0.58)
    const roof = roofMesh(14.2,4.1,2.15,materials.roof.clone())
    addMesh(roof,0,ground + 8.05,z - 0.65)
    const crest = extrudedShape([
      [-0.8,0],[-0.42,0.46],[0,0.98],[0.42,0.46],[0.8,0],
      [0.42,-0.28],[0,-0.68],[-0.42,-0.28],
    ],0.28,paleTimber,0.035)
    addMesh(crest,0,ground + 9.1,z - 2.35)
    const sign = extrudedShape([
      [-1.4,0],[-1.25,1.1],[0,1.42],[1.25,1.1],[1.4,0],[0,0.18],
    ],0.18,timber,0.045)
    addMesh(sign,0,ground + 5.25,z - 1.08)
    for (let plank = -2; plank <= 2; plank++) {
      const mark = extrudedShape([
        [-0.045,0],[-0.015,0.48],[0.045,0.48],[0.015,0],
      ],0.045,paleTimber,0.01)
      addMesh(mark,plank * 0.28,ground + 5.55,z - 1.3)
    }
  }
  buildVillageGate()

  function makeCobbleMaterial() {
    return new THREE.MeshStandardMaterial({
      map: maps.stone, roughnessMap: maps.roughness,
      color: 0xe4dcc8, roughness: 0.88,
    })
  }
  const cobbleMaterial = makeCobbleMaterial()
  const cobbleGeometries = [0,1,2,3].map((i) => createCobbleGeometry(311 + i))
  const roadLayouts = [
    { axis: 'x', fixed: 0, min: -62, max: 62, width: 8 },
    { axis: 'z', fixed: 0, min: -62, max: 62, width: 8 },
    { axis: 'z', fixed: 34, min: -62, max: 62, width: 4 },
  ]
  const roadRandom = seededRandom(105)
  const cobbleInstances = cobbleGeometries.map((geometry) => {
    const instances = new THREE.InstancedMesh(geometry, cobbleMaterial, 6000)
    instances.castShadow = false
    instances.receiveShadow = true
    group.add(instances)
    return instances
  })
  const cobbleCounts = [0,0,0,0]
  const cobbleMatrix = new THREE.Matrix4()
  const cobblePosition = new THREE.Vector3()
  const cobbleQuaternion = new THREE.Quaternion()
  const cobbleScale = new THREE.Vector3()
  for (const road of roadLayouts) {
    for (let along = road.min; along < road.max; along += 0.68) {
      if (road.axis === 'z' && road.fixed === 0) continue
      for (let across = -road.width / 2; across < road.width / 2; across += 0.68) {
        const jitter = (roadRandom() - 0.5) * 0.12
        const x = road.axis === 'x' ? along + jitter : road.fixed + across + jitter
        const z = road.axis === 'x' ? road.fixed + across + jitter : along + jitter
        const variant = Math.floor(roadRandom() * cobbleInstances.length)
        const cobble = cobbleInstances[variant]
        const instanceIndex = cobbleCounts[variant]
        if (instanceIndex >= cobble.count) continue
        const scale = 0.8 + roadRandom() * 0.25
        cobblePosition.set(x, heightAt(x, z) + 0.07, z)
        cobbleQuaternion.setFromAxisAngle(new THREE.Vector3(0,1,0), roadRandom() * Math.PI)
        cobbleScale.set(scale,0.7 + roadRandom() * 0.45,scale)
        cobbleMatrix.compose(cobblePosition,cobbleQuaternion,cobbleScale)
        cobble.setMatrixAt(instanceIndex,cobbleMatrix)
        cobbleCounts[variant]++
      }
    }
  }
  cobbleInstances.forEach((instances,index) => {
    instances.count = cobbleCounts[index]
    instances.instanceMatrix.needsUpdate = true
  })

  const bridgeMaterial = materials.wood.clone()
  const bridge = new THREE.Group()
  for (let i = -2; i <= 2; i++) {
    const plank = extrudedShape([
      [-9.2,0],[9.2,0],[9.2,0.2],[-9.2,0.2],
    ], 0.68, bridgeMaterial, 0.03)
    plank.position.set(0, 0, i * 0.76)
    bridge.add(plank)
  }
  for (const side of [-1,1]) {
    const rail = taperedBranch(
      new THREE.Vector3(-9.2, 1.45, side * 2.25),
      new THREE.Vector3(9.2, 1.45, side * 2.25),
      0.16,
      bridgeMaterial
    )
    bridge.add(rail)
    for (let i = -8; i <= 8; i += 2) {
      const post = taperedBranch(
        new THREE.Vector3(i * 1.08, 0, side * 2.25),
        new THREE.Vector3(i * 1.08, 1.5, side * 2.25),
        0.14,
        bridgeMaterial
      )
      bridge.add(post)
    }
  }
  bridge.position.set(-72, heightAt(-72, 0) + 0.35, 0)
  group.add(bridge)

  const waterMaterial = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      sunDirection: { value: new THREE.Vector3(-0.45, 0.74, 0.32).normalize() },
    },
    vertexShader: `
      uniform float time;
      varying vec3 vWorldPosition;
      varying vec3 vNormal;
      varying vec2 vUv;
      void main() {
        vec3 p = position;
        p.z += sin(p.x * 1.9 + p.y * 0.22 + time * 0.8) * 0.055;
        p.z += sin(p.y * 1.4 - time * 0.55) * 0.035;
        vec4 worldPosition = modelMatrix * vec4(p, 1.0);
        vWorldPosition = worldPosition.xyz;
        vNormal = normalize(normalMatrix * normal);
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform vec3 sunDirection;
      varying vec3 vWorldPosition;
      varying vec3 vNormal;
      varying vec2 vUv;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPosition);
        float fresnel = pow(1.0 - max(dot(viewDir, normalize(vNormal)), 0.0), 3.0);
        float wave = sin(vUv.x * 95.0 + time * 1.8) * sin(vUv.y * 23.0 - time);
        vec3 color = mix(vec3(0.035,0.25,0.31), vec3(0.19,0.57,0.57), 0.34 + wave * 0.08);
        float sparkle = pow(max(dot(reflect(-sunDirection, normalize(vNormal)), viewDir), 0.0), 80.0);
        color += vec3(1.0,0.84,0.59) * sparkle * 1.25;
        color = mix(color, vec3(0.67,0.78,0.76), fresnel * 0.4);
        gl_FragColor = vec4(color, 0.94);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  })
  const waterGeometry = new THREE.PlaneGeometry(19, 165, 48, 180)
  const river = new THREE.Mesh(waterGeometry, waterMaterial)
  river.rotation.x = -Math.PI / 2
  river.position.set(-72, heightAt(-72, 0) + 0.05, 0)
  river.receiveShadow = true
  group.add(river)

  const windShaders = []
  function windMaterial(color, roughness = 0.86) {
    return new THREE.MeshStandardMaterial({
      color, roughness, side: THREE.DoubleSide,
      onBeforeCompile(shader) {
        shader.uniforms.windTime = { value: 0 }
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float windTime;')
          .replace('#include <begin_vertex>', `
            #include <begin_vertex>
            float leafWindWeight = clamp(position.y, 0.0, 0.75);
            vec3 leafAnchor = instanceMatrix[3].xyz;
            transformed.x += sin(windTime * 1.1 + leafAnchor.x * 0.18 + leafAnchor.z * 0.13) * leafWindWeight * 0.22;
            transformed.z += cos(windTime * 0.82 + leafAnchor.x * 0.12) * leafWindWeight * 0.12;
          `)
        windShaders.push(shader)
      },
    })
  }
  const leafMaterials = [
    windMaterial(0x79a65e,0.82),
    windMaterial(0xa8b966,0.86),
    windMaterial(0x477e65,0.9),
    windMaterial(0x658e4f,0.85),
  ]
  const leafGeometry = createLeafGeometry()
  const bladeGeometry = createBladeGeometry()
  const foliageGroups = leafMaterials.map((material) => {
    const instances = new THREE.InstancedMesh(leafGeometry, material, 2600)
    instances.castShadow = false
    instances.receiveShadow = true
    group.add(instances)
    return instances
  })
  const foliageCounts = [0,0,0,0]
  const canopyGeometry = createCanopyGeometry(2.4)
  const canopyGroups = leafMaterials.map((material) => {
    const instances = new THREE.InstancedMesh(canopyGeometry,material,120)
    instances.castShadow = true
    instances.receiveShadow = true
    group.add(instances)
    return instances
  })
  const canopyCounts = [0,0,0,0]
  const trees = [
    [-14,48,'oak'],[14,50,'gold'],[-18,65,'pine'],[18,68,'oak'],
    [-53,-52,'oak'],[-57,-28,'pine'],[-51,17,'gold'],[-55,48,'oak'],[-25,-59,'pine'],
    [20,-58,'gold'],[53,-51,'oak'],[59,-18,'pine'],[59,47,'gold'],[47,57,'oak'],
    [-20,59,'pine'],[18,20,'oak'],[42,20,'gold'],[-66,-42,'pine'],[-78,-17,'gold'],
    [-84,19,'oak'],[-74,41,'pine'],[70,-47,'gold'],[81,-19,'oak'],[82,22,'pine'],
    [75,49,'gold'],[30,65,'oak'],[-42,69,'gold'],[58,68,'pine'],[-15,-76,'oak'],
    [15,-79,'gold'],[-50,-80,'pine'],[48,-83,'oak'],
    [-25,76,'oak'],[26,77,'gold'],[-32,38,'pine'],[34,45,'oak'],
    [-25,48,'oak'],[25,51,'gold'],[-30,72,'pine'],[31,73,'oak'],
  ]
  const treeRandom = seededRandom(1941)
  const barkMaterials = [
    new THREE.MeshStandardMaterial({ map: maps.wood, normalMap: maps.normal, color: 0xe2c492, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ map: maps.wood, normalMap: maps.normal, color: 0xd4b889, roughness: 0.92 }),
  ]
  for (let treeIndex = 0; treeIndex < trees.length; treeIndex++) {
    const [x, z, species] = trees[treeIndex]
    const scale = 0.82 + treeRandom() * 0.68
    const groundY = heightAt(x, z)
    const bark = barkMaterials[treeIndex % barkMaterials.length]
    const trunkHeight = (species === 'pine' ? 8.6 : 6.3) * scale
    addBranch(
      new THREE.Vector3(x, groundY, z),
      new THREE.Vector3(x + (treeRandom() - 0.5) * 1.2, groundY + trunkHeight, z + (treeRandom() - 0.5) * 1.2),
      0.64 * scale,
      bark
    )
    const branchCount = species === 'pine' ? 5 : 7
    for (let branch = 0; branch < branchCount; branch++) {
      const y = groundY + trunkHeight * (0.42 + branch / branchCount * 0.55)
      const angle = branch * 2.399 + treeRandom() * 0.3
      const length = (species === 'pine' ? 2.6 : 3.6) * scale * (0.7 + treeRandom() * 0.35)
      const start = new THREE.Vector3(x, y, z)
      const end = new THREE.Vector3(
        x + Math.cos(angle) * length,
        y + length * (species === 'pine' ? 0.32 : 0.53),
        z + Math.sin(angle) * length
      )
      addBranch(start,end,0.24 * scale,bark)
      if (species === 'pine') {
        for (let layer = 0; layer < 3; layer++) {
          const leafIndex = (treeIndex + layer) % leafMaterials.length
          const instance = foliageGroups[leafIndex]
          const matrix = new THREE.Matrix4()
          const position = new THREE.Vector3(
            x + Math.cos(angle) * (length * (0.45 + layer * 0.18)),
            y + layer * 0.92,
            z + Math.sin(angle) * (length * (0.45 + layer * 0.18))
          )
          const rotation = new THREE.Euler(
            -0.4 - treeRandom() * 0.5,
            angle + treeRandom(),
            (treeRandom() - 0.5) * 0.8
          )
          const size = new THREE.Vector3(scale * 2.4, scale * 3.1, scale * 2.2)
          matrix.compose(position, new THREE.Quaternion().setFromEuler(rotation), size)
          if (foliageCounts[leafIndex] < instance.count) instance.setMatrixAt(foliageCounts[leafIndex]++, matrix)
        }
      } else {
        const leafIndex = species === 'gold' ? 1 : treeIndex % leafMaterials.length
        const instance = foliageGroups[leafIndex]
        for (let leaf = 0; leaf < 26; leaf++) {
          const theta = treeRandom() * Math.PI * 2
          const phi = Math.acos(2 * treeRandom() - 1)
          const position = new THREE.Vector3(
            end.x + Math.sin(phi) * Math.cos(theta) * length * 0.62,
            end.y + Math.cos(phi) * length * 0.55,
            end.z + Math.sin(phi) * Math.sin(theta) * length * 0.62
          )
          const rotation = new THREE.Euler(treeRandom() * 1.3, theta, (treeRandom() - 0.5) * 0.8)
          const size = new THREE.Vector3(scale * 1.15, scale * (1.2 + treeRandom() * 0.6), scale * 0.85)
          const matrix = new THREE.Matrix4().compose(position, new THREE.Quaternion().setFromEuler(rotation), size)
          if (foliageCounts[leafIndex] < instance.count) instance.setMatrixAt(foliageCounts[leafIndex]++, matrix)
        }
      }
      const canopyIndex = species === 'gold' ? 1 : species === 'pine' ? 2 : treeIndex % leafMaterials.length
      const canopyCount = species === 'pine' ? 2 : 3
      for (let cluster = 0; cluster < canopyCount; cluster++) {
        const angle = cluster * 2.4 + treeRandom() * 0.7
        const position = new THREE.Vector3(
          x + Math.cos(angle) * scale * 1.25,
          groundY + trunkHeight * (0.78 + treeRandom() * 0.08),
          z + Math.sin(angle) * scale * 1.1
        )
        const size = new THREE.Vector3(
          scale * (3.4 + treeRandom() * 0.45),
          scale * (2.7 + treeRandom() * 0.5),
          scale * (3.1 + treeRandom() * 0.45)
        )
        const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),angle)
        const matrix = new THREE.Matrix4().compose(position,rotation,size)
        if (canopyCounts[canopyIndex] < canopyGroups[canopyIndex].count) {
          canopyGroups[canopyIndex].setMatrixAt(canopyCounts[canopyIndex]++,matrix)
        }
      }
    }
  }
  branchInstances.count = branchCount
  branchInstances.instanceMatrix.needsUpdate = true
  if (branchInstances.instanceColor) branchInstances.instanceColor.needsUpdate = true
  foliageGroups.forEach((instances, index) => {
    instances.count = foliageCounts[index]
    instances.instanceMatrix.needsUpdate = true
  })
  canopyGroups.forEach((instances,index) => {
    instances.count = canopyCounts[index]
    instances.instanceMatrix.needsUpdate = true
  })

  const grassMaterial = new THREE.MeshStandardMaterial({
    color: 0x92b56b, roughness: 0.92, side: THREE.DoubleSide,
    onBeforeCompile(shader) {
      shader.uniforms.windTime = { value: 0 }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float windTime;')
        .replace('#include <begin_vertex>', `
          #include <begin_vertex>
          float windWeight = clamp(position.y, 0.0, 1.0);
          transformed.x += sin(windTime * 1.25 + instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.11) * windWeight * 0.14;
          transformed.z += cos(windTime * 0.9 + instanceMatrix[3].x * 0.12) * windWeight * 0.1;
        `)
      grassMaterial.userData.shader = shader
    },
  })
  grassMaterial.color.setHex(0x93b774)
  const grass = new THREE.InstancedMesh(bladeGeometry, grassMaterial, 10500)
  grass.castShadow = false
  grass.receiveShadow = true
  const grassRandom = seededRandom(202)
  const matrix = new THREE.Matrix4()
  const grassCount = 10500
  for (let i = 0; i < grassCount; i++) {
    const meadowPatch = i < 4500
    const meadowSide = grassRandom() < 0.5 ? -1 : 1
    const x = meadowPatch
      ? meadowSide * (3.5 + grassRandom() * 14)
      : (grassRandom() - 0.5) * 178
    const z = meadowPatch
      ? 8 + grassRandom() * 70
      : (grassRandom() - 0.5) * 178
    const roadClear = Math.abs(x) < 5.7 || Math.abs(z) < 5.7 ||
      Math.abs(x - 34) < 3.7 || Math.abs(x + 72) < 11
    const hill = heightAt(x, z)
    const city = Math.max(Math.abs(x), Math.abs(z)) < 58
    const besidePath = z > 8 && z < 78 && Math.abs(x) > 5.7 && Math.abs(x) < 18
    if (roadClear || (city && !besidePath && grassRandom() > 0.18) || hill > 25) {
      matrix.makeScale(0, 0, 0)
      grass.setMatrixAt(i, matrix)
      continue
    }
    const height = 0.55 + grassRandom() * 0.9
    const position = new THREE.Vector3(x, hill + 0.02, z)
    const rotation = new THREE.Euler((grassRandom() - 0.5) * 0.2, grassRandom() * Math.PI, (grassRandom() - 0.5) * 0.12)
    matrix.compose(position, new THREE.Quaternion().setFromEuler(rotation), new THREE.Vector3(0.7 + grassRandom() * 1.2, height, 0.65 + grassRandom() * 0.7))
    grass.setMatrixAt(i, matrix)
  }
  group.add(grass)

  const flowerMaterials = [
    new THREE.MeshStandardMaterial({ color: 0xf4efdb, roughness: 0.8, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0xf5d968, roughness: 0.82, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0xe4a7c7, roughness: 0.82, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0xbcc8ee, roughness: 0.82, side: THREE.DoubleSide }),
  ]
  const flowerGeometry = createFlowerGeometry()
  const flowerInstances = flowerMaterials.map((material) => {
    const instance = new THREE.InstancedMesh(flowerGeometry, material, 200)
    instance.castShadow = false
    group.add(instance)
    return instance
  })
  const flowerCounters = [0,0,0]
  for (let i = 0; i < 720; i++) {
    const meadowPatch = i < 480
    const side = treeRandom() < 0.5 ? -1 : 1
    const x = meadowPatch
      ? side * (4.1 + treeRandom() * 10)
      : (treeRandom() - 0.5) * 125
    const z = meadowPatch
      ? 12 + treeRandom() * 64
      : (treeRandom() - 0.5) * 155
    if (!meadowPatch && (Math.abs(x) < 11 || Math.abs(z) < 11 || Math.abs(x + 72) < 14)) continue
    const kind = i % flowerInstances.length
    const flower = flowerInstances[kind]
    const position = new THREE.Vector3(x, heightAt(x, z) + 0.05, z)
    const angle = treeRandom() * Math.PI * 2
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(0,angle,0))
    const size = new THREE.Vector3(0.72 + treeRandom() * 0.3,0.72 + treeRandom() * 0.3,0.72 + treeRandom() * 0.3)
    flower.setMatrixAt(flowerCounters[kind]++, new THREE.Matrix4().compose(position, rotation, size))
  }
  flowerInstances.forEach((instance, index) => {
    instance.count = flowerCounters[index]
    instance.instanceMatrix.needsUpdate = true
  })

  const cliffMaterial = materials.stone.clone()
  cliffMaterial.color.setHex(0xa4967f)
  function createRidge(x, z, width, height, seed) {
    const random = seededRandom(seed)
    const count = 13
    const positions = []
    const indices = []
    for (let layer = 0; layer < 4; layer++) {
      for (let i = 0; i <= count; i++) {
        const t = i / count
        const px = x + (t - 0.5) * width
        const py = heightAt(px, z) + layer * height / 3 + Math.sin(t * Math.PI * 3 + seed) * 1.4
        const pz = z + Math.sin(t * Math.PI * 2 + seed) * 2.5 + (random() - 0.5) * 0.35
        positions.push(px, py, pz)
      }
    }
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < count; i++) {
        const a = layer * (count + 1) + i
        const b = a + count + 1
        indices.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const ridge = new THREE.Mesh(geometry, cliffMaterial)
    ridge.material.side = THREE.DoubleSide
    ridge.castShadow = true
    ridge.receiveShadow = true
    group.add(ridge)
  }
  createRidge(-75, -75, 42, 18, 31)
  createRidge(77, -70, 52, 21, 52)
  createRidge(-81, 57, 39, 19, 72)
  createRidge(82, 55, 48, 16, 103)
  createRidge(0, -91, 55, 22, 125)

  const particles = new THREE.BufferGeometry()
  const particlePositions = []
  const particlePhases = []
  const particleRandom = seededRandom(317)
  for (let i = 0; i < 120; i++) {
    particlePositions.push(
      (particleRandom() - 0.5) * 165,
      1 + particleRandom() * 16,
      (particleRandom() - 0.5) * 165
    )
    particlePhases.push(particleRandom() * Math.PI * 2)
  }
  particles.setAttribute('position', new THREE.Float32BufferAttribute(particlePositions, 3))
  const motes = new THREE.Points(
    particles,
    new THREE.PointsMaterial({ color: 0xffe7ad, size: 0.12, transparent: true, opacity: 0.62, sizeAttenuation: true })
  )
  group.add(motes)

  function setQuality(quality) {
    const grassCounts = { low: 1800, medium: 5500, high: grassCount }
    grass.count = grassCounts[quality] || grassCount
    const foliageCount = quality === 'low' ? 900 : quality === 'medium' ? 1800 : 2600
    foliageGroups.forEach((instances, index) => {
      instances.count = Math.min(foliageCounts[index], foliageCount)
    })
    canopyGroups.forEach((instances,index) => {
      const canopyQuality = quality === 'low' ? 0.75 : quality === 'medium' ? 0.9 : 1
      instances.count = Math.floor(canopyCounts[index] * canopyQuality)
    })
    maps.turf.anisotropy = quality === 'low' ? 2 : quality === 'medium' ? 4 : 8
    maps.stone.anisotropy = maps.turf.anisotropy
  }

  function update(time) {
    waterMaterial.uniforms.time.value = time
    const wind = grassMaterial.userData.shader
    if (wind) wind.uniforms.windTime.value = time
    windShaders.forEach((shader) => { shader.uniforms.windTime.value = time })
    for (let i = 0; i < particlePositions.length / 3; i++) {
      const index = i * 3
      particlePositions[index] += Math.sin(time * 0.16 + particlePhases[i]) * 0.008
      particlePositions[index + 1] += Math.sin(time * 0.5 + particlePhases[i]) * 0.006
      particlePositions[index + 2] += Math.cos(time * 0.2 + particlePhases[i]) * 0.007
      if (particlePositions[index + 1] > 20) particlePositions[index + 1] = 1
    }
    particles.attributes.position.needsUpdate = true
    sun.shadow.camera.updateProjectionMatrix()
  }

  return { group, heightAt, setQuality, update }
}
