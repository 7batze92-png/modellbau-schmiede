import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Modellbau Schmiede",
  description: "Deine private Modellbau-Sammlung und Werkstatt.",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="de"><body>{children}</body></html>;
}
