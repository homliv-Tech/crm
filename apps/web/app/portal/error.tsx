"use client";

import styles from "./portal.module.css";

export default function PortalError({ reset }: { reset: () => void }) {
  return (
    <main className={styles.notice}>
      <h1>Client portal unavailable</h1>
      <p role="alert">The portal couldn’t load. Try again in a moment.</p>
      <button className={styles.button} onClick={reset}>
        Try again
      </button>
    </main>
  );
}
