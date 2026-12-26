/**
 * Catalogue de l'île : métiers des habitants, grimpeurs, boutique, récompenses.
 * Données pures. Les identifiants de décor sont ceux que la scène 3D sait dessiner.
 */
import type { ClimberId, RoleId } from './model.ts'

export interface Role {
  id: RoleId
  /** « le fermier », « la boulangère » */
  job: string
  /** Prénom proposé à la création. */
  defaultName: string
  color: string
  /** Accord des textes : il ou elle. */
  feminine: boolean
  /** Ce que l'habitant fait sur l'île, pour aider à choisir. */
  hint: string
}

export const ROLES: readonly Role[] = [
  { id: 'fermier', job: 'le fermier', defaultName: 'Marius', color: '#c94f3d', feminine: false, hint: 'Sa ferme et ses moutons dans la vallée' },
  { id: 'boulangere', job: 'la boulangère', defaultName: 'Rose', color: '#ff8fb0', feminine: true, hint: 'Sa boulangerie sur la place du village' },
  { id: 'skieur', job: 'le skieur', defaultName: 'Léo', color: '#2f7fd6', feminine: false, hint: 'Son chalet et sa piste dans la montagne' },
  { id: 'pecheur', job: 'le pêcheur', defaultName: 'Yann', color: '#2fa39a', feminine: false, hint: 'Sa cabane et ses barques dans la baie' },
  { id: 'apicultrice', job: "l'apicultrice", defaultName: 'Mila', color: '#e9a53c', feminine: true, hint: 'Ses ruches sur la colline' },
  { id: 'jardiniere', job: 'la jardinière', defaultName: 'Lou', color: '#5aa04a', feminine: true, hint: 'Son potager et son verger au bord de la rivière' },
]

export const roleOf = (id: RoleId): Role => ROLES.find((r) => r.id === id) ?? ROLES[0]!

export interface Climber {
  id: ClimberId
  name: string
  trait: string
  color: string
  feminine: boolean
  bio: string
  /** Une phrase par étape franchie (camp 1, 2, 3, sommet). */
  quotes: [string, string, string, string]
  /** Quand il repasse au village, une fois son objectif fini. */
  visit: string
}

export const CLIMBERS: readonly Climber[] = [
  {
    id: 'nina', name: 'Nina', trait: "l'intrépide", color: '#ff8a5c', feminine: true,
    bio: "Elle a grimpé avant de savoir marcher. Elle ne s'arrête que pour refaire ses lacets.",
    quotes: ['On attaque la face nord ? Non ? Dommage.', 'Ce camp est parfait. Bon, on repart ?', "J'entends déjà le sommet nous appeler !", "On l'a fait ! Je savais que tu tiendrais."],
    visit: 'Nina est de passage au village. Elle raconte sa descente en rappel, en mimant tout.',
  },
  {
    id: 'paco', name: 'Paco', trait: 'le bavard', color: '#5cc8ff', feminine: false,
    bio: 'Il connaît une histoire pour chaque caillou. Il les raconte toutes, souvent deux fois.',
    quotes: ['¡Vamos! Tu sais que ce rocher a un prénom ?', "Pause ! Je t'ai déjà parlé de mon oncle ?", 'Plus que quelques pas. Enfin, beaucoup de pas.', "¡Lo logramos! On l'a fait, amigo !"],
    visit: "Paco est revenu sur l'île. Il a parlé trois heures à la boulangerie. En espagnol.",
  },
  {
    id: 'hugo', name: 'Hugo', trait: 'le rêveur', color: '#9b7bff', feminine: false,
    bio: 'Il lit en marchant et ne tombe jamais. Il note les nuages dans un carnet.',
    quotes: ['Regarde ce nuage : on dirait un ours qui lit.', 'Je resterais bien ici une saison ou deux.', "Là-haut, on doit voir jusqu'au continent.", 'Le sommet. Je vais laisser un marque-page dans le cairn.'],
    visit: 'Hugo est passé saluer le village. Il a oublié un livre sur le banc, exprès.',
  },
  {
    id: 'ines', name: 'Inès', trait: 'la prudente', color: '#36c9b8', feminine: true,
    bio: 'Elle vérifie chaque nœud trois fois. Personne ne s\u2019est jamais perdu avec elle.',
    quotes: ['Doucement, on a tout notre temps.', "J'ai noté le chemin, au cas où.", 'Encore un camp. Bois un peu, tu veux ?', 'Sommet atteint, et personne ne s\u2019est tordu la cheville. Parfait.'],
    visit: 'Inès est de retour au village. Elle a apporté une trousse de secours à chaque habitant.',
  },
  {
    id: 'zoe', name: 'Zoé', trait: 'la farceuse', color: '#ff8ac0', feminine: true,
    bio: 'Elle cache des bonbons dans les sacs des autres. Et des cailloux, parfois.',
    quotes: ['Ton sac est plus lourd ? Aucune idée de pourquoi.', 'Ce camp sent le chocolat chaud. Enfin, bientôt.', 'Dernier arrivé en haut fait la vaisselle !', "Sommet ! J'ai planté un drapeau… avec une moustache dessus."],
    visit: 'Zoé est passée au village. Le fermier cherche encore son chapeau.',
  },
]

