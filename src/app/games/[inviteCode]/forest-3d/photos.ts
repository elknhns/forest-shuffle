import { RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture, type WebGLRenderer } from "three";

import { drawLeaves } from "./leaf-texture";

/** Photographs of real surfaces in `public/textures`: the colours, and how the surface leans (red, green) and how much light gets there (blue). */
const surfaces = ["bark", "cliff", "moss", "litter"] as const;
type Surface = (typeof surfaces)[number];

const FADE_MS = 900;
const empty = (): { value: Texture | null } => ({ value: null });
/** Every material shares these, so all photos are there from the moment they have arrived. */
const slots = Object.fromEntries(surfaces.map((surface) => [surface, { color: empty(), relief: empty() }])) as Record<Surface, { color: { value: Texture | null }; relief: { value: Texture | null } }>;
/** 0 shows the painted surfaces, 1 the photos. */
const share = { value: 0 };
/** Not a photo but drawn here, and shown together with them. */
const leaves: { value: Texture | null } = { value: null };
let arriving: Promise<Texture[]> | null = null;

async function load(surface: Surface, kind: "color" | "relief"): Promise<Texture> {
  const texture = await new TextureLoader().loadAsync(`/textures/${surface}-${kind}.webp`);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  if (kind === "color") {
    texture.colorSpace = SRGBColorSpace;
  }
  slots[surface][kind].value = texture;
  return texture;
}

async function draw(): Promise<Texture> {
  leaves.value ??= drawLeaves();
  return leaves.value;
}

/** Decides for one picture whether its surfaces show the photos. They are only loaded once somebody wants them, and fade in. */
export function createPhotos(renderer: Pick<WebGLRenderer, "initTexture">, onArrived: () => void) {
  let isWanted = false;
  /** Not here yet, or still on their way to the graphics card. */
  let waiting: Texture[] | null = null;
  let updatedAt: number | null = null;
  return {
    want(next: boolean) {
      isWanted = next;
      if (next && !arriving) {
        arriving = Promise.all([...surfaces.flatMap((surface) => [load(surface, "color"), load(surface, "relief")]), draw()]);
      }
      if (next && !waiting) {
        // Without them the painted surfaces simply stay.
        arriving?.then((textures) => {
          waiting ??= [...textures];
          onArrived();
        }, () => { arriving = null; });
      }
    },
    /** Returns whether it has to go on. */
    update(now: number, calm: boolean): boolean {
      const next = waiting?.pop();
      if (next) {
        // One at a time, or the picture would stand still for a moment.
        renderer.initTexture(next);
        return true;
      }
      const goal = isWanted && waiting ? 1 : 0;
      const step = calm ? 1 : Math.min(0.1, (now - (updatedAt ?? now)) / FADE_MS);
      share.value += Math.max(-step, Math.min(step, goal - share.value));
      updatedAt = share.value === goal ? null : now;
      return updatedAt !== null;
    }
  };
}

export const photosOf = (...wanted: Surface[]) => ({
  uPhotos: share,
  uLeaves: leaves,
  ...Object.fromEntries(wanted.flatMap((surface) => [[`u_${surface}`, slots[surface].color], [`u_${surface}Relief`, slots[surface].relief]]))
});

/**
 * Goes before `main` of a fragment shader. `tint` is how a place differs from the average of the photo, which is
 * its smallest mipmap; so a surface keeps the colour of its island.
 */
export const photoShader = (...wanted: Surface[]) => /* glsl */ `
uniform float uPhotos;
${wanted.map((surface) => `uniform sampler2D u_${surface}, u_${surface}Relief;`).join("\n")}
struct Photo { vec3 tint; vec2 slope; float shade; };
Photo photoAt(sampler2D color, sampler2D relief, vec2 at, vec2 right, vec2 up) {
  vec3 mean = textureLod(color, vec2(0.5), 16.0).rgb;
  vec3 bent = textureGrad(relief, at, right, up).rgb;
  return Photo((textureGrad(color, at, right, up).rgb + 0.004) / (mean + 0.004), bent.rg * 2.0 - 1.0, bent.b);
}
Photo photoMix(Photo a, Photo b, float part) {
  return Photo(mix(a.tint, b.tint, part), mix(a.slope, b.slope, part), mix(a.shade, b.shade, part));
}
/** The photo laid on from three sides, by the way a surface looks; \`slope\` is where it leans. */
struct Wrapped { vec3 tint; vec3 slope; float shade; };
Wrapped wrapped(sampler2D color, sampler2D relief, vec3 at, vec3 right, vec3 up, vec3 side) {
  vec3 part = pow(abs(side), vec3(5.0));
  // A side that hardly counts is not worth reading the photo for; most places need only one.
  part = max(part / (part.x + part.y + part.z) - 0.06, 0.0);
  part /= part.x + part.y + part.z;
  Wrapped all = Wrapped(vec3(0.0), vec3(0.0), 0.0);
  if (part.x > 0.0) {
    Photo x = photoAt(color, relief, at.zy, right.zy, up.zy);
    all = Wrapped(x.tint * part.x, vec3(0.0, x.slope.y, x.slope.x) * part.x, x.shade * part.x);
  }
  if (part.y > 0.0) {
    Photo y = photoAt(color, relief, at.xz, right.xz, up.xz);
    all = Wrapped(all.tint + y.tint * part.y, all.slope + vec3(y.slope.x, 0.0, y.slope.y) * part.y, all.shade + y.shade * part.y);
  }
  if (part.z > 0.0) {
    Photo z = photoAt(color, relief, at.xy, right.xy, up.xy);
    all = Wrapped(all.tint + z.tint * part.z, all.slope + vec3(z.slope, 0.0) * part.z, all.shade + z.shade * part.z);
  }
  return all;
}
`;
