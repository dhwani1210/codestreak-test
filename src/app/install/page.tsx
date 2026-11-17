import Link from "next/link";

export const metadata = { title: "Install CodeStreak" };

export default function InstallPage() {
  return (
    <main className="page-main">
      <h1>Install CodeStreak</h1>
      <p className="auth-note">
        Add CodeStreak to your home screen so it opens like an app, full screen.
      </p>
      <section className="card" aria-labelledby="ios-h">
        <h2 id="ios-h">iPhone (Safari)</h2>
        <ol>
          <li>Open CodeStreak in Safari.</li>
          <li>Tap the Share button (the square with an arrow).</li>
          <li>Scroll down and tap Add to Home Screen.</li>
          <li>Tap Add.</li>
        </ol>
      </section>
      <section className="card" aria-labelledby="android-h">
        <h2 id="android-h">Android (Chrome)</h2>
        <ol>
          <li>Open CodeStreak in Chrome.</li>
          <li>Tap the ⋮ menu in the top right.</li>
          <li>Tap Install app (or Add to Home screen).</li>
          <li>Confirm by tapping Install.</li>
        </ol>
      </section>
      <Link href="/learn" className="auth-btn auth-btn-secondary btn-link">
        Back to lessons
      </Link>
    </main>
  );
}
