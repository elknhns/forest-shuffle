import Link from "next/link";
import React from "react";

export default function RoomNotFound() {
  return (
    <main className="page">
      <h1 className="display">No room has this code</h1>
      <p>Check the six letters and digits, or ask the host to send you the link.</p>
      <Link className="button" href="/games">Enter another code</Link>
    </main>
  );
}
