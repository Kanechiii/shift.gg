import { useState } from 'react'
import {
  Aperture,
  AudioLines,
  BellRing,
  Blend,
  CircleDot,
  CloudFog,
  CloudRain,
  Diamond,
  Eclipse,
  Eye,
  Fence,
  Flashlight,
  Flame,
  Gauge,
  Gem,
  Hexagon,
  Layers,
  Magnet,
  MapPin,
  Moon,
  Orbit,
  Triangle,
  Radio,
  Radar,
  Route,
  Shield,
  Snowflake,
  Sparkles,
  Split,
  Sun,
  Tornado,
  Waves,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { Detail } from './Detail'
import { kit } from './fictional'

const maps: Record<string, { row: number; landmark: string; route: string }> = {
  Meridian: {
    row: 0,
    landmark: 'Observatory',
    route: 'The coastal bridge links A and C. Mid opens onto B from the north.',
  },
  Basin: {
    row: 1,
    landmark: 'Spillway',
    route: 'The dam overlooks the crossing. A sits east of Mid, with C on the western approach.',
  },
  Forge: {
    row: 2,
    landmark: 'Foundry',
    route: 'The furnace faces the southern bridge. B is closest to the northern spawn.',
  },
}
export function terrainRow(name: string) {
  return maps[name]?.row ?? 0
}
export function MapProfile({ map }: { map: string }) {
  const region = maps[map]
  if (!region)
    return (
      <>
        <MapPin />
        {map}
      </>
    )
  const backgroundPosition = 'right ' + (region.row * 40 + 10) + '%'
  return (
    <Detail
      className="mapProfile"
      detail={
        <>
          <i className="vista" style={{ backgroundPosition }} aria-hidden="true" />
          <b>{map}</b>
          <span>
            {region.landmark}
            <strong>3 sites</strong>
          </span>
          <span>{region.route}</span>
        </>
      }
    >
      <i className="vista" style={{ backgroundPosition }} aria-hidden="true" />
      {map}
    </Detail>
  )
}

// Only the first slot has observations in the fictional fixture. The other three
// describe the kit and never enter the filters, cast counts or evidence list.
type Skill = [name: string, glyph: LucideIcon, description: string]
type Guide = [role: string, signature: LucideIcon, support: Skill, secondary: Skill, ultimate: Skill]
const guides: Record<string, Guide> = {
  Vesper: [
    'Sentinel',
    Fence,
    ['Latch', Magnet, 'Anchor a sensor to a door.'],
    ['Chime', BellRing, 'Relay the first sound on a flank.'],
    ['Perimeter', Hexagon, 'Link nearby sensors into a warning field.'],
  ],
  Orbit: [
    'Controller',
    CloudFog,
    ['Drift', Wind, 'Slide a smoke bank across a lane.'],
    ['Mass', CircleDot, 'Slow movement around an anchor.'],
    ['Apogee', Orbit, 'Raise a rotating screen around a site.'],
  ],
  Reef: [
    'Initiator',
    Radio,
    ['Sonar', Radar, 'Check the next bend for movement.'],
    ['Wake', Waves, 'Push a ripple through a choke.'],
    ['Breakwater', Shield, 'Shelter a team crossing with a moving wave.'],
  ],
  Echo: [
    'Initiator',
    AudioLines,
    ['Click', BellRing, 'Send a short sound around a corner.'],
    ['Resonance', Gauge, 'Reveal movement near a receiver.'],
    ['Chorus', Radio, 'Pulse all active receivers in sequence.'],
  ],
  Wisp: [
    'Controller',
    Eclipse,
    ['Mote', Sparkles, 'Light up an entry point.'],
    ['Loom', Layers, 'Stack thin screens along a route.'],
    ['Dusk', Moon, 'Lower visibility across a site.'],
  ],
  Ember: [
    'Duelist',
    Sun,
    ['Cinder', Flame, 'Heat a small patch of ground.'],
    ['Fuse', Zap, 'Burst forward after a delay.'],
    ['Daybreak', Aperture, 'Sweep a cone with bright light.'],
  ],
  Sable: [
    'Controller',
    Moon,
    ['Dust', Tornado, 'Obscure the base of a doorway.'],
    ['Blindfold', Eye, 'Limit vision beyond the crossing.'],
    ['Eclipse', Blend, 'Join two shadows to seal a long sightline.'],
  ],
  Cairn: [
    'Sentinel',
    Shield,
    ['Keystone', Diamond, 'Brace a narrow gap with stone.'],
    ['Trace', Route, 'Mark a path through a doorway.'],
    ['Rampart', Layers, 'Raise a stepped wall around an entry.'],
  ],
  Prism: [
    'Duelist',
    Triangle,
    ['Glint', Flashlight, 'Bounce a flash off a wall.'],
    ['Double', Split, 'Send a light decoy forward.'],
    ['Kaleidoscope', Gem, 'Split a beam across three angles.'],
  ],
  Rill: [
    'Initiator',
    Waves,
    ['Rain', CloudRain, 'Expose steps on wet ground.'],
    ['Crossflow', Wind, 'Sweep cover with a water jet.'],
    ['Frost line', Snowflake, 'Slow a rotation along a frozen lane.'],
  ],
}

export function SkillGuide({ agent, ability }: { agent: string; ability: string }) {
  const [active, select] = useState(0)
  const [role, icon, ...extra] = guides[agent]
  const { effect, charges } = kit[agent]
  const slots: Skill[] = [[ability, icon, effect + '.'], ...extra]
  const [name, , description] = slots[active]
  return (
    <section className="skillGuide" data-kit={agent} aria-label={agent + ' abilities'}>
      <strong>{role}</strong>
      <div role="group" aria-label="Abilities">
        {slots.map(([label, Glyph], i) => (
          <button
            key={label}
            aria-label={label}
            title={label}
            aria-pressed={active === i}
            onClick={() => select(i)}
          >
            <Glyph size={18} aria-hidden="true" />
          </button>
        ))}
      </div>
      <div className="skillReadout" aria-live="polite">
        <b>{name}</b>{' '}
        <small>
          {active === 0
            ? charges + (charges === 1 ? ' charge' : ' charges')
            : active === 3
              ? 'Ultimate'
              : 'Support'}
        </small>
        <p key={name}>{description}</p>
      </div>
    </section>
  )
}
