import { describe, expect, it } from 'vitest'
import {
  buildDigest,
  findTargets,
  isDateInWindow,
  localDateIn,
  parseStoredAction,
  toStoredPayload,
  type AgentAction,
  type StoredAgentAction,
} from '../../supabase/functions/_shared/island.ts'

const stored = (action: AgentAction, created_at = '2026-12-26T10:00:00Z'): StoredAgentAction => ({
  id: crypto.randomUUID(),
  created_at,
  ...toStoredPayload(action),
})

const island = {
  today: '2026-12-26',
  habits: [
    { id: 'h1', name: 'Marcher 20 min', role: 'fermier', residentName: 'Marius', timesPerWeek: 3, doneDates: ['2026-12-21', '2026-12-26'], forme: 80, dead: false, paused: false, archived: false },
    { id: 'h2', name: 'Lire', role: 'boulangere', residentName: 'Rose', timesPerWeek: 7, doneDates: [], forme: 20, dead: false, paused: false, archived: false },
    { id: 'h3', name: 'Ski', role: 'skieur', residentName: 'Léo', timesPerWeek: 1, doneDates: [], forme: 0, dead: true, paused: false, archived: false },
    { id: 'h4', name: 'Ancienne', role: 'pecheur', residentName: 'Yann', timesPerWeek: 2, doneDates: [], forme: 50, dead: false, paused: true, archived: true },
    { id: 'h5', name: 'Yoga', role: 'jardiniere', residentName: 'Lou', timesPerWeek: 2, doneDates: [], forme: 45, dead: false, paused: true, archived: false },
    { id: 'h6', name: 'Eau', role: 'apicultrice', residentName: 'Mila', timesPerWeek: 7, doneDates: [], forme: 40, dead: false, paused: false, archived: false },
  ],
  goals: [
    { id: 'g1', name: 'Courir un semi', climber: 'nina', reached: 1, milestones: ['5 km', '10 km', '15 km', '21 km'] },
    { id: 'g2', name: 'Fini', climber: 'paco', reached: 4, milestones: ['a', 'b', 'c', 'd'], completedOn: '2026-12-01' },
  ],
  tasks: [
    { id: 't1', name: 'Appeler le garage', urgent: false, createdOn: '2026-12-20' },
    { id: 't2', name: 'Payer les impôts', urgent: true, createdOn: '2026-12-24' },
    { id: 't3', name: 'Fait', urgent: false, createdOn: '2026-12-01', doneOn: '2026-12-02' },
  ],
  days: { '2026-12-25': { value: 1 }, '2026-12-24': { value: 0.333 } },
  chronicle: [
    { id: 'e1', date: '2026-12-24', kind: 'good', habitId: 'h1' },
    { id: 'e2', date: '2026-12-25', kind: 'goal', goalId: 'g1', text: 'Nina a planté le fanion.' },
  ],
}

describe('parseStoredAction', () => {
  it('relit chaque type d’action', () => {
    const actions: AgentAction[] = [
      { kind: 'set_habit_done', habitId: 'h1', date: '2026-12-26', done: true },
      { kind: 'add_task', taskId: 'x', name: 'Acheter du pain', urgent: false },
      { kind: 'complete_task', taskId: 't1' },
      { kind: 'reach_milestone', goalId: 'g1' },
      { kind: 'write_story', eventId: 'e1', text: 'Marius a rentré le foin.' },
    ]
    for (const a of actions) expect(parseStoredAction(stored(a))).toEqual(a)
  })

  it('nettoie les espaces des textes', () => {
    expect(parseStoredAction(stored({ kind: 'add_task', taskId: 'x', name: '  Pain ', urgent: true }))).toEqual({
      kind: 'add_task', taskId: 'x', name: 'Pain', urgent: true,
    })
  })

  it('refuse une action mal formée ou inconnue', () => {
    const row = (kind: string, payload: Record<string, unknown>) =>
      ({ id: '1', kind, payload, created_at: '' }) as StoredAgentAction
    expect(parseStoredAction(row('set_habit_done', { habitId: 'h1', date: '26/12', done: true }))).toBeNull()
    expect(parseStoredAction(row('set_habit_done', { habitId: 'h1', date: '2026-12-26' }))).toBeNull()
    expect(parseStoredAction(row('add_task', { taskId: 'x', name: ' ', urgent: false }))).toBeNull()
    expect(parseStoredAction(row('add_task', { taskId: 'x', name: 'a'.repeat(81), urgent: false }))).toBeNull()
    expect(parseStoredAction(row('complete_task', {}))).toBeNull()
    expect(parseStoredAction(row('reach_milestone', { goalId: 3 }))).toBeNull()
    expect(parseStoredAction(row('write_story', { eventId: 'e1', text: '' }))).toBeNull()
    expect(parseStoredAction(row('delete_everything', {}))).toBeNull()
    expect(parseStoredAction({ id: '1', kind: 'complete_task', created_at: '' } as unknown as StoredAgentAction)).toBeNull()
  })
})

describe('dates', () => {
  it('donne le jour local dans un fuseau', () => {
    const instant = new Date('2026-12-26T23:30:00Z')
    expect(localDateIn(instant, 'Europe/Paris')).toBe('2026-12-27')
    expect(localDateIn(instant, 'America/New_York')).toBe('2026-12-26')
    expect(localDateIn(instant, 'Pas/UnFuseau')).toBe('2026-12-26')
  })

  it('accepte les 7 derniers jours, pas le futur', () => {
    expect(isDateInWindow('2026-12-26', '2026-12-26')).toBe(true)
    expect(isDateInWindow('2026-12-19', '2026-12-26')).toBe(true)
    expect(isDateInWindow('2026-12-18', '2026-12-26')).toBe(false)
    expect(isDateInWindow('2026-12-27', '2026-12-26')).toBe(false)
    expect(isDateInWindow('hier', '2026-12-26')).toBe(false)
  })
})

