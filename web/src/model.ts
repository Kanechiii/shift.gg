export type XY = [number, number]
export type Side = 'attacker' | 'defender'
export type Inventory = 'with' | 'without' | 'unknown'
export interface Cast {
  agent: string
  ability: string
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
  operatorAgents?: string[]
  issue: string
  casts: Cast[]
}
export interface Review {
  source: 'synthetic' | 'local'
  rounds: Round[]
  opponents?: Round[]
  warnings: string[]
}
