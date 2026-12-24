// Long work in short slices, so the page keeps drawing its loading bar.
export interface Pace {
  /** Call between small pieces of work; waits for the next slice when this one is used up. */
  rest(): Promise<void> | void
  /** Milliseconds of real work so far. */
  readonly spent: number
}

export function createPace(slice = 10): Pace {
  const channel = new MessageChannel()
  let began = performance.now(), spent = 0
  return {
    get spent() { return spent + performance.now() - began },
    rest() {
      const used = performance.now() - began
      if (used < slice) return
      spent += used
      return new Promise((done) => {
        // Unlike a timer, a message is not held back for 4 ms each time.
        channel.port1.onmessage = () => { began = performance.now(); done() }
        channel.port2.postMessage(0)
      })
    },
  }
}
