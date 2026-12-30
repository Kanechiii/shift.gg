import type { Footprint } from './floor'

export type XY = [number, number]
export type Side = 'attacker' | 'defender'
export type Inventory = 'with' | 'without' | 'unknown'
export interface Cast {
  agent: string
  ability: string
  point: XY | null
  second: number
}
// One elimination with the Operator. Seconds count from the end of the buy phase.
export interface Shot {
  agent: string
  point: XY | null
  second: number
}
export interface Round {
  key: string
  team: string
  teamId: string
  date: string
  match: string
  game: string
  session?: number
  startedAt?: number | null
  map: string
  patch: string
  number: number
  side: Side
  agents: string[]
  won?: boolean | null
  planted?: boolean | null
  loadout?: number | null
  inventory: Inventory
  // Null means the source could not say. An empty list means none was recorded.
  holders?: string[] | null
  shots?: Shot[] | null
  issue: string
  casts: Cast[]
}
export interface Review {
  source: 'synthetic' | 'local'
  floors?: Footprint[]
  rounds: Round[]
  opponents?: Round[]
  warnings: string[]
}
