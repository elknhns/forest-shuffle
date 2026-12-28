import type { BufferGeometry } from "three";

import type { SpeciesId } from "../../../../game/engine/cards";
import { flyingModelFor, modelFor, modelUrl, type Detail, type ModelName } from "./detailed/catalog";
import { decodeModel } from "./detailed/model-file";
import { modelGeometry } from "./models";
import { encircles, ringOf } from "./plant-ring";
import { scaleFor } from "./size";

/** `scale` brings the model to its size in the forest. */
export type Look = { geometry: BufferGeometry; smooth: boolean; scale: number; /** Its wings are spread and have to be folded for a seat. */ spread?: boolean };

type Entry = { geometry?: BufferGeometry; failed?: boolean; loading: Promise<void> };

const entries = new Map<string, Entry>();

/** Downloads a model once and shares it between all forests. */
function request(name: ModelName, detail: Detail): Entry {
  const url = modelUrl(name, detail);
  let entry = entries.get(url);
  if (!entry) {
    const created: Entry = { loading: Promise.resolve() };
    created.loading = fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`${url} answered ${response.status}`);
        }
        return response.arrayBuffer();
      })
      .then(decodeModel)
      .then((geometry) => {
        created.geometry = geometry;
      })
      .catch((error: unknown) => {
        console.error("A detailed 3D model could not be loaded", error);
        created.failed = true;
      });
    entries.set(url, created);
    entry = created;
  }
  return entry;
}

export async function loadModel(name: ModelName, detail: Detail): Promise<BufferGeometry | undefined> {
  const entry = request(name, detail);
  await entry.loading;
  return entry.geometry;
}

/** The best version of a model that is here, or null while the first one is still on its way. */
function versionOf(name: ModelName, close: boolean, onLoaded: () => void): BufferGeometry | "missing" | null {
  const far = request(name, "far");
  if (!far.geometry && !far.failed) {
    void far.loading.then(onLoaded);
    return null;
  }
  if (close) {
    const near = request(name, "near");
    if (near.geometry) {
      return near.geometry;
    }
    if (!near.failed) {
      void near.loading.then(onLoaded);
    }
  }
  return far.geometry ?? "missing";
}

/**
 * What to draw right now for a card, or null while its first model is still on its way. Without a species it is a
 * sapling. `onLoaded` runs when a better answer becomes available. Models that fail to load use the simple shape.
 */
export function lookOf(species: SpeciesId | null, cardKey: string, close: boolean, onLoaded: () => void, airborne = false): Look | null {
  const name = species ? modelFor(species, cardKey) : "sapling";
  const model = name ? versionOf(name, close, onLoaded) : "missing";
  if (!model) {
    return null;
  }
  // The scale always comes from the same version, so the size does not jump when the camera comes near.
  const usual = (name && request(name, "far").geometry) || modelGeometry(species);
  const scale = scaleFor(species, usual);
  const spread = airborne && species ? flyingModelFor(species) : null;
  const inFlight = spread && versionOf(spread, close, onLoaded);
  if (inFlight && inFlight !== "missing") {
    return { geometry: inFlight, smooth: true, scale, spread: true };
  }
  const geometry = model === "missing" ? modelGeometry(species) : model;
  return { geometry: species && encircles(species) ? ringOf(species, geometry, model === "missing" ? geometry : usual, scale) : geometry, smooth: model !== "missing", scale };
}

/** A small animal of which a card shows many, always in its simple version. */
export function memberLook(name: ModelName, onLoaded: () => void): BufferGeometry | null {
  const model = versionOf(name, false, onLoaded);
  return model === "missing" ? null : model;
}

/** The cave, or null while it is on its way or when it could not be loaded. */
export function caveLook(close: boolean, onLoaded: () => void): BufferGeometry | null {
  const model = versionOf("cave", close, onLoaded);
  return model === "missing" ? null : model;
}
