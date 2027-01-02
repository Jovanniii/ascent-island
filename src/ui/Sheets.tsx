/** Les feuilles qui glissent du bas : habitants, chronique, refuge, cordée, flamme, journée, boutique, fête, tâches. */
import { type ReactNode } from 'react'
import * as A from '../engine/actions.ts'
import { climberOf, FESTS, finalRewards, itemName, REWARDS, roleOf, SHOP, UPGRADES } from '../engine/catalog.ts'
import { bestStreak, durationLabel, formatDays } from '../engine/day.ts'
import { addDays } from '../engine/dates.ts'
import { finishedGoals, openTasks, residents, type ChronicleEvent } from '../engine/model.ts'
import { dayScore, doneThisWeek, expectedOn, isDoneOn, last7, levelOf, mood, xpToNextLevel } from '../engine/residents.ts'
import { hashSeed, seededRng } from '../engine/random.ts'
import { fill, ROLE_STORIES } from '../engine/stories.ts'
import { endDay, storyText, storyTone } from '../engine/world.ts'
import { currentVacation, isAway } from '../engine/vacation.ts'
import * as C from './commands.ts'
import { useApi, type SheetState } from './context.ts'
import { flameOf, longDate, monthDays, residentStatus, rhythmLabel, shortDate, WEEK_LETTERS } from './derive.ts'
import { DayDot } from './Hud.tsx'
import { GoalForm, HabitForm, TaskForm } from './Forms.tsx'
import { Settings } from './Settings.tsx'
import { VacationForm } from './VacationForm.tsx'

const Bar = ({ f, c }: { f: number; c: string }) => <u className="bar" style={{ '--f': `${f}%`, '--c': c } as React.CSSProperties} />
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase())

export function Sheet({ state }: { state: SheetState | null }) {
  const api = useApi()
  const content = state ? render(state) : null
  return (
    <section className={`sheet${state ? ' on' : ''}`} aria-label={content?.title ?? 'Détails'} aria-hidden={!state} role="dialog">
      <header>
        <b>{content?.title}</b>
        <button onClick={api.close} aria-label="Fermer">✕</button>
      </header>
      <div className="list" key={state ? JSON.stringify(state) : 'none'}>{content?.body}</div>
    </section>
  )
}

function render(s: SheetState): { title: string; body: ReactNode } {
  switch (s.kind) {
    case 'resident': return { title: '', body: <Resident id={s.id} /> }
    case 'goal': return { title: '', body: <GoalSheet id={s.id} /> }
    case 'habitForm': return { title: s.id ? "Modifier l'habitude" : 'Nouvel habitant', body: <HabitForm id={s.id} /> }
    case 'goalForm': return { title: s.id ? "Modifier l'objectif" : 'Nouvel objectif', body: <GoalForm id={s.id} /> }
    case 'taskForm': return { title: s.id ? 'Modifier la tâche' : 'Nouvelle tâche', body: <TaskForm id={s.id} /> }
    case 'people': return { title: 'Les habitants', body: <People /> }
    case 'chronicle': return { title: "Chronique de l'île", body: <Chronicle since={s.since ?? 0} /> }
    case 'refuge': return { title: 'Le refuge des souvenirs', body: <Refuge /> }
    case 'flame': return { title: 'Ta flamme', body: <Flame /> }
    case 'day': return { title: 'Ta journée', body: <Day /> }
    case 'shop': return { title: 'Boutique', body: <Shop /> }
    case 'bonus': return { title: 'Fête du village', body: <Bonus /> }
    case 'vacation': return { title: "Vacances de l'île", body: <VacationForm /> }
    case 'tasks': return { title: 'Tâches', body: <Tasks /> }
  }
}

