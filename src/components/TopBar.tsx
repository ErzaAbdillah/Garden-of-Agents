import { useEffect, useState } from 'react'

interface TopBarProps {
  onLaunch: () => void
  modeLabel: string
}

function formatNow(now: Date) {
  return {
    time: now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    date: now.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
  }
}

export function TopBar({ onLaunch, modeLabel }: TopBarProps) {
  const [clock, setClock] = useState(() => formatNow(new Date()))

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(formatNow(new Date()))
    }, 30000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <header className="topbar">
      <div className="keeper">
        <span className="keeper-avatar">GK</span>
        <div>
          <strong>Garden Keeper</strong>
          <small>{modeLabel}</small>
        </div>
      </div>
      <div className="meta-chip">
        <strong>
          {clock.time} · {clock.date}
        </strong>
      </div>
      <button type="button" className="primary-btn" onClick={onLaunch}>
        Start mission
      </button>
    </header>
  )
}
