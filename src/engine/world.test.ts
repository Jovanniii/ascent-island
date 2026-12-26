import { describe, expect, it } from 'vitest'
import { addGoal, addHabit, advanceGoal, setHabitDone } from './actions.ts'
import { addDays } from './dates.ts'
import { demoData } from './demo.ts'
import { emptyData, type AppData, type ChronicleEvent } from './model.ts'
import { testCtx } from './testing.ts'
import { appendEvents, catchUp, CHRONICLE_LIMIT, endDay, storyText, storyTone, todayValue } from './world.ts'

const ctx = testCtx('2026-12-21')
const withResident = (): AppData =>
  addHabit(emptyData('2026-12-21'), { name: 'Marcher', role: 'fermier', residentName: 'Marius', timesPerWeek: 7 }, ctx)

describe('le temps qui passe', () => {
  it("passe au lendemain et note la journée", () => {
    let d = withResident()
    d = setHabitDone(d, d.habits[0]!.id, '2026-12-21', true, ctx)
    expect(todayValue(d)).toBe(1)
    const n = endDay(d, ctx)
    expect(n.today).toBe('2026-12-22')
    expect(n.days['2026-12-21']).toEqual({ value: 1 })
    expect(n.bank).toBe(1)
    expect(n.festGauge).toBe(1)
    expect(n.chronicle.some((e) => e.date === '2026-12-21')).toBe(true)
  })

  it("ne note rien tant que l'île n'a pas d'habitant", () => {
    const n = endDay(emptyData('2026-12-21'), ctx)
    expect(n.days).toEqual({})
    expect(n.bank).toBe(0)
    expect(n.chronicle[0]?.kind).toBe('calm')
  })

  it('fait mourir un habitant après une longue absence : la vie est dure', () => {
    const d = catchUp(withResident(), testCtx('2027-01-10'))
    expect(d.today).toBe('2027-01-10')
    expect(d.habits[0]!.dead).toBe(true)
    expect(d.chronicle.some((e) => e.kind === 'death')).toBe(true)
  })

  it("ne rejoue pas plus d'un an d'absence", () => {
    const d = catchUp(emptyData('2020-01-01'), testCtx('2026-12-21'))
    expect(d.today).toBe('2026-12-21')
    expect(d.chronicle.length).toBeLessThanOrEqual(CHRONICLE_LIMIT)
  })

  it('est reproductible : même île, même histoire', () => {
    const a = catchUp(withResident(), testCtx('2027-01-01'))
    const b = catchUp(withResident(), testCtx('2027-01-01'))
    expect(a.chronicle.map((e) => [e.kind, e.variant])).toEqual(b.chronicle.map((e) => [e.kind, e.variant]))
  })

  it('fait repasser les anciens grimpeurs au village', () => {
    let d = addGoal(withResident(), { name: 'Semi', months: 3 }, ctx)
    for (let k = 0; k < 4; k++) d = advanceGoal(d, d.goals[0]!.id, ctx)
    d = catchUp(d, testCtx(addDays('2026-12-21', 120)))
    expect(d.chronicle.some((e) => e.kind === 'visit')).toBe(true)
  })

  it('limite la taille de la chronique sans perdre ce qui est lu', () => {
    const many: ChronicleEvent[] = Array.from({ length: CHRONICLE_LIMIT + 10 }, (_, i) => ({ id: `e${i}`, date: '2026-12-21', kind: 'calm' }))
    const d = appendEvents({ ...emptyData('2026-12-21'), chronicleSeen: 0 }, many)
    expect(d.chronicle).toHaveLength(CHRONICLE_LIMIT)
    expect(d.chronicleSeen).toBe(0)
    expect(appendEvents(d, [])).toBe(d)
  })
})

describe('chronique', () => {
  it('écrit un texte pour chaque événement de la démo', () => {
    const d = demoData(testCtx('2026-12-21'))
    for (const e of d.chronicle) expect(storyText(e, d)).not.toBe('')
  })

  it("préfère le texte écrit à la main (par l'agent)", () => {
    const d = withResident()
    expect(storyText({ id: 'x', date: '2026-12-21', kind: 'good', habitId: d.habits[0]!.id, text: 'Marius a dansé.' }, d)).toBe('Marius a dansé.')
  })

  it('accorde les textes au féminin et couvre tous les types', () => {
    let d = addHabit(withResident(), { name: 'Cuisiner', role: 'boulangere', residentName: 'Rose', timesPerWeek: 5 }, ctx)
    d = addGoal(d, { name: 'Semi', months: 3 }, ctx)
    const rose = d.habits[1]!.id
    const marius = d.habits[0]!.id
    const goal = d.goals[0]!.id
    const ev = (e: Partial<ChronicleEvent>) => storyText({ id: 'x', date: '2026-12-21', kind: 'calm', ...e }, d)
    expect(ev({ kind: 'pause', habitId: rose })).toContain('partie')
    expect(ev({ kind: 'resume', habitId: rose })).toContain('bronzée')
    expect(ev({ kind: 'cross', habitId: marius, otherHabitId: rose })).toContain('Rose')
    expect(ev({ kind: 'world', habitId: rose, variant: 1, ok: false })).toContain('fermée')
    expect(ev({ kind: 'goal', goalId: goal })).toContain('Semi')
    expect(ev({ kind: 'visit', goalId: goal })).toContain('Nina')
    expect(ev({ kind: 'buy', item: 'phare' })).toBe("Phare sur le cap rejoint l'île.")
    expect(ev({ kind: 'upgrade', item: 'kiosque' })).toContain('kiosque')
    expect(ev({ kind: 'fest', variant: 1 })).toContain('marché')
    expect(ev({ kind: 'recover' })).toContain('rattrapé')
    expect(ev({ kind: 'departure', habitId: rose })).toContain('quitte')
    expect(ev({ kind: 'arrival', habitId: rose })).toContain('la boulangère')
    expect(ev({ kind: 'level', habitId: rose, variant: 3 })).toContain('terrasse')
    expect(ev({ kind: 'death', habitId: rose })).toContain('quittés')
    expect(ev({ kind: 'revive', habitId: rose })).toContain('four')
    expect(ev({ kind: 'good', habitId: 'inconnu' })).toBe('')
    expect(ev({ kind: 'visit' })).toContain('ancien grimpeur')
    expect(ev({ kind: 'goal' })).toContain('sommet')
  })

  it('colore les nouvelles', () => {
    expect(storyTone({ id: 'x', date: '', kind: 'good' })).toBe('up')
    expect(storyTone({ id: 'x', date: '', kind: 'worse' })).toBe('down')
    expect(storyTone({ id: 'x', date: '', kind: 'death' })).toBe('dead')
    expect(storyTone({ id: 'x', date: '', kind: 'world', ok: false })).toBe('down')
    expect(storyTone({ id: 'x', date: '', kind: 'world', ok: true })).toBe('up')
    expect(storyTone({ id: 'x', date: '', kind: 'calm' })).toBe('')
  })
})
