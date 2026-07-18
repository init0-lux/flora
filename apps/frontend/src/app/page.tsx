import { ExplorerApp } from "@/components/explorer/app";
import { mainID } from "@/lib/snapshot";
export default function Page() {
  return <ExplorerApp edition={mainID} />;
}
