import { useState, useEffect, useMemo } from 'react'
import './App.css'
import type { Profile, DailyEntry, AppState, WeightGoal } from './types'

const STORAGE_KEY = 'fitness-tracker-state'

function kgToLbs(kg: number) { return Math.round(kg * 2.20462 * 10) / 10 }
function lbsToKg(lbs: number) { return lbs / 2.20462 }
function cmToFtIn(cm: number) {
  const totalIn = cm / 2.54
  const ft = Math.floor(totalIn / 12)
  const inches = Math.round(totalIn % 12)
  return { ft, inches }
}
function ftInToCm(ft: number, inches: number) { return (ft * 12 + inches) * 2.54 }

function calculateTDEE(profile: Partial<Profile>, weightKg: number): { tdee: number; target: number } | null {
  if (!profile.age || !profile.gender || !profile.heightCm || !profile.activityLevel || !profile.goal || !weightKg) return null
  let bmr: number
  if (profile.gender === 'male') {
    bmr = 10 * weightKg + 6.25 * profile.heightCm - 5 * profile.age + 5
  } else {
    bmr = 10 * weightKg + 6.25 * profile.heightCm - 5 * profile.age - 161
  }
  const multipliers: Record<string, number> = {
    sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, 'very active': 1.9,
  }
  const tdee = Math.round(bmr * (multipliers[profile.activityLevel] || 1.2))
  let target = tdee
  if (profile.goal === 'lose') target = Math.round(tdee - 500)
  if (profile.goal === 'gain') target = Math.round(tdee + 300)
  return { tdee, target }
}

function calculateGoalCalories(currentWeightKg: number, targetWeightKg: number, targetDate: string, tdee: number): number | null {
  const today = new Date()
  const end = new Date(targetDate)
  const days = Math.max(1, Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)))
  const weightDiffKg = targetWeightKg - currentWeightKg
  const totalKcal = weightDiffKg * 7700
  const dailyDelta = totalKcal / days
  return Math.round(tdee + dailyDelta)
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return { ...parsed, weightGoals: parsed.weightGoals || [] }
    }
  } catch {}
  const defaultProfile: Profile = { id: '1', name: 'My Profile' }
  return { profiles: [defaultProfile], activeProfileId: '1', entries: [], weightGoals: [] }
}

