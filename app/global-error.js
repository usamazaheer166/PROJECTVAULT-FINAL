"use client";

/** Last-resort boundary for errors in the root layout. Replaces the whole document, so it carries minimal inline styling. */
export default function GlobalError({ reset }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#061F27", color: "#F0FAFA", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "1.5rem" }}>
        <main role="alert">
          <h1 style={{ fontSize: "1.5rem", margin: 0 }}>ProjectVault hit an unexpected error</h1>
          <p style={{ opacity: 0.78 }}>Please try again. If the problem continues, reload the page.</p>
          <button type="button" onClick={reset} style={{ marginTop: "1rem", padding: "0.6rem 1.2rem", borderRadius: 10, border: "1px solid #22D3C5", background: "#0E7490", color: "#F0FAFA", fontWeight: 700, cursor: "pointer" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
