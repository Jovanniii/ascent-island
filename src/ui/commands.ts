/**
 * Commandes de l'interface : une action du moteur, plus ce qui se voit et s'entend sur l'île
 * (caméra, feux d'artifice, messages).
 */
import * as A from '../engine/actions.ts'
import { climberOf, FESTS, itemName, roleOf, SHOP } from '../engine/catalog.ts'
import { formatDays } from '../engine/day.ts'
import { isDoneOn } from '../engine/residents.ts'
import { todayValue } from '../engine/world.ts'
import type { IslandApi } from './context.ts'
import { flameOf } from './derive.ts'

export function toggleHabit(api: IslandApi, id: string): void {
  const h = api.data.habits.find((x) => x.id === id)
  if (!h) return
  if (h.dead) {
    api.open({ kind: 'resident', id })
    api.toast(`${h.residentName} n'est plus là. Tu peux ${roleOf(h.role).feminine ? 'la' : 'le'} faire revenir.`)
    return
  }
  const { before, after } = api.act((d, ctx) => A.toggleHabit(d, id, ctx))
  const done = isDoneOn(after.habits.find((x) => x.id === id)!, after.today)
  if (!done) return
  const scene = api.scene()
  scene?.habitDone(id, roleOf(h.role).color)
  const v0 = todayValue(before)
  const v1 = todayValue(after)
  if (v1 >= 1 && v0 < 1) {
    const f = flameOf(after)
    setTimeout(() => scene?.celebrate(), 250)
    api.toast({
      text: f.state === 'braise'
        ? `Journée pleine ! Rattrape hier pour garder tes ${f.streak} jours`
        : `Journée pleine ! Flamme : ${f.streak} jour${f.streak > 1 ? 's' : ''}, +1 jour en poche`,
      ms: 3400,
    })
  } else {
    const mood = h.forme < 30 ? 'reprend espoir' : h.forme < 55 ? 'se sent mieux' : `est ravi${roleOf(h.role).feminine ? 'e' : ''}`
    api.toast(`${h.name} ✓ · ${h.residentName} ${mood}`)
  }
}

export function completeTask(api: IslandApi, id: string): void {
  const t = api.data.tasks.find((x) => x.id === id)
  if (!t || t.doneOn) return
  api.act((d, ctx) => A.completeTask(d, id, ctx))
  api.scene()?.taskDone(id)
  api.toast({
    text: t.urgent ? `L'orage se dissipe : ${t.name}` : `Le mouton rentre à la ferme : ${t.name}`,
    action: { label: 'Annuler', run: () => api.act((d, ctx) => A.reopenTask(d, id, ctx)) },
  })
}

export function advanceGoal(api: IslandApi, id: string): void {
  const g = api.data.goals.find((x) => x.id === id)
  if (!g || g.completedOn) return
  const reached = g.reached + 1
  const c = climberOf(g.climber)
  // L'animation de la cordée part avant la mise à jour, pour monter depuis le camp actuel.
  api.scene()?.goalStep(id, reached)
  api.act((d, ctx) => A.advanceGoal(d, id, ctx))
  setTimeout(() => api.toast({ text: `${c.name} : « ${c.quotes[reached - 1]} »`, ms: 3200 }), 1200)
  const reward = itemName(g.rewards[reached - 1]!)
  setTimeout(() => {
    api.toast({ text: reached >= 4 ? `Objectif atteint ! Récompense : ${reward}` : `${g.milestones[reached - 1]} · récompense : ${reward}`, ms: 3200 })
    api.scene()?.focusLastItem()
  }, reached >= 4 ? 4800 : 4600)
  if (reached >= 4) setTimeout(() => api.toast({ text: `${c.name} part vers d'autres montagnes. Son histoire est au refuge.`, ms: 3600 }), 8400)
}

export function recover(api: IslandApi): void {
  const { before, after } = api.act((d, ctx) => A.recoverYesterday(d, ctx))
  if (before === after) return
  const f = flameOf(after)
  const scene = api.scene()
  scene?.fanfare()
  scene?.focusFlame()
  api.toast({ text: `Hier est rattrapé : ta flamme repart, ${f.streak} jours`, ms: 3200 })
}

export function buy(api: IslandApi, itemId: string): void {
  const item = SHOP.find((s) => s.id === itemId)
  if (!item) return
  const missing = item.days - A.available(api.data)
  if (missing > 0) {
    api.scene()?.pop()
    api.toast(`Il te manque ${formatDays(missing)} pour : ${item.name}`)
    return
  }
  const { before, after } = api.act((d, ctx) => A.buyItem(d, itemId, ctx))
  if (before === after) return
  api.close()
  api.scene()?.fanfare()
  api.scene()?.focusLastItem()
  api.toast(`${item.name} rejoint ton île !`)
}

export function holdFest(api: IslandApi, index: number): void {
  const { before, after } = api.act((d, ctx) => A.holdFest(d, index, ctx))
  if (before === after) return
  api.close()
  api.scene()?.home()
  api.scene()?.celebrate()
  api.toast({ text: `${FESTS[index]!.name} ! Tout le monde reprend des forces`, ms: 3200 })
}

export function takeUpgrade(api: IslandApi, itemId: string): void {
  const { before, after } = api.act((d, ctx) => A.takeUpgrade(d, itemId, ctx))
  if (before === after) return
  api.close()
  api.scene()?.fanfare()
  api.scene()?.focusLastItem()
  api.toast("L'île s'embellit !")
}
