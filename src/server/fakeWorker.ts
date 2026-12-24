// Dev only: the real Worker around the fake simulation.
import { fakeSim } from './fake.ts'
import { roomClass, worker } from './room.ts'

export const Room = roomClass(fakeSim)
export default worker
