import { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { VENDOR_COLOR } from '../data'
import type { AxisPrecision } from '../data/types'
import { useAtlas, useHover } from '../state'
import { BAR_D, BAR_W, type Cell, type Layout } from './layout'
import { barFragment, barVertex, ghostFragment, ghostVertex, markerFragment } from './shaders'

const CAP = 900 // max instances per mesh (products × lanes)

interface Anim {
  cell: Cell
  x: number
  z: number
  h: number
  gh: number
  lh: number // retail-rate height under the unlocked view
  m: number // marker presence
  presence: number
  hover: number
  dim: number
  emph: number
  color: THREE.Color
  alive: boolean
}

function makeGeometry() {
  const g = new THREE.BoxGeometry(1, 1, 1)
  g.translate(0, 0.5, 0)
  g.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3))
  g.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4))
  g.setAttribute('aLock', new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1))
  return g
}

const damp = THREE.MathUtils.damp

export function BarField({ layout }: { layout: Layout }) {
  const barRef = useRef<THREE.InstancedMesh>(null!)
  const ghostRef = useRef<THREE.InstancedMesh>(null!)
  const markRef = useRef<THREE.InstancedMesh>(null!)
  const anims = useRef(new Map<string, Anim>())
  const barKeys = useRef<string[]>([])
  const ghostKeys = useRef<string[]>([])
  const markKeys = useRef<string[]>([])

  const geoms = useMemo(() => ({ bar: makeGeometry(), ghost: makeGeometry(), mark: makeGeometry() }), [])

  const mats = useMemo(() => {
    const uniforms = () => ({ uTime: { value: 0 }, uCam: { value: new THREE.Vector3() } })
    const bar = new THREE.ShaderMaterial({ vertexShader: barVertex, fragmentShader: barFragment, uniforms: uniforms() })
    const ghost = new THREE.ShaderMaterial({
      vertexShader: ghostVertex,
      fragmentShader: ghostFragment,
      uniforms: uniforms(),
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      side: THREE.DoubleSide,
    })
    const mark = new THREE.ShaderMaterial({
      vertexShader: barVertex,
      fragmentShader: markerFragment,
      uniforms: uniforms(),
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
    })
    return { bar, ghost, mark }
  }, [])

  useEffect(
    () => () => {
      Object.values(geoms).forEach((g) => g.dispose())
      Object.values(mats).forEach((m) => m.dispose())
    },
    [geoms, mats],
  )

  // reconcile the target layout into the animation map
  useEffect(() => {
    const map = anims.current
    const live = new Set<string>()
    for (const cell of layout.cells) {
      live.add(cell.key)
      const a = map.get(cell.key)
      if (a) {
        a.cell = cell
        a.alive = true
      } else {
        map.set(cell.key, {
          cell,
          x: cell.x,
          z: cell.z,
          h: 0,
          gh: 0,
          lh: 0,
          m: 0,
          presence: 0,
          hover: 0,
          dim: 0,
          emph: 0,
          color: new THREE.Color(VENDOR_COLOR[cell.vendor]),
          alive: true,
        })
      }
    }
    for (const [k, a] of map) if (!live.has(k)) a.alive = false
  }, [layout])

  const tmp = useMemo(() => new THREE.Object3D(), [])

  useFrame((state, dt) => {
    const hover = useHover.getState().hover
    const { focusId } = useAtlas.getState()
    const cam = state.camera.position
    for (const m of [mats.bar, mats.ghost, mats.mark]) {
      m.uniforms.uTime.value = state.clock.elapsedTime
      ;(m.uniforms.uCam.value as THREE.Vector3).copy(cam)
    }

    const bars = barRef.current
    const ghosts = ghostRef.current
    const marks = markRef.current
    const bColor = geoms.bar.getAttribute('aColor') as THREE.InstancedBufferAttribute
    const bState = geoms.bar.getAttribute('aState') as THREE.InstancedBufferAttribute
    const bLock = geoms.bar.getAttribute('aLock') as THREE.InstancedBufferAttribute
    const gColor = geoms.ghost.getAttribute('aColor') as THREE.InstancedBufferAttribute
    const gState = geoms.ghost.getAttribute('aState') as THREE.InstancedBufferAttribute
    const mColor = geoms.mark.getAttribute('aColor') as THREE.InstancedBufferAttribute
    const mState = geoms.mark.getAttribute('aState') as THREE.InstancedBufferAttribute

    let nb = 0
    let ng = 0
    let nm = 0
    const bk = barKeys.current
    const gk = ghostKeys.current
    const mk = markKeys.current
    bk.length = gk.length = mk.length = 0

    const map = anims.current
    const step = Math.min(dt, 0.05)
    for (const [key, a] of map) {
      const c = a.cell
      const target = a.alive ? 1 : 0
      a.presence = damp(a.presence, target, 7, step)
      a.x = damp(a.x, c.x, 6, step)
      a.z = damp(a.z, c.z, 6, step)
      a.h = damp(a.h, c.h * (a.alive ? 1 : 0), 5.5, step)
      a.gh = damp(a.gh, c.gh * (a.alive ? 1 : 0), 5, step)
      // the seam starts where the bar is when unlocking begins, and stays put while the bar drops back on relock
      if (c.lh > 0 && a.alive) a.lh = a.lh > 0 ? damp(a.lh, c.lh, 5.5, step) : Math.min(a.h, c.lh)
      else if (a.lh > 0 && (!a.alive || Math.abs(c.h - a.lh) > 0.01 || a.h <= a.lh + 0.005)) a.lh = 0
      const wantMark = a.alive && c.value == null ? 1 : 0
      a.m = damp(a.m, wantMark, 8, step)

      const isHover = hover && hover.pid === c.pid && hover.prec === c.prec ? 1 : 0
      const rowHover = hover && hover.pid === c.pid ? 1 : 0
      const laneHover = hover && hover.prec === c.prec ? 1 : 0
      const dimTarget = hover
        ? rowHover || laneHover
          ? 0
          : 0.7
        : focusId
          ? c.pid === focusId
            ? 0
            : 0.62
          : 0
      a.hover = damp(a.hover, isHover ? 1 : rowHover ? 0.25 : 0, 14, step)
      a.dim = damp(a.dim, dimTarget, 9, step)
      a.emph = damp(a.emph, focusId === c.pid ? 1 : 0, 8, step)

      if (!a.alive && a.presence < 0.02 && a.h < 0.02 && a.m < 0.02) {
        map.delete(key)
        continue
      }

      const fx = a.x
      const fz = a.z
      const statusVector = c.status === 'vector' ? 1 : 0

      if (a.h > 0.004 && nb < CAP) {
        tmp.position.set(fx, 0, fz)
        tmp.scale.set(BAR_W * (0.6 + 0.4 * a.presence), a.h, BAR_D * (0.6 + 0.4 * a.presence))
        tmp.updateMatrix()
        bars.setMatrixAt(nb, tmp.matrix)
        bColor.setXYZ(nb, a.color.r, a.color.g, a.color.b)
        bState.setXYZW(nb, statusVector, a.hover, a.dim, a.emph)
        bLock.setX(nb, a.lh > 0 ? Math.min(1, a.lh / a.h) : 0)
        bk.push(key)
        nb++
      }
      if (a.gh > a.h + 0.01 && ng < CAP) {
        tmp.position.set(fx, a.h, fz)
        tmp.scale.set(BAR_W * 1.02, a.gh - a.h, BAR_D * 1.02)
        tmp.updateMatrix()
        ghosts.setMatrixAt(ng, tmp.matrix)
        gColor.setXYZ(ng, a.color.r, a.color.g, a.color.b)
        gState.setXYZW(ng, 0, a.hover, a.dim, a.emph)
        gk.push(key)
        ng++
      }
      if (a.m > 0.01 && nm < CAP) {
        const s = 0.6 + 0.4 * a.m
        tmp.position.set(fx, 0.002, fz)
        tmp.scale.set(BAR_W * s, 0.012, BAR_D * s)
        tmp.updateMatrix()
        marks.setMatrixAt(nm, tmp.matrix)
        mColor.setXYZ(nm, a.color.r, a.color.g, a.color.b)
        mState.setXYZW(nm, c.status === 'unsupported' ? 0 : 1, a.hover, a.dim + (1 - a.m), a.emph)
        mk.push(key)
        nm++
      }
    }

    bars.count = nb
    ghosts.count = ng
    marks.count = nm
    for (const m of [bars, ghosts, marks]) {
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    }
    for (const at of [bColor, bState, bLock, gColor, gState, mColor, mState]) at.needsUpdate = true
  })

  const setHover = useHover((s) => s.setHover)
  const setFocus = useAtlas((s) => s.setFocus)

  const handlers = (keys: React.RefObject<string[]>) => ({
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      const key = e.instanceId != null ? keys.current[e.instanceId] : undefined
      if (!key) return
      const [pid, prec] = key.split('|') as [string, AxisPrecision]
      setHover({ pid, prec, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY })
      document.body.style.cursor = 'pointer'
    },
    onPointerOut: () => {
      setHover(null)
      document.body.style.cursor = ''
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (e.delta > 4) return // was a drag
      e.stopPropagation()
      const key = e.instanceId != null ? keys.current[e.instanceId] : undefined
      if (!key) return
      const pid = key.split('|')[0]
      setFocus(useAtlas.getState().focusId === pid ? null : pid)
    },
  })

  return (
    <group>
      <instancedMesh
        ref={barRef}
        args={[geoms.bar, mats.bar, CAP]}
        frustumCulled={false}
        {...handlers(barKeys)}
      />
      <instancedMesh
        ref={ghostRef}
        args={[geoms.ghost, mats.ghost, CAP]}
        frustumCulled={false}
        renderOrder={2}
        {...handlers(ghostKeys)}
      />
      <instancedMesh
        ref={markRef}
        args={[geoms.mark, mats.mark, CAP]}
        frustumCulled={false}
        renderOrder={1}
        {...handlers(markKeys)}
      />
    </group>
  )
}
