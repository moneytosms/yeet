// Bold 16:9 field-day event poster illustrations for all nine game modes.
// Used whenever public/art/mode-<id>.webp is unavailable. Pure assets/palette.ts colours, zero emoji.
import type { ModeId } from '../../shared/types.ts'

export const MODE_BG: Record<ModeId, string> = {
  ffa: '#dcb78e',
  tdm: '#2f5c5b',
  koth: '#86ada3',
  ctf: '#efe3cc',
  zone: '#1f3b2f',
  gungame: '#efe3cc',
  infection: '#17261f',
  duckball: '#3c7871',
  missions: '#3c2a24',
}

const S = (bg: string, body: string) =>
  `<svg class="m-mode-art-svg" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect width="320" height="180" fill="${bg}"/>
    ${body}
  </svg>`

export const MODE_ART: Record<ModeId, string> = {
  // Free-for-all: radial sports-day burst, opposing chalk arrows, inked target bullseye.
  ffa: S('#dcb78e', `
    <polygon points="160,90 0,0 76,0" fill="#e9d8bb"/>
    <polygon points="160,90 140,0 218,0" fill="#e9d8bb"/>
    <polygon points="160,90 282,0 320,0 320,46" fill="#e9d8bb"/>
    <polygon points="160,90 320,104 320,168" fill="#e9d8bb"/>
    <polygon points="160,90 232,180 154,180" fill="#e9d8bb"/>
    <polygon points="160,90 66,180 0,180 0,136" fill="#e9d8bb"/>
    <g stroke="#17261f" stroke-width="5" stroke-linecap="round" opacity=".22">
      <line x1="20" y1="22" x2="72" y2="54"/>
      <line x1="300" y1="22" x2="248" y2="54"/>
      <line x1="20" y1="158" x2="72" y2="126"/>
      <line x1="300" y1="158" x2="248" y2="126"/>
    </g>
    <polygon points="160,12 182,58 238,44 202,86 244,126 184,118 160,168 136,118 76,126 118,86 82,44 138,58" fill="#d95f45" stroke="#17261f" stroke-width="8" stroke-linejoin="round"/>
    <circle cx="160" cy="90" r="38" fill="#f6eedd" stroke="#17261f" stroke-width="8"/>
    <circle cx="160" cy="90" r="21" fill="#b0502f" stroke="#17261f" stroke-width="5"/>
    <circle cx="160" cy="90" r="8" fill="#f6eedd"/>
    <path d="M52 90 H98 M222 90 H268" stroke="#17261f" stroke-width="7" stroke-linecap="round"/>
    <polygon points="104,90 88,79 88,101" fill="#17261f"/>
    <polygon points="216,90 232,79 232,101" fill="#17261f"/>
  `),

  // Team deathmatch: bold diagonal banner clash, twin painted shields, chalk stripe.
  tdm: S('#2f5c5b', `
    <polygon points="0,0 186,0 134,180 0,180" fill="#b0502f"/>
    <polygon points="186,0 320,0 320,180 134,180" fill="#3c7871"/>
    <polygon points="0,0 60,0 20,180 0,180" fill="#9a4225" opacity=".45"/>
    <polygon points="282,0 320,0 320,180 242,180" fill="#254f4b" opacity=".5"/>
    <line x1="186" y1="-6" x2="134" y2="186" stroke="#f6eedd" stroke-width="18"/>
    <line x1="186" y1="-6" x2="134" y2="186" stroke="#17261f" stroke-width="9"/>
    <g transform="translate(46,32)">
      <path d="M6 8 H82 V60 C82 92 44 116 44 116 C44 116 6 92 6 60 Z" fill="#17261f" transform="translate(5,7)"/>
      <path d="M6 8 H82 V60 C82 92 44 116 44 116 C44 116 6 92 6 60 Z" fill="#f6eedd" stroke="#17261f" stroke-width="8" stroke-linejoin="round"/>
      <path d="M44 18 V102" stroke="#b0502f" stroke-width="12"/>
      <path d="M18 46 H70" stroke="#b0502f" stroke-width="10"/>
    </g>
    <g transform="translate(186,32)">
      <path d="M6 8 H82 V60 C82 92 44 116 44 116 C44 116 6 92 6 60 Z" fill="#17261f" transform="translate(5,7)"/>
      <path d="M6 8 H82 V60 C82 92 44 116 44 116 C44 116 6 92 6 60 Z" fill="#f6eedd" stroke="#17261f" stroke-width="8" stroke-linejoin="round"/>
      <path d="M44 18 V102" stroke="#3c7871" stroke-width="12"/>
      <circle cx="44" cy="52" r="14" fill="#3c7871"/>
    </g>
    <polygon points="160,64 182,90 160,116 138,90" fill="#f6eedd" stroke="#17261f" stroke-width="7" stroke-linejoin="round"/>
  `),

  // King of the hill: warm sun disc, terraced olive ridges, fluttering pennant at summit.
  koth: S('#86ada3', `
    <circle cx="248" cy="48" r="30" fill="#f6eedd"/>
    <circle cx="248" cy="48" r="22" fill="#efe3cc"/>
    <polygon points="-10,180 76,92 152,130 226,78 330,180" fill="#2f5039" stroke="#17261f" stroke-width="6" stroke-linejoin="round"/>
    <polygon points="36,180 160,54 284,180" fill="#64864d" stroke="#17261f" stroke-width="8" stroke-linejoin="round"/>
    <polygon points="118,180 160,54 202,180" fill="#4f7142"/>
    <polygon points="110,104 160,54 210,104 184,96 160,112 136,96" fill="#f6eedd" stroke="#17261f" stroke-width="6" stroke-linejoin="round"/>
    <rect x="86" y="138" width="148" height="12" rx="4" fill="#efe3cc" opacity=".28"/>
    <line x1="160" y1="12" x2="160" y2="70" stroke="#17261f" stroke-width="9" stroke-linecap="round"/>
    <polygon points="160,14 236,34 160,54" fill="#d95f45" stroke="#17261f" stroke-width="7" stroke-linejoin="round"/>
    <circle cx="160" cy="12" r="7" fill="#f6eedd" stroke="#17261f" stroke-width="5"/>
  `),

  // Capture the flag: striped track field, streaking pennant torn across the diagonal.
  ctf: S('#efe3cc', `
    <polygon points="0,126 320,38 320,180 0,180" fill="#3c7871"/>
    <polygon points="0,146 320,58 320,104 0,180" fill="#254f4b"/>
    <g stroke="#f6eedd" stroke-width="7" stroke-linecap="round" opacity=".55">
      <line x1="16" y1="166" x2="294" y2="90"/>
    </g>
    <g stroke="#17261f" stroke-width="7" stroke-linecap="round">
      <line x1="28" y1="54" x2="108" y2="34"/>
      <line x1="18" y1="88" x2="86" y2="70"/>
      <line x1="38" y1="118" x2="94" y2="104"/>
    </g>
    <g transform="rotate(13 160 90)">
      <line x1="112" y1="14" x2="112" y2="168" stroke="#17261f" stroke-width="11" stroke-linecap="round"/>
      <path d="M112 22 L252 38 L212 68 L252 96 L112 86 Z" fill="#17261f" transform="translate(6,8)"/>
      <path d="M112 22 L252 38 L212 68 L252 96 L112 86 Z" fill="#d95f45" stroke="#17261f" stroke-width="8" stroke-linejoin="round"/>
      <path d="M124 38 L194 46" stroke="#f6eedd" stroke-width="7" stroke-linecap="round" opacity=".7"/>
      <circle cx="112" cy="14" r="10" fill="#f6eedd" stroke="#17261f" stroke-width="6"/>
    </g>
  `),

  // Shrinking zone: concentric field radar rings closing inward on warm plaster core.
  zone: S('#1f3b2f', `
    <circle cx="160" cy="90" r="118" fill="#254f4b" stroke="#86ada3" stroke-width="6" stroke-dasharray="18 12"/>
    <circle cx="160" cy="90" r="82" fill="#3c7871" stroke="#efe3cc" stroke-width="6" stroke-dasharray="14 10"/>
    <circle cx="160" cy="90" r="46" fill="#e9d8bb" stroke="#17261f" stroke-width="8"/>
    <circle cx="160" cy="90" r="22" fill="#d95f45" stroke="#17261f" stroke-width="5"/>
    <g fill="none" stroke="#f6eedd" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M26 90 H86 M68 72 L88 90 L68 108"/>
      <path d="M294 90 H234 M252 72 L232 90 L252 108"/>
      <path d="M160 12 V34 M148 24 L160 36 L172 24"/>
      <path d="M160 168 V146 M148 156 L160 144 L172 156"/>
    </g>
  `),

  // Gun game: podium steps climbing upward toward a stencilled blaster & field star.
  gungame: S('#efe3cc', `
    <polygon points="0,180 0,132 100,132 100,88 206,88 206,42 320,42 320,180" fill="#3c7871" stroke="#17261f" stroke-width="8" stroke-linejoin="round"/>
    <polygon points="206,42 320,42 320,180 206,180" fill="#254f4b"/>
    <rect x="26" y="146" width="52" height="18" rx="3" fill="#f6eedd" stroke="#17261f" stroke-width="5"/>
    <rect x="128" y="104" width="56" height="18" rx="3" fill="#f6eedd" stroke="#17261f" stroke-width="5"/>
    <rect x="234" y="60" width="60" height="18" rx="3" fill="#f6eedd" stroke="#17261f" stroke-width="5"/>
    <g transform="translate(88,26) rotate(-14)">
      <path d="M6 26 H122 V48 H66 V66 H44 V48 H6 Z" fill="#17261f" transform="translate(6,8)"/>
      <path d="M6 26 H122 V48 H66 V66 H44 V48 H6 Z" fill="#d95f45" stroke="#17261f" stroke-width="7" stroke-linejoin="round"/>
      <rect x="22" y="48" width="18" height="32" transform="rotate(14 22 48)" fill="#6b4a35" stroke="#17261f" stroke-width="6"/>
      <line x1="18" y1="35" x2="108" y2="35" stroke="#f6eedd" stroke-width="5" stroke-linecap="round" opacity=".65"/>
    </g>
    <polygon points="266,12 273,26 289,26 276,36 281,50 266,41 251,50 256,36 243,26 259,26" fill="#f6eedd" stroke="#17261f" stroke-width="5" stroke-linejoin="round"/>
  `),

  // Infection: dark pine night field with three bold moss-lime claw slash marks.
  infection: S('#17261f', `
    <circle cx="160" cy="90" r="76" fill="#233f30"/>
    <circle cx="160" cy="90" r="56" fill="#2f5039"/>
    <path d="M74 14 L126 164 L96 166 L48 16 Z" fill="#7d9553" stroke="#17261f" stroke-width="7" stroke-linejoin="round"/>
    <path d="M136 8 L194 172 L162 174 L106 10 Z" fill="#aab795" stroke="#17261f" stroke-width="7" stroke-linejoin="round"/>
    <path d="M204 20 L254 162 L224 164 L178 22 Z" fill="#7d9553" stroke="#17261f" stroke-width="7" stroke-linejoin="round"/>
    <circle cx="268" cy="48" r="10" fill="#aab795"/>
    <circle cx="52" cy="134" r="8" fill="#aab795"/>
    <circle cx="244" cy="142" r="6" fill="#64864d"/>
  `),

  // Duck ball: stadium turf stripe, goal crossbar, giant rubber duck arcing across the sky.
  duckball: S('#3c7871', `
    <circle cx="72" cy="44" r="24" fill="#86ada3" opacity=".45"/>
    <rect x="0" y="132" width="320" height="48" fill="#4f7142"/>
    <rect x="0" y="132" width="320" height="10" fill="#64864d"/>
    <line x1="0" y1="132" x2="320" y2="132" stroke="#17261f" stroke-width="6"/>
    <path d="M226 132 V40 H304 V132" fill="none" stroke="#17261f" stroke-width="18" stroke-linejoin="round"/>
    <path d="M226 132 V40 H304 V132" fill="none" stroke="#f6eedd" stroke-width="10" stroke-linejoin="round"/>
    <path d="M24 108 Q 86 12 156 76" fill="none" stroke="#f6eedd" stroke-width="8" stroke-dasharray="14 10" stroke-linecap="round"/>
    <g transform="translate(88,24) rotate(-9 62 56)">
      <path d="M12 72 C12 44, 42 40, 58 58 L64 30 C68 10, 108 10, 110 34 C110 44, 106 50, 98 58 C110 68, 106 96, 86 106 C68 114, 28 114, 14 98 C10 92, 12 80, 12 72 Z" fill="#17261f" transform="translate(6,7)"/>
      <path d="M12 72 C12 44, 42 40, 58 58 L64 30 C68 10, 108 10, 110 34 C110 44, 106 50, 98 58 C110 68, 106 96, 86 106 C68 114, 28 114, 14 98 C10 92, 12 80, 12 72 Z" fill="#f2dc79" stroke="#17261f" stroke-width="8" stroke-linejoin="round"/>
      <path d="M36 78 C48 64, 72 64, 80 80 C70 96, 46 96, 36 78 Z" fill="#e0c25d" stroke="#17261f" stroke-width="5"/>
      <path d="M108 32 L134 40 L108 52 Z" fill="#d95f45" stroke="#17261f" stroke-width="6" stroke-linejoin="round"/>
      <circle cx="92" cy="34" r="6" fill="#17261f"/>
      <circle cx="90" cy="32" r="2" fill="#f6eedd"/>
    </g>
  `),

  // Missions: wind-up boss duck silhouette on terracotta ridge with hard hat and crank key.
  missions: S('#3c2a24', `
    <polygon points="0,126 320,98 320,180 0,180" fill="#6b3826"/>
    <polygon points="0,146 320,124 320,180 0,180" fill="#b0502f"/>
    <line x1="0" y1="126" x2="320" y2="98" stroke="#17261f" stroke-width="6"/>
    <g stroke="#17261f" stroke-width="7" fill="#efe3cc">
      <line x1="94" y1="92" x2="54" y2="92" stroke="#efe3cc" stroke-width="14"/>
      <circle cx="42" cy="70" r="20"/>
      <circle cx="42" cy="112" r="20"/>
      <circle cx="42" cy="70" r="8" fill="#3c2a24"/>
      <circle cx="42" cy="112" r="8" fill="#3c2a24"/>
    </g>
    <path d="M88 138 C88 74, 126 28, 186 28 C236 28, 266 64, 266 104 C266 124, 256 138, 248 144 H94 Z" fill="#f2dc79" stroke="#17261f" stroke-width="9" stroke-linejoin="round"/>
    <path d="M174 68 L224 80" stroke="#17261f" stroke-width="12" stroke-linecap="round"/>
    <circle cx="202" cy="88" r="11" fill="#d95f45" stroke="#17261f" stroke-width="6"/>
    <path d="M254 88 L302 100 L254 118 Z" fill="#d95f45" stroke="#17261f" stroke-width="8" stroke-linejoin="round"/>
    <path d="M118 44 C124 8, 206 8, 218 44 Z" fill="#b0502f" stroke="#17261f" stroke-width="8"/>
    <rect x="108" y="40" width="122" height="14" rx="5" fill="#d95f45" stroke="#17261f" stroke-width="6"/>
  `),
}
