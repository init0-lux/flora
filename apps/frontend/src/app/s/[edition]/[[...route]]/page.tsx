import { ExplorerApp } from "@/components/explorer/app";
import { ids, lookup, paths, sections } from "@/lib/catalog";
import { shorten, quantity } from "@/lib/snapshot";
type Props = { params: Promise<{ edition: string; route?: string[] }> };
export const dynamicParams = false;
export function generateStaticParams() {
  return ids.flatMap((edition) =>
    paths(lookup(edition)).map((route) => ({ edition, route })),
  );
}
export async function generateMetadata({ params }: Props) {
  const { edition, route = [] } = await params;
  const [section, id] = route;
  const name = !id
    ? sections[section] || "Overview"
    : section === "block"
      ? "Block " +
        quantity(lookup(edition).byHash.get(id)?.height ?? Number(id))
      : (section === "tx" ? "Transaction " : "Address ") + shorten(id);
  return {
    title:
      name +
      " · Flora · " +
      (lookup(edition).demo ? "Synthetic demo" : "Snapshot"),
  };
}
export default async function Page({ params }: Props) {
  return <ExplorerApp {...await params} />;
}
