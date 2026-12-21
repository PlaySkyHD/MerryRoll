import * as THREE from 'three'
import { lanternTexture, powderTexture, tileEdgeTexture, windowTexture, woodTexture } from './textures'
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
  stone: 0xfff8eb,
  wood: 0xffe6ca,
  timber: 0x925f51,
  plaster: 0xf0e2c6,
  roof: 0x8a3a2a,
  skin: 0xf1c3a0,
  black: 0x1d1d22,
  orange: 0xe8742a,
  brown: 0x8a5a36,
  gingerbread: 0xb8733a,
  bulbOff: 0x5c4c3a,
  slate: 0x3e4a5e,
  night: 0x0c1630,
} as const

const std = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...extra })

/** All shared materials. Created once per scene and disposed with it. */
export function createMaterials() {
  const powder = powderTexture()
  const wood = woodTexture()
  return {
    ground: std(0xffffff, { vertexColors: true, map: powder, roughness: 1 }),
    snow: std(0xffffff, { map: powder, roughness: 0.95 }),
    stone: std(0xffffff, { map: tileEdgeTexture(), roughness: 0.48 }), // tinted per instance
    // Field symbols glow slightly in their own color so they stay readable in the evening light.
    tileSnow: std(COLORS.snow, { roughness: 0.75, emissive: 0x736259, emissiveIntensity: 0.5 }),
    star: std(FIELD_META.Star.color, { metalness: 0.3, roughness: 0.35, emissive: 0xb07000, emissiveIntensity: 0.55 }),
    question: std(FIELD_META.Question.color, { roughness: 0.5, emissive: FIELD_META.Question.color, emissiveIntensity: 0.35 }),
    action: std(FIELD_META.Action.color, { roughness: 0.5, emissive: FIELD_META.Action.color, emissiveIntensity: 0.35 }),
    elf: std(FIELD_META.Elf.color, { roughness: 0.55, emissive: FIELD_META.Elf.color, emissiveIntensity: 0.3 }),
    snowflake: std(FIELD_META.Snow.color, { roughness: 0.4, emissive: FIELD_META.Snow.color, emissiveIntensity: 0.4 }),
    gold: std(COLORS.gold, { metalness: 0.5, roughness: 0.35, emissive: 0x4a3000, emissiveIntensity: 0.4 }),
    fir: std(COLORS.firGreen, { roughness: 0.9 }),
    firDark: std(COLORS.firDark, { roughness: 0.9 }),
    wood: std(COLORS.wood, { map: wood, emissive: 0x301204 }),
    timber: std(COLORS.timber, { map: wood, emissive: 0x210f08 }),
    plaster: std(COLORS.plaster, { roughness: 0.95 }),
    roof: std(COLORS.roof),
    walls: std(0xffffff, { map: powder, roughness: 0.95, emissive: 0x462306 }), // tinted per instance
    slate: std(COLORS.slate, { roughness: 0.85 }),
    // Lit windows, lamps and bulbs: unlit colors that bypass tone mapping so they glow.
    window: new THREE.MeshBasicMaterial({ map: windowTexture(), toneMapped: false }),
    lamp: new THREE.MeshBasicMaterial({ map: lanternTexture(), toneMapped: false }),
    red: std(COLORS.red, { roughness: 0.6 }),
    bordeaux: std(COLORS.bordeaux, { roughness: 0.7 }),
    white: std(0xfafafa, { roughness: 0.9 }),
    skin: std(COLORS.skin, { roughness: 0.7 }),
    figurePaint: std(0xffffff, { vertexColors: true, roughness: 0.62 }),
    blush: std(0xff7872, { roughness: 0.65, emissive: 0x401010 }),
    black: std(COLORS.black, { roughness: 0.5 }),
    orange: std(COLORS.orange, { roughness: 0.6 }),
    brown: std(COLORS.brown, { roughness: 0.85 }),
    darkBrown: std(0x4a2c1a, { roughness: 0.85 }),
    green: std(0x2f8a3c, { roughness: 0.65 }),
    gingerbread: std(COLORS.gingerbread, { roughness: 0.85 }),
    bulbs: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), // instance colors
    wire: std(0x1a2a1e, { roughness: 0.9 }),
    ring: new THREE.MeshBasicMaterial({ color: 0xffd35a, transparent: true, opacity: 0.9, depthWrite: false }),
  }
}

export type Materials = ReturnType<typeof createMaterials>
