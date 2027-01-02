/** Le haut de l'écran (flamme, semaine, cordées, boutons) et le bas (habitants du jour, boutique, tâches). */
import { MAX_ACTIVE_GOALS, climberOf, roleOf, SHOP } from '../engine/catalog.ts'
import { bestStreak, FULL, formatDays } from '../engine/day.ts'
import { activeGoals, openTasks, residents } from '../engine/model.ts'
import { dayScore, expectedOn, isDoneOn, mood } from '../engine/residents.ts'
import { todayValue } from '../engine/world.ts'
import { currentVacation, isAway } from '../engine/vacation.ts'
import { available, FEST_GAUGE_FULL, freeRoles, isSoldOut } from '../engine/actions.ts'
import * as C from './commands.ts'
import { useApi } from './context.ts'
import { dayCell, flameOf, longDate, residentStatus, shortDate, visibleGoals, weekDays, weekdayLetter } from './derive.ts'

export function FlameIcon({ state, size = 34 }: { state: 'feu' | 'braise' | 'eteint'; size?: number }) {
  const c = state === 'feu' ? ['#ffe08a', '#ff8a3d'] : state === 'braise' ? ['#ff9a5a', '#c2412a'] : ['#e6e0ee', '#a49cb4']
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={`fg${state}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c[0]} />
          <stop offset="1" stopColor={c[1]} />
        </linearGradient>
      </defs>
      <path d="M12 2c1 3.2 4.6 5.4 4.6 10.2A4.9 4.9 0 0 1 12 22a4.9 4.9 0 0 1-4.9-5c0-2.3 1.2-3.9 2.4-5 .1 1.6.8 2.8 2 3.4C10.6 12 11.1 6.6 12 2z" fill={`url(#fg${state})`} />
      {state === 'braise' && (<><circle cx="9.6" cy="19" r="1" fill="#ffd46b" /><circle cx="14" cy="18.4" r=".8" fill="#ffd46b" /></>)}
    </svg>
  )
}

const CHECK = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2a1f4a" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
)

export function DayDot({ date, big = false }: { date: string; big?: boolean }) {
  const { data } = useApi()
  const c = dayCell(data, date)
  const style = c.cls.includes('part') || c.cls.startsWith('now') ? ({ '--p': `${c.pct}%` } as React.CSSProperties) : undefined
  return (
    <i className={c.cls} style={style} title={c.label} aria-label={`${big ? '' : ''}${c.label}`}>
      {big ? Number(date.slice(8, 10)) : weekdayLetter(date)}
    </i>
  )
}

