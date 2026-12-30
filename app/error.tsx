"use client";
export default function Problem({ reset }: { reset: () => void }) {
  return (
    <main className="page">
      <h1>This page stopped working</h1>
      <p className="lede">Try it again. If it keeps happening, go back to the map and open the park from there.</p>
      <p className="row"><button className="btn" onClick={reset}>Try again</button><a className="btn quiet" href="/">Go to the map</a></p>
    </main>
  );
}
