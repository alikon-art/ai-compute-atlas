import { memo, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard, Line, Text } from '@react-three/drei'
import * as THREE from 'three'
import { shallow } from 'zustand/shallow'
import { useStoreWithEqualityFn } from 'zustand/traditional'
import monoUrl from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff?url'
import monoBoldUrl from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff?url'
import { PRECISION_LABEL, PRODUCT_BY_ID, VENDOR_COLOR, metricValue } from '../data'
import type { Metric } from '../data/types'
import { fmtMetric, fmtTick } from '../format'
import { useAtlas, useHover } from '../state'
import { LANE_D, MAX_H, type Layout } from './layout'

export const FONT = monoUrl
const FONT_BOLD = monoBoldUrl
const damp = THREE.MathUtils.damp

const INK = '#c9d1dc'
const MUTED = '#6f7a88'
const FAINT = '#3a434f'

const LABEL_SIZE = 0.3
const pa = new THREE.Vector3()
const pb = new THREE.Vector3()

/**
 * Product label in front of its column. It faces the camera and, every frame, points away from the field
 * perpendicular to the front edge on screen, so neighbouring names never run into each other at any orbit angle.
 */
function ColumnLabel({ id, x, z, color }: { id: string; x: number; z: number; color: string }) {
  const ref = useRef<THREE.Group>(null!)
  const text = useRef<THREE.Mesh>(null!)
  const name = PRODUCT_BY_ID.get(id)?.short ?? id
  const half = (name.length * LABEL_SIZE * 0.6) / 2
  useFrame(({ camera, size }, dt) => {
    const g = ref.current
    g.position.x = damp(g.position.x, x, 6, Math.min(dt, 0.05))
    g.position.z = damp(g.position.z, z, 6, Math.min(dt, 0.05))
    pa.set(g.position.x, 0, g.position.z).project(camera)
    pb.set(g.position.x, 0, g.position.z + 1).project(camera)
    const out = Math.atan2((pb.y - pa.y) * size.height, (pb.x - pa.x) * size.width)
    const t = text.current
    if (!t) return
    t.position.set(Math.cos(out) * (half + 0.12), Math.sin(out) * (half + 0.12), 0)
    // keep the reading direction left-to-right
    t.rotation.z = Math.cos(out) < -0.02 ? out + Math.PI : out
  })
  return (
    <group ref={ref} position={[x, 0.02, z]}>
      <Billboard>
        <Text
          ref={text}
          font={FONT}
          fontSize={LABEL_SIZE}
          anchorX="center"
          anchorY="middle"
          color={color}
          onClick={(e) => {
            e.stopPropagation()
            const s = useAtlas.getState()
            s.setFocus(s.focusId === id ? null : id)
          }}
          onPointerOver={() => (document.body.style.cursor = 'pointer')}
          onPointerOut={() => (document.body.style.cursor = '')}
        >
          {name}
        </Text>
      </Billboard>
    </group>
  )
}

export const Axes = memo(function Axes({ layout, metric }: { layout: Layout; metric: Metric }) {
  const { x0, x1, z0, z1, ticks, lanes, columns, vendorSpans } = layout
  const back = z0 - LANE_D * 0.62
  const left = x0 - 0.75
  const right = x1 + 0.75
  const focusId = useAtlas((s) => s.focusId)

  const tickLines = useMemo(
    () =>
      ticks.map((t) => ({
        ...t,
        pts: [new THREE.Vector3(left, t.y, back), new THREE.Vector3(right, t.y, back), new THREE.Vector3(right, t.y, z1 + 0.5)] as THREE.Vector3[],
      })),
    [ticks, left, right, back, z1],
  )

  return (
    <group>
      {/* value grid: back wall + right wall */}
      {tickLines.map((t) => (
        <group key={`${t.value}`}>
          <Line points={t.pts} color={t.major ? '#2b333e' : '#1b2129'} lineWidth={t.major ? 1 : 0.8} transparent opacity={0.9} />
          <Billboard position={[left - 0.15, t.y, back]}>
            <Text font={FONT} fontSize={t.major ? 0.3 : 0.24} anchorX="right" anchorY="middle" color={t.major ? MUTED : FAINT}>
              {fmtTick(t.value, metric)}
            </Text>
          </Billboard>
        </group>
      ))}
      <Line points={[new THREE.Vector3(left, 0, back), new THREE.Vector3(left, MAX_H, back)]} color="#2b333e" lineWidth={1} />

      {/* precision lanes */}
      {lanes.map((l) => (
        <Billboard key={l.prec} position={[left - 0.15, 0.22, l.z]}>
          <Text font={FONT_BOLD} fontSize={0.3} anchorX="right" anchorY="middle" color={INK} letterSpacing={0.04}>
            {PRECISION_LABEL[l.prec]}
          </Text>
        </Billboard>
      ))}
      {lanes.map((l) => (
        <Line key={`lane-${l.prec}`} points={[new THREE.Vector3(left, 0.004, l.z), new THREE.Vector3(right, 0.004, l.z)]} color="#161b22" lineWidth={1} />
      ))}

      {/* products */}
      {columns.map((c) => (
        <ColumnLabel
          key={c.product.id}
          id={c.product.id}
          x={c.x}
          z={z1 + LANE_D * 0.36}
          color={focusId && focusId !== c.product.id ? MUTED : INK}
        />
      ))}

      {/* vendor brackets behind the field */}
      {vendorSpans.map((s) => (
        <group key={s.vendor}>
          <Line
            points={[new THREE.Vector3(s.x0 - 0.42, 0.006, back + 0.25), new THREE.Vector3(s.x1 + 0.42, 0.006, back + 0.25)]}
            color={VENDOR_COLOR[s.vendor]}
            lineWidth={2}
          />
          <Text
            font={FONT_BOLD}
            fontSize={0.34}
            position={[(s.x0 + s.x1) / 2, 0.012, back - 0.2]}
            rotation={[-Math.PI / 2, 0, 0]}
            anchorX="center"
            anchorY="middle"
            color={VENDOR_COLOR[s.vendor]}
            letterSpacing={0.08}
          >
            {s.vendor.toUpperCase()}
          </Text>
        </group>
      ))}
    </group>
  )
})

