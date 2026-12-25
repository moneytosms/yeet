// Custom drawn vector wordmark for YEET (no <text> elements, no font dependency).
// Based on Sketch A ("Slingshot Toss"): planted chunky Y-E-E leaning forward into speed
// while the terracotta T literally launches off the right with a duck riding its crossbar.

const YEET_LOGO_SVG = `<svg class="y-logo-svg" viewBox="0 0 436 154" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Yeet">
  <defs>
    <clipPath id="y-trail-clip"><rect x="0" y="0" width="436" height="154"/></clipPath>
  </defs>

  <!-- Curved launch arc / swoosh behind -->
  <g class="y-logo-trail" clip-path="url(#y-trail-clip)">
    <path d="M18 118 Q 168 116 322 44" fill="none" stroke="#17261f" stroke-width="26" stroke-linecap="round"/>
    <path d="M18 118 Q 168 116 322 44" fill="none" stroke="#3c7871" stroke-width="15" stroke-linecap="round"/>
    <path d="M40 128 Q 190 124 342 56" fill="none" stroke="#f6eedd" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="16 12"/>
  </g>

  <!-- Launch puff behind Y -->
  <g class="y-logo-puff" fill="#f6eedd" stroke="#17261f" stroke-width="4.5" stroke-linejoin="round">
    <circle cx="30" cy="112" r="15"/>
    <circle cx="48" cy="123" r="10.5"/>
    <circle cx="19" cy="125" r="8.5"/>
    <circle cx="36" cy="96" r="7"/>
  </g>

  <!-- Y: planted, leaning hard into momentum -->
  <g class="y-logo-y" transform="translate(32,26) skewX(-13)">
    <path d="M6 8 L38 8 L52 40 L70 8 L100 8 L66 66 L62 100 L30 100 L34 66 Z" transform="translate(7,9)" fill="#17261f" stroke="#17261f" stroke-width="6" stroke-linejoin="round"/>
    <path d="M6 8 L38 8 L52 40 L70 8 L100 8 L66 66 L62 100 L30 100 L34 66 Z" transform="translate(4,5)" fill="#b0502f" stroke="#17261f" stroke-width="6" stroke-linejoin="round"/>
    <path d="M6 8 L38 8 L52 40 L70 8 L100 8 L66 66 L62 100 L30 100 L34 66 Z" fill="#f6eedd" stroke="#17261f" stroke-width="7" stroke-linejoin="round"/>
    <path d="M32 70 L60 70 L58 95 L34 95 Z" fill="#e9d8bb"/>
    <path d="M16 15 L33 15 L45 41" fill="none" stroke="#fffbf0" stroke-width="4.5" stroke-linecap="round"/>
  </g>

  <!-- E #1: stretching forward -->
  <g class="y-logo-e1" transform="translate(124,20) skewX(-14) rotate(-3 40 52)">
    <path d="M4 8 L78 8 L76 30 L34 30 L33 43 L68 43 L66 63 L32 63 L31 76 L78 76 L76 99 L4 99 Z" transform="translate(7,9)" fill="#17261f" stroke="#17261f" stroke-width="6" stroke-linejoin="round"/>
    <path d="M4 8 L78 8 L76 30 L34 30 L33 43 L68 43 L66 63 L32 63 L31 76 L78 76 L76 99 L4 99 Z" transform="translate(4,5)" fill="#b0502f" stroke="#17261f" stroke-width="6" stroke-linejoin="round"/>
    <path d="M4 8 L78 8 L76 30 L34 30 L33 43 L68 43 L66 63 L32 63 L31 76 L78 76 L76 99 L4 99 Z" fill="#f6eedd" stroke="#17261f" stroke-width="7" stroke-linejoin="round"/>
    <path d="M8 76 L72 76 L71 95 L8 95 Z" fill="#e9d8bb"/>
    <path d="M14 15 L69 15" fill="none" stroke="#fffbf0" stroke-width="4.5" stroke-linecap="round"/>
  </g>

  <!-- E #2: lifting off the ground! -->
  <g class="y-logo-e2" transform="translate(204,8) skewX(-15) rotate(-10 42 52) scale(1.05)">
    <path d="M4 8 L80 8 L77 30 L34 30 L33 43 L70 43 L67 63 L31 63 L30 76 L80 76 L77 99 L4 99 Z" transform="translate(8,9)" fill="#17261f" stroke="#17261f" stroke-width="6" stroke-linejoin="round"/>
    <path d="M4 8 L80 8 L77 30 L34 30 L33 43 L70 43 L67 63 L31 63 L30 76 L80 76 L77 99 L4 99 Z" transform="translate(4,5)" fill="#3c7871" stroke="#17261f" stroke-width="6" stroke-linejoin="round"/>
    <path d="M4 8 L80 8 L77 30 L34 30 L33 43 L70 43 L67 63 L31 63 L30 76 L80 76 L77 99 L4 99 Z" fill="#f6eedd" stroke="#17261f" stroke-width="7" stroke-linejoin="round"/>
    <path d="M8 76 L74 76 L73 95 L8 95 Z" fill="#e9d8bb"/>
    <path d="M14 15 L71 15" fill="none" stroke="#fffbf0" stroke-width="4.5" stroke-linecap="round"/>
  </g>

  <!-- Flying T + rider duck -->
  <g class="y-logo-launch">
    <g class="y-logo-ticks" stroke="#17261f" stroke-width="4.5" stroke-linecap="round">
      <line x1="278" y1="30" x2="298" y2="23"/>
      <line x1="276" y1="54" x2="295" y2="48"/>
      <line x1="406" y1="22" x2="421" y2="12"/>
      <line x1="412" y1="45" x2="426" y2="40"/>
    </g>

    <g class="y-logo-t" transform="translate(304,10) rotate(24 44 48) scale(1.06)">
      <path d="M2 10 L90 10 L86 36 L56 36 L50 96 L22 96 L28 36 L-2 36 Z" transform="translate(8,9)" fill="#17261f" stroke="#17261f" stroke-width="6" stroke-linejoin="round"/>
      <path d="M2 10 L90 10 L86 36 L56 36 L50 96 L22 96 L28 36 L-2 36 Z" fill="#d95f45" stroke="#17261f" stroke-width="7" stroke-linejoin="round"/>
      <path d="M28 40 L52 40 L47 91 L25 91 Z" fill="#b0502f"/>
      <path d="M12 18 L79 18" fill="none" stroke="#f6eedd" stroke-width="5" stroke-linecap="round" opacity=".78"/>
    </g>

    <!-- Cheeky rubber duck launched off the T's crossbar -->
    <g class="y-logo-duck" transform="translate(356, -4) rotate(16 28 28)">
      <path d="M6 27 C6 17, 17 16, 23 22 L25 13 C27 5, 40 5, 41 14 C41 17, 40 20, 38 22 C41 25, 40 34, 34 38 C28 41, 14 41, 8 36 C5 34, 6 30, 6 27 Z" fill="#f7e07f" stroke="#17261f" stroke-width="4" stroke-linejoin="round"/>
      <path d="M13 28 C16 24, 24 24, 27 29 C24 34, 15 34, 13 28 Z" fill="#e3c66c" stroke="#17261f" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M40 13 L50 15.5 L40 20 Z" fill="#dd6a3f" stroke="#17261f" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="34.5" cy="13.5" r="2.6" fill="#17261f"/>
      <circle cx="33.7" cy="12.7" r="0.9" fill="#f6eedd"/>
    </g>
  </g>
</svg>`

export function yeetLogo(compact = false): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = `y-logo${compact ? ' is-compact' : ''}`
  wrap.innerHTML = YEET_LOGO_SVG
  return wrap
}
