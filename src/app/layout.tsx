import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/fraunces";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "SkillSwaps Meet — meet, collaborate and connect",
    template: "%s · SkillSwaps Meet",
  },
  description:
    "An open-source video meeting platform for classes, teams, interviews, workshops and everyday conversations. Video, screen sharing and chat in one focused room.",
  applicationName: "SkillSwaps Meet",
  authors: [{ name: "SkillSwaps" }],
  keywords: [
    "SkillSwaps",
    "video meetings",
    "online meetings",
    "LiveKit",
    "screen sharing",
    "group calls",
    "open source",
  ],
  openGraph: {
    title: "SkillSwaps Meet",
    description:
      "Meet, collaborate and connect with anyone. Open-source video meetings with screen sharing and chat.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#fbf7ee",
  colorScheme: "light",
  // Let the app paint edge-to-edge so the safe-area insets used by the meeting
  // room and mobile headers resolve on notched devices.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-cream-50 font-sans text-ink-950">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink-950 focus:px-5 focus:py-2.5 focus:text-sm focus:font-medium focus:text-cream-50"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