/** Floor cross-hair under the hovered lane and column, plus values on top of the hovered / focused row. */
export function HoverLayer({ layout, metric, marketing }: { layout: Layout; metric: Metric; marketing: boolean }) {
  const target = useStoreWithEqualityFn(
    useHover,
    (s) => (s.hover ? { pid: s.hover.pid, prec: s.hover.prec } : null),
    shallow,
  )
  const focusId = useAtlas((s) => s.focusId)
  const rowId = target?.pid ?? focusId
  const col = layout.columns.find((c) => c.product.id === rowId)
  const lane = target ? layout.lanes.find((l) => l.prec === target.prec) : undefined
  const { x0, x1, z0, z1 } = layout

  return (
    <group>
      {col && (
        <mesh position={[col.x, 0.003, (z0 + z1) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.02, z1 - z0 + LANE_D]} />
          <meshBasicMaterial color={VENDOR_COLOR[col.product.vendor]} transparent opacity={0.06} depthWrite={false} />
        </mesh>
      )}
      {lane && (
        <mesh position={[(x0 + x1) / 2, 0.003, lane.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[x1 - x0 + 1.2, LANE_D * 0.92]} />
          <meshBasicMaterial color="#9fb3c8" transparent opacity={0.04} depthWrite={false} />
        </mesh>
      )}
      {col &&
        layout.lanes.map((l) => {
          const cell = layout.cells.find((c) => c.pid === col.product.id && c.prec === l.prec)
          if (!cell) return null
          const v = metricValue(col.product, l.prec, metric, false)
          const g = marketing ? metricValue(col.product, l.prec, metric, true) : null
          const top = Math.max(cell.h, cell.gh)
          const isHot = target?.prec === l.prec
          return (
            <Billboard key={l.prec} position={[col.x, top + 0.42, l.z]}>
              <Text
                font={FONT_BOLD}
                fontSize={isHot ? 0.36 : 0.28}
                anchorX="center"
                anchorY="bottom"
                color={v == null ? MUTED : isHot ? '#ffffff' : INK}
                outlineWidth={0.02}
                outlineColor="#05070a"
              >
                {v == null ? '—' : fmtMetric(v, metric)}
                {g != null && v != null && g > v * 1.001 ? ` / ${fmtMetric(g, metric)}` : ''}
              </Text>
            </Billboard>
          )
        })}
    </group>
  )
}

const LOAD = '#f5b14c'

/** The chosen workload's intensity as a plane over the 16-bit lanes, so bars above it are bandwidth-bound. */
export function WorkloadPlane({ layout, value, label }: { layout: Layout; value: number; label: string }) {
  const ref = useRef<THREE.Group>(null!)
  const top = layout.ticks.length ? Math.max(...layout.ticks.map((t) => t.y)) : MAX_H
  const raw = layout.toY(value)
  const clipped = raw > top
  const y = Math.min(raw, top)
  const lanes = layout.lanes.filter((l) => l.prec === 'bf16' || l.prec === 'fp16')
  const zs = lanes.length ? lanes.map((l) => l.z) : [layout.z0, layout.z1]
  const zA = Math.min(...zs) - LANE_D * 0.46
  const zB = Math.max(...zs) + LANE_D * 0.46
  const xA = layout.x0 - 0.7
  const xB = layout.x1 + 0.7
  useFrame((_, dt) => {
    const g = ref.current
    if (g) g.position.y = damp(g.position.y, y, 6, Math.min(dt, 0.05))
  })
  return (
    <group ref={ref} position={[0, y, 0]}>
      <mesh position={[(xA + xB) / 2, 0, (zA + zB) / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[xB - xA, zB - zA]} />
        <meshBasicMaterial color={LOAD} transparent opacity={0.13} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <Line
        points={[new THREE.Vector3(xA, 0, zA), new THREE.Vector3(xB, 0, zA), new THREE.Vector3(xB, 0, zB), new THREE.Vector3(xA, 0, zB), new THREE.Vector3(xA, 0, zA)]}
        color={LOAD}
        lineWidth={1.4}
        transparent
        opacity={0.85}
      />
      <Billboard position={[xA - 0.15, 0, zB]}>
        <Text font={FONT_BOLD} fontSize={0.3} anchorX="right" anchorY="middle" color={LOAD} outlineWidth={0.02} outlineColor="#05070a">
          {`${label} ${clipped ? '↑ ' : ''}${fmtMetric(value, 'ridge')}`}
        </Text>
      </Billboard>
    </group>
  )
}
