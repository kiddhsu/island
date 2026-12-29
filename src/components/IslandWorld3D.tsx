import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Float, Line, OrbitControls } from '@react-three/drei'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { ISLANDS, islandPosition, type IslandMeta } from '../data/islands'
import { playSfx } from '../lib/sfx'
import { BOSS_UNLOCK_STARS } from '../lib/progress'
import { ThreeToneBox } from './ThreeToneMaterial'
import * as THREE from 'three'

type TimeMode = 'dawn' | 'day' | 'dusk' | 'night'

const TIME_PRESETS: Record<
  TimeMode,
  { label: string; sun: [number, number, number]; amb: number; fog: string; bg: string }
> = {
  dawn: {
    label: '清晨',
    sun: [5, 6, 5],
    amb: 0.88,
    fog: '#f0d8d0',
    bg: '#e8cfc8',
  },
  day: {
    label: '白天',
    sun: [6, 8, 4],
    amb: 0.95,
    fog: '#d4dce8',
    bg: '#b8c9e0',
  },
  dusk: {
    label: '黃昏',
    sun: [-4, 5, 5],
    amb: 0.78,
    fog: '#e8c4b0',
    bg: '#d9a890',
  },
  night: {
    label: '夜晚',
    sun: [-2, 7, -3],
    amb: 0.55,
    fog: '#3a3558',
    bg: '#2a2648',
  },
}

/** 等軸測視角：對準第一島（注音島）外側，一進地圖就先看到 01 */
const ISO_HEIGHT = 9.2
const ISO_RADIUS = 9.2 * Math.SQRT2 // 等同舊 [9.2, 9.2, 9.2] 的水平距離
const FIRST_ISLAND_RAD = ((ISLANDS[0]?.angle ?? 210) * Math.PI) / 180
const ISO_POS: [number, number, number] = [
  Math.cos(FIRST_ISLAND_RAD) * ISO_RADIUS,
  ISO_HEIGHT,
  Math.sin(FIRST_ISLAND_RAD) * ISO_RADIUS,
]
const ISO_TARGET: [number, number, number] = [0, 0.4, 0]
const FRUSTUM = 8.4
const LABEL_Y = 1.95
/** 同時展開的標籤數（含選中會強制展開） */
const MAX_EXPANDED_LABELS = 4
const FOCUS_FRAMES = 48

const ISLAND_INDEX = Object.fromEntries(
  ISLANDS.map((island, i) => [island.id, String(i + 1).padStart(2, '0')]),
) as Record<string, string>

function ToneMat({ color }: { color: string }) {
  return (
    <meshStandardMaterial color={color} flatShading roughness={0.84} metalness={0.02} />
  )
}

