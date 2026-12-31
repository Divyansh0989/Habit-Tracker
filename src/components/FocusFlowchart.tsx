import React, { useEffect, useMemo, useRef, useState } from 'react'

export interface FlowNode {
  id: string
  parentId: string | null
  title: string
  subtitle?: string
  x: number
  y: number
  accent?: 'cyan' | 'amber' | 'red' | 'slate'
  done?: boolean
  isDefault?: boolean
}

export interface FlowEdge {
  id: string
  parentId: string | null
  fromId: string
  toId: string
}

interface FlowState {
  nodes: FlowNode[]
  edges: FlowEdge[]
}

const STORAGE_KEY = 'focus_flowchart_v4'
const STAGE_MIN_H = 500
const NODE_W = 168
const NODE_H = 74

const ACCENT_COLOR: Record<NonNullable<FlowNode['accent']>, string> = {
  cyan: '#36CFC3',
  amber: '#D6A65D',
  red: '#FF5A5F',
  slate: '#91A0B2',
}

function buildDefaultLayout(width: number, height: number): FlowState {
  const W = Math.max(760, width)
  const H = Math.max(STAGE_MIN_H, height)
  const cx = W / 2 - NODE_W / 2
  const cy = H / 2 - NODE_H / 2
  const rx = Math.max(180, Math.min(340, W / 2 - NODE_W / 2 - 40))
  const ry = Math.max(140, Math.min(195, H / 2 - NODE_H / 2 - 40))
  const pillars: Array<{ id: string; title: string; subtitle: string; accent: NonNullable<FlowNode['accent']> }> = [
    { id: 'physique', title: 'Physique', subtitle: 'Train & recover', accent: 'red' },
    { id: 'stillness', title: 'Stillness', subtitle: 'Calm & clarity', accent: 'amber' },
    { id: 'reading', title: 'Reading', subtitle: 'Read & reflect', accent: 'amber' },
    { id: 'discipline', title: 'Discipline', subtitle: 'Hold the line', accent: 'cyan' },
    { id: 'craft', title: 'Craft / Code', subtitle: 'Ship daily', accent: 'cyan' },
  ]
  const nodes: FlowNode[] = [
    { id: 'hub', parentId: null, title: 'MY 2027 FOCUS', subtitle: 'Root hub', x: Math.round(cx), y: Math.round(cy), accent: 'cyan', isDefault: true },
    ...pillars.map((p, i) => {
      const angle = (i / pillars.length) * Math.PI * 2 - Math.PI / 2
      return {
        ...p,
        parentId: null,
        x: Math.round(Math.max(32, Math.min(W - NODE_W - 32, cx + Math.cos(angle) * rx))),
        y: Math.round(Math.max(32, Math.min(H - NODE_H - 32, cy + Math.sin(angle) * ry))),
        isDefault: true,
      }
    }),
  ]
  const edges: FlowEdge[] = pillars.map(p => ({
    id: `edge-hub-${p.id}`,
    parentId: null,
    fromId: 'hub',
    toId: p.id,
  }))
  return { nodes, edges }
}

function defaultState(): FlowState {
  return buildDefaultLayout(1040, STAGE_MIN_H)
}

function loadState(): FlowState {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw) as FlowState
    if (Array.isArray(parsed?.nodes) && Array.isArray(parsed?.edges)) return parsed
  } catch {
    // ignore corrupt cache
  }
  return defaultState()
}

function bezier(a: FlowNode, b: FlowNode): string {
  const x1 = a.x + NODE_W / 2
  const y1 = a.y + NODE_H / 2
  const x2 = b.x + NODE_W / 2
  const y2 = b.y + NODE_H / 2
  const dx = (x2 - x1) * 0.45
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
}