describe('buildDigest', () => {
  const pending = [stored({ kind: 'complete_task', taskId: 't1' })]
  const digest = buildDigest(island, { today: '2026-12-26', syncedAt: '2026-12-26T09:00:00Z', pending })

  it('résume les habitants encore sur l’île', () => {
    expect(digest.habitants.map((h) => h.habitant)).toEqual(['Marius', 'Rose', 'Léo', 'Lou', 'Mila'])
    const marius = digest.habitants[0]!
    expect(marius).toMatchObject({ habitude_id: 'h1', fait_aujourdhui: true, fait_cette_semaine: 2, reste_cette_semaine: 1, dernier_jour_fait: '2026-12-26', etat: 'en forme' })
    expect(digest.habitants.map((h) => h.etat)).toEqual(['en forme', 'au plus mal', 'mort', 'en pause', 'fragile'])
  })

  it('compte la semaine à partir du lundi, dimanche compris', () => {
    const d = buildDigest(island, { today: '2026-12-27', syncedAt: null, pending: [] })
    expect(d.habitants[0]!.fait_cette_semaine).toBe(2)
    const lundi = buildDigest(island, { today: '2026-12-28', syncedAt: null, pending: [] })
    expect(lundi.habitants[0]!.fait_cette_semaine).toBe(0)
  })

  it('annonce les vacances, et ne réclame rien pendant', () => {
    const vacation = { from: '2026-12-26', to: '2027-01-04', updatedAt: '' }
    const during = buildDigest({ ...island, vacation }, { today: '2026-12-26', syncedAt: null, pending: [] })
    expect(during.vacances).toEqual({ du: '2026-12-26', au: '2027-01-04', en_cours: true })
    expect(during.habitants[0]).toMatchObject({ etat: 'en pause', reste_cette_semaine: 0 })
    const before = buildDigest({ ...island, vacation }, { today: '2026-12-25', syncedAt: null, pending: [] })
    expect(before.vacances?.en_cours).toBe(false)
    expect(before.habitants[0]!.etat).toBe('en forme')
    expect(buildDigest({ ...island, vacation }, { today: '2027-01-05', syncedAt: null, pending: [] }).vacances).toBeNull()
    expect(digest.vacances).toBeNull()
  })

  it('liste les objectifs en cours et leur prochaine étape', () => {
    expect(digest.objectifs).toEqual([{ objectif_id: 'g1', objectif: 'Courir un semi', grimpeur: 'nina', etapes_franchies: 1, prochaine_etape: '10 km' }])
  })

  it('met les tâches urgentes en premier et cache les tâches faites', () => {
    expect(digest.taches.map((t) => t.tache_id)).toEqual(['t2', 't1'])
  })

  it('donne les sept jours précédents', () => {
    expect(digest.journees_recentes).toHaveLength(7)
    expect(digest.journees_recentes.at(-1)).toEqual({ jour: '2026-12-25', part: 1 })
    expect(digest.journees_recentes.at(-2)).toEqual({ jour: '2026-12-24', part: 0.33 })
    expect(digest.journees_recentes[0]).toEqual({ jour: '2026-12-19', part: 0 })
  })

  it('donne la chronique récente, la plus récente en premier', () => {
    expect(digest.chronique).toEqual([
      { evenement_id: 'e2', jour: '2026-12-25', type: 'goal', habitant: null, objectif: 'Courir un semi', texte: 'Nina a planté le fanion.' },
      { evenement_id: 'e1', jour: '2026-12-24', type: 'good', habitant: 'Marius', objectif: null, texte: null },
    ])
  })

  it('montre les actions en attente', () => {
    expect(digest.actions_en_attente).toEqual([{ action: 'complete_task', donnees: { taskId: 't1' }, deposee_le: '2026-12-26T10:00:00Z' }])
    expect(digest.derniere_synchro).toBe('2026-12-26T09:00:00Z')
  })

  it('résiste à un document vide ou abîmé', () => {
    const d = buildDigest({ habits: 'oups', days: null, chronicle: [null, 3] }, { today: '2026-12-26', syncedAt: null, pending: [] })
    expect(d.habitants).toEqual([])
    expect(d.chronique).toEqual([])
    expect(d.journees_recentes.every((j) => j.part === 0)).toBe(true)
    const bizarre = buildDigest(
      { habits: [{ id: 'x' }], goals: [{ id: 'g' }], tasks: [{ id: 't' }], days: { '2026-12-25': 'x' }, chronicle: [{ id: 'e' }] },
      { today: '2026-12-26', syncedAt: null, pending: [] },
    )
    expect(bizarre.habitants[0]).toMatchObject({ habitude: '', rythme_par_semaine: 7, forme: null, etat: 'en forme', dernier_jour_fait: null })
    expect(bizarre.objectifs[0]).toMatchObject({ etapes_franchies: 0, prochaine_etape: null })
    expect(bizarre.taches[0]).toMatchObject({ tache: '', depuis: null })
    expect(bizarre.chronique[0]).toMatchObject({ jour: '', type: '', habitant: null })
  })
})

describe('findTargets', () => {
  it('ne vise que ce sur quoi l’agent peut agir', () => {
    const t = findTargets(island)
    expect([...t.habits]).toEqual(['h1', 'h2', 'h5', 'h6'])
    expect([...t.openTasks]).toEqual(['t1', 't2'])
    expect([...t.activeGoals]).toEqual(['g1'])
    expect([...t.events]).toEqual(['e1', 'e2'])
  })
})
