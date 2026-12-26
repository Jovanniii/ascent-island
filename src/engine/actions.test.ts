import { describe, expect, it } from 'vitest'
import * as A from './actions.ts'
import { MAX_ACTIVE_GOALS } from './catalog.ts'
import { emptyData, type AppData } from './model.ts'
import { testCtx } from './testing.ts'
import { endDay } from './world.ts'

const ctx = testCtx('2026-12-21')
const base = () => emptyData('2026-12-21')
const withFarmer = (): AppData => A.addHabit(base(), { name: ' Marcher   20 min ', role: 'fermier', residentName: '', timesPerWeek: 9 }, ctx)

describe('habitudes', () => {
  it("installe un habitant et annonce son arrivée", () => {
    const d = withFarmer()
    expect(d.habits[0]).toMatchObject({ name: 'Marcher 20 min', residentName: 'Marius', timesPerWeek: 7, forme: 65 })
    expect(d.chronicle[0]?.kind).toBe('arrival')
    expect(A.freeRoles(d)).not.toContain('fermier')
  })

  it('refuse un métier déjà pris ou un nom vide', () => {
    const d = withFarmer()
    expect(A.addHabit(d, { name: 'Lire', role: 'fermier', residentName: 'X', timesPerWeek: 3 }, ctx)).toBe(d)
    expect(A.addHabit(d, { name: '  ', role: 'skieur', residentName: 'X', timesPerWeek: 3 }, ctx)).toBe(d)
  })

  it('modifie et retire une habitude, ce qui libère le métier', () => {
    let d = withFarmer()
    const id = d.habits[0]!.id
    d = A.editHabit(d, id, { name: 'Marcher 30 min', timesPerWeek: 0, residentName: ' ' }, ctx)
    expect(d.habits[0]).toMatchObject({ name: 'Marcher 30 min', timesPerWeek: 1, residentName: 'Marius' })
    d = A.archiveHabit(d, id, ctx)
    expect(d.habits[0]!.archived).toBe(true)
    expect(A.freeRoles(d)).toContain('fermier')
    expect(A.archiveHabit(d, id, ctx)).toBe(d)
  })

  it("coche et décoche le jour en cours seulement", () => {
    let d = withFarmer()
    const id = d.habits[0]!.id
    d = A.toggleHabit(d, id, ctx)
    expect(d.habits[0]!.doneDates).toEqual(['2026-12-21'])
    expect(A.setHabitDone(d, id, '2026-12-21', true, ctx)).toBe(d)
    expect(A.setHabitDone(d, id, '2026-12-20', true, ctx)).toBe(d)
    d = A.toggleHabit(d, id, ctx)
    expect(d.habits[0]!.doneDates).toEqual([])
    expect(A.toggleHabit(d, 'inconnu', ctx)).toBe(d)
  })

  it('met en pause, fait revenir de vacances en cochant, et ressuscite', () => {
    let d = withFarmer()
    const id = d.habits[0]!.id
    d = A.setPaused(d, id, true, ctx)
    expect(d.habits[0]!.paused).toBe(true)
    expect(A.setPaused(d, id, true, ctx)).toBe(d)
    d = A.toggleHabit(d, id, ctx)
    expect(d.habits[0]!.paused).toBe(false)
    expect(d.chronicle.at(-1)?.kind).toBe('resume')
    expect(A.revive(d, id, ctx)).toBe(d)
    d = { ...d, habits: [{ ...d.habits[0]!, dead: true, deadOn: '2026-12-20', forme: 0 }] }
    expect(A.toggleHabit(d, id, ctx)).toBe(d)
    d = A.revive(d, id, ctx)
    expect(d.habits[0]).toMatchObject({ dead: false, forme: 40 })
    expect(d.habits[0]!.deadOn).toBeUndefined()
  })
})

describe('objectifs', () => {
  it('donne un grimpeur différent à chaque cordée, dans la limite des sommets', () => {
    let d = base()
    for (let k = 0; k < MAX_ACTIVE_GOALS + 1; k++) d = A.addGoal(d, { name: `But ${k}`, months: 6, milestones: ['Premier'] }, ctx)
    expect(d.goals).toHaveLength(MAX_ACTIVE_GOALS)
    expect(new Set(d.goals.map((g) => g.climber)).size).toBe(MAX_ACTIVE_GOALS)
    expect(d.goals[0]!.milestones).toEqual(['Premier', 'Camp 2', 'Camp 3', 'Sommet'])
    expect(d.goals[0]!.rewards[3]).toBe('aurore')
    expect(A.addGoal(base(), { name: '', months: 3 }, ctx).goals).toHaveLength(0)
  })

  it("franchit les étapes, annule, puis envoie le grimpeur au refuge", () => {
    let d = A.addGoal(base(), { name: 'Semi', months: 3 }, ctx)
    const id = d.goals[0]!.id
    expect(A.undoGoalStep(d, id, ctx)).toBe(d)
    d = A.advanceGoal(d, id, ctx)
    d = A.undoGoalStep(d, id, ctx)
    expect(d.goals[0]!.reached).toBe(0)
    for (let k = 0; k < 4; k++) d = A.advanceGoal(d, id, ctx)
    expect(d.goals[0]).toMatchObject({ reached: 4, completedOn: '2026-12-21' })
    expect(d.chronicle.at(-1)?.kind).toBe('goal')
    expect(A.advanceGoal(d, id, ctx)).toBe(d)
    expect(A.dropGoal(d, id)).toBe(d)
    // Le grimpeur est libre pour une nouvelle cordée, mais on préfère ceux qui n'ont jamais grimpé.
    expect(A.nextClimber(d)).toBe('paco')
  })

  it('modifie, choisit les récompenses à venir et abandonne', () => {
    let d = A.addGoal(base(), { name: 'Semi', months: 3 }, ctx)
    const id = d.goals[0]!.id
    d = A.editGoal(d, id, { name: 'Marathon', months: 12, milestones: ['10 km', '', '30 km', ''] }, ctx)
    expect(d.goals[0]).toMatchObject({ name: 'Marathon', months: 12, milestones: ['10 km', 'Camp 2', '30 km', 'Sommet'] })
    d = A.setGoalReward(d, id, 3, 'montgolfieres', ctx)
    expect(d.goals[0]!.rewards[3]).toBe('montgolfieres')
    d = A.advanceGoal(d, id, ctx)
    expect(A.setGoalReward(d, id, 0, 'cerf', ctx).goals[0]!.rewards[0]).toBe('lanternes')
    expect(A.dropGoal(d, id).goals).toHaveLength(0)
  })
})