export function FocusFlowchart() {
  const [state, setState] = useState<FlowState>(loadState)
  const [parentId, setParentId] = useState<string | null>(null)
  const [connectFrom, setConnectFrom] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number; startClientX: number; startClientY: number; moved: boolean } | null>(null)

  useEffect(() => {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore storage errors
    }
  }, [state])

  const levelNodes = useMemo(
    () => state.nodes.filter(n => n.parentId === parentId),
    [state.nodes, parentId],
  )
  const levelEdges = useMemo(
    () => state.edges.filter(e => e.parentId === parentId),
    [state.edges, parentId],
  )
  const nodeMap = useMemo(() => new Map(state.nodes.map(n => [n.id, n])), [state.nodes])

  const breadcrumbs = useMemo(() => {
    const trail: FlowNode[] = []
    let cur = parentId ? nodeMap.get(parentId) : undefined
    while (cur) {
      trail.unshift(cur)
      cur = cur.parentId ? nodeMap.get(cur.parentId) : undefined
    }
    return trail
  }, [parentId, nodeMap])

  const addBox = () => {
    const id = 'fn-' + Date.now().toString(36)
    const offset = (levelNodes.length % 5) * 26
    setState(s => ({
      ...s,
      nodes: [
        ...s.nodes,
        {
          id,
          parentId,
          title: 'New Box',
          subtitle: 'Click to open',
          x: 240 + offset,
          y: 110 + offset,
          accent: 'cyan',
        },
      ],
    }))
    setEditingId(id)
    setDraftTitle('New Box')
  }

  const toggleDone = (id: string) => {
    setState(s => ({
      ...s,
      nodes: s.nodes.map(n => (n.id === id ? { ...n, done: !n.done } : n)),
    }))
  }

  const deleteNode = (id: string) => {
    setState(s => {
      const removed = new Set<string>([id])
      let added = true
      while (added) {
        added = false
        for (const n of s.nodes) {
          if (n.parentId && removed.has(n.parentId) && !removed.has(n.id)) {
            removed.add(n.id)
            added = true
          }
        }
      }
      return {
        nodes: s.nodes.filter(n => !removed.has(n.id)),
        edges: s.edges.filter(e => !removed.has(e.fromId) && !removed.has(e.toId) && !(e.parentId && removed.has(e.parentId))),
      }
    })
  }

  const commitRename = () => {
    if (!editingId) return
    const title = draftTitle.trim()
    if (title) {
      setState(s => ({
        ...s,
        nodes: s.nodes.map(n => (n.id === editingId ? { ...n, title } : n)),
      }))
    }
    setEditingId(null)
  }

  const handleNodeClick = (node: FlowNode) => {
    if (connectFrom) {
      if (connectFrom !== node.id) {
        const exists = levelEdges.some(
          e => (e.fromId === connectFrom && e.toId === node.id) || (e.fromId === node.id && e.toId === connectFrom),
        )
        if (!exists) {
          setState(s => ({
            ...s,
            edges: [
              ...s.edges,
              { id: 'ed-' + Date.now().toString(36), parentId, fromId: connectFrom, toId: node.id },
            ],
          }))
        }
      }
      setConnectFrom(null)
      return
    }
    if (editingId === node.id) return
    setParentId(node.id)
  }

  const onPointerDown = (e: React.PointerEvent, node: FlowNode) => {
    if ((e.target as HTMLElement).closest('button, input')) return
    const rect = stageRef.current?.getBoundingClientRect()
    const offsetX = rect ? e.clientX - rect.left - node.x : 0
    const offsetY = rect ? e.clientY - rect.top - node.y : 0
    dragRef.current = { id: node.id, offsetX, offsetY, startClientX: e.clientX, startClientY: e.clientY, moved: false }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current
    const rect = stageRef.current?.getBoundingClientRect()
    if (!drag || !rect) return
    if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 5) drag.moved = true
    const nx = Math.max(16, Math.min(rect.width - NODE_W - 16, e.clientX - rect.left - drag.offsetX))
    const ny = Math.max(16, Math.min(rect.height - NODE_H - 16, e.clientY - rect.top - drag.offsetY))
    setState(s => ({
      ...s,
      nodes: s.nodes.map(n => (n.id === drag.id ? { ...n, x: nx, y: ny } : n)),
    }))
  }

  const onPointerUp = (node: FlowNode) => {
    const drag = dragRef.current
    dragRef.current = null
    if (drag && !drag.moved) {
      handleNodeClick(node)
    }
  }

  const resetLayout = () => {
    if (parentId === null) {
      const rect = stageRef.current?.getBoundingClientRect()
      const def = buildDefaultLayout(rect?.width ?? 1040, rect?.height ?? STAGE_MIN_H)
      setState(s => ({
        nodes: [...def.nodes, ...s.nodes.filter(n => n.parentId !== null || !n.isDefault)],
        edges: [...def.edges, ...s.edges.filter(e => e.parentId !== null)],
      }))
    }
  }

  return (
    <section className="bento-card" aria-label="2027 Focus Flowchart">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {parentId && (
            <button
              type="button"
              className="burden-btn-ghost"
              style={{ padding: '5px 11px', fontSize: 11, minHeight: 'auto' }}
              onClick={() => {
                const cur = nodeMap.get(parentId)
                setParentId(cur?.parentId ?? null)
              }}
            >
              ← Back
            </button>
          )}
          <span style={{ font: "500 11px/1 'JetBrains Mono', monospace", letterSpacing: '0.08em', color: '#91A0B2' }}>
            <button
              type="button"
              onClick={() => setParentId(null)}
              style={{ background: 'none', border: 0, color: parentId ? '#91A0B2' : '#36CFC3', cursor: 'pointer', font: 'inherit', padding: 0 }}
            >
              MY 2027 FOCUS
            </button>
            {breadcrumbs.map(b => (
              <React.Fragment key={b.id}>
                {' / '}
                <button
                  type="button"
                  onClick={() => setParentId(b.id)}
                  style={{ background: 'none', border: 0, color: b.id === parentId ? '#36CFC3' : '#91A0B2', cursor: 'pointer', font: 'inherit', padding: 0 }}
                >
                  {b.title}
                </button>
              </React.Fragment>
            ))}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {parentId === null && (
            <button type="button" className="burden-btn-ghost" style={{ padding: '6px 12px', fontSize: 11, minHeight: 'auto' }} onClick={resetLayout}>
              Reset Layout
            </button>
          )}
          <button type="button" className="burden-btn-primary" style={{ padding: '6px 14px', fontSize: 11.5, minHeight: 'auto' }} onClick={addBox}>
            + Add Box
          </button>
        </div>
      </div>

      {connectFrom && (
        <p style={{ font: "400 11px/1.3 'JetBrains Mono', monospace", color: '#D6A65D', margin: '0 0 10px' }}>
          Click another box to connect…{' '}
          <button type="button" onClick={() => setConnectFrom(null)} style={{ background: 'none', border: 0, color: '#E8EDF3', textDecoration: 'underline', cursor: 'pointer' }}>
            Cancel
          </button>
        </p>
      )}

      <div
        style={{
          position: 'relative',
          width: '100%',
          height: STAGE_MIN_H,
          overflow: 'hidden',
          borderRadius: 18,
          backgroundColor: 'rgba(8, 11, 19, 0.72)',
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
          border: '1px solid rgba(255,255,255,0.07)',
        }}
      >
        <div ref={stageRef} style={{ position: 'relative', width: '100%', minWidth: 760, height: STAGE_MIN_H }}>
          <svg
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 0 }}
            aria-hidden="true"
          >
            {levelEdges.map(edge => {
              const from = nodeMap.get(edge.fromId)
              const to = nodeMap.get(edge.toId)
              if (!from || !to) return null
              return (
                <path
                  key={edge.id}
                  d={bezier(from, to)}
                  fill="none"
                  stroke="rgba(54, 207, 195, 0.48)"
                  strokeWidth="2"
                  style={{ filter: 'drop-shadow(0 0 6px rgba(54,207,195,0.35))' }}
                />
              )
            })}
          </svg>

          {levelNodes.map(node => {
            const accent = ACCENT_COLOR[node.accent ?? 'cyan']
            const childCount = state.nodes.filter(n => n.parentId === node.id).length
            return (
              <div
                key={node.id}
                onPointerDown={e => onPointerDown(e, node)}
                onPointerMove={onPointerMove}
                onPointerUp={() => onPointerUp(node)}
                style={{
                  position: 'absolute',
                  zIndex: 10,
                  left: node.x,
                  top: node.y,
                  width: NODE_W,
                  height: NODE_H,
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: node.id === 'hub' ? 'rgba(11, 20, 32, 0.96)' : node.done ? 'rgba(54, 207, 195, 0.14)' : 'rgba(11, 16, 27, 0.92)',
                  border: `1px solid ${connectFrom === node.id ? '#D6A65D' : node.id === 'hub' || node.done ? '#36CFC3' : accent + '55'}`,
                  boxShadow: node.id === 'hub' ? '0 0 24px rgba(54,207,195,0.32)' : node.done ? '0 0 18px rgba(54,207,195,0.28)' : '0 10px 26px rgba(0,0,0,0.45)',
                  cursor: 'grab',
                  userSelect: 'none',
                  touchAction: 'none',
                }}
              >
                {editingId === node.id ? (
                  <input
                    autoFocus
                    value={draftTitle}
                    onChange={e => setDraftTitle(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={e => {
                      if (e.key === 'Enter') commitRename()
                      if (e.key === 'Escape') setEditingId(null)
                    }}
                    style={{
                      width: '100%',
                      background: 'rgba(8,11,19,0.9)',
                      border: '1px solid #36CFC3',
                      borderRadius: 6,
                      padding: '2px 5px',
                      color: '#E8EDF3',
                      font: "600 12px/1.2 'Space Grotesk', sans-serif",
                    }}
                  />
                ) : (
                  <div style={{ font: "600 13px/1.2 'Space Grotesk', sans-serif", color: '#E8EDF3' }}>{node.title}</div>
                )}
                <div style={{ font: "400 10px/1.2 'JetBrains Mono', monospace", color: '#91A0B2', marginTop: 4 }}>
                  {childCount > 0 ? `${childCount} inner` : node.subtitle || 'Open map'}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 7 }}>
                  <button
                    type="button"
                    title="Connect to another box"
                    onClick={e => { e.stopPropagation(); setConnectFrom(node.id) }}
                    style={{ background: 'none', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 6, color: '#D6A65D', fontSize: 10, padding: '1px 5px', cursor: 'pointer' }}
                  >
                    ●
                  </button>
                  <button
                    type="button"
                    title="Toggle done"
                    onClick={e => { e.stopPropagation(); toggleDone(node.id) }}
                    style={{ background: 'none', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 6, color: node.done ? '#36CFC3' : '#91A0B2', fontSize: 10, padding: '1px 5px', cursor: 'pointer' }}
                  >
                    ✓
                  </button>
                  <button
                    type="button"
                    title="Rename"
                    onClick={e => { e.stopPropagation(); setEditingId(node.id); setDraftTitle(node.title) }}
                    style={{ background: 'none', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 6, color: '#91A0B2', fontSize: 10, padding: '1px 5px', cursor: 'pointer' }}
                  >
                    ✎
                  </button>
                  {node.id !== 'hub' && (
                    <button
                      type="button"
                      title="Delete"
                      onClick={e => { e.stopPropagation(); deleteNode(node.id) }}
                      style={{ background: 'none', border: '1px solid rgba(255,90,95,0.35)', borderRadius: 6, color: '#FF5A5F', fontSize: 10, padding: '1px 5px', cursor: 'pointer' }}
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            )
          })}

          {levelNodes.length === 0 && (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}>
              <span style={{ font: "400 12px/1.4 'JetBrains Mono', monospace", color: '#6E7C8E' }}>
                Empty flowchart level — click &ldquo;+ Add Box&rdquo; to start mapping.
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

export default FocusFlowchart