function ThemeDecor({
  id,
  top,
  left,
}: {
  id: IslandMeta['id']
  top: string
  left: string
}) {
  if (id === 'zhuyin') {
    return (
      <ThreeToneBox
        args={[0.22, 0.22, 0.22]}
        position={[0.26, 1.08, 0.1]}
        rotation={[0, Math.PI / 5, 0]}
        top={top}
        left={left}
        right={left}
      />
    )
  }
  if (id === 'chars') {
    return (
      <ThreeToneBox
        args={[0.26, 0.32, 0.08]}
        position={[-0.22, 1.08, 0.1]}
        rotation={[0, 0.3, 0]}
        top={top}
        left={left}
        right={left}
      />
    )
  }
  if (id === 'reading') {
    return (
      <ThreeToneBox
        args={[0.34, 0.08, 0.26]}
        position={[0.26, 0.98, -0.08]}
        rotation={[0.15, 0.35, 0]}
        top={top}
        left={left}
        right={left}
      />
    )
  }
  if (id === 'number') {
    return (
      <mesh position={[0, 1.2, 0]} rotation={[0, Math.PI / 4, 0]}>
        <octahedronGeometry args={[0.2, 0]} />
        <ToneMat color={left} />
      </mesh>
    )
  }
  if (id === 'measure') {
    return (
      <mesh position={[0, 1.18, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.16, 0.16, 0.05, 6]} />
        <ToneMat color={top} />
      </mesh>
    )
  }
  if (id === 'safety') {
    return (
      <mesh position={[0, 1.15, 0]}>
        <coneGeometry args={[0.14, 0.32, 4]} />
        <ToneMat color={left} />
      </mesh>
    )
  }
  if (id === 'nature') {
    return (
      <>
        <mesh position={[-0.22, 1.05, 0.08]}>
          <coneGeometry args={[0.18, 0.4, 4]} />
          <ToneMat color={left} />
        </mesh>
        <mesh position={[0.2, 0.98, -0.12]}>
          <coneGeometry args={[0.15, 0.34, 4]} />
          <ToneMat color={top} />
        </mesh>
      </>
    )
  }
  if (id === 'health') {
    return (
      <mesh position={[0.12, 1.08, 0.08]}>
        <cylinderGeometry args={[0.1, 0.1, 0.32, 6]} />
        <ToneMat color={left} />
      </mesh>
    )
  }
  if (id === 'selfcare') {
    return (
      <ThreeToneBox
        args={[0.3, 0.2, 0.2]}
        position={[0, 1.05, 0.12]}
        rotation={[0, 0.25, 0]}
        top={top}
        left={left}
        right={left}
      />
    )
  }
  if (id === 'go') {
    return (
      <>
        <ThreeToneBox
          args={[0.4, 0.07, 0.4]}
          position={[0, 0.98, 0]}
          rotation={[0, Math.PI / 6, 0]}
          top={top}
          left={left}
          right={left}
        />
        <mesh position={[-0.07, 1.05, 0.04]}>
          <cylinderGeometry args={[0.07, 0.07, 0.04, 8]} />
          <ToneMat color="#3a3f4a" />
        </mesh>
        <mesh position={[0.09, 1.05, -0.05]}>
          <cylinderGeometry args={[0.07, 0.07, 0.04, 8]} />
          <ToneMat color="#f4f1ea" />
        </mesh>
      </>
    )
  }
  return (
    <ThreeToneBox
      args={[0.22, 0.22, 0.22]}
      position={[0.1, 1.12, 0]}
      rotation={[0, Math.PI / 5, 0]}
      top={top}
      left={left}
      right={left}
    />
  )
}

function IslandMesh({
  island,
  selected,
  onSelect,
  reduceMotion,
}: {
  island: IslandMeta
  selected: boolean
  onSelect: () => void
  reduceMotion: boolean
}) {
  const pos = useMemo(() => islandPosition(island), [island])
  const top = island.soft
  const left = island.accent
  const right = island.deep
  const stoneTop = '#ebe3d6'
  const stoneLeft = '#d4c4a8'
  const stoneRight = '#a89070'

  const body = (
    <group
      position={pos}
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'default'
      }}
    >
      <mesh position={[0, -0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.15, 6]} />
        <meshBasicMaterial color={left} transparent opacity={0.18} />
      </mesh>
      <ThreeToneBox
        args={[1.7, 0.28, 1.7]}
        position={[0, 0.12, 0]}
        top={stoneTop}
        left={stoneLeft}
        right={stoneRight}
        receiveShadow
      />
      <ThreeToneBox
        args={[1.25, 0.36, 1.25]}
        position={[0, 0.42, 0]}
        top={top}
        left={left}
        right={right}
      />
      <ThreeToneBox
        args={[0.78, 0.42, 0.78]}
        position={[0, 0.78, 0]}
        rotation={[0, Math.PI / 8, 0]}
        top={top}
        left={left}
        right={right}
      />
      <ThreeToneBox
        args={[0.5, 0.18, 0.5]}
        position={[0, 1.05, 0]}
        rotation={[0, Math.PI / 10, 0]}
        top={top}
        left={left}
        right={right}
      />
      <ThemeDecor id={island.id} top={top} left={left} />
      {selected ? (
        <mesh position={[0, 1.55, 0]}>
          <octahedronGeometry args={[0.1, 0]} />
          <meshBasicMaterial color="#f0d878" />
        </mesh>
      ) : null}
    </group>
  )

  if (reduceMotion) return body

  return (
    <Float
      speed={0.55 + (island.angle % 40) / 80}
      rotationIntensity={0.04}
      floatIntensity={0.22}
    >
      {body}
    </Float>
  )
}

