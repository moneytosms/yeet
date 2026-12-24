type Child = Node | string | null | false
type Props = Record<string, unknown>

// Not Element.append: the Worker types redefine it across this project.
export function add(parent: Node, ...children: Child[]) {
  for (const c of children) if (c !== null && c !== false) parent.appendChild(typeof c === 'string' ? document.createTextNode(c) : c)
}

/** h('button', { class: 'btn', onclick }, 'Play') */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener)
    else if (k === 'class') el.className = v as string
    else el.setAttribute(k, v === true ? '' : String(v))
  }
  add(el, ...children)
  return el
}

/** Writes only on change: the display is refreshed every frame. */
export function text(el: Element, value: string) {
  if (el.textContent !== value) el.textContent = value
}
