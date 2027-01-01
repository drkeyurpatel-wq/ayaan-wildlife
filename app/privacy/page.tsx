import type { Metadata } from "next";
import Link from "next/link";
import { EMAIL, canWrite, writeTo } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy", description: "Wild India has no accounts, no ads and no trackers. Your journal, trip and choices stay on your device.", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <main className="page prose">
      <h1>Privacy policy</h1>
      <p className="lede">Wild India has no accounts, no ads and no trackers. What you write down stays on your own device, and we never see it. This page is the privacy policy of the Wild India website and app, made by Ayaan Patel in Ahmedabad, India.</p>
      <h2>What is kept on your device</h2>
      <p>Your journal with its photos, your trip and packing list, and small choices such as the night colours. A sighting you have not finished is kept until you close the tab. Your browser also keeps copies of the guides, so they open without signal. None of this is sent to us or to anyone else.</p>
      <p>When you add a photo to the journal, we make a smaller copy and leave out the place stored inside the file. The photo in your gallery does not change.</p>
      <p>A backup or a picture leaves your device only when you save it or share it yourself. A backup holds your whole journal, notes included, so share it only with people you trust.</p>
      <h2>Your location</h2>
      <p>It is used only if you tap “Near me” or “Use my location”, and your browser asks you first. The distances are worked out on your device, and your location is not sent to us or to anyone else.</p>
      <p>“Near me” remembers roughly where you are, to about a kilometre, until you stop it or close the app. If a trip starts from your location, that rough place is kept with the trip on your device until you choose a city or start again. A trip that you share gives only the nearest big city. If you open the trip in Google Maps, Google sees where it starts.</p>
      <h2>Who else is involved</h2>
      <ul className="rules">
        <li>Vercel is the company whose computers send you these pages. Like any website host, it sees the internet address of your connection, the pages you open and the kind of browser you use. We do not use this to find out who you are.</li>
        <li>The close-up maps of park gates load from OpenFreeMap, which then sees the address of your connection and the part of the map you look at.</li>
        <li>Links to booking sites, hotels, maps and photo pages open other websites. They have their own rules.</li>
      </ul>
      <h2>How it is kept safe</h2>
      <p>Pages, photos and maps reach you over an encrypted connection. Your journal is as safe as your device, so use a screen lock. In the Android app, your phone&apos;s browser keeps the journal, just as on the website.</p>
      <h2>How long it is kept, and how to erase it</h2>
      <p>{canWrite && "Unless you email us, "}{canWrite ? "we" : "We"} keep nothing about you, so there is nothing for us to delete. What is on your device stays there until you erase it, or until your browser clears it.</p>
      <p>To empty the journal, open <Link href="/journal#keep" prefetch={false}>your journal</Link> and choose “Erase my journal” at the end of the page. To remove everything, clear the data for this website in your browser&apos;s settings. If Wild India is on your home screen, remove it from there too.</p>
      <h2>Children</h2>
      <p>Children can use all of Wild India without giving a name, an age, an email address or anything else.</p>
      <h2>Questions</h2>
      {canWrite ? <>
      <p>Write to <a href={writeTo("Wild India: privacy", [])}>{EMAIL}</a>.</p>
      <p>When you email us, we see your address and what you write. We use them only to answer you and to correct the guides, and we do not pass them on. Google runs our mailbox, so it stores the message too. Ask us to delete your message, and we will. Children should ask a grown-up to write for them.</p>
      </> : <p>Write to us on the <a href="https://github.com/drkeyurpatel-wq/ayaan-wildlife/issues" rel="noopener" target="_blank">questions page of this project on GitHub</a>. Anyone can read what is written there, so leave out personal details.</p>}
      <p className="note">Last changed on 1 January 2027.</p>
    </main>
  );
}
