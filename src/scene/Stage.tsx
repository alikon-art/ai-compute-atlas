import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, Grid, MeshReflectorMaterial, PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { useAtlas, useHover, type ViewPreset } from '../state'
import { BarField } from './BarField'
import { Axes, HoverLayer, WorkloadPlane } from './Axes'
import { workloadIntensity } from '../workload'
import { useT } from '../ui/useT'
import { computeLayout, LANE_D, MAX_H, type Layout } from './layout'

const BG = '#05070a'

const PRESETS: Record<ViewPreset, { az: number; polar: number }> = {
  iso: { az: -0.55, polar: 0.98 },
  front: { az: 0, polar: 1.4 },
  top: { az: 0, polar: 0.02 },
}

/** Canvas-pixel rectangle not covered by the floating panels; the projection is centred on it. */
interface Safe {
  l: number
  t: number
  r: number
  b: number
}

function measureSafe(w: number, h: number): Safe {
  const q = (sel: string) => document.querySelector<HTMLElement>(sel)
  const narrow = window.matchMedia('(max-width: 920px)').matches
  const s: Safe = { l: 0, t: 0, r: w, b: h }
  const top = q('.topbar')
  if (top) s.t = top.offsetTop + top.offsetHeight
  const dock = q('.dock')
  if (dock) s.b = Math.min(s.b, dock.offsetTop)
  const detail = q('.detail')
  if (narrow) {
    if (detail) s.b = Math.min(s.b, detail.offsetTop)
  } else {
    const rail = q('.rail')
    if (rail && !q('.app.rail-collapsed')) s.l = rail.offsetLeft + rail.offsetWidth
    const wl = q('.workload')
    // a minimised calculator is a short bar under the top bar: keep clear of it from above, not from the side
    if (wl && wl.classList.contains('min')) s.t = Math.max(s.t, wl.offsetTop + wl.offsetHeight)
    else if (wl) s.l = Math.max(s.l, wl.offsetLeft + wl.offsetWidth)
    if (detail) s.r = detail.offsetLeft
  }
  if (s.r - s.l < 160) s.r = Math.min(w, s.l + 160)
  if (s.b - s.t < 160) s.b = Math.min(h, s.t + 160)
  return s
}

/** Points that bound what is actually drawn: floor with its labels, and the top of the value walls. */
function framePoints(layout: Layout): THREE.Vector3[] {
  const longest = Math.max(4, ...layout.columns.map((c) => c.product.short.length))
  // slanted labels drop forward and left of the front lane
  const { z0, z1 } = layout.frame
  const front = z1 + LANE_D * 0.42 + longest * 0.3 * 0.62 * 0.8
  const back = z0 - LANE_D * 0.62 - 0.6
  const left = layout.x0 - 0.75 - Math.max(1.5, longest * 0.3 * 0.62 * 0.6)
  const right = layout.x1 + 0.75
  const top = layout.ticks.length ? Math.max(...layout.ticks.map((t) => t.y)) : MAX_H
  return [
    new THREE.Vector3(left, 0, back),
    new THREE.Vector3(right, 0, back),
    new THREE.Vector3(left, 0, front),
    new THREE.Vector3(right, 0, front),
    new THREE.Vector3(left, top, back),
    new THREE.Vector3(right, top, back),
    new THREE.Vector3(right, top, z1 + 0.5),
  ]
}

const probe = new THREE.PerspectiveCamera()
const v = new THREE.Vector3()

/** Solve for a target and distance that make the points fill the free area at the given angles. */
function fit(c: CameraControls, cam: THREE.PerspectiveCamera, pts: THREE.Vector3[], aspect: number, az: number, polar: number, animate: boolean) {
  probe.fov = cam.fov
  probe.aspect = aspect
  probe.near = 0.1
  probe.far = 1000
  probe.updateProjectionMatrix()
  const dir = new THREE.Vector3().setFromSphericalCoords(1, polar, az)
  const target = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3())
  let dist = 40
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const margin = 0.9
  for (let i = 0; i < 8; i++) {
    probe.position.copy(target).addScaledVector(dir, dist)
    probe.lookAt(target)
    probe.updateMatrixWorld()
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of pts) {
      v.copy(p).project(probe)
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x)
      y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y)
    }
    const halfH = dist * Math.tan(THREE.MathUtils.degToRad(probe.fov / 2))
    right.setFromMatrixColumn(probe.matrixWorld, 0)
    up.setFromMatrixColumn(probe.matrixWorld, 1)
    target.addScaledVector(right, ((x0 + x1) / 2) * halfH * aspect).addScaledVector(up, ((y0 + y1) / 2) * halfH)
    dist *= Math.max((x1 - x0) / 2, (y1 - y0) / 2) / margin
  }
  const pos = target.clone().addScaledVector(dir, dist)
  // a drag pivot leaves a focal offset behind; framing starts from none
  void c.setFocalOffset(0, 0, 0, animate)
  void c.setLookAt(pos.x, pos.y, pos.z, target.x, target.y, target.z, animate)
}

