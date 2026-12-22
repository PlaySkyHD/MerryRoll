import * as THREE from 'three'

/**
 * Marker under the active figure: a soft glowing ring with a slowly circling
 * shimmer and small sparkles, drawn as one shaded quad. Premultiplied blending
 * keeps the gold readable on white snow.
 */

const SIZE = 2

export interface ActiveMarker {
  mesh: THREE.Mesh
  /** `time` drives shimmer and sparkles (constant = still), `strength` 0..1 fades. */
  update(time: number, strength: number): void
}

export function createActiveMarker(): ActiveMarker {
  const geo = new THREE.PlaneGeometry(SIZE, SIZE)
  geo.rotateX(-Math.PI / 2)
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, strength: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vPos = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform float strength;
      varying vec2 vPos;
      float bell(float x, float w) { return exp(-x * x / (w * w)); }
      void main() {
        float r = length(vPos);
        float a = atan(vPos.y, vPos.x);
        float breathe = 1.0 + 0.03 * sin(time * 2.6);
        float d = r - 0.52 * breathe;
        float shimmer = 0.78 + 0.22 * sin(a * 2.0 - time * 1.7);
        float edge = fwidth(r);
        // Polished band: light inner bevel, deep outer bevel, and a fine second ring outside.
        float band = 1.0 - smoothstep(0.026, 0.026 + edge * 1.5, abs(d));
        float fine = 1.0 - smoothstep(0.007, 0.007 + edge * 1.5, abs(d - 0.085));
        // Small rays between the rings turn slowly.
        float ray = abs(fract((a - time * 0.12) * 24.0 / 6.2831853) - 0.5);
        fine = max(fine, (1.0 - smoothstep(0.1, 0.22, ray)) * smoothstep(0.03, 0.045, d) * (1.0 - smoothstep(0.07, 0.085, d)));
        float core = max(band, fine * 0.85) * shimmer;
        float glow = bell(d, d > 0.0 ? 0.17 : 0.24) * (0.66 + 0.12 * sin(time * 2.6));
        vec3 metal = mix(vec3(1.0, 0.6, 0.1), vec3(1.0, 0.93, 0.6), smoothstep(0.02, -0.018, d));
        // Eight sparkles drift around the ring, each with its own twinkle.
        float turn = a + time * 0.35;
        float cell = floor(turn / 0.7853982);
        float id = mod(cell, 8.0);
        float ca = (cell + 0.5) * 0.7853982 - time * 0.35;
        float cr = 0.52 + 0.09 * sin(id * 2.4 + time * 0.9);
        vec2 p = vPos - cr * vec2(cos(ca), sin(ca));
        float twinkle = pow(0.5 + 0.5 * sin(time * 2.3 + id * 2.1), 2.0);
        float s = length(p);
        float spark = twinkle * max(0.0, 1.0 - s / 0.15) * 0.0016 / (0.0016 + abs(p.x * p.y));
        spark += twinkle * bell(s, 0.03);
        spark = min(1.0, spark);
        float alpha = clamp(core + glow, 0.0, 1.0) * smoothstep(1.0, 0.8, r);
        vec3 color = mix(vec3(1.0, 0.52, 0.05), metal, core) * alpha;
        color += vec3(1.0, 0.95, 0.75) * spark;
        alpha = max(alpha * 0.92, spark);
        gl_FragColor = vec4(color, alpha) * strength;
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.renderOrder = 1
  mesh.visible = false
  mesh.name = 'active-marker'
  return {
    mesh,
    update(time, strength) {
      mat.uniforms.time!.value = time
      mat.uniforms.strength!.value = strength
    },
  }
}
