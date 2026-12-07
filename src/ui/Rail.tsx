import { useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_SELECTION, PRODUCTS, TREE, VENDOR_COLOR } from '../data'
import type { AtlasProduct } from '../data/types'
import { useAtlas } from '../state'
import { useT } from './useT'
import { IconChevron, IconClose, IconSearch } from './icons'

function TriCheck({ ids, label, color }: { ids: string[]; label: string; color?: string }) {
  const selected = useAtlas((s) => s.selected)
  const setProducts = useAtlas((s) => s.setProducts)
  const n = ids.filter((id) => selected.includes(id)).length
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = n > 0 && n < ids.length
  }, [n, ids.length])
  return (
    <input
      ref={ref}
      type="checkbox"
      className="check"
      style={color ? ({ '--c': color } as React.CSSProperties) : undefined}
      checked={n === ids.length && n > 0}
      aria-label={label}
      onChange={() => setProducts(ids, n < ids.length)}
      onClick={(e) => e.stopPropagation()}
    />
  )
}

function ProductRow({ p, color }: { p: AtlasProduct; color: string }) {
  const on = useAtlas((s) => s.selected.includes(p.id))
  const focusId = useAtlas((s) => s.focusId)
  const toggle = useAtlas((s) => s.toggleProduct)
  const setFocus = useAtlas((s) => s.setFocus)
  return (
    <li className={`prod ${on ? 'on' : ''} ${focusId === p.id ? 'focus' : ''}`}>
      <label>
        <input
          type="checkbox"
          className="check"
          style={{ '--c': color } as React.CSSProperties}
          checked={on}
          onChange={() => toggle(p.id)}
        />
        <span className="name">{p.name}</span>
      </label>
      {on && (
        <button className="peek" aria-label={`${p.name} ›`} onClick={() => setFocus(focusId === p.id ? null : p.id)}>
          ›
        </button>
      )}
    </li>
  )
}

export function Rail() {
  const t = useT()
  const open = useAtlas((s) => s.railOpen)
  const setOpen = useAtlas((s) => s.setRailOpen)
  const selectedCount = useAtlas((s) => s.selected.length)
  const setSelected = useAtlas((s) => s.setSelected)
  const [q, setQ] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const query = q.trim().toLowerCase()
  const match = (p: AtlasProduct) =>
    !query ||
    `${p.vendor} ${t.vendorName[p.vendor] ?? ''} ${p.name} ${p.line} ${p.generation} ${p.chip ?? ''}`.toLowerCase().includes(query)

  const tree = useMemo(
    () =>
      TREE.map((v) => ({
        ...v,
        lines: v.lines
          .map((l) => ({
            ...l,
            generations: l.generations
              .map((g) => ({ ...g, products: g.products.filter(match) }))
              .filter((g) => g.products.length),
          }))
          .filter((l) => l.generations.length),
      })).filter((v) => v.lines.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query],
  )

  const toggle = (key: string) =>
    setCollapsed((s) => {
      const n = new Set(s)
      if (n.has(key)) n.delete(key)
      else n.add(key)
      return n
    })

  return (
    <>
      <aside className={`rail panel ${open ? 'open' : ''}`} aria-label={t.hardware}>
        <div className="rail-head">
          <h2>
            {t.hardware}
            <span className="count mono">
              {selectedCount}/{PRODUCTS.length}
            </span>
          </h2>
          <div className="rail-actions">
            <button onClick={() => setSelected(PRODUCTS.map((p) => p.id))}>{t.selectAll}</button>
            <button onClick={() => setSelected([])}>{t.clear}</button>
            <button onClick={() => setSelected(DEFAULT_SELECTION)}>{t.reset}</button>
            <button className="icon-btn rail-close" aria-label={t.close} onClick={() => setOpen(false)}>
              <IconClose />
            </button>
          </div>
          <label className="search">
            <IconSearch />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} />
          </label>
        </div>
        <div className="tree">
          {tree.map((v) => {
            const color = VENDOR_COLOR[v.vendor]
            const vIds = v.lines.flatMap((l) => l.generations.flatMap((g) => g.products.map((p) => p.id)))
            const vOpen = query !== '' || !collapsed.has(v.vendor)
            return (
              <section key={v.vendor} className="vendor" style={{ '--c': color } as React.CSSProperties}>
                <div className="row vendor-row">
                  <TriCheck ids={vIds} label={t.vendorName[v.vendor] ?? v.vendor} color={color} />
                  <button className="disclose" aria-expanded={vOpen} onClick={() => toggle(v.vendor)}>
                    <span className="vname">{t.vendorName[v.vendor] ?? v.vendor}</span>
                    <IconChevron open={vOpen} />
                  </button>
                </div>
                {vOpen &&
                  v.lines.map((l) => {
                    const lIds = l.generations.flatMap((g) => g.products.map((p) => p.id))
                    const lOpen = query !== '' || !collapsed.has(l.key)
                    return (
                      <div key={l.key} className="line">
                        <div className="row line-row">
                          <TriCheck ids={lIds} label={l.name} color={color} />
                          <button className="disclose" aria-expanded={lOpen} onClick={() => toggle(l.key)}>
                            <span>{l.name}</span>
                            <IconChevron open={lOpen} />
                          </button>
                        </div>
                        {lOpen &&
                          l.generations.map((g) => (
                            <div key={g.key} className="gen">
                              <div className="row gen-row">
                                <TriCheck ids={g.products.map((p) => p.id)} label={g.name} color={color} />
                                <span className="gname">{g.name}</span>
                              </div>
                              <ul>
                                {g.products.map((p) => (
                                  <ProductRow key={p.id} p={p} color={color} />
                                ))}
                              </ul>
                            </div>
                          ))}
                      </div>
                    )
                  })}
              </section>
            )
          })}
        </div>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
    </>
  )
}
