import localFont from "next/font/local";
const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--inter",
  display: "swap",
});
const serif = localFont({
  src: [
    {
      path: "../../node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2",
      weight: "200 900",
      style: "normal",
    },
    {
      path: "../../node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-italic.woff2",
      weight: "200 900",
      style: "italic",
    },
  ],
  variable: "--source-serif",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});
const mono = localFont({
  src: "../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
  weight: "100 800",
  variable: "--jetbrains",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
});
import "./globals.css";
import { Providers } from "../lib/providers";
export const metadata = {
  metadataBase: new URL("https://flora.init0.eu.org"),
  title: "Flora · FLO blockchain explorer",
  description:
    "Explore a historical window of the FLO blockchain. Follow transfers, read messages and inspect blocks with Flora.",
  referrer: "no-referrer",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      className={[inter.variable, serif.variable, mono.variable].join(" ")}
      lang="en"
      suppressHydrationWarning
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
