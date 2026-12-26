import { Badge, Button, Group, Text } from "@mantine/core";
import React from "react";

import { earnsBonus, getSpecies } from "../../../game/engine/cards";
import type { PlayOption } from "../../../game/engine/options";
import styles from "./game-board.module.css";

const optionNames = { tree: "Tree", top: "Top half", bottom: "Bottom half", left: "Left half", right: "Right half", sapling: "Face down" };

type PlayPanelProps = {
  options: PlayOption[];
  chosen: PlayOption | null;
  treeId: string | null;
  payment: string[];
  sending: boolean;
  onChoose: (option: PlayOption) => void;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Walks the player through one play: which half, which spot, which payment. */
export function PlayPanel({ options, chosen, treeId, payment, sending, onChoose, onConfirm, onCancel }: PlayPanelProps) {
  const needsSpot = chosen?.treeIds != null && treeId === null;
  const missing = chosen ? chosen.cost - payment.length : 0;
  const bonus = chosen?.face != null && chosen.hasBonus && earnsBonus(chosen.face.symbol, payment);

  return (
    <div aria-label="Play a card" className={styles.panel} role="region">
      <div className={styles.options}>
        {options.map((option) => (
          <button
            aria-pressed={option.as === chosen?.as}
            className={styles.option}
            disabled={option.blocked !== null}
            key={option.as}
            onClick={() => onChoose(option)}
            type="button"
          >
            <strong>{option.face ? getSpecies(option.face.species).name : "Sapling"}</strong>
            <span className={styles.optionMeta}>{optionNames[option.as]} · cost {option.cost}</span>
            <span>{option.face ? getSpecies(option.face.species).text : "Plant this card face down as a tree without a species."}</span>
            {option.blocked ? <em>{option.blocked}</em> : null}
          </button>
        ))}
      </div>
      <Group justify="space-between">
        <Group aria-live="polite" gap="sm">
          <Text fw={700} size="sm">{instruction(chosen, needsSpot, missing)}</Text>
          {chosen?.hasBonus && chosen.face ? (
            <Badge color={bonus ? "forest" : "gray"} variant={bonus ? "filled" : "outline"}>
              {bonus ? "Bonus earned" : `Bonus: pay with ${getSpecies(chosen.face.symbol).name} symbols`}
            </Badge>
          ) : null}
        </Group>
        <Group gap="xs">
          <Button color="gray" onClick={onCancel} size="sm" variant="subtle">Cancel</Button>
          <Button disabled={!chosen || needsSpot || missing !== 0} loading={sending} onClick={onConfirm} size="sm">Play card</Button>
        </Group>
      </Group>
    </div>
  );
}

function instruction(chosen: PlayOption | null, needsSpot: boolean, missing: number): string {
  if (!chosen) {
    return "How do you want to play this card?";
  }
  if (needsSpot) {
    return "Choose a highlighted spot in your forest";
  }
  if (missing > 0) {
    return `Choose ${missing} more card${missing === 1 ? "" : "s"} from your hand to pay`;
  }
  if (missing < 0) {
    return `Take back ${-missing} payment card${missing === -1 ? "" : "s"}`;
  }
  return "Ready to play";
}
