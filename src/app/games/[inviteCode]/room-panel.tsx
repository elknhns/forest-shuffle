"use client";

import React, { useActionState, useEffect, useId, useOptimistic, useRef, useState, useTransition } from "react";

import type { SignedInUser } from "../../../auth/service";
import { environments, type Environment } from "../../../game/engine/environment";
import { playerCounts, turnLimits, type RoomSettings } from "../../../game/room";
import type { TableSummary } from "../../../game/table-store";
import { CardAvatar } from "../../components/card-avatar";
import { Slide, useSlide } from "../../components/slide";
import { SubmitButton } from "../../components/submit-button";
import { addBot, joinFromInvite, leaveRoom, removePlayer, renameGuest, setReady, updateSettings, type Problem } from "./actions";
import { useBiomes } from "./biome-context";
import { ExpansionPacks } from "./expansion-packs";
import type { Insets } from "./forest-3d/world";
import styles from "./room-panel.module.css";
import { useInsets } from "./use-insets";

type RoomPanelProps = { table: TableSummary; user: SignedInUser | null };
type FrameProps = { onCover: (insets: Insets) => void };

/** Who is here and what will be played, floating above the world. Folded, only the next step stays. */
export function RoomPanel({ table, user, onCover }: RoomPanelProps & FrameProps) {
  const panel = useRef<HTMLElement>(null);
  useSlide(panel, "drawer", { enters: false });
  const insets = useInsets(panel);
  useEffect(() => onCover(insets), [insets, onCover]);
  const { inviteCode, players, settings } = table;
  const biomeOf = useBiomes();
  const me = players.find(({ userId }) => userId === user?.id);
  const full = players.length >= settings.maxPlayers;
  const [open, setOpen] = useState(true);
  const contentId = useId();

  return (
    <main aria-labelledby="room-title" className={styles.panel} data-open={open} ref={panel}>
      <div className={styles.title}>
        <h1 className="display" id="room-title">{me?.isHost ? "Your room" : `${table.hostDisplayName}'s room`}</h1>
        <button aria-controls={contentId} aria-expanded={open} aria-label={open ? "Hide room panel" : "Show room panel"} className="button" data-plain="" onClick={() => setOpen(!open)} type="button">
          {open ? "Hide" : "Show"}
        </button>
      </div>

      <div className={styles.content} hidden={!open} id={contentId}>
        <Invitation inviteCode={inviteCode} />
        <section>
          <h2 className={styles.heading}>Players <span>{players.length} of {settings.maxPlayers}</span></h2>
          <ul className={styles.seats}>
            {players.map((player, seat) => (
              <Slide as="li" key={player.userId} style={{ "--island": biomeOf(seat).color } as React.CSSProperties}>
                <CardAvatar card={player.avatarCard} name={player.name} />
                <span>
                  <strong>{player.name}</strong> {[player.isHost && "host", player.isBot && "bot", player.userId === user?.id && "you"].filter(Boolean).join(", ")}
                </span>
                <span className={styles.ready} data-ready={player.isReady}>{player.isReady ? "Ready" : "Not ready"}</span>
                {me?.isHost && !player.isHost ? (
                  <form action={removePlayer.bind(null, inviteCode, player.userId)}><SubmitButton label={`Remove ${player.name}`} pending="Removing…" plain>Remove</SubmitButton></form>
                ) : null}
              </Slide>
            ))}
            {Array.from({ length: Math.max(0, settings.maxPlayers - players.length) }, (_, index) => (
              <li className={styles.open} key={index}>
                <span>Open seat</span>
                {me?.isHost ? <form action={addBot.bind(null, inviteCode)}><SubmitButton pending="Adding…" plain>Add a bot</SubmitButton></form> : null}
              </li>
            ))}
          </ul>
        </section>
        {me && user?.isGuest ? <NameForm action={renameGuest.bind(null, inviteCode)} label="Your name" name={me.name} submit="Save" /> : null}
        <section aria-labelledby="settings-title">
          <h2 className={styles.heading} id="settings-title">Settings</h2>
          {me?.isHost ? null : <p className="hint">{table.hostDisplayName} chooses these.</p>}
          <Settings editable={me?.isHost ?? false} inviteCode={inviteCode} seated={players.length} settings={settings} />
        </section>
      </div>

      <div className={styles.next}>
        <NextStep full={full} me={me} table={table} user={user} />
      </div>
    </main>
  );
}

