"use client";

import { useId, useRef, useState } from "react";
import styles from "./botanical.module.css";

const goldenAngle = 2.399963;
const rotations = (count: number, offset = 0) =>
  Array.from({ length: count }, (_, index) => offset + (index * 360) / count);

export function Bloom() {
  return (
    <svg
      className={styles.bloom}
      viewBox="-200 -200 400 400"
      aria-hidden="true"
      focusable="false"
    >
      <circle r="144" fill="var(--lime)" opacity=".52" />
      <g fill="none" stroke="var(--spot)" strokeWidth=".7" opacity=".42">
        <circle r="174" strokeDasharray="2 4" />
        <circle r="155" />
        <path d="M-200 0h400M0-200v400" />
        {rotations(36).map((angle) => (
          <path key={angle} d="M0 150v9" transform={`rotate(${angle})`} />
        ))}
      </g>
      <g fill="none" stroke="var(--spot)" strokeWidth=".8">
        {rotations(34).map((angle) => (
          <path
            key={angle}
            d="M0 12C-9 27 -23 93 0 143C20 110 15 57 0 12ZM0 23Q-12 65 0 143Q6 72 0 23Z"
            transform={`rotate(${angle})`}
          />
        ))}
      </g>
      <g fill="none" stroke="var(--ink)" strokeWidth=".8">
        {rotations(21, 4).map((angle) => (
          <ellipse
            key={angle}
            cy="-51"
            rx="11"
            ry="44"
            transform={`rotate(${angle})`}
          />
        ))}
      </g>
      <circle r="43" fill="var(--wash)" stroke="var(--spot)" />
      {Array.from({ length: 338 }, (_, index) => {
        const distance = Math.sqrt(index) * 2.23;
        const angle = goldenAngle * index;

        return (
          <circle
            key={index}
            fill="var(--ink)"
            r={0.6 + Math.sqrt(index) * 0.054}
            cx={(distance * Math.cos(angle)).toFixed(1)}
            cy={(distance * Math.sin(angle)).toFixed(1)}
          />
        );
      })}
    </svg>
  );
}

export function Rosette() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="-20 -20 40 40"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {rotations(10).map((angle) => (
        <ellipse
          key={angle}
          cy="-11"
          rx="3.2"
          ry="8.5"
          transform={`rotate(${angle})`}
        />
      ))}
      <circle r="3" />
    </svg>
  );
}

function FingerprintArt({ id }: { id: string }) {
  let seed = 2166136261;
  for (const digit of id.toLowerCase()) {
    seed = Math.imul(seed ^ digit.charCodeAt(0), 16777619) >>> 0;
  }
  const petalCount = 12 + (seed % 9);
  const initialAngle = (seed >>> 8) % 360;
  const digits = id.toLowerCase();
  const digitAt = (index: number) => Number.parseInt(digits[index], 16);

  return (
    <svg viewBox="-48 -48 96 96" aria-hidden="true" focusable="false">
      <circle r="46" fill="var(--wash)" stroke="var(--line)" strokeWidth="1" />
      <g stroke="var(--spot)" strokeWidth="1" fill="none">
        {rotations(petalCount, initialAngle).map((angle, index) => (
          <ellipse
            key={angle}
            cy={-24 + digitAt(index * 3 + 1) * 0.16}
            rx={3 + digitAt(index * 3 + 2) * 0.24}
            ry={12 + digitAt(index * 3) * 0.36}
            transform={`rotate(${angle})`}
          />
        ))}
      </g>
      <circle r="13" fill="var(--wash)" stroke="var(--spot)" strokeWidth=".8" />
      <g fill="currentColor">
        {Array.from(digits, (_, index) => {
          const distance = Math.sqrt(index) * 1.45;
          const angle = index * goldenAngle + (initialAngle * Math.PI) / 180;

          return (
            <circle
              key={index}
              cx={(distance * Math.cos(angle)).toFixed(2)}
              cy={(distance * Math.sin(angle)).toFixed(2)}
              r={0.26 + digitAt(index) * 0.033}
            />
          );
        })}
      </g>
    </svg>
  );
}

export function Fingerprint({ id }: { id: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [open, setOpen] = useState(false);

  if (!/^[0-9a-f]{64}$/i.test(id)) return null;

  return (
    <span className={styles.fingerprint}>
      <button
        className={styles.trigger}
        ref={button}
        type="button"
        aria-label="View botanical fingerprint"
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        <FingerprintArt id={id} />
      </button>
      <dialog
        className={styles.dialog}
        ref={dialog}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClose={() => {
          setOpen(false);
          button.current?.focus();
        }}
      >
        <form method="dialog">
          <button className={styles.close} type="submit">
            Close
          </button>
        </form>
        <h2 id={titleId}>Botanical fingerprint</h2>
        {open && <FingerprintArt id={id} />}
        <code>{id}</code>
        <p id={descriptionId}>
          Decorative illustration generated from the full record ID.
        </p>
      </dialog>
    </span>
  );
}
