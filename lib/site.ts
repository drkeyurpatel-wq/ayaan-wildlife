export const SITE = "https://www.wildindia.app";
/** Where visitors write to. It is also the contact address in the app stores. */
export const EMAIL = "hello@wildindia.app";
/** Turn this to true once a test message has reached the address above. Until then the live site shows no link to it,
    so nobody writes to an address that nobody reads. Previews always show the links. */
const EMAIL_WORKS: boolean = false;
export const canWrite = EMAIL_WORKS || process.env.VERCEL_ENV !== "production";

/** Opens the visitor's own email app with the subject and the questions filled in. Nothing passes through this site. */
export const writeTo = (subject: string, lines: string[]) => `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\r\n"))}`;

/** About one park: the page is named, so a visitor only writes what is wrong. */
export const reportPark = (name: string, slug: string) => writeTo(`${name}: something to correct`, [
  "What is wrong, or what has changed?", "", "", "How do you know? For example, the date you were there, or a link.", "", "",
  "Please leave out the exact spot of a rare animal.", `Page: ${SITE}/parks/${slug}`,
]);
export const sayAnything = writeTo("Wild India: what I think", ["What do you like, what is missing, or what did not work?", "", "", "If something did not work, which phone or computer do you use?", "", ""]);
