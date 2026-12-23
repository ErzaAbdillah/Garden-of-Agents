import type { GardenView } from '../types'

const NAV_ITEMS: { id: GardenView; label: string; hint: string; icon: string }[] = [
  { id: 'overview', label: 'Overview', hint: 'Living grove', icon: 'overview' },
  { id: 'agents', label: 'Agents', hint: 'Working nodes', icon: 'agents' },
  { id: 'tasks', label: 'Tasks', hint: 'Mission flow', icon: 'tasks' },
  { id: 'knowledge', label: 'Knowledge', hint: 'Garden memory', icon: 'knowledge' },
  { id: 'connections', label: 'Connections', hint: 'Gemini and Cursor', icon: 'connections' },
  { id: 'settings', label: 'Settings', hint: 'Keys and runtime', icon: 'settings' },
]

function NavIcon({ name }: { name: string }) {
  if (name === 'overview') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 11.5 12 5l8 6.5V20H4z" />
        <path d="M10 20v-6h4v6" />
      </svg>
    )
  }
  if (name === 'agents') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="9" cy="8" r="3" />
        <circle cx="16" cy="9" r="2.4" />
        <path d="M4 19c.6-3 2.6-4.5 5-4.5S13.4 16 14 19" />
        <path d="M14.2 19c.4-2 1.7-3.2 3.3-3.2 1.5 0 2.7 1 3.2 3.2" />
      </svg>
    )
  }
  if (name === 'tasks') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 7h12M8 12h12M8 17h12" />
        <path d="M4 7h.01M4 12h.01M4 17h.01" />
      </svg>
    )
  }
  if (name === 'knowledge') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 5h9a3 3 0 0 1 3 3v11H8a3 3 0 0 0-3 3z" />
        <path d="M5 5v14" />
      </svg>
    )
  }
  if (name === 'connections') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="7" cy="12" r="2.4" />
        <circle cx="17" cy="7" r="2.4" />
        <circle cx="17" cy="17" r="2.4" />
        <path d="M9.2 11.1 14.8 8.2M9.2 12.9 14.8 15.8" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M12 4.5v2.2M12 17.3v2.2M4.5 12h2.2M17.3 12h2.2M6.4 6.4l1.6 1.6M16 16l1.6 1.6M17.6 6.4 16 8M8 16l-1.6 1.6" />
    </svg>
  )
}

interface SidebarProps {
  view: GardenView
  onChange: (view: GardenView) => void
  activeAgents: number
  totalAgents: number
  taskCount: number
}

export function Sidebar({ view, onChange, activeAgents, totalAgents, taskCount }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 48 48">
            <circle cx="24" cy="24" r="22" />
            <path d="M24 38c0-10 1-16 1-22 6 2 11 7 12 13-5 1-9 4-13 9Z" />
            <path d="M24 38c0-10-1-16-1-22-6 2-11 7-12 13 5 1 9 4 13 9Z" />
            <path d="M24 16c-1-5 1-9 4-12 1 4 1 8 0 12" />
          </svg>
        </span>
        <div>
          <strong>Garden of Agents</strong>
          <span>AI orchestration dashboard</span>
        </div>
      </div>

      <nav className="nav" aria-label="Garden views">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={view === item.id ? 'nav-item active' : 'nav-item'}
            onClick={() => onChange(item.id)}
          >
            <NavIcon name={item.icon} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <section className="garden-status">
        <p className="eyebrow">Garden status</p>
        <div className="status-row">
          <span>Harmony</span>
          <strong>Stable</strong>
        </div>
        <div className="status-row">
          <span>Active agents</span>
          <strong>
            {activeAgents} / {totalAgents}
          </strong>
        </div>
        <div className="status-row">
          <span>Current tasks</span>
          <strong>{taskCount}</strong>
        </div>
      </section>

      <blockquote className="garden-quote">
        Wisdom grows like a tree: roots in memory, branches in work, light in every living node.
      </blockquote>
    </aside>
  )
}
