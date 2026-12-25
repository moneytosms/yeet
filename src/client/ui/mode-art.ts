// Bold flat-illustrated SVG pictures for all nine game modes, in one shared palette and ink style.
import type { ModeId } from '../../shared/types.ts'

export const MODE_BG: Record<ModeId, string> = {
  ffa: '#d9c2a3',
  tdm: '#1f3b2f',
  koth: '#86ada3',
  ctf: '#e9d8bb',
  zone: '#1f3b2f',
  gungame: '#efe3cc',
  infection: '#17261f',
  duckball: '#4c8884',
  missions: '#382924',
}

const S = (bg: string, body: string) =>
  `<svg class="m-mode-art-svg" viewBox="0 0 96 56" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect width="96" height="56" fill="${bg}"/>
    ${body}
  </svg>`

export const MODE_ART: Record<ModeId, string> = {
  // Everyone out for themselves: diagonal burst + three opposing arrows + crosshair core.
  ffa: S('#d9c2a3', `
    <polygon points="0,56 38,0 64,0 26,56" fill="#e9d8bb"/>
    <polygon points="56,56 94,0 96,0 96,56" fill="#c7ad8a"/>
    <polygon points="48,5 54,20 71,16 58,28 70,40 53,36 48,51 43,36 26,40 38,28 25,16 42,20" fill="#d95f45" stroke="#17261f" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="48" cy="28" r="10" fill="#f6eedd" stroke="#17261f" stroke-width="3"/>
    <circle cx="48" cy="28" r="4" fill="#17261f"/>
    <path d="M12 10 L24 22 M84 10 L72 22 M12 46 L24 34 M84 46 L72 34" stroke="#17261f" stroke-width="3" stroke-linecap="round"/>
  `),

  // Two teams: split diagonal terracotta vs teal banners + twin shields.
  tdm: S('#1f3b2f', `
    <polygon points="0,0 56,0 40,56 0,56" fill="#b0502f"/>
    <polygon points="56,0 96,0 96,56 40,56" fill="#3c7871"/>
    <line x1="56" y1="0" x2="40" y2="56" stroke="#17261f" stroke-width="4"/>
    <path d="M15 12 H35 V28 C35 37 25 44 25 44 C25 44 15 37 15 28 Z" fill="#f6eedd" stroke="#17261f" stroke-width="3" stroke-linejoin="round"/>
    <path d="M25 16 V40" stroke="#b0502f" stroke-width="4"/>
    <path d="M61 12 H81 V28 C81 37 71 44 71 44 C71 44 61 37 61 28 Z" fill="#f6eedd" stroke="#17261f" stroke-width="3" stroke-linejoin="round"/>
    <path d="M71 16 V40" stroke="#3c7871" stroke-width="4"/>
    <polygon points="48,14 55,28 48,42 41,28" fill="#f6eedd" stroke="#17261f" stroke-width="2.5"/>
  `),

  // King of the hill: layered terrain ridge, waving terracotta pennant, crown silhouette.
  koth: S('#86ada3', `
    <circle cx="76" cy="14" r="9" fill="#f6eedd"/>
    <polygon points="-4,56 26,28 48,38 72,22 100,56" fill="#3f5c38" stroke="#17261f" stroke-width="2.5" stroke-linejoin="round"/>
    <polygon points="10,56 48,16 86,56" fill="#64864d" stroke="#17261f" stroke-width="3" stroke-linejoin="round"/>
    <polygon points="33,32 48,16 63,32 54,30 48,35 42,30" fill="#e9d8bb" stroke="#17261f" stroke-width="2" stroke-linejoin="round"/>
    <line x1="48" y1="6" x2="48" y2="24" stroke="#17261f" stroke-width="3.5" stroke-linecap="round"/>
    <polygon points="48,6 70,12 48,18" fill="#d95f45" stroke="#17261f" stroke-width="2.5" stroke-linejoin="round"/>
    <polygon points="24,18 28,11 32,16 36,11 40,18" fill="#f7e07f" stroke="#17261f" stroke-width="2.2" stroke-linejoin="round"/>
  `),

  // Capture the flag: speed lines + tilted pennant snatched across diagonal stripes.
  ctf: S('#e9d8bb', `
    <polygon points="0,42 96,12 96,56 0,56" fill="#3c7871"/>
    <polygon points="0,48 96,18 96,34 0,56" fill="#2f5c5b"/>
    <g stroke="#17261f" stroke-width="2.5" stroke-linecap="round">
      <line x1="10" y1="18" x2="32" y2="12"/>
      <line x1="6" y1="30" x2="26" y2="24"/>
      <line x1="14" y1="40" x2="28" y2="36"/>
    </g>
    <g transform="rotate(14 48 28)">
      <line x1="34" y1="6" x2="34" y2="52" stroke="#17261f" stroke-width="4" stroke-linecap="round"/>
      <path d="M34 8 L74 14 L62 23 L74 32 L34 29 Z" fill="#d95f45" stroke="#17261f" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="34" cy="6" r="4" fill="#f6eedd" stroke="#17261f" stroke-width="2.5"/>
    </g>
  `),

  // Shrinking zone: tightening teal rings around a warm safe circle + arrows inward.
  zone: S('#1f3b2f', `
    <circle cx="48" cy="28" r="29" fill="#2f5c5b" stroke="#86c4b7" stroke-width="2.5" stroke-dasharray="6 4"/>
    <circle cx="48" cy="28" r="20" fill="#3c7871" stroke="#f6eedd" stroke-width="2.5" stroke-dasharray="5 3"/>
    <circle cx="48" cy="28" r="10.5" fill="#e9d8bb" stroke="#17261f" stroke-width="3"/>
    <circle cx="48" cy="28" r="4" fill="#d95f45"/>
    <path d="M12 28 H28 M23 23 L29 28 L23 33" fill="none" stroke="#f6eedd" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M84 28 H68 M73 23 L67 28 L73 33" fill="none" stroke="#f6eedd" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  `),

  // Gun game: ascending chunky steps + bold blaster silhouette rising up to the top tier.
  gungame: S('#efe3cc', `
    <polygon points="0,56 0,40 30,40 30,26 60,26 60,12 96,12 96,56" fill="#3c7871" stroke="#17261f" stroke-width="3" stroke-linejoin="round"/>
    <rect x="8" y="44" width="16" height="8" fill="#17261f"/>
    <rect x="38" y="30" width="18" height="8" fill="#17261f"/>
    <rect x="68" y="16" width="22" height="8" fill="#17261f"/>
    <!-- Ascending gun icon -->
    <g transform="translate(26,6) rotate(-14)">
      <path d="M4 10 H36 V16 H20 V21 H14 V16 H4 Z" fill="#d95f45" stroke="#17261f" stroke-width="2.6" stroke-linejoin="round"/>
      <rect x="8" y="16" width="5" height="9" transform="rotate(14 8 16)" fill="#6b4a35" stroke="#17261f" stroke-width="2"/>
    </g>
    <polygon points="78,4 81,10 88,10 82,14 84,21 78,17 72,21 74,14 68,10 75,10" fill="#f7e07f" stroke="#17261f" stroke-width="2" stroke-linejoin="round"/>
  `),

  // Infection: dark forest background + jagged lime-moss claw slash streaks.
  infection: S('#17261f', `
    <circle cx="48" cy="28" r="22" fill="#2f5039"/>
    <path d="M18 6 L34 50 L28 50 L12 6 Z" fill="#7fb02e" stroke="#17261f" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M38 3 L57 53 L49 53 L30 3 Z" fill="#a5d24c" stroke="#17261f" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M62 8 L78 48 L72 48 L56 8 Z" fill="#7fb02e" stroke="#17261f" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="76" cy="14" r="3" fill="#a5d24c"/>
    <circle cx="16" cy="42" r="2.5" fill="#a5d24c"/>
  `),

  // Duck ball: goal frame right + giant bouncing rubber duck arcing across sky!
  duckball: S('#4c8884', `
    <rect x="0" y="42" width="96" height="14" fill="#4f7142"/>
    <line x1="0" y1="42" x2="96" y2="42" stroke="#17261f" stroke-width="2.5"/>
    <!-- Goal posts -->
    <path d="M68 42 V14 H92 V42" fill="none" stroke="#f6eedd" stroke-width="5" stroke-linejoin="round"/>
    <path d="M68 42 V14 H92 V42" fill="none" stroke="#17261f" stroke-width="2" stroke-linejoin="round"/>
    <!-- Bounce trail -->
    <path d="M6 34 Q 24 6 44 26" fill="none" stroke="#f6eedd" stroke-width="3" stroke-dasharray="5 4" stroke-linecap="round"/>
    <!-- Giant duck -->
    <g transform="translate(24,10) rotate(-10 20 20)">
      <path d="M4 22 C4 14, 12 13, 17 18 L19 10 C20 4, 30 4, 31 11 C31 14, 30 16, 28 18 C31 21, 30 28, 25 31 C20 33, 9 33, 5 29 C3 27, 4 24, 4 22 Z" fill="#f7e07f" stroke="#17261f" stroke-width="3" stroke-linejoin="round"/>
      <path d="M30 10 L38 12.5 L30 16 Z" fill="#dd6a3f" stroke="#17261f" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="25.5" cy="10.5" r="2" fill="#17261f"/>
    </g>
  `),

  // Missions: dramatic wind-up boss duck with crank key & warm crater sky.
  missions: S('#382924', `
    <polygon points="0,42 96,34 96,56 0,56" fill="#5e3226"/>
    <polygon points="0,46 96,42 96,56 0,56" fill="#b0502f"/>
    <!-- Wind-up key on left -->
    <g stroke="#17261f" stroke-width="2.6" fill="#e9d8bb">
      <line x1="28" y1="30" x2="18" y2="30" stroke="#e9d8bb" stroke-width="5"/>
      <circle cx="14" cy="24" r="6"/>
      <circle cx="14" cy="36" r="6"/>
    </g>
    <!-- Boss duck head silhouette -->
    <path d="M26 42 C26 24, 38 10, 56 10 C70 10, 79 20, 79 32 C79 38, 76 42, 74 44 H28 Z" fill="#f7e07f" stroke="#17261f" stroke-width="3.2" stroke-linejoin="round"/>
    <!-- Angry brow + glowing eye -->
    <path d="M52 21 L67 25" stroke="#17261f" stroke-width="4" stroke-linecap="round"/>
    <circle cx="60" cy="27" r="3.5" fill="#d95f45" stroke="#17261f" stroke-width="2"/>
    <path d="M76 28 L90 31 L76 37 Z" fill="#dd6a3f" stroke="#17261f" stroke-width="2.6" stroke-linejoin="round"/>
    <!-- Tiny hardhat -->
    <path d="M36 14 C38 4, 62 4, 65 14 Z" fill="#b0502f" stroke="#17261f" stroke-width="2.5"/>
  `),
}
