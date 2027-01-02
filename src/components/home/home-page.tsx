import Link from "next/link";
import { LogoMark } from "@/components/layout/brand";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLES } from "@/lib/domain/constants";
import { Background } from "./background";
import { EntryLink } from "./entry-link";
import { ScrollRail } from "./scroll-rail";
import { SmoothScroll } from "./smooth-scroll";
import { Story } from "./story";
import { Telegram } from "./telegram";
import { ThemeButton } from "./theme-button";

const RULES = [
  ["History is permanent", "Every edit is recorded with who made it and when. Nobody can change or delete it, admins included."],
  ["Finished means finished", "A completed request is closed. It can be reopened if the work wasn’t done, or followed up if something new is needed."],
  ["A person always decides", "Nothing from the inbox becomes active by itself, even when AI has suggested the details."],
  ["People see their own work", "Developers see their projects and requesters see what they asked for. Access is checked on every read and write."],
] as const;

/** The public front page. Everything behind it needs an account. */
export function HomePage() {
  return (
    <>
      <SmoothScroll />
      <Background />
      <ScrollRail />
      <header className="fixed inset-x-0 top-0 z-20 bg-bg/90">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between px-5 sm:px-10">
          <Link href="/" className="flex items-center gap-1.5 text-xl">
            {/* The logo from brand.tsx, with its name set letter by letter. The dot drops in last. */}
            <LogoMark className="rise-in [animation-delay:0s]" />
            <span><Telegram className="font-semibold tracking-tight [&>span>span:last-child]:text-accent">diffly.</Telegram></span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeButton />
            <EntryLink />
          </div>
        </div>
      </header>

      <main id="main">
        <Story />

        <div className="relative">
          <section data-section="Rules" className="mx-auto max-w-[1400px] px-5 py-20 sm:px-10 lg:pr-24 xl:pr-52 lg:py-32">
            <h2 className="max-w-3xl text-[clamp(1.875rem,3.2vw,3rem)] leading-[1.06] font-semibold tracking-[-0.035em] text-balance">
              <Telegram>A record you can rely on</Telegram>
            </h2>
            <dl className="mt-12 grid gap-x-16 gap-y-10 sm:grid-cols-2">
              {RULES.map(([title, text]) => (
                <div key={title} className="max-w-md">
                  <dt className="text-[1.125rem] leading-snug font-medium tracking-tight"><Telegram>{title}</Telegram></dt>
                  <dd className="mt-2 text-[0.9375rem] leading-relaxed text-pretty text-muted"><Telegram delay={0.2} by="word">{text}</Telegram></dd>
                </div>
              ))}
            </dl>
          </section>

          <section data-section="Roles" className="mx-auto grid max-w-[1400px] gap-10 px-5 py-20 sm:px-10 lg:pr-24 xl:pr-52 lg:grid-cols-[2fr_3fr] lg:py-32">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <h2 className="text-[clamp(1.875rem,3.2vw,3rem)] leading-[1.06] font-semibold tracking-[-0.035em] text-balance">
                <Telegram>Everyone gets the view they need</Telegram>
              </h2>
            </div>
            <dl className="divide-y border-y">
              {ROLES.map((role) => (
                <div key={role} className="grid gap-1 py-5 sm:grid-cols-[12rem_1fr] sm:gap-6">
                  <dt className="text-[1.0625rem] font-medium tracking-tight"><Telegram>{ROLE_LABELS[role]}</Telegram></dt>
                  <dd className="text-[0.9375rem] leading-relaxed text-muted"><Telegram delay={0.15} by="word">{ROLE_DESCRIPTIONS[role]}</Telegram></dd>
                </div>
              ))}
            </dl>
          </section>

          <section data-section="Get started" className="mx-auto lg:flex lg:min-h-[85dvh] lg:flex-col lg:justify-center max-w-[1400px] px-5 py-24 sm:px-10 lg:pr-24 xl:pr-52 lg:py-40">
            <h2 className="max-w-4xl text-[clamp(2.25rem,5vw,4.5rem)] leading-none font-semibold tracking-[-0.045em] text-balance">
              <Telegram>Pick up where your team left off.</Telegram>
            </h2>
            <p className="mt-5 text-[1.0625rem] leading-relaxed text-muted"><Telegram delay={0.4} by="word">New here? An admin on your team can add you.</Telegram></p>
            <div className="mt-8">
              <EntryLink large />
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
