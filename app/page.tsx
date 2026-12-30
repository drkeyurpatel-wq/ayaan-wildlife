import Explorer from "@/components/Explorer";
import { parkIndex } from "@/lib/parks";

export const metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return <Explorer parks={parkIndex()} />;
}