/* ---------- un habitant ---------- */
function Resident({ id }: { id: string }) {
  const api = useApi()
  const { data } = api
  const h = data.habits.find((x) => x.id === id)
  if (!h) return null
  const r = roleOf(h.role)
  const m = mood(h.forme)
  const level = levelOf(h.xp)
  const toNext = xpToNextLevel(h.xp)
  const week = last7(h, data.today)
  const away = !h.dead && isAway(data, data.today)
  const news = data.chronicle.filter((e) => e.habitId === id || e.otherHabitId === id).slice(-5).reverse()
  const il = r.feminine ? 'elle' : 'il'
  return (
    <>
      <h2 className="sr-only">{h.residentName}, {r.job}</h2>
      <div className="card">
        <i className="av big" style={{ background: r.color }}>{h.residentName[0]}</i>
        <div>
          <b>{h.residentName}, {r.job}</b>
          <span>{h.name} · {rhythmLabel(h.timesPerWeek)}</span>
        </div>
      </div>
      <p className="lead">
        {h.dead ? `${h.residentName} n'est plus là depuis le ${shortDate(h.deadOn ?? data.today)}. Sa maison est fermée.`
          : away ? `${h.residentName} est en vacances avec toute l'île, jusqu'au ${shortDate(data.vacation!.to)}.`
          : h.paused ? `${h.residentName} est en vacances : ton habitude est en pause, rien ne bouge pour ${r.feminine ? 'elle' : 'lui'}.`
            : `${h.residentName} vit au rythme de ton habitude « ${h.name} ». Plus tu es régulier, mieux ${il} se porte.`}
      </p>
      <div className="row"><div>
        <b>{h.dead ? 'Disparu' : h.paused || away ? 'En vacances' : cap(m.name)}</b>
        <span>forme {Math.round(h.forme)} sur 100 · {week} séance{week > 1 ? 's' : ''} sur {h.timesPerWeek} ces 7 derniers jours</span>
        <Bar f={h.dead ? 0 : h.forme} c={m.color} />
      </div></div>
      <div className="row"><div>
        <b>Niveau {level}</b>
        <span>{fill(ROLE_STORIES[h.role].levels[level] || `${h.residentName} s'installe tout juste.`, { n: h.residentName })}{toNext !== null ? ` · prochain niveau dans ${toNext} jour${toNext > 1 ? 's' : ''} d'habitude` : ''}</span>
      </div></div>
      <div className="sec">Ses dernières nouvelles</div>
      {news.length ? news.map((e) => <News key={e.id} e={e} withDate />) : <p className="lead">Pas encore de nouvelles.</p>}
      <div className="sec">Réglages</div>
      {h.dead ? (
        <button className="row can" onClick={() => {
          api.act((d, ctx) => A.revive(d, id, ctx)); api.scene()?.fanfare(); api.scene()?.focusResident(id)
          api.toast({ text: fill(ROLE_STORIES[h.role].revive, { n: h.residentName }), ms: 3200 })
        }}>
          <div><b>Faire revenir {h.residentName}</b><span>{cap(il)} revient avec une forme de 40 et garde son niveau</span></div><strong>↺</strong>
        </button>
      ) : (
        <button className="row" onClick={() => {
          api.act((d, ctx) => A.setPaused(d, id, !h.paused, ctx))
          api.toast(h.paused ? `${h.residentName} est de retour` : `${h.residentName} part en vacances`)
        }}>
          <div><b>{h.paused ? "Reprendre l'habitude" : 'Mettre en pause'}</b><span>{h.paused ? `${h.residentName} rentre de vacances` : `Vacances, maladie : rien ne bouge pour ${r.feminine ? 'elle' : 'lui'} pendant la pause`}</span></div>
          <strong>{h.paused ? '▶' : '❚❚'}</strong>
        </button>
      )}
      <button className="row" onClick={() => api.open({ kind: 'habitForm', id })}>
        <div><b>Modifier l'habitude</b><span>Nom, rythme, prénom de l'habitant</span></div><strong>✎</strong>
      </button>
      <button className="row" onClick={() => { api.close(); api.scene()?.focusResident(id) }}>
        <div><b>Voir son domaine</b><span>La caméra t'y emmène</span></div><strong>👁</strong>
      </button>
    </>
  )
}