const MIN_DIST = 4
const MAX_DIST = 160
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

/** Left drag orbits around the bar or floor point under the cursor instead of the middle of the screen. */
function useCursorPivot(ref: React.RefObject<CameraControls>, layout: Layout) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const field = useRef(layout)
  field.current = layout

  useEffect(() => {
    const el = gl.domElement
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const hit = new THREE.Vector3()
    const sph = new THREE.Spherical()
    const onDown = (e: PointerEvent) => {
      const c = ref.current
      if (!c || e.button !== 0 || !e.isPrimary) return
      const r = el.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      camera.updateMatrixWorld()
      ray.setFromCamera(ndc, camera)
      const bars: THREE.Object3D[] = []
      scene.traverseVisible((o) => {
        if ((o as THREE.InstancedMesh).isInstancedMesh) bars.push(o)
      })
      const bar = ray.intersectObjects(bars, false)[0]
      if (bar) hit.copy(bar.point)
      else if (ray.ray.intersectPlane(floorPlane, hit)) {
        // a floor point far past the field (near the horizon) would swing the view wildly
        const l = field.current
        const m = LANE_D * 2
        hit.x = THREE.MathUtils.clamp(hit.x, l.x0 - m, l.x1 + m)
        hit.z = THREE.MathUtils.clamp(hit.z, l.frame.z0 - m, l.frame.z1 + m)
      } else return
      const d = hit.distanceTo(camera.position)
      // the controls clamp the orbit radius; a pivot outside it would make the camera jump
      if (d < MIN_DIST + 0.1 || d > MAX_DIST - 0.1) return
      // stop any glide where it is, so moving the pivot cannot move the camera
      c.getSpherical(sph, false)
      void c.rotateTo(sph.theta, sph.phi, false)
      c.setOrbitPoint(hit.x, hit.y, hit.z)
    }
    el.addEventListener('pointerdown', onDown, { capture: true })
    return () => el.removeEventListener('pointerdown', onDown, { capture: true })
  }, [gl, scene, camera, ref])
}

function Rig({ layout }: { layout: Layout }) {
  const ref = useRef<CameraControls>(null!)
  const view = useAtlas((s) => s.view)
  const focusId = useAtlas((s) => s.focusId)
  const metric = useAtlas((s) => s.metric)
  const railCollapsed = useAtlas((s) => s.railCollapsed)
  const workloadMin = useAtlas((s) => s.workloadMin)
  const size = useThree((s) => s.size)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const first = useRef(true)
  const safe = useRef<Safe | null>(null)
  const target = useRef<Safe>({ l: 0, t: 0, r: 1, b: 1 })
  useCursorPivot(ref, layout)

  const pts = useMemo(() => framePoints(layout), [layout])
  // switching metric, scale, sort or workload keeps the camera where the user left it;
  // only adding or removing products or precisions reframes the field
  const frameKey = useMemo(() => `${layout.columns.map((c) => c.product.id).sort().join(',')}|${layout.frame.z1}`, [layout])
  const refit = (az?: number, polar?: number, animate = true) => {
    const c = ref.current
    const s = target.current
    if (!c) return
    // aim at where the camera is heading, not where it is mid-transition
    const end = c.getSpherical(new THREE.Spherical(), true)
    fit(c, camera, pts, (s.r - s.l) / (s.b - s.t), az ?? end.theta, polar ?? end.phi, animate)
  }

  const applyView = (s: Safe) => {
    const fw = s.r - s.l
    const fh = s.b - s.t
    camera.aspect = fw / fh
    camera.setViewOffset(fw, fh, -s.l, -s.t, size.width, size.height)
    camera.updateProjectionMatrix()
  }

  // the free area changes with the window and with the detail panel; snap on resize, glide on panel toggle
  useLayoutEffect(() => {
    ;(camera as THREE.PerspectiveCamera & { manual?: boolean }).manual = true
    target.current = measureSafe(size.width, size.height)
    safe.current = { ...target.current }
    applyView(safe.current)
    if (!first.current) refit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.width, size.height, camera])

  useEffect(() => {
    const id = requestAnimationFrame(() => (target.current = measureSafe(size.width, size.height)))
    return () => cancelAnimationFrame(id)
  }, [focusId, metric, size.width, size.height])

  // the rail and the calculator slide or fold: measure once they settle, then frame the field in the new room
  const folded = useRef({ railCollapsed, workloadMin })
  useEffect(() => {
    const f = folded.current
    if (f.railCollapsed === railCollapsed && f.workloadMin === workloadMin) return
    folded.current = { railCollapsed, workloadMin }
    const id = setTimeout(() => {
      target.current = measureSafe(size.width, size.height)
      refit()
    }, 280)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [railCollapsed, workloadMin])

  useFrame((_, dt) => {
    const s = safe.current
    if (!s) return
    const k = 1 - Math.exp(-9 * Math.min(dt, 0.05))
    let moved = false
    for (const key of ['l', 't', 'r', 'b'] as const) {
      const d = target.current[key] - s[key]
      if (Math.abs(d) > 0.25) {
        s[key] += d * k
        moved = true
      } else if (d !== 0) {
        s[key] = target.current[key]
        moved = true
      }
    }
    if (moved) applyView(s)
  })

  // preset switch: rotate, then frame the field
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const p = PRESETS[view.preset]
    if (first.current) {
      c.rotateTo(p.az - 0.5, p.polar - 0.18, false)
      c.dollyTo(90, false)
    }
    refit(p.az, p.polar, true)
    first.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.nonce])

  // keep the whole field in frame when the selection grows or shrinks
  useEffect(() => {
    if (!first.current) refit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey])

  return (
    <CameraControls
      ref={ref}
      makeDefault
      smoothTime={0.55}
      draggingSmoothTime={0.12}
      minPolarAngle={0}
      maxPolarAngle={Math.PI / 2 - 0.06}
      minDistance={MIN_DIST}
      maxDistance={MAX_DIST}
      dollySpeed={0.6}
    />
  )
}

