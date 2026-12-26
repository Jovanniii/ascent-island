/**
 * Les histoires de l'île : des situations écrites à l'avance, qui se combinent selon la forme des
 * habitants et le hasard. {n} = prénom de l'habitant. Plus tard, l'agent IA de Victor pourra écrire
 * ses propres textes dans le champ `text` des événements.
 */
import type { RoleId } from './model.ts'

export interface RoleStories {
  good: string[]
  bad: string[]
  worse: string[]
  death: string
  revive: string
  /** Un texte par niveau (le niveau 0 n'a pas d'événement). */
  levels: string[]
}

export const ROLE_STORIES: Record<RoleId, RoleStories> = {
  fermier: {
    good: ['Une brebis de {n} a eu des jumeaux.', '{n} a réparé la clôture en sifflant.', 'Les moutons de {n} ont la laine qui brille au soleil.', '{n} a vendu un fromage au marché, et en est très fier.', '{n} a appris un nouveau tour à son chien.'],
    bad: ['{n} a oublié de traire. Les vaches font la tête.', "Une planche de la clôture a lâché. {n} dit qu'il verra demain.", '{n} a dormi dans le foin, tout habillé.'],
    worse: ['Deux brebis se sont échappées. {n} ne les a pas cherchées.', 'Le toit de la grange fuit. {n} regarde la pluie tomber.', '{n} parle à ses moutons. Ils ne répondent pas.'],
    death: "{n} s'est éteint cette nuit, la fourche à la main. Ses moutons errent dans la vallée.",
    revive: '{n} est revenu. Il a la mine pâle, mais il a repris sa fourche.',
    levels: ['', '{n} agrandit son troupeau.', '{n} a construit une grange.', 'Un apprenti est venu aider {n} à la ferme.', "{n} s'est marié ! Des enfants courent entre les moutons.", "La ferme de {n} est la plus belle de l'île."],
  },
  boulangere: {
    good: ["La miche de {n} a fait la queue jusqu'à la fontaine.", '{n} a inventé une brioche aux myrtilles.', 'Ça sent le pain chaud dans tout le village. Merci {n}.', '{n} a offert les croûtons aux mouettes.'],
    bad: ['{n} a laissé brûler une fournée.', 'Le four de {n} est resté tiède ce matin.', '{n} a fermé plus tôt, « mal au dos ».'],
    worse: ["Pas de pain aujourd'hui. Le village mange des biscottes.", '{n} a vendu son rouleau à pâtisserie.', 'Les volets de la boulangerie sont restés fermés.'],
    death: '{n} nous a quittés. Le four est froid, et une dernière brioche attend sur le comptoir.',
    revive: "{n} a rallumé son four. L'odeur du pain est revenue.",
    levels: ['', '{n} a ouvert un étal devant la boulangerie.', 'Les clients font la queue chez {n}.', '{n} a installé une terrasse.', '{n} forme une apprentie.', 'On vient du continent pour le pain de {n}.'],
  },
  skieur: {
    good: ['{n} a battu son record de descente.', '{n} a tracé une nouvelle piste dans la poudreuse.', '{n} a appris à skier à deux enfants du village.', "{n} a fait un saut périlleux. Personne ne l'a vu, mais il le raconte à tout le monde."],
    bad: ['{n} a laissé ses skis dehors. Ils ont rouillé.', '{n} est resté au chalet à regarder la neige.', "{n} a mangé une raclette au lieu de s'entraîner."],
    worse: ['La piste de {n} est couverte de branches.', "{n} s'est foulé la cheville en descendant… les escaliers.", '{n} a rangé ses skis au grenier.'],
    death: 'Une avalanche a emporté {n}. Ses skis sont plantés en croix devant le chalet.',
    revive: '{n} est redescendu de la montagne, frigorifié mais vivant.',
    levels: ['', '{n} a damé une vraie piste.', "Un téléski grimpe maintenant jusqu'au chalet de {n}.", "D'autres skieurs rejoignent {n} sur la piste.", "{n} a ouvert une école de ski.", "La piste de {n} accueille la course de l'île."],
  },
  pecheur: {
    good: ['{n} est rentré avec un thon plus grand que lui.', '{n} a repeint sa barque en bleu.', '{n} a partagé sa pêche avec tout le village.', "Les filets de {n} débordent. Les mouettes l'adorent."],
    bad: ["{n} a oublié de remonter ses filets. Il n'y a qu'une botte dedans.", '{n} est resté à quai, « trop de vent ».', 'La barque de {n} prend un peu l\u2019eau.'],
    worse: ['Les filets de {n} pourrissent sur le ponton.', '{n} a laissé sa barque dériver. Elle est quelque part au large.', '{n} regarde la mer sans y aller.'],
    death: 'La mer a gardé {n}. Sa barque est revenue seule sur la plage.',
    revive: '{n} est revenu à la nage, une algue dans les cheveux, et a repris ses filets.',
    levels: ['', '{n} a construit un ponton.', '{n} a une deuxième barque.', 'Un mousse aide {n} à trier le poisson.', '{n} a ouvert une poissonnerie sur le port.', "La flottille de {n} est la fierté de l'île."],
  },
  apicultrice: {
    good: ['Les abeilles de {n} ont trouvé les cerisiers.', '{n} a récolté un miel couleur soleil.', '{n} a offert un pot de miel à chaque maison.', 'Un nouvel essaim a choisi les ruches de {n}.'],
    bad: ['{n} a oublié de nourrir ses abeilles. Elles boudent.', '{n} s\u2019est fait piquer en rêvassant.', 'La récolte de {n} est maigre cette semaine.'],
    worse: ['Une ruche de {n} est vide. Les abeilles sont parties.', '{n} ne monte plus sur la colline.', 'Les frelons rôdent autour des ruches de {n}.'],
    death: "{n} s'est endormie pour toujours au milieu de ses ruches. Les abeilles bourdonnent doucement.",
    revive: '{n} est revenue sur la colline. Les abeilles se sont posées sur son chapeau pour fêter ça.',
    levels: ['', '{n} a installé deux nouvelles ruches.', '{n} vend son miel au marché.', '{n} a planté un champ de lavande.', '{n} forme une apprentie apicultrice.', "Le miel de {n} a gagné le concours du continent."],
  },
  jardiniere: {
    good: ['Les tomates de {n} sont énormes cette année.', '{n} a planté une rangée de tournesols.', '{n} a donné des courgettes à tout le village. Beaucoup de courgettes.', 'Le verger de {n} est en fleurs.'],
    bad: ['{n} a oublié d\u2019arroser. Les salades font grise mine.', 'Les limaces ont dîné chez {n}.', '{n} a laissé les mauvaises herbes gagner un carré.'],
    worse: ['Le potager de {n} est envahi de ronces.', '{n} a laissé les pommes pourrir sous les arbres.', '{n} ne sort plus ses outils.'],
    death: '{n} nous a quittés. Son potager refleurit tout seul, comme pour lui dire au revoir.',
    revive: '{n} est revenue, un arrosoir à la main. Les fleurs se redressent.',
    levels: ['', '{n} agrandit son potager.', '{n} a planté un verger.', 'Une serre brille au soleil chez {n}.', '{n} organise la fête des récoltes.', "Le jardin de {n} est le plus beau de l'île."],
  },
}

