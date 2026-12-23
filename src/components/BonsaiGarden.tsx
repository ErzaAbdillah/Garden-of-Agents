import { useRef } from 'react'
import { SOURCE_LABEL, STATUS_LABEL } from '../data/garden'
import { useCoverScene } from '../hooks/useCoverScene'
import type { GardenAgent } from '../types'

interface BonsaiGardenProps {
  agents: GardenAgent[]
  selectedId: string
  onSelect: (id: string) => void
  uiHidden: boolean
}

const DECORATIVE_LIGHTS = [
  { x: 42, y: 20 },
  { x: 58, y: 18 },
  { x: 36, y: 34 },
  { x: 64, y: 35 },
  { x: 46, y: 40 },
  { x: 55, y: 39 },
  { x: 26, y: 36 },
  { x: 74, y: 38 },
  { x: 47, y: 46 },
  { x: 54, y: 45 },
]

function isActive(agent: GardenAgent) {
  return agent.status === 'working' || agent.status === 'thinking' || agent.status === 'reviewing'
}

export function BonsaiGarden({ agents, selectedId, onSelect, uiHidden }: BonsaiGardenProps) {
  const stageRef = useRef<HTMLElement>(null)
  const { size, toViewportPoint, stageClip } = useCoverScene(stageRef)
  const selected = agents.find((agent) => agent.id === selectedId) ?? agents[0]
  const links = agents.flatMap((agent) =>
    agent.collaborators
      .filter((id) => id > agent.id)
      .map((id) => {
        const other = agents.find((item) => item.id === id)
        return other ? { from: agent, to: other } : null
      })
      .filter((link): link is { from: GardenAgent; to: GardenAgent } => link !== null),
  )
  const trunkLabel = toViewportPoint(50, 78)

  return (
    <section ref={stageRef} className="garden-stage" aria-label="Bonsai neural garden">
      <div className="node-layer" style={{ clipPath: uiHidden ? 'none' : stageClip }}>
      <svg
        className="synapse-layer"
        viewBox={`0 0 ${Math.max(size.width, 1)} ${Math.max(size.height, 1)}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {links.map((link) => {
          const from = toViewportPoint(link.from.x, link.from.y)
          const to = toViewportPoint(link.to.x, link.to.y)
          return (
            <path
              key={`${link.from.id}-${link.to.id}`}
              className={isActive(link.from) && isActive(link.to) ? 'synapse active' : 'synapse'}
              d={`M ${from.x} ${from.y} Q ${(from.x + to.x) / 2} ${(from.y + to.y) / 2 - 18} ${to.x} ${to.y}`}
            />
          )
        })}
      </svg>

      {DECORATIVE_LIGHTS.map((light) => {
        const point = toViewportPoint(light.x, light.y)
        return (
          <span
            key={`${light.x}-${light.y}`}
            className="decor-light"
            style={{ left: `${point.x}px`, top: `${point.y}px` }}
          />
        )
      })}

      {agents.map((agent) => {
        const point = toViewportPoint(agent.x, agent.y)
        return (
          <button
            key={agent.id}
            type="button"
            className={[
              'agent-node',
              isActive(agent) ? 'live' : 'quiet',
              selected.id === agent.id ? 'selected' : '',
              agent.source,
            ].join(' ')}
            style={{ left: `${point.x}px`, top: `${point.y}px` }}
            onClick={() => onSelect(agent.id)}
            aria-pressed={selected.id === agent.id}
            aria-label={`${agent.name}, ${STATUS_LABEL[agent.status]}, ${SOURCE_LABEL[agent.source]}`}
          >
            <span className="node-core" />
            <span className="node-copy">
              <strong>{agent.name}</strong>
              <small>
                {STATUS_LABEL[agent.status]} · {SOURCE_LABEL[agent.source]}
              </small>
            </span>
          </button>
        )
      })}

      <div className="trunk-label" style={{ left: `${trunkLabel.x}px`, top: `${trunkLabel.y}px` }}>
        Orchestrator
        <span>trunk</span>
      </div>
      </div>
    </section>
  )
}
