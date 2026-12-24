import { describe, expect, it } from 'vitest'
import { createAudio } from '../src/client/audio'

describe('audio', () => {
  it('exposes safe controls when audio is unavailable', () => {
    const audio = createAudio()
    expect(() => { audio.unlock(); audio.ui('click'); audio.setVolume(0.5); audio.setMuted(true); audio.events([], 1, { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }) }).not.toThrow()
  })
})