/** Quand un habitant va mal, un autre en souffre. {a} = celui qui va mal, {b} = celui qui en souffre. */
export const CROSS: Partial<Record<RoleId, Partial<Record<RoleId, string>>>> = {
  fermier: { boulangere: '{b} manque de lait : la ferme de {a} tourne au ralenti.', skieur: "{b} n'a plus de fromage pour sa raclette depuis que {a} va mal.", jardiniere: "{b} n'a plus de fumier pour son potager depuis que {a} va mal." },
  boulangere: { fermier: "{b} n'a plus de pain pour son casse-croûte. {a} ne cuit plus.", skieur: "{b} est parti skier le ventre vide. Pas de croissant chez {a}.", pecheur: '{b} part en mer sans son pain. {a} ne cuit plus.' },
  skieur: { fermier: 'Sans {a} pour baliser la montagne, une brebis de {b} s\u2019est perdue là-haut.', boulangere: '{b} vend moins : les skieurs ne viennent plus depuis que {a} ne skie plus.' },
  pecheur: { boulangere: "{b} n'a plus de poisson pour ses tourtes depuis que {a} reste à quai.", jardiniere: '{b} manque d\u2019algues pour son compost. {a} ne sort plus en mer.' },
  apicultrice: { jardiniere: 'Sans les abeilles de {a}, le verger de {b} ne donne presque rien.', boulangere: '{b} fait ses brioches sans miel depuis que {a} va mal.' },
  jardiniere: { boulangere: "{b} n'a plus de fruits pour ses tartes. Le potager de {a} est à l'abandon.", apicultrice: 'Les abeilles de {b} ne trouvent plus de fleurs chez {a}.' },
}

/** Événements de l'île, avec une issue qui dépend de l'habitant concerné. */
export const WORLD: readonly { role: RoleId; ok: string; ko: string }[] = [
  { role: 'fermier', ok: 'Un loup a rôdé cette nuit. {n} a veillé, aucun mouton perdu.', ko: 'Un loup a rôdé cette nuit. {n} dormait : deux brebis en moins.' },
  { role: 'boulangere', ok: 'Un bateau de touristes a accosté. {n} a tout vendu avant midi.', ko: 'Un bateau de touristes a accosté. La boulangerie de {n} était fermée.' },
  { role: 'skieur', ok: "Grosse tempête de neige. {n} a guidé un randonneur perdu jusqu'au village.", ko: 'Grosse tempête de neige. {n} est resté coincé deux jours au chalet.' },
  { role: 'fermier', ok: 'Orage de grêle. {n} avait rentré les bêtes à temps.', ko: 'Orage de grêle. {n} avait laissé les bêtes dehors.' },
  { role: 'boulangere', ok: 'La fête du village approche. {n} prépare une pièce montée.', ko: 'La fête du village approche. Personne ne sait qui fera le gâteau.' },
  { role: 'pecheur', ok: 'Un banc de sardines est passé dans la baie. {n} était prêt.', ko: 'Un banc de sardines est passé dans la baie. {n} dormait.' },
  { role: 'apicultrice', ok: 'Les cerisiers ont fleuri d\u2019un coup. Les abeilles de {n} ont fait un miel rose.', ko: 'Les cerisiers ont fleuri d\u2019un coup. Les ruches de {n} étaient trop faibles pour en profiter.' },
  { role: 'jardiniere', ok: 'Une gelée tardive est tombée. {n} avait couvert ses semis.', ko: 'Une gelée tardive est tombée. Les semis de {n} n\u2019ont pas survécu.' },
]

export const CALM: readonly string[] = [
  'Une baleine est passée au large.',
  'Il a plu toute la nuit. La rivière chante.',
  'Des mouettes se disputent un poisson sur le port.',
  "Un arc-en-ciel s'est posé sur le cap.",
  "Rien de spécial. Une belle journée sur l'île.",
]

/** Remplace {n}, {a}, {b}… dans un modèle. */
export const fill = (s: string, values: Record<string, string | undefined>): string =>
  s.replace(/\{(\w)\}/g, (_, k: string) => values[k] ?? '')
