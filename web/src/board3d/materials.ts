import * as THREE from 'three'
import { FIELD_META } from '../board/fields'

/** Palette (see docs/art-direction.md): fir green, bordeaux, warm gold, snow white, deep blue. */
export const COLORS = {
  firGreen: 0x25693f,
  firDark: 0x1b5232,
  bordeaux: 0x7a1f2b,
  red: 0xb3202e,
  gold: 0xe0a526,
  warmLight: 0xffc874,
  snow: 0xf4f6fb,
  snowShade: 0xdfe6f2,
  deepBlue: 0x14213d,
  stone: 0x8f8a82,
  wood: 0x5a3a26,
  timber: 0x3b261b,
  plaster: 0xf0e2c6,
  roof: 0x8a3a2a,
  skin: 0xf1c3a0,
  black: 0x1d1d22,
  orange: 0xe8742a,
  brown: 0x8a5a36,
  gingerbread: 0xb8733a,
  bulbOff: 0x2c3631,
} as const

const std = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...extra })

/** All shared materials. Created once per scene and disposed with it. */
export function createMaterials() {
  return {
    ground: std(COLORS.snowShade, { roughness: 1 }),
    snow: std(COLORS.snow, { roughness: 0.95 }),
    stone: std(0xffffff, { roughness: 0.95 }), // tinted per instance
    star: std(FIELD_META.Star.color, { metalness: 0.45, roughness: 0.35, emissive: 0x5a3a00, emissiveIntensity: 0.35 }),
    question: std(FIELD_META.Question.color, { roughness: 0.5 }),
    action: std(FIELD_META.Action.color, { roughness: 0.5 }),
    elf: std(FIELD_META.Elf.color, { roughness: 0.55 }),
    snowflake: std(FIELD_META.Snow.color, { roughness: 0.4 }),
    gold: std(COLORS.gold, { metalness: 0.5, roughness: 0.35, emissive: 0x4a3000, emissiveIntensity: 0.4 }),
    fir: std(COLORS.firGreen, { roughness: 0.9 }),
    firDark: std(COLORS.firDark, { roughness: 0.9 }),
    wood: std(COLORS.wood),
    timber: std(COLORS.timber),
    plaster: std(COLORS.plaster, { roughness: 0.95 }),
    roof: std(COLORS.roof),
    window: new THREE.MeshBasicMaterial({ color: COLORS.warmLight }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xffd58a }),
    red: std(COLORS.red, { roughness: 0.6 }),
    bordeaux: std(COLORS.bordeaux, { roughness: 0.7 }),
    white: std(0xfafafa, { roughness: 0.9 }),
    skin: std(COLORS.skin, { roughness: 0.7 }),
    black: std(COLORS.black, { roughness: 0.5 }),
    orange: std(COLORS.orange, { roughness: 0.6 }),
    brown: std(COLORS.brown, { roughness: 0.85 }),
    darkBrown: std(0x4a2c1a, { roughness: 0.85 }),
    green: std(0x2f8a3c, { roughness: 0.65 }),
    gingerbread: std(COLORS.gingerbread, { roughness: 0.85 }),
    bulbs: new THREE.MeshBasicMaterial({ color: 0xffffff }), // instance colors
    ring: new THREE.MeshBasicMaterial({ color: 0xffd35a, transparent: true, opacity: 0.9, depthWrite: false }),
  }
}

export type Materials = ReturnType<typeof createMaterials>
