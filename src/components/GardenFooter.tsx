import type { GardenStats } from '../types'

interface GardenFooterProps {
  stats: GardenStats
}

export function GardenFooter({ stats }: GardenFooterProps) {
  return (
    <footer className="garden-footer">
      <article>
        <span className="stat-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M5 19c8-1 13-7 14-14-7 1-13 6-14 14Z" />
            <path d="M8 16c2-3 5-6 9-8" />
          </svg>
        </span>
        <div>
          <span>System harmony</span>
          <strong>{stats.harmony}%</strong>
          <small>Stable grove</small>
        </div>
      </article>
      <article>
        <span className="stat-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M12 20V9" />
            <path d="M12 13c-3-1-5-3-6-6 4 0 6 2 6 6Z" />
            <path d="M12 11c3-1 5-3 6-6-4 0-6 2-6 6Z" />
          </svg>
        </span>
        <div>
          <span>Active collaboration</span>
          <strong>{stats.activeAgents}</strong>
          <small>Agents in motion</small>
        </div>
      </article>
      <article>
        <span className="stat-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="8" />
            <path d="M12 8v5l3 2" />
          </svg>
        </span>
        <div>
          <span>Tasks completed today</span>
          <strong>{stats.tasksCompleted}</strong>
          <small>Preview counter</small>
        </div>
      </article>
    </footer>
  )
}
