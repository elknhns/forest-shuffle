import type { BufferGeometry } from "three";

import type { SpeciesId } from "../../../../game/engine/cards";
import { modelFor, modelUrl, type Detail, type ModelName } from "./detailed/catalog";
import { decodeModel } from "./detailed/model-file";
import { modelGeometry } from "./models";

export type Look = { geometry: BufferGeometry; smooth: boolean };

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

/**
 * What to draw right now for a card, or null while its first model is still on its way.
 * `onLoaded` runs when a better answer becomes available. Species without a detailed
 * model, and models that fail to load, use the simple built-in shape.
 */
export function lookOf(species: SpeciesId | null, cardKey: string, close: boolean, onLoaded: () => void): Look | null {
  const name = species && modelFor(species, cardKey);
  if (!name) {
    return { geometry: modelGeometry(species), smooth: false };
  }
  const far = request(name, "far");
  if (!far.geometry && !far.failed) {
    void far.loading.then(onLoaded);
    return null;
  }
  if (close) {
    const near = request(name, "near");
    if (near.geometry) {
      return { geometry: near.geometry, smooth: true };
    }
    if (!near.failed) {
      void near.loading.then(onLoaded);
    }
  }
  return far.geometry ? { geometry: far.geometry, smooth: true } : { geometry: modelGeometry(species), smooth: false };
}