function App() {
  const [state, setState] = useState<AppState>(loadState)
  const [activeTab, setActiveTab] = useState('dashboard')
  const [showManageProfiles, setShowManageProfiles] = useState(false)
  const [showMenu, setShowMenu] = useState(false)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  const activeProfile = state.profiles.find(p => p.id === state.activeProfileId) || state.profiles[0]
  const today = new Date().toISOString().slice(0, 10)
  const latestWeightKg = [...state.entries].reverse().find(e => e.profileId === activeProfile.id && e.weightKg)?.weightKg

  const weeklyStats = useMemo(() => {
    const now = new Date()
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    const recent = state.entries.filter(e => e.profileId === activeProfile.id && new Date(e.date) >= weekAgo)
    const byDate: Record<string, DailyEntry[]> = {}
    recent.forEach(e => {
      if (!byDate[e.date]) byDate[e.date] = []
      byDate[e.date].push(e)
    })
    const dailyWeights: number[] = []
    const dailyCals: number[] = []
    Object.values(byDate).forEach(dayEntries => {
      const weights = dayEntries.map(e => e.weightKg).filter(Boolean) as number[]
      const cals = dayEntries.map(e => e.calorieEstimate).filter(Boolean) as number[]
      if (weights.length) dailyWeights.push(weights.reduce((a, b) => a + b, 0) / weights.length)
      if (cals.length) dailyCals.push(cals.reduce((a, b) => a + b, 0))
    })
    return {
      avgWeightKg: dailyWeights.length ? dailyWeights.reduce((a, b) => a + b, 0) / dailyWeights.length : null,
      avgCalories: dailyCals.length ? Math.round(dailyCals.reduce((a, b) => a + b, 0) / dailyCals.length) : null,
      entries: recent.sort((a, b) => a.date.localeCompare(b.date)),
    }
  }, [state.entries, activeProfile.id])

  const onTrack = useMemo(() => {
    if (!activeProfile.targetCalories || !weeklyStats.avgCalories) return null
    const diff = weeklyStats.avgCalories - activeProfile.targetCalories
    if (Math.abs(diff) < 100) return 'on track'
    if (activeProfile.goal === 'lose' && diff < 0) return 'on track'
    if (activeProfile.goal === 'gain' && diff > 0) return 'on track'
    return 'off track'
  }, [activeProfile, weeklyStats])

  const activeGoal = state.weightGoals.find(g => g.profileId === activeProfile.id)

  function updateActiveProfile(updates: Partial<Profile>) {
    setState(s => ({
      ...s,
      profiles: s.profiles.map(p => p.id === s.activeProfileId ? { ...p, ...updates } : p),
    }))
  }

  function saveTodayEntry(updates: Partial<DailyEntry>) {
    setState(s => ({
      ...s,
      entries: [...s.entries, { id: Date.now().toString(), profileId: activeProfile.id, date: today, ...updates }],
    }))
  }

  function addProfile() {
    const id = Date.now().toString()
    const newProfile: Profile = { id, name: `Profile ${state.profiles.length + 1}` }
    setState(s => ({ ...s, profiles: [...s.profiles, newProfile], activeProfileId: id }))
  }

  function renameProfile(id: string, newName: string) {
    setState(s => ({
      ...s,
      profiles: s.profiles.map(p => p.id === id ? { ...p, name: newName } : p),
    }))
  }

  function deleteProfile(id: string) {
    if (state.profiles.length <= 1) {
      alert('You must have at least one profile.')
      return
    }
    setState(s => {
      const newProfiles = s.profiles.filter(p => p.id !== id)
      return {
        ...s,
        profiles: newProfiles,
        activeProfileId: s.activeProfileId === id ? newProfiles[0].id : s.activeProfileId,
        weightGoals: s.weightGoals.filter(g => g.profileId !== id),
      }
    })
  }

  function saveWeightGoal(targetLbs: number, targetDate: string) {
    const targetKg = lbsToKg(targetLbs)
    const goal: WeightGoal = {
      id: Date.now().toString(),
      profileId: activeProfile.id,
      targetWeightKg: targetKg,
      targetDate,
      createdAt: today,
    }
    setState(s => ({
      ...s,
      weightGoals: [...s.weightGoals.filter(g => g.profileId !== activeProfile.id), goal],
    }))
  }

  function deleteEntry(id: string) {
    setState(s => ({
      ...s,
      entries: s.entries.filter(e => e.id !== id),
    }))
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fitness-tracker-export-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="app">
      <header style={{ position: 'relative' }}>
        <button className="menu-btn" onClick={() => setShowMenu(true)} title="Menu">⋮</button>
        <h1>Fitness Tracker</h1>
        <button
          className="profile-icon"
          onClick={() => setShowManageProfiles(true)}
          title="Profiles"
          style={{
            position: 'fixed',
            top: '1rem',
            right: '1rem',
            width: '42px',
            height: '42px',
            borderRadius: '50%',
            background: '#3498db',
            color: 'white',
            border: 'none',
            fontSize: '1.1rem',
            fontWeight: 'bold',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
            zIndex: 100,
          }}
        >
          {activeProfile.name.charAt(0).toUpperCase()}
        </button>
      </header>

      {showMenu && (
        <div className="menu-overlay" onClick={() => setShowMenu(false)}>
          <div className="side-menu" onClick={e => e.stopPropagation()}>
            <button onClick={() => { setActiveTab('dashboard'); setShowMenu(false) }}>Dashboard</button>
            <button onClick={() => { setActiveTab('goals'); setShowMenu(false) }}>Weight Goal</button>
            <button onClick={() => { setActiveTab('history'); setShowMenu(false) }}>History</button>
          </div>
        </div>
      )}

      <main>
        {activeTab === 'dashboard' && (
          <Dashboard
            profile={activeProfile}
            todayEntries={state.entries.filter(e => e.date === today && e.profileId === activeProfile.id)}
            weekly={weeklyStats}
            onTrack={onTrack}
            latestWeightKg={latestWeightKg}
            activeGoal={activeGoal}
            onSaveWeight={(lbs: number) => saveTodayEntry({ weightKg: lbsToKg(lbs) })}
            onSaveCalories={(c: number, note: string) => saveTodayEntry({ calorieEstimate: c, note })}
          />
        )}
        {activeTab === 'goals' && (
          <WeightGoalSection
            profile={activeProfile}
            currentWeightKg={latestWeightKg}
            goal={activeGoal}
            onSave={saveWeightGoal}
            onUpdateProfile={updateActiveProfile}
          />
        )}
        {activeTab === 'history' && <History entries={state.entries.filter(e => e.profileId === activeProfile.id)} onExport={exportData} onDelete={deleteEntry} />}
      </main>

      {showManageProfiles && (
        <ManageProfiles
          profiles={state.profiles}
          activeId={state.activeProfileId}
          onClose={() => setShowManageProfiles(false)}
          onRename={renameProfile}
          onDelete={deleteProfile}
          onSwitch={(id) => {
            setState(s => ({ ...s, activeProfileId: id }))
            setShowManageProfiles(false)
          }}
          onAdd={addProfile}
        />
      )}
    </div>
  )
}

