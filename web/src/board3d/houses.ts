/** The five houses behind the board and their front doors (plain numbers, no three.js). */

export interface HouseSpec {
  /** `eaves`: ridge along the street; `gable`: gable to the street; `bakery`: eaves with cross gable and shop window. */
  type: 'eaves' | 'gable' | 'bakery'
  x: number
  z: number
  scale: number
  wall: number
  timber: number
  roof: number
  shutters: number
  door: number
  smoke?: boolean
  yaw?: number
}

const TIMBER_DARK = 0x5d3827
const TIMBER_RED = 0x7a3d2a
const TIMBER_GREY = 0x57484a

// Back row just behind the board: low enough to fit fully into the frame above the loop.
export const HOUSES: HouseSpec[] = [
  { type: 'gable', x: -4.75, z: -6.35, scale: 0.86, wall: 0xf4e3bd, timber: TIMBER_DARK, roof: 0xa5452f, shutters: 0x3f7a58, door: 0x9a3230, smoke: true },
  { type: 'eaves', x: -1.7, z: -6.5, scale: 0.84, wall: 0xe9b79a, timber: TIMBER_RED, roof: 0x98412f, shutters: 0xf1e6cf, door: 0x3a6b52 },
  { type: 'bakery', x: 1.72, z: -6.5, scale: 0.86, wall: 0xf6ecd4, timber: TIMBER_DARK, roof: 0xb04d33, shutters: 0xa62f34, door: 0x8a4a2b, smoke: true },
  { type: 'gable', x: 4.75, z: -6.4, scale: 0.87, wall: 0xa9c4bb, timber: TIMBER_GREY, roof: 0x8f3d2f, shutters: 0xf2e5c8, door: 0xa8382f },
  { type: 'eaves', x: 7.95, z: -5.75, scale: 0.9, wall: 0xf0d48e, timber: TIMBER_DARK, roof: 0xa5452f, shutters: 0x4a6f94, door: 0x34624a, smoke: true },
]

/** Front door in the frame of its house: middle of the leaf on the wall, before scaling. */
export const DOOR = { width: 0.36, height: 0.64, sill: 0.05 }

export function doorSpot(type: HouseSpec['type']): { x: number; z: number } {
  // The gable house's door stands in a small portal flush with the jettied upper floor.
  if (type === 'gable') return { x: 0.24, z: 0.755 }
  return { x: type === 'eaves' ? 0 : 0.42, z: 0.625 }
}

export const houseYaw = (h: HouseSpec) => h.yaw ?? Math.atan2(-h.x, -h.z)

/** Point on the ground straight in front of a door, `out` board units from the wall (negative = inside). */
export function atDoor(house: number, out: number): { x: number; z: number } {
  const h = HOUSES[house]!
  const yaw = houseYaw(h)
  const d = doorSpot(h.type)
  const z = d.z + out / h.scale
  return { x: h.x + h.scale * (d.x * Math.cos(yaw) + z * Math.sin(yaw)), z: h.z + h.scale * (z * Math.cos(yaw) - d.x * Math.sin(yaw)) }
}
