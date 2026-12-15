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
    <html
      lang="en"
      className="js"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        {/*
          The motion flag is server-rendered so reveal elements start from their
          hidden state without a flash. If JavaScript is unavailable, the
          noscript rule restores the static, fully visible page. If the motion
          controller never mounts (bundle failure, hydration error), the inline
          timeout below removes the flag after five seconds.
        */}
        <noscript>
          <style>{`html.js [data-reveal]{opacity:1!important;transform:none!important}html.js [data-parallax]{transform:none!important}html.js [data-scroll-words] .scroll-word{opacity:1!important;transform:none!important;filter:none!important}html.js [data-scroll-depth]{transform:none!important}html.js .how-scene{height:auto!important;min-height:0!important}html.js .how-scene .how-scene__sticky{position:static!important;height:auto!important;display:block!important}html.js .how-scene .how-scene__inner{padding-block:4rem!important}html.js .how-scene [data-scene-step] .how-step-inner{opacity:1!important;transform:none!important;filter:none!important}html.js .how-scene .scene-rail{display:none!important}.header-shell::before{opacity:1!important}`}</style>
        </noscript>
        <script
          dangerouslySetInnerHTML={{
            __html:
              'setTimeout(function(){var root=document.documentElement;if(!root.dataset.motionReady&&document.querySelector("[data-reveal]")){root.classList.remove("js")}},5000);',
          }}
        />
      </head>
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
