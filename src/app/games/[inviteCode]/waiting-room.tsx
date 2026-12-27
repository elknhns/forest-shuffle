"use client";

import dynamic from "next/dynamic";
import React, { useActionState, useEffect, useOptimistic, useState, useTransition } from "react";

import type { SignedInUser } from "../../../auth/service";
import { playerCounts, turnLimits, type ExpansionId, type RoomSettings } from "../../../game/room";
import type { TableSummary } from "../../../game/table-store";
import { CardAvatar } from "../../components/card-avatar";
import { SubmitButton } from "../../components/submit-button";
import { joinFromInvite, leaveRoom, renameGuest, startMatch, updateSettings, type Problem } from "./actions";
import { biomeOf } from "./forest-3d/biomes";
import styles from "./waiting-room.module.css";

const ForestScene = dynamic(() => import("./forest-3d/forest-scene"), { ssr: false });

const expansions: Array<{ id: ExpansionId; name: string }> = [
  { id: "alpine", name: "Alpine" },
  { id: "woodland-edge", name: "Woodland Edge" },
  { id: "exploration", name: "Exploration" }
];

type WaitingRoomProps = { table: TableSummary; user: SignedInUser | null };

export function WaitingRoom({ table, user }: WaitingRoomProps) {
  const { inviteCode, players, settings } = table;
  const me = players.find(({ userId }) => userId === user?.id);
  const full = players.length >= settings.maxPlayers;
  const [visitedId, setVisitedId] = useState<string | null>(null);
  const visited = players.find(({ userId }) => userId === visitedId) ?? me ?? players[0];

  return (
    <main className={styles.room}>
      {/* The land where everybody's forest will grow: whoever sits down brings an island. */}
      <div className={styles.land}>
        <ForestScene
          onInspect={() => undefined}
          onVisit={setVisitedId}
          players={players.map(({ userId, name }) => ({ id: userId, name, forest: noTrees, caveCount: 0 }))}
          visitedId={visited.userId}
        />
      </div>

      <div className={styles.board}>
        <section aria-labelledby="room-title" className={styles.sheet}>
          <h1 className="display" id="room-title">{me?.isHost ? "Your room" : `${table.hostDisplayName}'s room`}</h1>
          <Invitation inviteCode={inviteCode} />

          <h2 className={styles.heading}>Players <span>{players.length} of {settings.maxPlayers}</span></h2>
          <ul className={styles.seats}>
            {players.map((player, seat) => (
              <li key={player.userId} style={{ "--island": biomeOf(seat).color } as React.CSSProperties}>
                <CardAvatar card={player.avatarCard} name={player.name} size="md" />
                <span>
                  <strong>{player.name}</strong> {[player.isHost && "host", player.userId === user?.id && "you"].filter(Boolean).join(", ")}
                </span>
              </li>
            ))}
            {Array.from({ length: Math.max(0, settings.maxPlayers - players.length) }, (_, index) => <li className={styles.open} key={index}>Open seat</li>)}
          </ul>
          {me && user?.isGuest ? <NameForm action={renameGuest.bind(null, inviteCode)} label="Your name" name={me.name} submit="Save" /> : null}
        </section>

        <section aria-labelledby="settings-title" className={styles.sheet}>
          <h2 className={`display ${styles.settingsTitle}`} id="settings-title">Settings</h2>
          {me?.isHost ? null : <p className="hint">{table.hostDisplayName} chooses these.</p>}
          <Settings editable={me?.isHost ?? false} inviteCode={inviteCode} seated={players.length} settings={settings} />
        </section>

        <div className={styles.next}>
          <NextStep full={full} me={me} table={table} user={user} />
        </div>
      </div>
    </main>
  );
}

const noTrees: never[] = [];

/** The one thing this visitor can do next. */
function NextStep({ table, me, user, full }: WaitingRoomProps & { me: TableSummary["players"][number] | undefined; full: boolean }) {
  const { inviteCode, players, settings } = table;
  if (!me) {
    if (full) {
      return <p className={styles.wait}>This room is full.</p>;
    }
    return <NameForm action={joinFromInvite.bind(null, inviteCode)} label="Your name" main name={user?.displayName ?? ""} readOnly={user !== null && !user.isGuest} submit="Join this room" />;
  }

  const leave = (
    <form
      action={leaveRoom.bind(null, inviteCode)}
      onSubmit={(event) => {
        if (me.isHost && players.length > 1 && !window.confirm("Close this room for everyone?")) {
          event.preventDefault();
        }
      }}
    >
      <button className="button" data-plain="" type="submit">{me.isHost ? "Close room" : "Leave room"}</button>
    </form>
  );
  if (!me.isHost) {
    return <><p aria-live="polite" className={styles.wait}>Waiting for {table.hostDisplayName} to start the game.</p>{leave}</>;
  }
  const obstacle = players.length < 2 ? "Waiting for a second player" : settings.expansions.length > 0 ? "Turn off the expansions to start" : null;
  return (
    <>
      <form action={startMatch.bind(null, inviteCode)}>
        <SubmitButton disabled={obstacle !== null} main pending="Shuffling the cards…">{obstacle ?? `Start with ${players.length} players`}</SubmitButton>
      </form>
      {leave}
    </>
  );
}