function ConnectionRings() {
  const points = useMemo(() => {
    const pts = ISLANDS.map((island) => {
      const [x, , z] = islandPosition(island)
      return [x, 0.08, z] as [number, number, number]
    })
    return [...pts, pts[0]!]
  }, [])

  return (
    <Line
      points={points}
      color="#ffffff"
      transparent
      opacity={0.22}
      lineWidth={1.5}
      dashed={false}
    />
  )
}

function SoftCloud({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[1.1, 0.28, 0.55]} />
        <meshBasicMaterial color="#f4eee6" transparent opacity={0.55} />
      </mesh>
      <mesh position={[0.45, 0.05, 0]}>
        <boxGeometry args={[0.55, 0.22, 0.4]} />
        <meshBasicMaterial color="#f4eee6" transparent opacity={0.45} />
      </mesh>
    </group>
  )
}

function SeaDisk({ tint }: { tint: string }) {
  /* 低分段圓 ≈ 切角台地，避免 48 段完美圓盤 */
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <circleGeometry args={[11, 8]} />
        <meshStandardMaterial color={tint} flatShading roughness={0.62} metalness={0.02} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[8.0, 8.4, 8]} />
        <meshBasicMaterial color="#f7f2ea" transparent opacity={0.16} />
      </mesh>
      <ThreeToneBox
        args={[0.7, 0.7, 0.7]}
        position={[0, 0.35, 0]}
        rotation={[0, Math.PI / 5, 0]}
        top="#f0e4d4"
        left="#e07a5f"
        right="#6d3a32"
      />
      <ThreeToneBox
        args={[0.28, 0.35, 0.28]}
        position={[0, 0.85, 0]}
        rotation={[0, Math.PI / 5, 0]}
        top="#f7f2ea"
        left="#d9c8b0"
        right="#8a7060"
      />
    </>
  )
}

function SceneLights({ time }: { time: TimeMode }) {
  const preset = TIME_PRESETS[time]
  return (
    <>
      <color attach="background" args={[preset.bg]} />
      <fog attach="fog" args={[preset.fog, 12, 26]} />
      <ambientLight intensity={preset.amb} />
      <directionalLight
        castShadow
        position={preset.sun}
        intensity={time === 'night' ? 0.5 : 1.05}
        shadow-mapSize={[1024, 1024]}
        color={time === 'dusk' ? '#ffc09a' : '#fff5e8'}
      />
      <hemisphereLight
        intensity={0.3}
        color={time === 'night' ? '#8a90c8' : '#f5e8dc'}
        groundColor="#5a6a7a"
      />
    </>
  )
}

type ControlsApi = {
  object: THREE.Object3D & { zoom?: number; updateProjectionMatrix?: () => void }
  target: THREE.Vector3
  update: () => void
}

/** 僅縮放偏離預設時才顯示「重置視角」 */
const DRIFT_ZOOM = 0.06

function isViewDrifted(controls: ControlsApi): boolean {
  const zoom = typeof controls.object.zoom === 'number' ? controls.object.zoom : 1
  return Math.abs(zoom - 1) > DRIFT_ZOOM
}

/** 監聽鏡頭是否離開預設俯瞰；需要時才露出重置按鈕 */
function ViewDriftWatch({
  controlsRef,
  onDriftChange,
}: {
  controlsRef: MutableRefObject<ControlsApi | null>
  onDriftChange: (drifted: boolean) => void
}) {
  const driftedRef = useRef(false)

  useFrame(() => {
    const c = controlsRef.current
    if (!c) return
    const drifted = isViewDrifted(c)
    if (drifted === driftedRef.current) return
    driftedRef.current = drifted
    onDriftChange(drifted)
  })

  return null
}