function Dashboard({ profile, todayEntries, weekly, onTrack, latestWeightKg, activeGoal, onSaveWeight, onSaveCalories }: any) {
  const [weightLbs, setWeightLbs] = useState('')
  const [calInput, setCalInput] = useState('')
  const [noteInput, setNoteInput] = useState('')

  const recommendedFromWeight = latestWeightKg && profile.tdee
    ? calculateTDEE(profile, latestWeightKg)?.target
    : null

  const goalCalories = activeGoal && latestWeightKg && profile.tdee
    ? calculateGoalCalories(latestWeightKg, activeGoal.targetWeightKg, activeGoal.targetDate, profile.tdee)
    : null

  return (
    <section>
      <h2>Dashboard – {profile.name}</h2>
      {profile.tdee && <p><strong>Current TDEE:</strong> {profile.tdee} kcal</p>}

      <div className="cards">
        <div className="card">
          <h3>Add Weight (lbs)</h3>
          <form onSubmit={e => { e.preventDefault(); const n = parseFloat(weightLbs); if (!isNaN(n)) { onSaveWeight(n); setWeightLbs('') } }}>
            <input type="number" step="0.1" value={weightLbs} onChange={e => setWeightLbs(e.target.value)} placeholder="lbs" />
            <button type="submit">Add Weight</button>
          </form>
          {todayEntries.filter((e: DailyEntry) => e.weightKg).length > 0 && (
            <p>Today avg: {kgToLbs(todayEntries.filter((e: DailyEntry) => e.weightKg).reduce((sum: number, e: DailyEntry) => sum + e.weightKg!, 0) / todayEntries.filter((e: DailyEntry) => e.weightKg).length)} lbs</p>
          )}
          {recommendedFromWeight && <p>Recommended calories (based on current weight): <strong>{recommendedFromWeight}</strong> kcal</p>}
        </div>

        <div className="card">
          <h3>Add Calorie Estimate</h3>
          <form onSubmit={e => { e.preventDefault(); const n = parseFloat(calInput); if (!isNaN(n)) { onSaveCalories(n, noteInput); setCalInput(''); setNoteInput('') } }}>
            <input type="number" value={calInput} onChange={e => setCalInput(e.target.value)} placeholder="calories" />
            <input type="text" value={noteInput} onChange={e => setNoteInput(e.target.value)} placeholder="note (optional)" />
            <button type="submit">Add Calories</button>
          </form>
          {todayEntries.filter((e: DailyEntry) => e.calorieEstimate).length > 0 && (
            <p>Today total: {todayEntries.filter((e: DailyEntry) => e.calorieEstimate).reduce((sum: number, e: DailyEntry) => sum + e.calorieEstimate!, 0)} kcal</p>
          )}
        </div>
      </div>

      <div className="stats">
        <p><strong>Weekly avg weight:</strong> {weekly.avgWeightKg ? kgToLbs(weekly.avgWeightKg) : '—'} lbs</p>
        <p><strong>Weekly avg calories:</strong> {weekly.avgCalories ?? '—'} kcal</p>
        {goalCalories && <p><strong>Goal calories to hit target weight:</strong> {goalCalories} kcal/day</p>}
        {onTrack && <p className={onTrack === 'on track' ? 'on-track' : 'off-track'}>Status: {onTrack.toUpperCase()}</p>}
      </div>

      <WeightChart entries={weekly.entries} />
    </section>
  )
}

