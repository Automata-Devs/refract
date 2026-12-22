"use client";

/** Only when the page frame itself fails, so it can't rely on the site's styles or components. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeContent: "center",
          gap: "1rem",
          padding: "1.5rem",
          background: "#07080a",
          color: "#f2f3f0",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <title>Refract didn&apos;t load</title>
        <h1 style={{ margin: 0, fontSize: "1.75rem" }}>Refract didn&apos;t load</h1>
        <p style={{ margin: 0 }}>Something broke on our side.</p>
        <button
          type="button"
          onClick={retry}
          style={{ justifySelf: "start", padding: "0.75rem 1.25rem", font: "inherit" }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
