import Explorer from "@/components/Explorer";
import { parkIndex } from "@/lib/parks";

export default function Home() {
  return <Explorer parks={parkIndex()} />;
}
