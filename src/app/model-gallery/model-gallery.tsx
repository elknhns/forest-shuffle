"use client";

import { Button, Container, Group, NativeSelect, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import dynamic from "next/dynamic";
import React, { useEffect, useRef, useState } from "react";
import type { BufferGeometry } from "three";

import { species } from "../../game/engine/cards";
import { detailedModels, otherModels, type Detail, type ModelName } from "../games/[inviteCode]/forest-3d/detailed/catalog";
import { loadModel } from "../games/[inviteCode]/forest-3d/model-library";
import { modelGeometry } from "../games/[inviteCode]/forest-3d/models";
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

/** In the address, `?forest=chaffinch,wood-ant,sapling` picks who lives in the whole forest. */
function shownForest() {
  const wanted = new URLSearchParams(window.location.search).get("forest")?.split(",");
  return { id: "sample", name: "the gallery", forest: wanted ? forestWith(wanted) : sampleForest(), caveCount: 5 };
}

export function ModelGallery() {
  const [id, setId] = useState<DetailedSpecies>("birch");
  const [forest, setForest] = useState<ReturnType<typeof shownForest> | null>(null);
  const [everything, setEverything] = useState(false);
  if (forest) {
    return (
      <main style={{ display: "flex", flexDirection: "column", gap: 8, height: "100dvh", padding: 12 }}>
        <div><Button onClick={() => setForest(null)} variant="default">Back to the models</Button></div>
        <ForestScene onInspect={() => undefined} player={forest} />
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
            <Button onClick={() => setForest(shownForest())}>Show a whole forest</Button>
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