describe('tâches', () => {
  it('ajoute, modifie, termine, rouvre et supprime', () => {
    let d = A.addTask(base(), { name: 'Payer la facture', urgent: true }, ctx)
    expect(A.addTask(d, { name: ' ' }, ctx)).toBe(d)
    const id = d.tasks[0]!.id
    d = A.editTask(d, id, { urgent: false, name: 'Payer' }, ctx)
    expect(d.tasks[0]).toMatchObject({ name: 'Payer', urgent: false })
    d = A.completeTask(d, id, ctx)
    expect(d.tasks[0]!.doneOn).toBe('2026-12-21')
    expect(A.completeTask(d, id, ctx)).toBe(d)
    d = A.reopenTask(d, id, ctx)
    expect(d.tasks[0]!.doneOn).toBeUndefined()
    expect(A.deleteTask(d, id).tasks).toHaveLength(0)
  })
})

describe('flamme, boutique et fêtes', () => {
  it('rattrape hier une fois par semaine', () => {
    let d = withFarmer()
    d = { ...d, today: '2026-12-23', days: { '2026-12-20': { value: 1 }, '2026-12-21': { value: 1 }, '2026-12-22': { value: 0.4 } } }
    const c = testCtx('2026-12-23')
    d = A.recoverYesterday(d, c)
    expect(d.days['2026-12-22']).toEqual({ value: 0.4, recovered: true })
    expect(d.bank).toBeCloseTo(0.6)
    expect(A.recoverYesterday(d, c)).toBe(d)
  })

  it('achète avec les jours gagnés, une seule fois pour les pièces uniques', () => {
    let d = { ...base(), bank: 31 }
    d = A.buyItem(d, 'phare', ctx)
    expect(d.bank).toBe(1)
    expect(d.owned.phare).toBe(1)
    expect(A.isSoldOut(d, 'phare')).toBe(true)
    expect(A.buyItem({ ...d, bank: 99 }, 'phare', ctx).bank).toBe(99)
    expect(A.buyItem(d, 'moulin', ctx)).toBe(d)
    expect(A.buyItem(d, 'inconnu', ctx)).toBe(d)
    expect(A.buyItem(d, 'banc', ctx).owned.banc).toBe(1)
  })

  it('compte la journée en cours dans les jours disponibles', () => {
    let d = withFarmer()
    d = A.toggleHabit(d, d.habits[0]!.id, ctx)
    expect(A.available(d)).toBe(1)
  })

  it('organise une fête ou embellit l’île quand la jauge est pleine', () => {
    let d = A.addHabit(withFarmer(), { name: 'Pain', role: 'boulangere', residentName: 'Rose', timesPerWeek: 3 }, ctx)
    d = A.setPaused(d, d.habits[1]!.id, true, ctx)
    expect(A.holdFest(d, 0, ctx)).toBe(d)
    d = { ...d, festGauge: 5 }
    const fest = A.holdFest(d, 0, ctx)
    expect(fest.habits[0]!.forme).toBe(77)
    expect(fest.habits[1]!.forme).toBe(65)
    expect(fest.festGauge).toBe(0)
    expect(A.holdFest(d, 9, ctx)).toBe(d)
    const up = A.takeUpgrade(d, 'kiosque', ctx)
    expect(up.owned.kiosque).toBe(1)
    expect(up.festGauge).toBe(0)
  })
})

describe('chronique', () => {
  it('marque comme lu et laisse écrire un texte à la main', () => {
    let d = withFarmer()
    d = A.markChronicleSeen(d)
    expect(d.chronicleSeen).toBe(1)
    expect(A.markChronicleSeen(d)).toBe(d)
    const id = d.chronicle[0]!.id
    d = A.setEventText(d, id, '  Marius débarque avec trois moutons.  ')
    expect(d.chronicle[0]!.text).toBe('Marius débarque avec trois moutons.')
    d = A.setEventText(d, id, '')
    expect(d.chronicle[0]!.text).toBeUndefined()
  })

  it('reconnaît le visiteur du jour', () => {
    let d = A.addGoal(base(), { name: 'Semi', months: 3 }, ctx)
    expect(A.visitorToday(d)).toBeNull()
    d = { ...d, visitor: { date: '2026-12-21', goalId: d.goals[0]!.id } }
    expect(A.visitorToday(d)?.name).toBe('Semi')
    expect(A.yesterdayOf(d)).toBe('2026-12-20')
    expect(endDay(d, ctx).today).toBe('2026-12-22')
  })
})