function WeightChart({ entries }: { entries: DailyEntry[] }) {
  const weights = entries.filter(e => e.weightKg)
  if (weights.length < 2) return <p>Add at least 2 weight entries this week to see the chart.</p>
  const lbs = weights.map(e => kgToLbs(e.weightKg!))
  const min = Math.min(...lbs)
  const max = Math.max(...lbs)
  const range = max - min || 1
  return (
    <div className="chart">
      <h3>Weekly Weight (lbs)</h3>
      <svg viewBox="0 0 300 100" className="weight-chart">
        {weights.map((e, i) => {
          const x = (i / (weights.length - 1)) * 280 + 10
          const y = 90 - ((kgToLbs(e.weightKg!) - min) / range) * 70
          return <circle key={e.id} cx={x} cy={y} r="3" fill="#3498db" />
        })}
        <polyline fill="none" stroke="#3498db" strokeWidth="2"
          points={weights.map((e, i) => {
            const x = (i / (weights.length - 1)) * 280 + 10
            const y = 90 - ((kgToLbs(e.weightKg!) - min) / range) * 70
            return `${x},${y}`
          }).join(' ')} />
      </svg>
    </div>
  )
}

function WeightGoalSection({ profile, currentWeightKg, goal, onSave, onUpdateProfile }: any) {
  const height = profile.heightCm ? cmToFtIn(profile.heightCm) : { ft: '', inches: '' }
  const [targetLbs, setTargetLbs] = useState(goal ? kgToLbs(goal.targetWeightKg).toString() : '')
  const [targetDate, setTargetDate] = useState(goal?.targetDate || '')
  const [stats, setStats] = useState({
    age: profile.age?.toString() || '',
    gender: profile.gender || 'male',
    ft: height.ft.toString(),
    inches: height.inches.toString(),
    activityLevel: profile.activityLevel || 'moderate',
    goalType: profile.goal || 'maintain',
    weightLbs: currentWeightKg ? kgToLbs(currentWeightKg).toString() : '',
  })

  function saveStatsAndCalculate() {
    const weightKg = lbsToKg(parseFloat(stats.weightLbs) || 0)
    const heightCm = ftInToCm(parseFloat(stats.ft) || 0, parseFloat(stats.inches) || 0)
    const result = calculateTDEE({
      age: parseInt(stats.age),
      gender: stats.gender,
      heightCm,
      activityLevel: stats.activityLevel,
      goal: stats.goalType,
    }, weightKg)
    if (result) {
      onUpdateProfile({
        age: parseInt(stats.age),
        gender: stats.gender,
        heightCm,
        activityLevel: stats.activityLevel,
        goal: stats.goalType,
        tdee: result.tdee,
        targetCalories: result.target,
      })
    }
  }

  const recommended = goal && currentWeightKg && profile.tdee
    ? calculateGoalCalories(currentWeightKg, goal.targetWeightKg, goal.targetDate, profile.tdee)
    : null

  return (
    <section>
      <h2>Weight Goal – {profile.name}</h2>
      <p>Set your stats (to calculate TDEE) and a target weight + date. The app will show the average daily calories needed to reach the goal.</p>

      <h3>Profile Stats (for TDEE)</h3>
      <div className="form">
        <label>Age <input type="number" value={stats.age} onChange={e => setStats({ ...stats, age: e.target.value })} /></label>
        <label>Gender
          <select value={stats.gender} onChange={e => setStats({ ...stats, gender: e.target.value })}>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>Height
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input type="number" placeholder="ft" value={stats.ft} onChange={e => setStats({ ...stats, ft: e.target.value })} style={{ width: '80px' }} />
            <input type="number" placeholder="in" value={stats.inches} onChange={e => setStats({ ...stats, inches: e.target.value })} style={{ width: '80px' }} />
          </div>
        </label>
        <label>Current Weight (lbs) <input type="number" step="0.1" value={stats.weightLbs} onChange={e => setStats({ ...stats, weightLbs: e.target.value })} /></label>
        <label>Activity Level
          <select value={stats.activityLevel} onChange={e => setStats({ ...stats, activityLevel: e.target.value })}>
            <option value="sedentary">Sedentary</option>
            <option value="light">Light</option>
            <option value="moderate">Moderate</option>
            <option value="active">Active</option>
            <option value="very active">Very Active</option>
          </select>
        </label>
        <label>General Goal
          <select value={stats.goalType} onChange={e => setStats({ ...stats, goalType: e.target.value })}>
            <option value="lose">Lose weight</option>
            <option value="maintain">Maintain</option>
            <option value="gain">Gain weight</option>
          </select>
        </label>
        <button type="button" onClick={saveStatsAndCalculate}>Save Stats & Calculate TDEE</button>
      </div>
      {profile.tdee && <p>Current TDEE: <strong>{profile.tdee}</strong> kcal</p>}

      <h3 style={{ marginTop: '2rem' }}>Target Weight Goal</h3>
      <form className="form" onSubmit={e => { e.preventDefault(); const lbs = parseFloat(targetLbs); if (!isNaN(lbs) && targetDate) onSave(lbs, targetDate) }}>
        <label>Target Weight (lbs) <input type="number" step="0.1" value={targetLbs} onChange={e => setTargetLbs(e.target.value)} /></label>
        <label>Target Date <input type="date" value={targetDate} onChange={e => setTargetDate(e.target.value)} /></label>
        <button type="submit">Save Goal</button>
      </form>
      {goal && (
        <div className="result">
          <p>Target: <strong>{kgToLbs(goal.targetWeightKg)} lbs</strong> by {goal.targetDate}</p>
          {currentWeightKg && <p>Current: {kgToLbs(currentWeightKg)} lbs</p>}
          {recommended && <p>Recommended average calories to reach goal: <strong>{recommended}</strong> kcal/day</p>}
        </div>
      )}
    </section>
  )
}

