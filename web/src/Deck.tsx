import { useId } from 'react'
import decks from './decks.webp?inline'
import { terrainRow } from './FieldGuide'

// All three decks share the site's coordinate system. These contours and materials
// are illustration only. Never use the painted edges to filter observations.
const decksByMap: Record<string, { outline: string; courts: string; rail: string }> = {
  Meridian: {
    outline:
      'M43 2H57L61 6V11H70L74 7H83L90 14V20H96V32H87V45L81 51H62L58 55V62H42V56L38 52H19L12 45V36H5V19L12 12H28L33 9H39V6Z',
    courts:
      'M31 13H39V19H34L31 16Z M58 14H65V19H58Z M23 31H37V34H26V38H23Z M59 28H64V33H73V37H59Z M27 42H35V48H27Z M63 47H71V42H66L63 45Z',
    rail: '#77fff1',
  },
  Basin: {
    outline:
      'M41 2H59V7H64V13H72V10H89V17H94V26H89V38H96V46H87L82 51H67V55H57V62H43V57H34V51H13V45H7V38H12V29H3V18H10V11H30V15H38V6H41Z',
    courts:
      'M32 24H40V21H45V30H32Z M61 16H64V23H60V27H56V21H61Z M24 31H30V34H25V39H21V33H24Z M57 32H63V40H57Z M70 30H76V36H70Z M27 42H34V48H27Z M65 43H72V50H65Z',
    rail: '#79f6ff',
  },
  Forge: {
    outline:
      'M45 2H56V7L61 12H76V8H85L92 15V27H85V35H94V46H85V51H73V48H68L61 55H57V62H43V55H36V51H15V47H8V36H12V28H5V13H15V10H33V15H40V7Z',
    courts:
      'M32 16H38V21H32Z M53 23H63V29H57V33H56V29H53Z M17 31H24V39H19L17 37Z M38 30H40V40H37V34H32V31H38Z M59 33H72V38H65V42H59Z M29 43H36V49H29Z',
    rail: '#ffba62',
  },
}

export function Deck({ name }: { name: string }) {
  const id = useId().replace(/[^a-z0-9]/gi, '')
  const { outline, courts, rail } = decksByMap[name]
  const boundary = outline + ' ' + courts
  return (
    <g className="peekDeck" pointerEvents="none">
      <defs>
        <clipPath id={id + 'floor'}>
          <path d={boundary} clipRule="evenodd" fillRule="evenodd" />
        </clipPath>
        <pattern id={id + 'slats'} width=".6" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 0V4" stroke="#a5b6c5" strokeWidth=".22" />
        </pattern>
        <g id={id + 'ramp'}>
          <rect width="6" height="3.8" fill="#263647" stroke="#8996a2" strokeWidth=".2" />
          <rect width="6" height="3.8" fill={'url(#' + id + 'slats)'} />
          <path d="M0 0H6M0 3.8H6" stroke="#f5bc61" strokeWidth=".22" />
        </g>
        <g id={id + 'bay'}>
          <path d="M0 0H8V5H0Z" fill="#172538" stroke="#1a222e" strokeWidth=".4" />
          <path d="M0 4V0H8V4Z" fill="#566876" stroke="#b6c5ce" strokeWidth=".18" />
          <path
            d="M.6 3.4V.6H7.4V3.4Z M1 1L3.2 3M7 1L4.8 3"
            stroke="#8595a2"
            strokeWidth=".18"
            fill="#344356"
          />
          <path d="M.6 4H7.4" stroke={rail} strokeWidth=".26" />
        </g>
      </defs>
      <path d={boundary} transform="translate(0 .7)" fill="#283442" fillRule="evenodd" stroke="#1d2735" />
      <path d={boundary} fill="none" stroke="#8c9bae" strokeWidth=".65" />
      <g clipPath={'url(#' + id + 'floor)'}>
        <image href={decks} y={-1.33 - 66.667 * terrainRow(name)} width="100" height="200" />
        <path
          d={boundary}
          fill="#071526"
          fillOpacity=".18"
          stroke="#172438"
          strokeOpacity=".65"
          strokeWidth="1.5"
        />
        <path
          d="M13 15H26 M12 24V30H18 M65 15H78 M84 21V28H78 M41 36V42H46 M56 36V42H52 M42 53H57"
          fill="none"
          stroke={rail}
          strokeWidth=".3"
        />
        <path
          d="M43 14H55 M47 46H57 M15 44H22 M76 39H83"
          stroke="#fbca70"
          strokeWidth=".5"
          strokeDasharray=".45 .37"
        />
        {[
          'translate(47 10)',
          'translate(13 32)',
          'translate(74 31)',
          'translate(47 49)',
          'translate(39 20) rotate(90)',
          'translate(62 19) rotate(90)',
        ].map((transform) => (
          <use key={transform} href={'#' + id + 'ramp'} transform={transform} />
        ))}
        {[
          [46, 2],
          [14, 11],
          [6, 19],
          [80, 12],
          [82, 23],
          [15, 37],
          [77, 46],
          [46, 58],
        ].map(([x, y]) => (
          <use key={y} href={'#' + id + 'bay'} x={x} y={y} />
        ))}
      </g>
    </g>
  )
}
