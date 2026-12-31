import Explorer from "@/components/Explorer";
import { shot } from "@/lib/gallery";
import { parkIndex } from "@/lib/parks";

export const metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return <Explorer parks={parkIndex()} his={["tadoba", "gir", "ayaan-leopard-cave", "ayaan-flamingo"].map((f) => shot(f).file)} />;
}
