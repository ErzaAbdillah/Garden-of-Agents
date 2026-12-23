import { useMemo, useState } from 'react'
import { AgentInspector } from './components/AgentInspector'
import { AgentsView } from './components/AgentsView'
import { BonsaiGarden } from './components/BonsaiGarden'
import { ConnectionsView } from './components/ConnectionsView'
import { GardenFooter } from './components/GardenFooter'
import { KnowledgeView } from './components/KnowledgeView'
import { MissionDialog } from './components/MissionDialog'
import { SettingsView } from './components/SettingsView'
import { Sidebar } from './components/Sidebar'
import { TasksView } from './components/TasksView'
import { TopBar } from './components/TopBar'
import { useGardenRuntime } from './hooks/useGardenRuntime'
import type { GardenView } from './types'
import './index.css'

export default function App() {
  const { agents, tasks, stats, status, cursor, gemini, orchestrator } = useGardenRuntime()
  const modeLabel =
    status.geminiLive && status.cursorLive
      ? 'Gemini and Cursor live'
      : status.geminiLive
        ? 'Gemini connected'
        : status.cursorLive
          ? 'Cursor Cloud connected'
          : status.serverOnline
            ? 'Local server simulation'
            : 'Browser fallback simulation'
  const [view, setView] = useState<GardenView>('overview')
  const [selectedId, setSelectedId] = useState('research')
  const [missionOpen, setMissionOpen] = useState(false)
  const [uiHidden, setUiHidden] = useState(false)

  const selected = useMemo(
    () => agents.find((agent) => agent.id === selectedId) ?? agents[0],
    [agents, selectedId],
  )

  if (!selected) {
    return null
  }

  return (
    <div
      className={[
        'app-shell',
        view === 'overview' ? 'overview' : '',
        uiHidden ? 'ui-hidden' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {view === 'overview' ? (
        <img className="garden-backdrop" src="/garden-bonsai-scene.jpg" alt="" />
      ) : null}
      <button
        type="button"
        className="ui-toggle"
        onClick={() => setUiHidden((hidden) => !hidden)}
        aria-pressed={uiHidden}
      >
        {uiHidden ? 'Show UI' : 'Hide UI'}
      </button>
      <Sidebar
        view={view}
        onChange={setView}
        activeAgents={stats.activeAgents}
        totalAgents={agents.length}
        taskCount={tasks.length}
      />

      <main className="workspace">
        <header className="stage-title">
          <h1>Garden of Agents</h1>
          <p className="subtitle">A living grove of AI agents, rooted in nature and branching like neurons.</p>
        </header>

        {view === 'overview' ? (
          <BonsaiGarden
            agents={agents}
            selectedId={selected.id}
            onSelect={setSelectedId}
            uiHidden={uiHidden}
          />
        ) : null}
        {view === 'agents' ? (
          <AgentsView agents={agents} selectedId={selected.id} onSelect={setSelectedId} />
        ) : null}
        {view === 'tasks' ? <TasksView tasks={tasks} agents={agents} /> : null}
        {view === 'knowledge' ? (
          <KnowledgeView cursor={cursor} gemini={gemini} orchestrator={orchestrator} />
        ) : null}
        {view === 'connections' ? (
          <ConnectionsView status={status} cursor={cursor} gemini={gemini} orchestrator={orchestrator} />
        ) : null}
        {view === 'settings' ? <SettingsView status={status} /> : null}

        <GardenFooter stats={stats} />
      </main>

      <div className="right-rail">
        <TopBar onLaunch={() => setMissionOpen(true)} modeLabel={modeLabel} />
        <AgentInspector agent={selected} agents={agents} onSelect={setSelectedId} />
      </div>
      <MissionDialog open={missionOpen} onClose={() => setMissionOpen(false)} />
    </div>
  )
}
