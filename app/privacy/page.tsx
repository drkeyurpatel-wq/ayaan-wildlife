import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "What stays private", description: "Wild India has no accounts, no ads and no trackers. Your journal, trip and choices stay on your phone.", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <main className="page prose">
      <h1>What stays private</h1>
      <p className="lede">Wild India has no accounts, no ads and no trackers. What you write down stays on your phone, and we never see it.</p>
      <h2>What is kept on your phone</h2>
      <p>Your journal with its photos, your trip and packing list, and small choices such as the night colours. Your browser also keeps copies of the guides, so they open without signal. None of this is sent to us or to anyone else.</p>
      <p>When you add a photo to the journal, we make a smaller copy and leave out the place stored inside the file. The photo in your gallery does not change.</p>
      <p>A backup or a picture leaves your phone only when you save it or share it yourself. A backup holds your whole journal, notes included, so share it only with people you trust.</p>
      <h2>Your location</h2>
      <p>It is used only if you tap “Near me” or “Use my location”, and your phone asks you first. The distances are worked out on your phone, and your location is not sent to us or to anyone else.</p>
      <p>“Near me” remembers roughly where you are, to about a kilometre, until you stop it or close the app. If a trip starts from your location, that rough place is kept with the trip on your phone until you change the trip. A trip that you share with a friend gives it only to about ten kilometres. If you open the trip in Google Maps, Google sees where it starts.</p>
      <h2>Who else is involved</h2>
      <ul className="rules">
        <li>Vercel is the company whose computers send you these pages. Like any website host, it sees the internet address of your connection.</li>
        <li>The close-up maps of park gates load from OpenStreetMap, which then sees the address of your connection and the part of the map you look at.</li>
        <li>Links to booking sites, hotels, maps and photo pages open other websites. They have their own rules.</li>
      </ul>
      <h2>How to erase everything</h2>
      <p>To empty the journal, open <Link href="/journal#keep" prefetch={false}>your journal</Link> and choose “Erase my journal” at the end of the page. To remove everything, clear the data for this website in your browser&apos;s settings. If Wild India is on your home screen, remove it from there too.</p>
      <h2>Children</h2>
      <p>Children can use all of Wild India without giving a name, an age, an email address or anything else.</p>
      <h2>Questions</h2>
      <p>Write to us on the <a href="https://github.com/drkeyurpatel-wq/ayaan-wildlife/issues" rel="noopener" target="_blank">questions page of this project on GitHub</a>. Anyone can read what is written there, so leave out personal details.</p>
      <p className="note">Last changed in January 2027.</p>
    </main>
  );
}
