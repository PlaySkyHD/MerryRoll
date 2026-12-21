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

/**
 * Snow ground with three cheap extras in the shader: warm light spreading from
 * the tree (`treeGlow` 0..1), a night falloff outside the board that acts as a
 * vignette, and ice crystals that glint (`time` constant = still).
 */
function groundMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  const mat = std(0xffffff, { vertexColors: true, map, roughness: 0.92 })
  const uniforms = { treeGlow: { value: 0 }, time: { value: 0 } }
  mat.userData.uniforms = uniforms
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vGround;
        uniform float treeGlow;
        uniform float time;
        vec3 crystal(vec2 cell) {
          vec3 h = fract(vec3(cell.xyx) * vec3(0.1031, 0.1030, 0.0973));
          h += dot(h, h.yzx + 33.33);
          return fract((h.xxy + h.yzz) * h.zyx);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float outside = length(vec2(vGround.x / 9.4, (vGround.y - 0.2) / 6.2));
        diffuseColor.rgb *= mix(vec3(0.68, 0.79, 0.98), vec3(0.13, 0.21, 0.46), smoothstep(0.72, 1.6, outside));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float reach = length(vec2(vGround.x, (vGround.y - 0.4) * 1.12));
        float warm = exp(-reach * reach / mix(5.0, 17.0, treeGlow)) * mix(0.24, 1.0, treeGlow);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.55, 0.2) * warm;
        vec2 grid = vGround * 13.0;
        vec3 ice = crystal(floor(grid));
        if (ice.z > 0.965) {
          float d = length(fract(grid) - 0.3 - 0.4 * ice.xy);
          float glint = 0.5 + 0.5 * sin(time * (0.8 + ice.x) + ice.y * 40.0);
          totalEmissiveRadiance += vec3(0.9, 0.96, 1.0) * smoothstep(0.24, 0.05, d) * glint * glint * smoothstep(1.9, 0.9, outside);
        }`,
      )
  }
  return mat
}

/** Tile inlay: pale polished stone with a frame in the field's colour (instance colour, `frame` attribute). */
function plateMaterial(): THREE.MeshStandardMaterial {
  const mat = std(0xffffff, { roughness: 0.34, metalness: 0 })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float frame;\nvarying float vFrame;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFrame = frame;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFrame;')
      .replace(
        '#include <color_fragment>',
        `float inlay = smoothstep(0.4, 0.6, vFrame);
        diffuseColor.rgb *= mix(mix(vec3(0.95, 0.91, 0.84), vColor.rgb, 0.1), vColor.rgb, inlay);`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16;')
  }
  return mat
}

/** All shared materials. Created once per scene and disposed with it. */
export function createMaterials() {
  const powder = powderTexture()
  const wood = woodTexture()
  return {
    ground: groundMaterial(powder),
    snow: std(0xffffff, { map: powder, roughness: 0.95 }),
    stone: std(0xffffff, { map: tileEdgeTexture(), roughness: 0.42 }), // tinted per instance
    plate: plateMaterial(),
    // Field symbols glow slightly in their own color so they stay readable in the evening light.
    tileSnow: std(COLORS.snow, { roughness: 0.8, emissive: 0x5a6688, emissiveIntensity: 0.4 }),
    star: std(0xffb81f, { metalness: 0.45, roughness: 0.24, emissive: 0xc27800, emissiveIntensity: 0.42 }),
    question: std(FIELD_META.Question.color, { roughness: 0.2, emissive: FIELD_META.Question.color, emissiveIntensity: 0.3 }),
    action: std(FIELD_META.Action.color, { roughness: 0.2, emissive: FIELD_META.Action.color, emissiveIntensity: 0.3 }),
    elf: std(FIELD_META.Elf.color, { roughness: 0.3, emissive: FIELD_META.Elf.color, emissiveIntensity: 0.22 }),
    snowflake: std(FIELD_META.Snow.color, { roughness: 0.18, emissive: FIELD_META.Snow.color, emissiveIntensity: 0.35 }),
    gold: std(0xf7b733, { metalness: 0.6, roughness: 0.3, emissive: 0x9a6200, emissiveIntensity: 0.4 }),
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
  }
}

export type Materials = ReturnType<typeof createMaterials>
