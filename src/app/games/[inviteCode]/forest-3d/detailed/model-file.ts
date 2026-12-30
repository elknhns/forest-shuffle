import { BufferGeometry, Color, Float32BufferAttribute, SRGBColorSpace, Uint32BufferAttribute } from "three";

import { markVeins, packBlades, placesOn, unpackBlades, type Blades } from "./leaf-blade";
import { lightShape, packMorphs, unpackMorphs, type LeafMorph } from "./leaf-morph";
import { grainOf, packWood, unpackWood, type Wood } from "./wood";

/**
 * A compact file for one model: gzip around a 12-byte header (vertex count, index count,
 * size of one position step), then indices, positions, normals and sRGB colours, and for a tree where its
 * bark is, where every corner lies on its leaf and, if it is detailed, how its leaves turn into those of the light model.
 */
const HEADER = 12;

export async function encodeModel(geometry: BufferGeometry): Promise<Uint8Array> {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const color = geometry.getAttribute("color");
  const index = geometry.getIndex();
  if (!index) {
    throw new Error("Only indexed models can be stored");
  }
  const count = position.count;
  const step = Array.from(position.array).reduce((most, value) => Math.max(most, Math.abs(value)), 0) / 32767;
  const { morphs = [], wood = [], blades = [] } = geometry.userData as { morphs?: LeafMorph[]; wood?: Wood[]; blades?: Blades[] };
  const tree = morphs.length + wood.length + blades.length > 0 ? [...packWood(wood), ...packBlades(blades), ...packMorphs(morphs)] : [];
  const buffer = new ArrayBuffer(HEADER + index.count * 4 + count * 12 + tree.length * 4);
  const header = new DataView(buffer);
  header.setUint32(0, count, true);
  header.setUint32(4, index.count, true);
  header.setFloat32(8, step, true);
  const { indices, positions, normals, colors, rest } = sections(buffer, count, index.count);
  rest.set(tree);
  indices.set(index.array);
  positions.set(Array.from(position.array, (value) => Math.round(value / step)));
  normals.set(Array.from(normal.array, (value) => Math.round(Math.max(-1, Math.min(1, value)) * 127)));
  const shade = new Color();
  for (let vertex = 0; vertex < count; vertex += 1) {
    shade.setRGB(color.getX(vertex), color.getY(vertex), color.getZ(vertex));
    const { r, g, b } = shade.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
    colors.set([r, g, b].map((value) => Math.round(Math.max(0, Math.min(1, value)) * 255)), vertex * 3);
  }
  return new Uint8Array(await pipe(buffer, new CompressionStream("gzip")));
}

export async function decodeModel(file: ArrayBuffer): Promise<BufferGeometry> {
  const buffer = await pipe(file, new DecompressionStream("gzip"));
  const header = new DataView(buffer);
  const step = header.getFloat32(8, true);
  const { indices, positions, normals, colors, rest } = sections(buffer, header.getUint32(0, true), header.getUint32(4, true));
  const linear = new Float32Array(colors.length);
  const shade = new Color();
  for (let at = 0; at < colors.length; at += 3) {
    shade.setRGB(colors[at] / 255, colors[at + 1] / 255, colors[at + 2] / 255, SRGBColorSpace).toArray(linear, at);
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(new Uint32BufferAttribute(indices, 1));
  geometry.setAttribute("position", new Float32BufferAttribute(Float32Array.from(positions, (value) => value * step), 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(Float32Array.from(normals, (value) => value / 127), 3));
  geometry.setAttribute("color", new Float32BufferAttribute(linear, 3));
  if (rest.length > 0) {
    const { array, count } = geometry.getAttribute("position");
    const wood = unpackWood(rest);
    const afterWood = rest.subarray(packWood(wood).length);
    const { blades, length } = unpackBlades(afterWood);
    const morphs = unpackMorphs(afterWood.subarray(length));
    geometry.setAttribute("aGrain", new Float32BufferAttribute(markVeins(grainOf(count, wood), blades), 1));
    if (blades.length > 0) {
      geometry.setAttribute("aLeaf", new Float32BufferAttribute(placesOn(count, blades), 4));
    }
    if (morphs.length > 0) {
      geometry.setAttribute("aLight", new Float32BufferAttribute(lightShape(array, morphs), 4));
    }
  }
  return geometry;
}

function sections(buffer: ArrayBuffer, vertices: number, indexCount: number) {
  const positionsAt = HEADER + indexCount * 4;
  return {
    indices: new Uint32Array(buffer, HEADER, indexCount),
    positions: new Int16Array(buffer, positionsAt, vertices * 3),
    normals: new Int8Array(buffer, positionsAt + vertices * 6, vertices * 3),
    colors: new Uint8Array(buffer, positionsAt + vertices * 9, vertices * 3),
    rest: new Float32Array(buffer, positionsAt + vertices * 12)
  };
}

async function pipe(data: ArrayBuffer, through: CompressionStream | DecompressionStream): Promise<ArrayBuffer> {
  const writer = through.writable.getWriter();
  // A broken file also rejects the read below, which is where the caller hears about it.
  writer.write(new Uint8Array(data)).catch(() => undefined);
  writer.close().catch(() => undefined);
  return new Response(through.readable).arrayBuffer();
}
