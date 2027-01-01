import JournalPage from "@/components/journal/JournalPage";
import { allPlaces } from "@/components/journal/places";
import "../css/journal.css";

export const metadata = { title: "Your wildlife journal", description: "Write down the animals and birds you see in India's parks. Keep a life list, collect a stamp for every park, and share your trip. Free, with nothing to sign up for.", alternates: { canonical: "/journal" } };

export default function Journal() { return <JournalPage parks={allPlaces()} />; }
