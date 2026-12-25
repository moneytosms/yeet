// The mission part of the display: which stage, what to do, how far along, lives left, and the boss.
import type { Snapshot } from '../../shared/types.ts'
import { h, text } from './dom.ts'
import './mission.css'

export function createMission() {
  const stage = h('span', { class: 'mi-stage' }), lives = h('span', { class: 'mi-lives' }), task = h('strong', { class: 'mi-task' })
  const fill = h('i'), bar = h('div', { class: 'mi-bar' }, fill)
  const bossName = h('strong'), bossFill = h('i'), bossGhost = h('u')
  const boss = h('div', { class: 'mi-boss' }, bossName, h('div', { class: 'mi-hp' }, bossGhost, bossFill, h('b'), h('b')))
  const el = h('div', { class: 'mission' }, h('div', { class: 'mi-row' }, stage, task, lives), bar, boss)
  let left = -1
  return {
    el,
    update(s: Snapshot) {
      const m = s.mode === 'missions' && s.phase === 'playing' ? s.objective.mission : undefined
      el.hidden = !m
      if (!m) { left = -1; return }
      text(stage, `${m.stage}/${m.stages}`)
      text(task, m.text)
      text(lives, m.lives === 1 ? '1 life' : `${m.lives} lives`)
      if (left >= 0 && m.lives < left) { lives.classList.remove('lost'); void lives.offsetWidth; lives.classList.add('lost') }
      left = m.lives
      lives.classList.toggle('few', m.lives <= 3)
      fill.style.transform = `scaleX(${Math.min(1, m.done)})`
      bar.hidden = !!m.boss
      boss.hidden = !m.boss
      if (!m.boss) return
      text(bossName, m.boss.name)
      bossFill.style.transform = bossGhost.style.transform = `scaleX(${Math.max(0, m.boss.hp)})`
    },
  }
}