function ManageProfiles({ profiles, activeId, onClose, onRename, onDelete, onSwitch, onAdd }: {
  profiles: Profile[]
  activeId: string
  onClose: () => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
  onSwitch: (id: string) => void
  onAdd: () => void
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Manage Profiles</h2>
        <button className="close-btn" onClick={onClose}>×</button>
        <ul className="profile-list">
          {profiles.map(p => (
            <li key={p.id} className={p.id === activeId ? 'active' : ''}>
              {editingId === p.id ? (
                <>
                  <input value={editName} onChange={e => setEditName(e.target.value)} autoFocus />
                  <button onClick={() => { onRename(p.id, editName); setEditingId(null) }}>Save</button>
                  <button onClick={() => setEditingId(null)}>Cancel</button>
                </>
              ) : (
                <>
                  <span onClick={() => onSwitch(p.id)} style={{ cursor: 'pointer', flex: 1 }}>
                    {p.name} {p.id === activeId && '(active)'}
                  </span>
                  <button onClick={() => { setEditingId(p.id); setEditName(p.name) }}>Rename</button>
                  <button onClick={() => onDelete(p.id)} disabled={profiles.length <= 1}>Delete</button>
                </>
              )}
            </li>
          ))}
        </ul>
        <button onClick={onAdd} style={{ marginTop: '1rem' }}>+ Add Profile</button>
      </div>
    </div>
  )
}

function History({ entries, onExport, onDelete }: { entries: DailyEntry[]; onExport: () => void; onDelete: (id: string) => void }) {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h2 style={{ margin: 0 }}>History</h2>
        <button type="button" onClick={onExport}>Export Data</button>
      </div>
      {sorted.length === 0 && <p>No entries yet.</p>}
      <ul className="history-list">
        {sorted.map(e => (
          <li key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>
              <strong>{e.date}</strong>
              {e.weightKg && ` – ${kgToLbs(e.weightKg)} lbs`}
              {e.calorieEstimate && ` – ${e.calorieEstimate} kcal`}
              {e.note && ` (${e.note})`}
            </span>
            <button type="button" onClick={() => onDelete(e.id)} style={{ background: '#e74c3c', marginLeft: '1rem' }}>Delete</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default App