export function Hud() {
  const api = useApi()
  const { data } = api
  const f = flameOf(data)
  const best = Math.max(bestStreak(data.days), f.streak)
  const sc = dayScore(data.habits, data.today, data.days)
  const vacation = currentVacation(data)
  const away = isAway(data, data.today)
  const full = todayValue(data) >= 1
  const word = f.state === 'braise' ? 'sous la braise' : f.streak > 1 ? 'jours de suite' : f.streak === 1 ? 'jour' : 'à allumer'
  const unread = data.chronicle.length - data.chronicleSeen
  const goals = visibleGoals(data)
  const canAddGoal = activeGoals(data).length < MAX_ACTIVE_GOALS
  const scene = api.scene

  return (
    <div className="hud">
      <div className="t">
        <small id="date">{longDate(data.today)}</small>
        <button
          className={`streak ${f.state}${f.canRecover ? ' rec' : ''}`}
          onClick={() => api.open({ kind: 'flame' })}
          aria-label={f.state === 'eteint' ? `Flamme à allumer, record ${best} jours. Ouvrir le calendrier` : `Flamme : ${f.streak} jours${f.state === 'braise' ? ', sous la braise, rattrapage possible' : ''}. Record ${best} jours. Ouvrir le calendrier`}
        >
          <FlameIcon state={f.state} />
          <b>{f.state === 'eteint' ? '' : f.streak}</b>
          <span>{word}<em>{f.canRecover ? 'rattrape hier' : `record ${best}`}</em></span>
        </button>
        <div className="week" aria-label="Ta semaine">
          {weekDays(data).map((d) => <DayDot key={d} date={d} />)}
        </div>
        <div className="goals">
          {vacation && (
            <button className="gp vac" onClick={() => api.open({ kind: 'vacation' })}>
              🏖 {away ? `En vacances jusqu'au ${shortDate(vacation.to)}` : `Vacances dès le ${shortDate(vacation.from)}`}
            </button>
          )}
          {goals.map((g) => {
            const c = climberOf(g.climber)
            const fin = !!g.completedOn
            return (
              <div className="gp" key={g.id}>
                <span role="button" tabIndex={0} aria-label={`${c.name}, grimpeur de ${g.name}`}
                  onClick={() => { scene()?.focusGoal(g.id); api.open({ kind: 'goal', id: g.id }) }}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); api.open({ kind: 'goal', id: g.id }) } }}>
                  <i className="cl" style={{ background: c.color }}>{c.name[0]}</i>{g.name}
                </span>
                <b aria-hidden="true">{[0, 1, 2, 3].map((k) => <i key={k} className={k < g.reached ? 'on' : ''} />)}</b>
                <button className={fin ? 'ok' : ''} disabled={fin} onClick={() => C.advanceGoal(api, g.id)}
                  aria-label={fin ? `${g.name} : objectif atteint` : `Valider l'étape suivante de ${g.name} : ${g.milestones[g.reached]}`}>
                  {fin ? '✓' : '+'}
                </button>
              </div>
            )
          })}
          {canAddGoal && (
            <button className="gp add" onClick={() => api.open({ kind: 'goalForm' })}>＋ {goals.length ? 'Objectif' : 'Ajouter un objectif'}</button>
          )}
        </div>
      </div>
      <div className="side">
        <button className="ring" onClick={() => api.open({ kind: 'day' })} aria-label={away && !full ? "L'île est en vacances" : `Journée faite à ${Math.round(sc * 100)} %, pleine à 80 %`}>
          <svg viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="27" fill="rgba(30,40,80,.4)" stroke="rgba(255,255,255,.25)" strokeWidth="6" />
            <circle cx="32" cy="32" r="27" fill="none" stroke={full ? '#7be0a0' : away ? '#8fb4ff' : '#ffd46b'} strokeWidth="6" strokeLinecap="round" strokeDasharray="169.6"
              strokeDashoffset={169.6 * (1 - (away && !full ? 0 : Math.min(1, sc / FULL)))} style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.3,1.3,.5,1),stroke .3s' }} />
          </svg>
          <span>{full ? <b>✓<em>pleine</em></b> : away ? <b>🏖<em>vacances</em></b> : <b>{Math.round(sc * 100)}<small>{'\u202f'}%</small><em>journée</em></b>}</span>
        </button>
        <button className="snd" onClick={() => scene()?.home()} aria-label="Revenir au village">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M12 3 2 11.5h3V20h5v-5h4v5h5v-8.5h3z" /></svg>
        </button>
        <button className="snd" onClick={() => api.open({ kind: 'people' })} aria-label="Les habitants et les réglages">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><circle cx="8" cy="8" r="3.2" /><circle cx="16.5" cy="9" r="2.6" /><path d="M2.5 19c0-3.3 2.5-5.6 5.5-5.6s5.5 2.3 5.5 5.6zM13.6 19c.2-2.2-.5-3.9-1.6-5 3.8-1.4 9.3.1 9.5 5z" /></svg>
        </button>
        <button className="snd chron" onClick={() => api.open({ kind: 'chronicle' })} aria-label={`Chronique de l'île${unread > 0 ? `, ${unread} nouvelles` : ''}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5.5C6.5 4 9.5 4 12 5.5v14C9.5 18 6.5 18 4 19.5zM20 5.5C17.5 4 14.5 4 12 5.5v14c2.5-1.5 5.5-1.5 8 0z" /></svg>
          <em>{unread > 0 ? unread : ''}</em>
        </button>
        <button className="snd" onClick={() => scene()?.overview()} aria-label="Voir toute l'île">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 18c2 1.3 4 1.3 6 0s4-1.3 6 0 4 1.3 6 0" /><path d="m6 15 5-9 3 5 2-2 3 6" fill="rgba(255,255,255,.25)" /></svg>
        </button>
      </div>
    </div>
  )
}

export function BottomBar() {
  const api = useApi()
  const { data } = api
  const list = residents(data)
  const canAdd = freeRoles(data).length > 0
  const away = isAway(data, data.today)
  const tiles = list.length + (canAdd ? 1 : 0)
  const open = openTasks(data)
  const storms = open.filter((t) => t.urgent).length
  const sheep = open.length - storms
  const a = available(data)
  const can = SHOP.filter((it) => !isSoldOut(data, it.id) && a >= it.days)
  const next = SHOP.filter((it) => !isSoldOut(data, it.id) && a < it.days).sort((x, y) => x.days - y.days)[0]
  const gauge = data.festGauge
  const rows2 = tiles > 3

  return (
    <>
      <nav className={`dock n${Math.max(1, tiles)}${rows2 ? ' rows2' : ''}`} aria-label="Habitudes du jour">
        {list.map((h) => {
          const r = roleOf(h.role)
          const done = isDoneOn(h, data.today)
          const ex = !away && expectedOn(h, data.today, data.days)
          const m = mood(h.forme)
          const st = residentStatus(h, away)
          return (
            <button key={h.id} className={`hb ${done ? 'done' : ''} ${h.dead ? 'dead' : ''}`} aria-pressed={done}
              onClick={() => C.toggleHabit(api, h.id)}
              onContextMenu={(e) => { e.preventDefault(); api.open({ kind: 'resident', id: h.id }) }}
              aria-label={`${h.name}, habitude de ${h.residentName} ${r.job}, ${st}, ${done ? "faite aujourd'hui" : ex ? "attendue aujourd'hui" : "pas attendue aujourd'hui"}`}>
              <i style={{ color: r.color, background: done ? r.color : undefined }}>{CHECK}</i>
              <div>
                <b>{h.name}</b>
                <span>{h.residentName} · {st}</span>
                <u style={{ '--f': `${h.dead ? 0 : h.forme}%`, '--c': m.color } as React.CSSProperties} />
              </div>
              {!done && !ex && !h.dead && !h.paused && <small>bonus</small>}
            </button>
          )
        })}
        {canAdd && (
          <button className="hb add" onClick={() => api.open({ kind: 'habitForm' })} aria-label="Ajouter une habitude : un nouvel habitant">
            <i style={{ color: '#fff' }} aria-hidden="true">＋</i>
            <div><b>{list.length ? 'Habitude' : 'Première habitude'}</b><span>un nouvel habitant</span></div>
          </button>
        )}
      </nav>
      <button className="tasks" onClick={() => api.open({ kind: 'tasks' })}>
        {open.length ? [storms ? `${storms} orage${storms > 1 ? 's' : ''} urgent${storms > 1 ? 's' : ''}` : '', sheep ? `${sheep} mouton${sheep > 1 ? 's' : ''} égaré${sheep > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') : '＋ Tâche'}
      </button>
      {list.length > 0 && (
        <button className={`bonus${gauge >= FEST_GAUGE_FULL ? ' ready' : ''}`} onClick={() => api.open({ kind: 'bonus' })}
          aria-label={gauge >= FEST_GAUGE_FULL ? "Fête du village prête : organiser une fête ou embellir l'île" : `Fête du village : ${gauge} journées pleines sur ${FEST_GAUGE_FULL}`}>
          {gauge >= FEST_GAUGE_FULL ? '🎉 Fête prête !' : `🎉 Fête : ${gauge}/${FEST_GAUGE_FULL}`}
        </button>
      )}
      {list.length > 0 && (
        <div className="next" aria-live="polite">
          {can.length ? <><b>{can.length}</b> achat{can.length > 1 ? 's' : ''} possible{can.length > 1 ? 's' : ''}</> : next ? `${next.name} : plus que ${formatDays(next.days - a)}` : ''}
        </div>
      )}
      <button className="shopb" onClick={() => api.open({ kind: 'shop' })} aria-label={`Ouvrir la boutique, ${formatDays(Math.max(0, a))} en poche`}>
        Boutique <em>{formatDays(Math.max(0, a)).replace(' jours', ' j').replace(' jour', ' j')}</em>
      </button>
    </>
  )
}