export const climberOf = (id: ClimberId): Climber => CLIMBERS.find((c) => c.id === id) ?? CLIMBERS[0]!

/** Nombre maximal d'objectifs en cours : un sommet par cordée. */
export const MAX_ACTIVE_GOALS = 3

export interface ShopItem {
  id: string
  name: string
  /** Prix en jours gagnés (une journée pleine = 1 jour). */
  days: number
  /** Unique sur l'île. */
  unique?: boolean
}

export const SHOP: readonly ShopItem[] = [
  { id: 'banc', name: 'Banc avec vue', days: 1 },
  { id: 'lanternes', name: 'Guirlande de lanternes', days: 2 },
  { id: 'marmottes', name: 'Famille de marmottes', days: 2 },
  { id: 'ruches', name: 'Ruches', days: 3 },
  { id: 'barque', name: 'Barque dans la baie', days: 3 },
  { id: 'cerisier', name: 'Cerisier en fleurs', days: 5 },
  { id: 'fontaine', name: 'Fontaine', days: 5 },
  { id: 'potager', name: 'Potager', days: 5 },
  { id: 'moulin', name: 'Moulin', days: 7 },
  { id: 'kiosque', name: 'Kiosque à musique', days: 7 },
  { id: 'voilier', name: 'Voilier', days: 10, unique: true },
  { id: 'grange', name: 'Grange et vaches', days: 14 },
  { id: 'chapelle', name: 'Chapelle', days: 30, unique: true },
  { id: 'phare', name: 'Phare sur le cap', days: 30, unique: true },
  { id: 'observatoire', name: 'Observatoire', days: 45, unique: true },
  { id: 'clocher', name: 'Clocher en fête', days: 60, unique: true },
  { id: 'telepherique', name: 'Téléphérique', days: 90, unique: true },
]

/** Récompenses d'objectif au choix ; la grosse dépend de la durée du projet. */
export const REWARDS = {
  small: [['lanternes', 'Des lanternes'], ['marmottes', 'Une famille de marmottes'], ['cerf', 'Un cerf'], ['cerisier', 'Un cerisier'], ['banc', 'Un banc avec vue']],
  big: [['clocher', 'Un clocher en fête'], ['observatoire', 'Un observatoire étoilé'], ['phare', 'Un phare sur le cap']],
  huge: [['aurore', 'Une aurore boréale'], ['montgolfieres', 'Un festival de montgolfières'], ['telepherique', "Un téléphérique jusqu'au sommet"]],
} as const satisfies Record<string, readonly (readonly [string, string])[]>

/** Un projet d'au moins 6 mois mérite une récompense spectaculaire. */
export const finalRewards = (months: number) => (months >= 6 ? REWARDS.huge : REWARDS.big)

export function defaultRewards(months: number): [string, string, string, string] {
  return [REWARDS.small[0][0], REWARDS.small[1][0], REWARDS.small[3][0], finalRewards(months)[0][0]]
}

export const FESTS = [
  { id: 'fete', name: 'Fête des lanternes', description: "Feux d'artifice, et tous les habitants reprennent des forces." },
  { id: 'marche', name: 'Jour de marché', description: 'Les étals envahissent la place. Tout le monde gagne en forme.' },
] as const

export const UPGRADES: readonly (readonly [string, string])[] = [
  ['fontaine', 'Une fontaine sur la place'], ['kiosque', 'Un kiosque à musique'], ['cerisier', 'Des cerisiers en fleurs'],
  ['moulin', 'Un moulin au bord de la rivière'], ['chapelle', 'Une chapelle'], ['barque', 'Des barques dans la baie'],
  ['voilier', "Un voilier autour de l'île"], ['phare', 'Un phare sur le cap'], ['potager', 'Un potager partagé'], ['ruches', 'Des ruches'],
]

/** Nom lisible d'un élément de décor, quelle que soit sa provenance. */
export function itemName(id: string): string {
  const all: readonly (readonly [string, string])[] = [...REWARDS.small, ...REWARDS.big, ...REWARDS.huge, ...UPGRADES]
  return SHOP.find((s) => s.id === id)?.name ?? all.find((r) => r[0] === id)?.[1] ?? id
}