function OrthoFit() {
  const { camera, size } = useThree()
  useLayoutEffect(() => {
    const cam = camera as THREE.OrthographicCamera
    if (!(cam instanceof THREE.OrthographicCamera)) return
    const aspect = size.width / Math.max(1, size.height)
    cam.left = (-FRUSTUM * aspect) / 2
    cam.right = (FRUSTUM * aspect) / 2
    cam.top = FRUSTUM / 2
    cam.bottom = -FRUSTUM / 2
    cam.near = 0.1
    cam.far = 80
    cam.zoom = 1
    cam.position.set(...ISO_POS)
    cam.lookAt(...ISO_TARGET)
    cam.updateProjectionMatrix()
  }, [camera, size.width, size.height])
  return null
}

function CameraRig({
  controlsRef,
}: {
  controlsRef: MutableRefObject<ControlsApi | null>
}) {
  return (
    <OrbitControls
      ref={controlsRef as never}
      enablePan={false}
      enableDamping
      dampingFactor={0.07}
      /* 左右自由 360°；上下只留輕微俯仰 */
      minPolarAngle={0.72}
      maxPolarAngle={1.28}
      minZoom={0.75}
      maxZoom={1.55}
      target={ISO_TARGET}
    />
  )
}

/** 點島時鏡頭輕推近該島；關閉選取則緩緩回中心（保留目前方位） */
function FocusCam({
  selectedId,
  controlsRef,
  focusGen,
}: {
  selectedId: string | null
  controlsRef: MutableRefObject<ControlsApi | null>
  focusGen: number
}) {
  const goalTarget = useMemo(() => new THREE.Vector3(...ISO_TARGET), [])
  const goalPos = useMemo(() => new THREE.Vector3(...ISO_POS), [])
  const framesLeft = useRef(0)

  useEffect(() => {
    const c = controlsRef.current
    if (!c) return
    const offset = new THREE.Vector3().subVectors(c.object.position, c.target)
    const dist = Math.max(10, offset.length())

    if (!selectedId) {
      goalTarget.set(...ISO_TARGET)
      goalPos.copy(goalTarget).add(offset.normalize().multiplyScalar(dist))
    } else {
      const island = ISLANDS.find((i) => i.id === selectedId)
      if (!island) return
      const [x, , z] = islandPosition(island)
      goalTarget.set(x * 0.52, 0.55, z * 0.52)
      goalPos.copy(goalTarget).add(offset.normalize().multiplyScalar(dist * 0.82))
    }
    framesLeft.current = FOCUS_FRAMES
  }, [selectedId, focusGen, controlsRef, goalTarget, goalPos])

  useFrame(() => {
    if (framesLeft.current <= 0) return
    const c = controlsRef.current
    if (!c) return
    framesLeft.current -= 1
    const t = 0.1
    c.target.lerp(goalTarget, t)
    c.object.position.lerp(goalPos, t)
    c.update()
  })

  return null
}

