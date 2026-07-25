"use client";
import { useEffect, useState } from "react";
export default function Loading() {
  const [state, update] = useState("Opening Flora…");
  useEffect(() => {
    const slow = setTimeout(() => update("Still opening this page…"), 3000);
    const stop = setTimeout(
      () => update("This page is taking too long. Check your connection."),
      15000,
    );
    return () => {
      clearTimeout(slow);
      clearTimeout(stop);
    };
  }, []);
  return (
    <main className="wrap page" role="status">
      <h1>{state}</h1>
      <p>
        <button className="button" onClick={() => location.reload()}>
          Reload page
        </button>
      </p>
    </main>
  );
}
