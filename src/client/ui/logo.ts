// The name of the game as a painted wooden sign with a duck on it: public/art/logo.webp, built in tools/art/objects.ts.
export function yeetLogo(compact = false): HTMLElement {
  const wrap = document.createElement('div'), img = document.createElement('img')
  wrap.className = `y-logo${compact ? ' is-compact' : ''}`
  img.className = 'y-logo-svg'
  img.src = `${import.meta.env.BASE_URL}art/logo.webp`
  img.alt = 'Yeet'
  // Known beforehand, so that nothing jumps when it arrives.
  img.width = 1400
  img.height = 740
  img.draggable = false
  wrap.appendChild(img)
  return wrap
}