function Floor() {
  // far larger than the fog distance so the floor edge never shows
  const w = 600
  const d = 600
  return (
    <>
      {/* the floor never occludes: slanted labels hang below it in screen space */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} renderOrder={-2}>
        <planeGeometry args={[w, d]} />
        <MeshReflectorMaterial
          blur={[400, 120]}
          resolution={1024}
          mixBlur={1}
          mixStrength={3.2}
          roughness={1}
          depthScale={1.1}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#07090d"
          metalness={0.55}
          mirror={0}
          depthWrite={false}
        />
      </mesh>
      <Grid
        ref={(m: THREE.Mesh | null) => {
          if (m) (m.material as THREE.Material).depthWrite = false
        }}
        renderOrder={-1}
        position={[0, 0.001, 0]}
        args={[w, d]}
        cellSize={0.56}
        cellThickness={0.6}
        cellColor="#10151c"
        sectionSize={2.24}
        sectionThickness={0.9}
        sectionColor="#18202a"
        fadeDistance={70}
        fadeStrength={1.6}
        infiniteGrid
      />
    </>
  )
}

function Field() {
  const selected = useAtlas((s) => s.selected)
  const precisions = useAtlas((s) => s.precisions)
  const metric = useAtlas((s) => s.metric)
  const scale = useAtlas((s) => s.scale)
  const marketing = useAtlas((s) => s.marketing)
  const unlocked = useAtlas((s) => s.unlocked)
  const sortKey = useAtlas((s) => s.sortKey)
  const workload = useAtlas((s) => s.workload)
  const intensity = useMemo(() => workloadIntensity(workload).intensity, [workload])
  const t = useT()
  const layout = useMemo(
    () => computeLayout(selected, precisions, metric, scale, marketing, unlocked, sortKey, metric === 'ridge' ? intensity : null),
    [selected, precisions, metric, scale, marketing, unlocked, sortKey, intensity],
  )
  return (
    <>
      <Rig layout={layout} />
      <Floor />
      <BarField layout={layout} />
      <Suspense fallback={null}>
        <Axes layout={layout} metric={metric} />
        <HoverLayer layout={layout} metric={metric} />
        {metric === 'ridge' && <WorkloadPlane layout={layout} value={intensity} label={t.wl.plane} />}
      </Suspense>
    </>
  )
}

/** `paused` freezes the last frame (e.g. behind the table) instead of rendering continuously. */
export function Stage({ paused = false }: { paused?: boolean }) {
  const [dpr, setDpr] = useState(1.5)
  const [fx, setFx] = useState(true)
  return (
    <Canvas
      frameloop={paused ? 'never' : 'always'}
      className="stage"
      dpr={dpr}
      gl={{ antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false }}
      camera={{ fov: 32, near: 0.1, far: 400, position: [-30, 26, 44] }}
      onPointerMissed={() => useHover.getState().setHover(null)}
      flat={false}
    >
      <color attach="background" args={[BG]} />
      <fog attach="fog" args={[BG, 60, 150]} />
      <PerformanceMonitor
        onIncline={() => setDpr(2)}
        onDecline={() => {
          setDpr(1)
          setFx(false)
        }}
      />
      <Field />
      {fx && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.95} luminanceSmoothing={0.2} radius={0.72} />
          <ToneMapping mode={ToneMappingMode.AGX} />
          <Vignette offset={0.28} darkness={0.62} />
        </EffectComposer>
      )}
    </Canvas>
  )
}