function People() {
  const api = useApi()
  const { data } = api
  const list = residents(data)
  const alumni = finishedGoals(data)
  const vacation = currentVacation(data)
  const away = isAway(data, data.today)
  return (
    <>
      <p className="lead">Chaque habitude fait vivre un habitant. Régulier, il prospère et son domaine grandit tout seul. Irrégulier, il décline, jusqu'à pouvoir disparaître. La vie est dure sur l'île.</p>
      {list.length > 0 && (
        <button className="row" onClick={() => api.open({ kind: 'vacation' })}>
          <i className="av vac" aria-hidden="true">🏖</i>
          <div>
            <b>{vacation ? "L'île en vacances" : "Mettre toute l'île en vacances"}</b>
            <span>{vacation ? `Du ${shortDate(vacation.from)} au ${shortDate(vacation.to)}` : 'Tu pars ? Personne ne dépérit, ta flamme attend'}</span>
          </div>
          <strong>›</strong>
        </button>
      )}
      {list.map((h) => {
        const m = mood(h.forme)
        return (
          <button className="row" key={h.id} onClick={() => api.open({ kind: 'resident', id: h.id })}>
            <i className="av" style={{ background: roleOf(h.role).color }}>{h.residentName[0]}</i>
            <div>
              <b>{h.residentName}, {roleOf(h.role).job}</b>
              <span>{h.name} · {rhythmLabel(h.timesPerWeek)} · {residentStatus(h, away)} · niveau {levelOf(h.xp)}</span>
              <Bar f={h.dead ? 0 : h.forme} c={m.color} />
            </div>
            <strong>›</strong>
          </button>
        )
      })}
      {A.freeRoles(data).length > 0 && (
        <button className="row can" onClick={() => api.open({ kind: 'habitForm' })}>
          <div><b>Ajouter une habitude</b><span>Un nouvel habitant s'installe sur l'île</span></div><strong>＋</strong>
        </button>
      )}
      <div className="sec">Souvenirs</div>
      <button className="row" onClick={() => api.open({ kind: 'refuge' })}>
        <i className="av" style={{ background: '#b9aa9a' }}>⛰</i>
        <div><b>Le refuge des souvenirs</b><span>{alumni.length ? `${alumni.length} grimpeur${alumni.length > 1 ? 's y ont' : ' y a'} laissé son histoire` : 'Les grimpeurs de tes objectifs finis y laisseront leur histoire'}</span></div>
        <strong>›</strong>
      </button>
      <Settings />
    </>
  )
}

/* ---------- chronique ---------- */
function News({ e, withDate = false, big = false }: { e: ChronicleEvent; withDate?: boolean; big?: boolean }) {
  const { data } = useApi()
  const text = storyText(e, data)
  if (!text) return null
  return <div className={`news ${big ? 'big ' : ''}${storyTone(e)}`}>{withDate && <em>{shortDate(e.date)}</em>}{text}</div>
}

function Chronicle({ since }: { since: number }) {
  const api = useApi()
  const { data } = api
  const seen = since
  const fresh = data.chronicle.slice(seen).filter((e) => ['death', 'level', 'goal', 'revive', 'fest', 'upgrade', 'arrival'].includes(e.kind))
  const days = [...new Set(data.chronicle.map((e) => e.date))].sort().reverse().slice(0, 30)
  const label = (d: string) => (d === data.today ? "Aujourd'hui" : d === addDays(data.today, -1) ? 'Hier' : longDate(d))
  return (
    <>
      {api.demo && <DemoTime />}
      {fresh.length > 0 && <><div className="sec">À retenir</div>{fresh.map((e) => <News key={e.id} e={e} withDate big />)}</>}
      {days.length === 0 && <p className="lead">La chronique raconte la vie de l'île, jour après jour. Elle commence quand le premier habitant s'installe.</p>}
      {days.map((d) => (
        <div key={d} style={{ display: 'contents' }}>
          <div className="sec">{label(d)}</div>
          {data.chronicle.filter((e) => e.date === d).map((e) => <News key={e.id} e={e} />)}
        </div>
      ))}
    </>
  )
}

/** Mode démo : faire passer le temps pour voir la vie dure. */
function DemoTime() {
  const api = useApi()
  const sim = (mode: '1' | 'reg' | 'irr' | 'abs') => {
    const n = mode === '1' ? 1 : mode === 'abs' ? 14 : 7
    let d = api.data
    const r = seededRng(hashSeed(d.today) + 3)
    const before = d.habits.filter((h) => h.dead).length
    const n0 = d.chronicle.length
    for (let k = 0; k < n; k++) {
      const ctx = { today: d.today, now: new Date().toISOString(), newId: () => crypto.randomUUID() }
      if (mode !== '1' || k > 0) {
        for (const h of residents(d)) {
          if (mode === 'abs' || h.dead || h.paused) continue
          const base = expectedOn(h, d.today, d.days) ? 1 : (h.timesPerWeek / 7) * 0.3
          if (r() < (mode === 'reg' ? base * 0.96 : base * 0.4)) d = A.setHabitDone(d, h.id, d.today, true, ctx)
        }
      }
      d = endDayDemo(d)
    }
    const deaths = d.habits.filter((h) => h.dead).length - before
    api.replace(d)
    api.open({ kind: 'chronicle', since: n0 })
    api.toast({ text: deaths ? `${deaths > 1 ? 'Des habitants ont' : 'Un habitant a'} disparu… La chronique raconte tout.` : `${n > 1 ? `${n} jours ont passé` : 'Un jour a passé'}. Voici la chronique.`, ms: 3400 })
  }
  return (
    <>
      <div className="sec">Faire passer le temps (démo)</div>
      <div className="demo-grid">
        <button onClick={() => sim('1')}>Demain</button>
        <button onClick={() => sim('reg')}>Une semaine régulière</button>
        <button onClick={() => sim('irr')}>Une semaine irrégulière</button>
        <button onClick={() => sim('abs')}>Deux semaines d'absence</button>
      </div>
    </>
  )
}
const endDayDemo = (d: Parameters<typeof endDay>[0]) => endDay(d, { now: new Date().toISOString(), newId: () => crypto.randomUUID() })