function Invitation({ inviteCode }: { inviteCode: string }) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  useEffect(() => {
    const timer = copied === "yes" ? setTimeout(() => setCopied(null), 2500) : undefined;
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <div className={styles.invitation}>
      <div>
        <span className="hint">Room code</span>
        <code className={styles.code}>{inviteCode}</code>
      </div>
      <button className="button" onClick={() => void copy()} type="button">{copied === "yes" ? "Link copied" : "Copy invite link"}</button>
      {copied === "failed" ? <p className="hint" role="alert">This browser did not allow copying. Copy the address of this page instead.</p> : null}
    </div>
  );
}

type NameFormProps = {
  action: (previous: Problem, formData: FormData) => Promise<Problem>;
  label: string;
  name: string;
  submit: string;
  main?: boolean;
  readOnly?: boolean;
};

function NameForm({ action, label, name, submit, main = false, readOnly = false }: NameFormProps) {
  const [problem, send] = useActionState(action, null);
  return (
    <form action={send} className={styles.name}>
      {readOnly ? null : (
        <label className="field">
          {label}
          <input autoComplete="nickname" className="input" defaultValue={name} key={name} maxLength={40} minLength={2} name="displayName" placeholder={main ? "Leave empty for a forest name" : undefined} required={!main} />
        </label>
      )}
      <SubmitButton main={main} pending="One moment…">{submit}</SubmitButton>
      {problem ? <p className="problem" role="alert">{problem}</p> : null}
    </form>
  );
}

type SettingsProps = { settings: RoomSettings; seated: number; editable: boolean; inviteCode: string };

/** Every change is saved at once, so everybody in the room sees what they will play. */
function Settings({ settings, seated, editable, inviteCode }: SettingsProps) {
  const [shown, show] = useOptimistic(settings);
  const [saving, startSaving] = useTransition();
  const [problem, setProblem] = useState<Problem>(null);

  function change(changed: Partial<RoomSettings>) {
    const next = { ...shown, ...changed };
    const formData = new FormData();
    formData.set("visibility", next.visibility);
    formData.set("maxPlayers", String(next.maxPlayers));
    formData.set("turnSeconds", String(next.turnSeconds ?? ""));
    formData.set("showPoints", next.showPoints ? "shown" : "hidden");
    next.expansions.forEach((id) => formData.append("expansions", id));
    startSaving(async () => {
      show(next);
      setProblem(await updateSettings(inviteCode, formData));
    });
  }

  return (
    <div aria-busy={saving} className={styles.settings}>
      <Choice
        disabled={!editable}
        label="Seats"
        onChange={(maxPlayers) => change({ maxPlayers })}
        options={playerCounts.map((count) => ({ value: count, label: String(count), disabled: count < seated }))}
        value={shown.maxPlayers}
      />
      <Choice
        disabled={!editable}
        hint={shown.visibility === "public" ? "Listed under Rooms, so anyone can join." : "Only people with the link or the code can join."}
        label="Who can join"
        onChange={(visibility) => change({ visibility })}
        options={[{ value: "private", label: "Invited only" }, { value: "public", label: "Anyone" }]}
        value={shown.visibility}
      />
      <Choice
        disabled={!editable}
        hint={shown.turnSeconds === null ? "Everyone takes as long as they like." : "When time runs out, the player draws two cards and the turn passes."}
        label="Time per turn"
        onChange={(turnSeconds) => change({ turnSeconds })}
        options={turnLimits.map(({ seconds, label }) => ({ value: seconds, label }))}
        value={shown.turnSeconds}
      />
      <Choice
        disabled={!editable}
        hint={shown.showPoints ? "Everyone sees everyone's total." : "Totals stay secret until the final count."}
        label="Points during the game"
        onChange={(points) => change({ showPoints: points === "shown" })}
        options={[{ value: "shown", label: "Shown" }, { value: "hidden", label: "Hidden" }]}
        value={shown.showPoints ? "shown" : "hidden"}
      />
      <fieldset>
        <legend>Expansions</legend>
        <div className={styles.choices}>
          {expansions.map(({ id, name }) => {
            const on = shown.expansions.includes(id);
            return (
              <label key={id}>
                {/* An older room may still have one switched on, which then has to be switched off. */}
                <input checked={on} disabled={!editable || !on} onChange={() => change({ expansions: shown.expansions.filter((other) => other !== id) })} type="checkbox" />
                <span>{name}</span>
              </label>
            );
          })}
        </div>
        <p className="hint">Not playable yet. For now every room plays the base game.</p>
      </fieldset>
      {problem ? <p className="problem" role="alert">{problem}</p> : null}
    </div>
  );
}

type ChoiceProps<T> = {
  label: string;
  hint?: string;
  value: T;
  options: Array<{ value: T; label: string; disabled?: boolean }>;
  disabled: boolean;
  onChange: (value: T) => void;
};

function Choice<T extends string | number | null>({ label, hint, value, options, disabled, onChange }: ChoiceProps<T>) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className={styles.choices}>
        {options.map((option) => (
          <label key={option.label}>
            <input checked={option.value === value} disabled={disabled || option.disabled} name={label} onChange={() => onChange(option.value)} type="radio" />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {hint ? <p className="hint">{hint}</p> : null}
    </fieldset>
  );
}