/** The one thing this visitor can do next. */
function NextStep({ table, me, user, full }: RoomPanelProps & { me: TableSummary["players"][number] | undefined; full: boolean }) {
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
        if (me.isHost && players.filter(({ isBot }) => !isBot).length > 1 && !window.confirm("Close this room for everyone?")) {
          event.preventDefault();
        }
      }}
    >
      <SubmitButton mist="leave" pending="Leaving…" plain>{me.isHost ? "Close room" : "Leave room"}</SubmitButton>
    </form>
  );
  const obstacle = players.length < 2 ? "Waiting for a second player" : settings.expansions.length > 0 ? "Turn off the expansions to start" : null;
  const missing = players.filter(({ isReady, userId }) => !isReady && userId !== me.userId).map(({ name }) => name);
  const isLast = missing.length === 0;
  return (
    <>
      <p aria-live="polite" className={styles.wait}>
        {obstacle ? "The game starts once everybody is ready." : isLast ? "Everybody else is ready." : `${me.isReady ? "You are ready. " : ""}Waiting for ${inWords(missing)}.`}
      </p>
      <form action={setReady.bind(null, inviteCode, !me.isReady)}>
        {me.isReady ? (
          <SubmitButton pending="One moment…">Not ready yet</SubmitButton>
        ) : (
          <SubmitButton disabled={obstacle !== null} main pending={isLast ? "Shuffling the cards…" : "One moment…"}>{obstacle ?? (isLast ? `Start with ${players.length} players` : "I’m ready")}</SubmitButton>
        )}
      </form>
      {leave}
    </>
  );
}

/** "Ana", "Ana and Budi", "Ana, Budi and Cici". */
const inWords = (names: string[]) => (names.length < 2 ? names.join() : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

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

const places: Record<Environment, { label: string; hint: string }> = {
  canyon: { label: "Canyon", hint: "Every forest stands on an island of rock above the mist." },
  meadow: { label: "Meadow", hint: "Forests spread over dull grassland between streams, and bring it to life." }
};

type SettingsProps = { settings: RoomSettings; seated: number; editable: boolean; inviteCode: string };

/** Every change is saved at once, so everybody in the room sees what they will play. */
function Settings({ settings, seated, editable, inviteCode }: SettingsProps) {
  const [shown, show] = useOptimistic(settings);
  const [saving, startSaving] = useTransition();
  const [problem, setProblem] = useState<Problem>(null);
  // Before the page listens, a pressed choice would look chosen without being saved.
  const [listens, setListens] = useState(false);
  useEffect(() => setListens(true), []);
  const isLocked = !editable || !listens;

  function change(changed: Partial<RoomSettings>) {
    const next = { ...shown, ...changed };
    const formData = new FormData();
    formData.set("visibility", next.visibility);
    formData.set("maxPlayers", String(next.maxPlayers));
    formData.set("turnSeconds", String(next.turnSeconds ?? ""));
    formData.set("showPoints", next.showPoints ? "shown" : "hidden");
    formData.set("environment", next.environment);
    next.expansions.forEach((id) => formData.append("expansions", id));
    startSaving(async () => {
      show(next);
      setProblem(await updateSettings(inviteCode, formData));
    });
  }

  return (
    <div aria-busy={saving} className={styles.settings}>
      <Choice
        disabled={isLocked}
        hint={places[shown.environment].hint}
        label="Environment"
        onChange={(environment) => change({ environment })}
        options={environments.map((value) => ({ value, label: places[value].label }))}
        value={shown.environment}
      />
      <Choice
        disabled={isLocked}
        label="Seats"
        onChange={(maxPlayers) => change({ maxPlayers })}
        options={playerCounts.map((count) => ({ value: count, label: String(count), disabled: count < seated }))}
        value={shown.maxPlayers}
      />
      <Choice
        disabled={isLocked}
        hint={shown.visibility === "public" ? "Listed under Rooms, so anyone can join." : "Only people with the link or the code can join."}
        label="Who can join"
        onChange={(visibility) => change({ visibility })}
        options={[{ value: "private", label: "Private" }, { value: "public", label: "Public" }]}
        value={shown.visibility}
      />
      <Choice
        disabled={isLocked}
        hint={shown.turnSeconds === null ? "Everyone takes as long as they like." : "When time runs out, the player draws two cards and the turn passes."}
        label="Time per turn"
        onChange={(turnSeconds) => change({ turnSeconds })}
        options={turnLimits.map(({ seconds, label }) => ({ value: seconds, label }))}
        value={shown.turnSeconds}
      />
      <Choice
        disabled={isLocked}
        hint={shown.showPoints ? "Everyone sees everyone's total." : "Totals stay secret until the final count."}
        label="Points during the game"
        onChange={(points) => change({ showPoints: points === "shown" })}
        options={[{ value: "shown", label: "Shown" }, { value: "hidden", label: "Hidden" }]}
        value={shown.showPoints ? "shown" : "hidden"}
      />
      <ExpansionPacks editable={editable} on={shown.expansions} onTurnOff={(id) => change({ expansions: shown.expansions.filter((other) => other !== id) })} />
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