function Refuge() {
  const { data } = useApi()
  const alumni = finishedGoals(data)
  return (
    <>
      <p className="lead">Quand un objectif est fini, son grimpeur part vers d'autres montagnes. Il laisse ici son histoire, et repasse de temps en temps au village.</p>
      {alumni.length === 0 && <p className="lead">Le refuge est encore vide. Ta première cordée arrivée au sommet y laissera son histoire.</p>}
      {alumni.map((g) => {
        const c = climberOf(g.climber)
        return (
          <div className="card" key={g.id}>
            <i className="av big" style={{ background: c.color }}>{c.name[0]}</i>
            <div>
              <b>{c.name}, {c.trait}</b>
              <span>{g.name} · terminé le {shortDate(g.completedOn!)}</span>
              <p>{c.name} t'a accompagné de camp en camp jusqu'au sommet, en {g.milestones.slice(0, 3).join(', ')}. {c.bio}</p>
              <span>Trophée : {itemName(g.rewards[3])}</span>
            </div>
          </div>
        )
      })}
    </>
  )
}

/* ---------- une cordée ---------- */
function GoalSheet({ id }: { id: string }) {
  const api = useApi()
  const g = api.data.goals.find((x) => x.id === id)
  if (!g) return null
  const c = climberOf(g.climber)
  const huge = g.months >= 6
  return (
    <>
      <h2 className="sr-only">{g.name}</h2>
      <div className="card">
        <i className="av big" style={{ background: c.color }}>{c.name[0]}</i>
        <div><b>{g.name}</b><span>{c.name}, {c.trait}</span><p>{c.bio}</p><span>« {c.quotes[Math.max(0, Math.min(3, g.reached - 1))]} »</span></div>
      </div>
      <p className="lead">Projet {g.months >= 12 ? (g.months === 12 ? "d'un an" : `de ${g.months} mois`) : `de ${g.months} mois`} : {huge ? 'la récompense finale est spectaculaire' : 'la récompense finale est belle'}. Choisis ce que chaque étape fait apparaître sur ton île.</p>
      {[0, 1, 2, 3].map((k) => {
        const big = k === 3
        const opts = big ? finalRewards(g.months) : REWARDS.small
        const got = k < g.reached
        return (
          <div className={`row ${got ? 'can' : ''}`} key={k}>
            <div><b>{g.milestones[k]}{big ? ' · arrivée' : ''}</b><span>{got ? 'franchie ✓' : k === g.reached ? 'prochaine étape' : 'à venir'}</span></div>
            {got ? <span>{itemName(g.rewards[k]!)}</span> : (
              <select aria-label={`Récompense de l'étape ${k + 1}`} value={g.rewards[k]} onChange={(e) => { api.act((d, ctx) => A.setGoalReward(d, id, k, e.target.value, ctx)); api.toast('Récompense choisie') }}>
                {opts.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
              </select>
            )}
          </div>
        )
      })}
      {!g.completedOn && (
        <>
          <div className="actions">
            <button className="btn primary" onClick={() => C.advanceGoal(api, id)}>Valider « {g.milestones[g.reached]} »</button>
          </div>
          <div className="sec">Réglages</div>
          {g.reached > 0 && (
            <button className="row" onClick={() => { api.act((d, ctx) => A.undoGoalStep(d, id, ctx)); api.toast('Dernière étape annulée') }}>
              <div><b>Annuler la dernière étape</b><span>Une erreur de doigt ? La cordée redescend d'un camp.</span></div><strong>↶</strong>
            </button>
          )}
          <button className="row" onClick={() => api.open({ kind: 'goalForm', id })}>
            <div><b>Modifier l'objectif</b><span>Nom, durée, nom des étapes</span></div><strong>✎</strong>
          </button>
        </>
      )}
    </>
  )
}

/* ---------- flamme et journée ---------- */
function Flame() {
  const api = useApi()
  const { data } = api
  const f = flameOf(data)
  const best = Math.max(bestStreak(data.days), f.streak)
  const txt = f.state === 'feu' ? 'Chaque journée pleine ajoute une bûche au feu du village. Plus la série est longue, plus il est grand.'
    : f.state === 'braise' ? `Hier n'est pas complet. Ta braise garde tes ${f.streak} jours au chaud : rattrape hier et ta flamme repart. Tu peux rattraper un jour par semaine.`
      : 'Ta prochaine journée pleine allume la flamme. Ton record reste affiché pour toujours.'
  return (
    <>
      <p className="lead"><strong>{f.state === 'eteint' ? 'Flamme à allumer' : `${f.streak} jour${f.streak > 1 ? 's' : ''}`}</strong> · {txt}</p>
      {f.canRecover && (
        <button className="row can" onClick={() => C.recover(api)}>
          <div><b>Rattraper hier</b><span>{longDate(f.missed)} · ta série de {f.streak} jours continue</span></div><strong>↺</strong>
        </button>
      )}
      <div className="cal" role="table" aria-label="Quatre dernières semaines">
        {WEEK_LETTERS.map((L, i) => <em key={i}>{L}</em>)}
        {monthDays(data).map((d) => <DayDot key={d} date={d} big />)}
      </div>
      <div className="legend"><span><i className="ok" />pleine</span><span><i className="part" style={{ '--p': '50%' } as React.CSSProperties} />en partie</span><span><i className="rec" />rattrapée</span><span><i className="vac" />vacances</span><span><i className="none" />repos</span></div>
      <div className="row"><div><b>Record</b><span>ta plus longue série</span></div><strong>{best}</strong></div>
    </>
  )
}

function Day() {
  const api = useApi()
  const { data } = api
  const sc = dayScore(data.habits, data.today, data.days)
  const away = isAway(data, data.today)
  return (
    <>
      {away && <p className="lead"><strong>L'île est en vacances.</strong> Rien n'est attendu aujourd'hui ; une habitude faite quand même compte en bonus.</p>}
      {!away && <p className="lead"><strong>{Math.round(sc * 100)} %</strong> · Ta journée est pleine à 80 % des habitudes attendues aujourd'hui. Une habitude à 2 fois par semaine n'est attendue que si tu en as besoin pour tenir ton rythme ; sinon, la faire compte en bonus.</p>}
      {residents(data).map((h) => {
        const ex = !away && expectedOn(h, data.today, data.days)
        const done = isDoneOn(h, data.today)
        return (
          <button className={`row check ${done ? 'done' : ''}`} key={h.id} onClick={() => C.toggleHabit(api, h.id)} aria-pressed={done}>
            <i className="box" aria-hidden="true">{done ? '✓' : ''}</i>
            <div><b>{h.name}</b><span>{h.residentName} · {rhythmLabel(h.timesPerWeek)}{h.timesPerWeek < 7 ? ` · ${doneThisWeek(h, data.today)}/${h.timesPerWeek} cette semaine` : ''} · {h.dead ? 'disparu' : h.paused ? 'en pause' : done ? 'fait ✓' : ex ? "attendue aujourd'hui" : 'pas attendue, bonus possible'}</span></div>
          </button>
        )
      })}
    </>
  )
}

/* ---------- boutique et fête ---------- */
function Shop() {
  const api = useApi()
  const { data } = api
  const a = A.available(data)
  const groups: [string, number, number][] = [['Petits plaisirs', 0, 3], ['En une ou deux semaines', 4, 14], ['En un mois', 15, 45], ['Les grands projets', 46, 1e9]]
  return (
    <>
      <p className="lead"><strong>{formatDays(Math.max(0, a))} en poche.</strong> Les habitants s'équipent tout seuls quand tu es régulier. Ici, tu choisis toi-même : une journée pleine te donne 1 jour à dépenser.</p>
      {groups.map(([t, lo, hi]) => (
        <div key={t} style={{ display: 'contents' }}>
          <div className="sec">{t}</div>
          {SHOP.filter((it) => it.days >= lo && it.days <= hi).map((it) => {
            const miss = it.days - a
            const out = A.isSoldOut(data, it.id)
            const owned = data.owned[it.id] ?? 0
            const status = out ? 'déjà sur ton île' : miss <= 0 ? 'disponible' : `il te manque ${formatDays(miss)} · vers le ${shortDate(addDays(data.today, Math.ceil(miss)))}`
            return (
              <button key={it.id} className={`row ${out ? 'lock' : miss <= 0 ? 'can' : ''}`} disabled={out} onClick={() => C.buy(api, it.id)}>
                <div><b>{it.name}</b><span>{durationLabel(it.days)} · {status}</span></div><strong>{out ? '✓' : owned || ''}</strong>
              </button>
            )
          })}
        </div>
      ))}
    </>
  )
}

function Bonus() {
  const api = useApi()
  const { data } = api
  const g = data.festGauge
  if (g < A.FEST_GAUGE_FULL) {
    return (
      <>
        <p className="lead">Chaque journée pleine remplit la jauge. À {A.FEST_GAUGE_FULL}, tu peux organiser une fête (tout le monde reprend des forces) ou embellir l'île gratuitement. Encore {A.FEST_GAUGE_FULL - g} journée{A.FEST_GAUGE_FULL - g > 1 ? 's' : ''} pleine{A.FEST_GAUGE_FULL - g > 1 ? 's' : ''}.</p>
        <Bar f={(g / A.FEST_GAUGE_FULL) * 100} c="#ffd46b" />
      </>
    )
  }
  const r = seededRng(hashSeed(data.today) + 7)
  const ups = UPGRADES.filter(([k]) => !A.isSoldOut(data, k)).map((u) => [u, r()] as const).sort((x, y) => x[1] - y[1]).slice(0, 2).map(([u]) => u)
  return (
    <>
      <p className="lead">{A.FEST_GAUGE_FULL} journées pleines ! Choisis ce qui arrive sur l'île.</p>
      {FESTS.map((f, k) => (
        <button key={f.id} className="row can" onClick={() => C.holdFest(api, k)}><div><b>{f.name}</b><span>{f.description}</span></div><strong>🎉</strong></button>
      ))}
      {ups.map(([k, n]) => (
        <button key={k} className="row can" onClick={() => C.takeUpgrade(api, k)}><div><b>{n}</b><span>Un cadeau de ta régularité, sans rien dépenser</span></div><strong>✦</strong></button>
      ))}
    </>
  )
}

/* ---------- tâches ---------- */
function Tasks() {
  const api = useApi()
  const { data } = api
  const open = openTasks(data).sort((a, b) => Number(b.urgent) - Number(a.urgent))
  const done = data.tasks.filter((t) => t.doneOn === data.today)
  return (
    <>
      <p className="lead">Chaque tâche est un mouton égaré sur l'île ; une tâche urgente, un orage silencieux. Touche-le sur l'île, ou coche-le ici, quand c'est fait.</p>
      <button className="row can" onClick={() => api.open({ kind: 'taskForm' })}><div><b>Ajouter une tâche</b><span>Un mouton de plus à ramener</span></div><strong>＋</strong></button>
      {open.length === 0 && <p className="lead">Aucun mouton égaré. L'île est tranquille.</p>}
      {open.map((t) => (
        <div className="row check" key={t.id}>
          <button className="mini" onClick={() => C.completeTask(api, t.id)} aria-label={`Terminer : ${t.name}`}>○</button>
          <div><b>{t.name}{t.urgent && <span className="badge-urgent">urgent</span>}</b><span>{t.urgent ? 'Orage' : 'Mouton égaré'} depuis le {shortDate(t.createdOn)}</span></div>
          <button className="mini" onClick={() => { api.close(); api.scene()?.focusTask(t.id) }} aria-label={`Voir sur l'île : ${t.name}`}>👁</button>
          <button className="mini" onClick={() => api.open({ kind: 'taskForm', id: t.id })} aria-label={`Modifier : ${t.name}`}>✎</button>
        </div>
      ))}
      {done.length > 0 && <div className="sec">Faites aujourd'hui</div>}
      {done.map((t) => (
        <div className="row check done" key={t.id}>
          <button className="mini" onClick={() => api.act((d, ctx) => A.reopenTask(d, t.id, ctx))} aria-label={`Rouvrir : ${t.name}`}>✓</button>
          <div><b>{t.name}</b><span>rentré à la ferme</span></div>
        </div>
      ))}
    </>
  )
}