/** 把 3D 座標投影到 DOM；只展開近鏡頭／選中標籤，其餘縮成點 */
function LabelSync({
  labelRefs,
  stemRefs,
  selectedRef,
}: {
  labelRefs: RefObject<Record<string, HTMLButtonElement | null>>
  /** 展開的標籤底下畫一條細線連到島上，遠一點也看得出是哪座島的標籤 */
  stemRefs: RefObject<Record<string, HTMLSpanElement | null>>
  selectedRef: RefObject<string | null>
}) {
  const { camera, size, gl } = useThree()
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const world = useMemo(() => new THREE.Vector3(), [])
  /** 頂欄（標題、清單、換人）佔掉的高度：標籤要避開，不然會滑到按鈕底下 */
  const reserved = useRef({ bottom: 0, at: -1 })
  /** 島嶼詳細卡的範圍（相對地圖畫布）：被卡片蓋住的標籤先藏起來，畫面才不會亂 */
  const card = useRef<{ l: number; r: number; t: number; b: number } | null>(null)
  /** 每座島展開標籤的實際寬高（展開過才量得到），用來判斷會不會跟別的標籤疊在一起 */
  const openSize = useRef<Record<string, { w: number; h: number }>>({})

  useFrame(() => {
    const now = performance.now()
    if (now - reserved.current.at > 500) {
      const bar = document.querySelector('.map-topbar--float')
      const top = gl.domElement.getBoundingClientRect().top
      reserved.current = { bottom: bar ? bar.getBoundingClientRect().bottom - top + 6 : 0, at: now }
    }
    // 詳細卡剛打開或關上時要馬上反應，其餘時間每 0.5 秒量一次
    const panel = document.querySelector('.map-detail')
    if (!panel) card.current = null
    else if (!card.current || reserved.current.at === now) {
      const host = gl.domElement.getBoundingClientRect()
      const r = panel.getBoundingClientRect()
      card.current = { l: r.left - host.left, r: r.right - host.left, t: r.top - host.top, b: r.bottom - host.top }
    }
    const refs = labelRefs.current
    if (!refs) return
    const selectedId = selectedRef.current
    const ranked: { id: string; dist: number; el: HTMLButtonElement; sx: number; sy: number; z: number; ax: number; by: number }[] =
      []
    const stems = stemRefs.current

    for (const island of ISLANDS) {
      const el = refs[island.id]
      if (!el) continue
      const [x, y, z] = islandPosition(island)
      world.set(x, y + LABEL_Y, z)
      const dist = camera.position.distanceTo(world)
      tmp.copy(world).project(camera)
      const sx = (tmp.x * 0.5 + 0.5) * size.width
      const sy = (-tmp.y * 0.5 + 0.5) * size.height
      const onScreen =
        tmp.z > -1 &&
        tmp.z < 1 &&
        sx > -48 &&
        sy > -48 &&
        sx < size.width + 48 &&
        sy < size.height + 48 &&
        // 標籤畫在錨點上方約 48px：整個標籤要在頂欄下面
        sy - 48 > reserved.current.bottom

      el.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`
      const labelZ = tmp.z
      // 細線的下端：島頂面中央
      world.set(x, y + 0.35, z)
      tmp.copy(world).project(camera)
      const by = (-tmp.y * 0.5 + 0.5) * size.height
      if (!onScreen) {
        const stem = stems?.[island.id]
        if (stem) stem.style.visibility = 'hidden'
        el.style.visibility = 'hidden'
        el.style.zIndex = '0'
        el.classList.add('is-dot')
        el.classList.remove('is-expanded')
        continue
      }
      ranked.push({ id: island.id, dist, el, sx, sy, z: labelZ, ax: sx, by })
    }

    ranked.sort((a, b) => a.dist - b.dist)
    // 由近到遠展開標籤；會蓋到已展開標籤的那座島只顯示編號，選中的島優先
    const expanded = new Set<string>()
    const boxes: { l: number; r: number; t: number; b: number }[] = []
    const gap = 4
    const order = selectedId ? [...ranked.filter((r) => r.id === selectedId), ...ranked.filter((r) => r.id !== selectedId)] : ranked
    for (const row of order) {
      const isSel = row.id === selectedId
      if (!isSel && expanded.size >= MAX_EXPANDED_LABELS + (selectedId ? 1 : 0)) break
      const { w, h } = openSize.current[row.id] ?? { w: 150, h: 52 }
      const cx = size.width > w + 12 ? Math.min(Math.max(row.sx, w / 2 + 6), size.width - w / 2 - 6) : row.sx
      const box = { l: cx - w / 2, r: cx + w / 2, t: row.sy - h, b: row.sy }
      const hit = boxes.some((o) => box.l < o.r + gap && box.r > o.l - gap && box.t < o.b + gap && box.b > o.t - gap)
      if (hit && !isSel) continue
      expanded.add(row.id)
      boxes.push(box)
    }

    for (const row of ranked) {
      const open = expanded.has(row.id)
      // 標籤靠近左右邊緣時往內推，整張留在畫面裡
      const half = (open ? row.el.offsetWidth || 150 : row.el.offsetWidth || 32) / 2
      const margin = 6
      if (size.width > half * 2 + margin * 2) {
        row.sx = Math.min(Math.max(row.sx, half + margin), size.width - half - margin)
      }
      // 標籤（或縮成的編號）被詳細卡蓋住就先藏起來
      const w = row.el.offsetWidth || (open ? 150 : 44)
      const h = row.el.offsetHeight || (open ? 52 : 44)
      const top = open ? row.sy - h : row.sy - h / 2
      const c = card.current
      const underCard = !!c && row.sx + w / 2 > c.l && row.sx - w / 2 < c.r && top + h > c.t && top < c.b
      row.el.style.visibility = underCard ? 'hidden' : 'visible'
      row.el.style.zIndex = String(
        (open ? 40 : 28) + Math.round((1 - row.z) * 12),
      )
      row.el.classList.toggle('is-dot', !open)
      row.el.classList.toggle('is-expanded', open)
      if (open && row.el.offsetWidth > 60) openSize.current[row.id] = { w: row.el.offsetWidth, h: row.el.offsetHeight }
      if (open) {
        row.el.style.transform = `translate(-50%, -100%) translate(${row.sx}px, ${row.sy}px)`
      } else {
        row.el.style.transform = `translate(-50%, -50%) translate(${row.sx}px, ${row.sy}px)`
      }
      const stem = stems?.[row.id]
      if (stem) {
        const len = row.by - row.sy
        if (open && len > 4 && !underCard) {
          stem.style.visibility = 'visible'
          stem.style.zIndex = String(Number(row.el.style.zIndex) - 1)
          stem.style.height = `${len}px`
          stem.style.transform = `translate(${row.ax - 1}px, ${row.sy}px)`
        } else {
          stem.style.visibility = 'hidden'
        }
      }
    }
  })

  return null
}

function timeFromLocalClock(date = new Date()): TimeMode {
  const h = date.getHours()
  if (h >= 5 && h < 8) return 'dawn'
  if (h >= 8 && h < 17) return 'day'
  if (h >= 17 && h < 19) return 'dusk'
  return 'night'
}

export function IslandWorld3D({
  starsMap,
  badgeMap = {},
}: {
  starsMap: Record<string, number>
  badgeMap?: Record<string, boolean>
}) {
  const navigate = useNavigate()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focusGen, setFocusGen] = useState(0)
  const [showReset, setShowReset] = useState(false)
  const [time, setTime] = useState<TimeMode>(() => timeFromLocalClock())
  const controlsRef = useRef<ControlsApi | null>(null)
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const stemRefs = useRef<Record<string, HTMLSpanElement | null>>({})
  const selectedRef = useRef<string | null>(null)
  selectedRef.current = selectedId
  const selected = ISLANDS.find((i) => i.id === selectedId) ?? null
  const preset = TIME_PRESETS[time]
  const reduceMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )
  const seaTint =
    time === 'night'
      ? '#3a4570'
      : time === 'dusk'
        ? '#6a88a8'
        : time === 'dawn'
          ? '#8aacc8'
          : '#6a92b8'

  useEffect(() => {
    const sync = () => setTime(timeFromLocalClock())
    sync()
    const timer = window.setInterval(sync, 60_000)
    const onVis = () => {
      if (document.visibilityState === 'visible') sync()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  function resetView() {
    playSfx('tap', 0.3)
    setSelectedId(null)
    const c = controlsRef.current
    if (!c) return
    c.object.position.set(...ISO_POS)
    c.target.set(...ISO_TARGET)
    if (typeof c.object.zoom === 'number') {
      c.object.zoom = 1
      c.object.updateProjectionMatrix?.()
    }
    c.update()
    setShowReset(false)
  }

  function selectIsland(id: string) {
    playSfx('tap', 0.35)
    setSelectedId(id)
    setFocusGen((n) => n + 1)
  }

  return (
    <div className={`map-3d-wrap time-${time}`}>
      <Canvas
        orthographic
        shadows
        camera={{ position: ISO_POS, zoom: 1, near: 0.1, far: 80 }}
        dpr={[1, 1.75]}
        gl={{ antialias: true }}
      >
        <OrthoFit />
        <SceneLights time={time} />
        <SeaDisk tint={seaTint} />
        <ConnectionRings />
        <SoftCloud position={[-5.5, 4.2, -3]} />
        <SoftCloud position={[4.2, 4.8, -4.5]} />
        <SoftCloud position={[6.5, 3.6, 1.5]} />
        {ISLANDS.map((island) => (
          <IslandMesh
            key={island.id}
            island={island}
            selected={selectedId === island.id}
            reduceMotion={reduceMotion}
            onSelect={() => selectIsland(island.id)}
          />
        ))}
        <CameraRig controlsRef={controlsRef} />
        <FocusCam
          selectedId={selectedId}
          controlsRef={controlsRef}
          focusGen={focusGen}
        />
        <ViewDriftWatch controlsRef={controlsRef} onDriftChange={setShowReset} />
        <LabelSync labelRefs={labelRefs} stemRefs={stemRefs} selectedRef={selectedRef} />
      </Canvas>

      <div className="map-label-layer" aria-hidden={false}>
        {ISLANDS.map((island) => (
          <span
            key={`stem-${island.id}`}
            className="map-pill-stem"
            ref={(el) => {
              stemRefs.current[island.id] = el
            }}
            style={{ visibility: 'hidden', background: island.accent }}
            aria-hidden
          />
        ))}
        {ISLANDS.map((island) => (
          <button
            key={island.id}
            type="button"
            className={`map-pill map-pill-float is-dot${selectedId === island.id ? ' is-on' : ''}`}
            ref={(el) => {
              labelRefs.current[island.id] = el
            }}
            style={{ visibility: 'hidden' }}
            aria-label={island.name}
            onClick={() => selectIsland(island.id)}
          >
            <span className="map-pill-num" style={{ color: island.accent }}>
              {ISLAND_INDEX[island.id]}
            </span>
            <span className="map-pill-body">
              <strong>{island.name}</strong>
              <small>
                {island.short} · {'★'.repeat(starsMap[island.id] ?? 0)}
                {'☆'.repeat(Math.max(0, 3 - (starsMap[island.id] ?? 0)))}
              </small>
            </span>
          </button>
        ))}
      </div>

      {showReset ? (
        <div className="map-float-tools" aria-label="地圖操作">
          <button type="button" className="map-tool" onClick={resetView}>
            重置視角
          </button>
        </div>
      ) : null}

      <div className="map-brand-chip">
        <strong>ISLAND QUEST</strong>
        <span>一座島一種冒險・{preset.label}</span>
      </div>

      {!selected ? (
        <div className="map-hint">
          左右滑可繞島一圈・捏合縮放
          <br />
          點小島或前方標籤即可選擇
        </div>
      ) : null}

      {selected ? (
        <aside className="map-detail">
          <div className="map-detail-top">
            <span className="map-pill-num" style={{ color: selected.accent }}>
              {ISLAND_INDEX[selected.id]}
            </span>
            <div className="map-detail-copy">
              <h2>{selected.name}</h2>
              <p>{selected.blurb}</p>
            </div>
            <button
              type="button"
              className="map-detail-close"
              aria-label="關閉"
              onClick={() => {
                playSfx('tap', 0.3)
                setSelectedId(null)
              }}
            >
              ×
            </button>
          </div>
          <p className="map-detail-meta">
            {selected.howToPlay}
            <br />★{starsMap[selected.id] ?? 0}/3 ·{' '}
            {badgeMap[selected.id]
              ? '破島徽章 ✓'
              : (starsMap[selected.id] ?? 0) >= BOSS_UNLOCK_STARS
                ? '魔王出現了！'
                : `魔王：還差 ${BOSS_UNLOCK_STARS - (starsMap[selected.id] ?? 0)} 顆星`}
          </p>
          <button
            type="button"
            className="app-btn block"
            style={{ background: selected.deep }}
            onClick={() => {
              playSfx('enter', 0.45)
              navigate(`/island/${selected.id}`)
            }}
          >
            進入此島
          </button>
        </aside>
      ) : null}
    </div>
  )
}
