"use client";

import { Button, Container, Group, NativeSelect, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import dynamic from "next/dynamic";
import React, { useEffect, useRef, useState } from "react";
import type { BufferGeometry } from "three";

import { species } from "../../game/engine/cards";
import type { Environment } from "../../game/engine/environment";
import { openSpots, spotsOf } from "../../game/engine/forest-spots";
import type { TreeView } from "../../game/engine/view";
import { detailedModels, otherModels, type Detail, type ModelName } from "../games/[inviteCode]/forest-3d/detailed/catalog";
import { loadModel } from "../games/[inviteCode]/forest-3d/model-library";
import { modelGeometry } from "../games/[inviteCode]/forest-3d/models";
import { Table } from "../games/[inviteCode]/biome-context";
import { createContactSheet, createModelStage } from "./model-stage";
import { forestWith, sampleForest } from "./sample-forest";

const ForestScene = dynamic(() => import("../games/[inviteCode]/forest-3d/forest-scene"), { ssr: false });

type DetailedSpecies = keyof typeof detailedModels;
type Version = Detail | "simple";

const ids = Object.keys(detailedModels) as DetailedSpecies[];

async function geometriesOf(id: DetailedSpecies, version: Version): Promise<BufferGeometry[]> {
  if (version === "simple") {
    return [modelGeometry(id)];
  }
  const loaded = await Promise.all(detailedModels[id].map((name) => loadModel(name, version)));
  return loaded.filter((geometry) => geometry !== undefined);
}

/** In the address, `?forest=chaffinch,wood-ant,sapling` picks who lives in the whole forest, `?players=4&sizes=3,9` shows more of them with so many trees, `?env=meadow` moves them to the meadow, and `?winter=2` lets it snow. */
function shownForests(): Array<{ id: string; name: string; forest: TreeView[]; caveCount: number }> {
  const query = new URLSearchParams(window.location.search);
  const wanted = query.get("forest")?.split(",");
  const sizes = query.get("sizes")?.split(",").map(Number);
  return ["Ana", "Budi", "Citra", "Dewi", "Eko"].slice(0, Number(query.get("players") ?? 1)).map((name, seat) => {
    const forest = (wanted ? forestWith(wanted) : sampleForest()).slice(0, sizes?.[seat % sizes.length]);
    const spots = forest.reduce<number[]>((taken) => [...taken, openSpots(taken, environmentOf())[0]], []);
    return { id: name, name, forest: forest.map((tree, index) => ({ ...tree, id: `${name}-${tree.id}`, spot: spots[index] })), caveCount: 5 };
  });
}

/** The trees that come up one after the other, to watch how they arrive. */
const latecomers = ["oak", "birch", "silver-fir", "sapling", "horse-chestnut"];

const environmentOf = (): Environment => (new URLSearchParams(window.location.search).get("env") === "meadow" ? "meadow" : "canyon");
const winterOf = () => Number(new URLSearchParams(window.location.search).get("winter") ?? 0);

function withOneMore(forest: TreeView[]): TreeView[] {
  const next = latecomers[forest.length % latecomers.length];
  return [...forest, ...forestWith([next]).map((tree) => ({ ...tree, id: `late-${forest.length}`, spot: openSpots(spotsOf(forest), environmentOf())[0] }))];
}

export function ModelGallery() {
  const [id, setId] = useState<DetailedSpecies>("birch");
  const [forests, setForests] = useState<ReturnType<typeof shownForests> | null>(null);
  const [visitedId, setVisitedId] = useState("Ana");
  const [everything, setEverything] = useState(false);
  if (forests) {
    return (
      <main style={{ display: "flex", flexDirection: "column", gap: 8, height: "100dvh", padding: 12 }}>
        <Group>
          <Button onClick={() => setForests(null)} variant="default">Back to the models</Button>
          <Button onClick={() => setForests(forests.map((forest) => ({ ...forest, forest: withOneMore(forest.forest) })))} variant="default">Plant a tree</Button>
        </Group>
        <Table.Provider value={{ game: "", environment: environmentOf() }}>
          <ForestScene onInspect={() => undefined} onVisit={setVisitedId} players={forests} visitedId={visitedId} winter={winterOf()} />
        </Table.Provider>
      </main>
    );
  }
  if (everything) {
    return (
      <main style={{ padding: 12 }}>
        <Button onClick={() => setEverything(false)} variant="default">Back to the models</Button>
        <ContactSheet />
      </main>
    );
  }
  return (
    <main>
      <Container py="lg" size="xl">
        <Stack>
          <Title order={1} size="h2">Model gallery</Title>
          <Group>
            <Button onClick={() => setForests(shownForests())}>Show a whole forest</Button>
            <Button onClick={() => setEverything(true)} variant="default">Show every model</Button>
          </Group>
          <NativeSelect
            data={ids.map((value) => ({ value, label: species[value].name }))}
            label="Species"
            onChange={(event) => setId(event.currentTarget.value as DetailedSpecies)}
            value={id}
          />
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <Stage id={id} key={`${id}-near`} label="Close up" version="near" />
            <Stage id={id} key={`${id}-far`} label="From afar" version="far" />
            <Stage id={id} key={`${id}-simple`} label="Before" version="simple" />
          </SimpleGrid>
          <Text c="dimmed" size="sm">Drag to turn, scroll or pinch to zoom.</Text>
        </Stack>
      </Container>
    </main>
  );
}

/** All models side by side. In the address, `?only=wolf,lynx` picks some and `&turn=1.5&tilt=0.9` turns them. */
function ContactSheet() {
  const container = useRef<HTMLDivElement>(null);
  const names: ModelName[] = [...Object.values(detailedModels).flat(), ...otherModels];
  const query = new URLSearchParams(window.location.search);
  const only = query.get("only")?.split(",");
  const shown = names.filter((name) => !only || only.includes(name));
  const columns = only ? Math.ceil(Math.sqrt(shown.length * 1.5)) : 8;
  const key = `${shown.join()}|${query.get("turn") ?? "-0.6"}|${query.get("tilt") ?? "0.28"}`;
  useEffect(() => {
    const [list, turn, tilt] = key.split("|");
    let closed = false;
    let cleanUp: (() => void) | undefined;
    void Promise.all(list.split(",").map((name) => loadModel(name as ModelName, "near"))).then((geometries) => {
      if (!closed && container.current) {
        cleanUp = createContactSheet(container.current, geometries.filter((geometry) => geometry !== undefined), columns, Number(turn), Number(tilt));
      }
    });
    return () => {
      closed = true;
      cleanUp?.();
    };
  }, [columns, key]);
  return <div aria-label={shown.join(", ")} ref={container} role="img" style={{ marginTop: 12, aspectRatio: `${columns} / ${Math.ceil(shown.length / columns)}`, background: "#dfe9e4" }} />;
}

function Stage({ id, label, version }: { id: DetailedSpecies; label: string; version: Version }) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let closed = false;
    let cleanUp: (() => void) | undefined;
    void geometriesOf(id, version).then((geometries) => {
      if (!closed && container.current && geometries.length > 0) {
        cleanUp = createModelStage(container.current, geometries, version !== "simple");
      }
    });
    return () => {
      closed = true;
      cleanUp?.();
    };
  }, [id, version]);
  return (
    <div>
      <Text fw={700}>{label}</Text>
      <div aria-label={`${label} model`} ref={container} role="img" style={{ height: "min(68vh, 640px)", overflow: "hidden", borderRadius: 12, background: "linear-gradient(#cfe3ec, #f3f0df)" }} />
    </div>
  );
}
