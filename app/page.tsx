import Explorer from "@/components/Explorer";
import { shot } from "@/lib/gallery";
import { covered, parkIndex } from "@/lib/parks";

export const metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return <Explorer parks={parkIndex()} official={[covered("national_park"), covered("wildlife_sanctuary")]} his={["tadoba", "gir", "ayaan-leopard-cave", "ayaan-flamingo"].map((f) => shot(f).file)} />;
}
