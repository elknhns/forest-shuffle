import type { Metadata } from "next";
import Link from "next/link";
import React from "react";

import { getCurrentUser } from "../../auth/server";
import { SiteHeader } from "../components/site-header";
import { SubmitButton } from "../components/submit-button";
import { createRoom } from "../games/actions";
import { ExampleTree } from "./example";
import styles from "./learn.module.css";

export const metadata: Metadata = { title: "How to play Forest Shuffle 3D" };

export default async function LearnPage() {
  return (
    <>
      <SiteHeader user={await getCurrentUser()} />
      <main className={`page ${styles.page}`}>
        <h1 className="display">How to play</h1>
        <p className={styles.lead}>Plant trees, invite animals and plants to live around them, and have the most valuable forest when winter comes.</p>
        <div className={styles.try}>
          <Link className="button" data-main="" href="/learn/play">Play the tutorial</Link>
          <p className="hint">A short game that shows you every move. About 3 minutes, no account needed.</p>
        </div>

        <section>
          <h2 className="display">Every card is a tree or two neighbours</h2>
          <div className={styles.beside}>
            <ExampleTree />
            <div>
              <p>A tree has room on four sides: one card above it, one below, one on the left and one on the right.</p>
              <p>All other cards are cut in two halves. You pick one half to use and tuck the other under a tree, so each card is a choice.</p>
              <p>A few species are happy to share a spot. Any number of European Hares can live on the same side.</p>
              <p>No tree when you need one? Any card can be planted face down as a sapling, for free. It counts as a tree, but not as a species.</p>
            </div>
          </div>
        </section>

        <section>
          <h2 className="display">On your turn, do one of two things</h2>
          <div className={styles.either}>
            <div>
              <h3>Draw two cards</h3>
              <p>Take each one from the deck or from the clearing, where paid cards lie face up. You can never hold more than 10 cards.</p>
            </div>
            <div>
              <h3>Play one card</h3>
              <p>Its cost is a number of other cards from your hand, which go to the clearing. Then its effect happens, such as drawing more cards.</p>
            </div>
          </div>
        </section>

        <section>
          <h2 className="display">Pay with matching symbols for a bonus</h2>
          <p>Every card shows the symbol of a tree. If all the cards you pay with show the same symbol as the card you play, you also get its bonus: another turn, more cards, or an animal for free. You choose which cards to pay with.</p>
        </section>

        <section>
          <h2 className="display">Watch the clearing</h2>
          <p>Whatever you pay with, the others can pick up. Planting a tree also turns over a card from the deck into the clearing. Once 10 cards lie there at the end of a turn, they are all removed.</p>
        </section>

        <section>
          <h2 className="display">Winter ends the game</h2>
          <p>Three winter cards hide in the lower part of the deck. The game stops the moment the third one appears, even in the middle of a turn. Then every tree and dweller scores what its card says, and every card in your cave is worth 1 point.</p>
          <p>You see all scores while you play, so you do not have to count.</p>
        </section>

        <form action={createRoom}><SubmitButton main pending="Creating the room…">Create a room</SubmitButton></form>
      </main>
    </>
  );
}
