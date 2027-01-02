import Link from "next/link";
import { Wordmark } from "@/components/layout/brand";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLES } from "@/lib/domain/constants";
import { EntryLink } from "./entry-link";
import { Particles } from "./particles";
import { ScrollRail } from "./scroll-rail";
import { ScrollReveal } from "./scroll-reveal";
import { SmoothScroll } from "./smooth-scroll";
import { Story } from "./story";
import { Words } from "./words";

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
      <Particles />
      <ScrollRail />
      <header className="fixed inset-x-0 top-0 z-20 bg-bg/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between px-5 sm:px-10">
          <Link href="/">
            <Wordmark className="text-xl" />
          </Link>
          <EntryLink />
        </div>
      </header>

      <main id="main">
        <Story />

        <div className="relative">
          <section data-section="Rules" className="mx-auto max-w-[1400px] px-5 py-20 sm:px-10 lg:pr-24 xl:pr-52 lg:py-32">
            <ScrollReveal>
              <h2 className="max-w-3xl text-[clamp(1.875rem,3.2vw,3rem)] leading-[1.06] font-semibold tracking-[-0.035em] text-balance">
                <Words effect="word-reveal">A record you can rely on</Words>
              </h2>
            </ScrollReveal>
            <dl className="mt-12 grid gap-x-16 gap-y-10 sm:grid-cols-2">
              {RULES.map(([title, text]) => (
                <ScrollReveal key={title} className="max-w-md">
                  <dt className="block-reveal text-[1.125rem] leading-snug font-medium tracking-tight">{title}</dt>
                  <dd className="block-reveal mt-2 text-[0.9375rem] leading-relaxed text-pretty text-muted">{text}</dd>
                </ScrollReveal>
              ))}
            </dl>
          </section>

          <section data-section="Roles" className="mx-auto grid max-w-[1400px] gap-10 px-5 py-20 sm:px-10 lg:pr-24 xl:pr-52 lg:grid-cols-[2fr_3fr] lg:py-32">
            <ScrollReveal className="lg:sticky lg:top-28 lg:self-start">
              <h2 className="text-[clamp(1.875rem,3.2vw,3rem)] leading-[1.06] font-semibold tracking-[-0.035em] text-balance">
                <Words effect="word-reveal">Everyone gets the view they need</Words>
              </h2>
            </ScrollReveal>
            <dl className="divide-y border-y">
              {ROLES.map((role) => (
                <ScrollReveal key={role} className="grid gap-1 py-5 sm:grid-cols-[12rem_1fr] sm:gap-6">
                  <dt className="block-reveal text-[1.0625rem] font-medium tracking-tight">{ROLE_LABELS[role]}</dt>
                  <dd className="block-reveal text-[0.9375rem] leading-relaxed text-muted">{ROLE_DESCRIPTIONS[role]}</dd>
                </ScrollReveal>
              ))}
            </dl>
          </section>

          <section data-section="Get started" className="mx-auto lg:flex lg:min-h-[85dvh] lg:flex-col lg:justify-center max-w-[1400px] px-5 py-24 sm:px-10 lg:pr-24 xl:pr-52 lg:py-40">
            <ScrollReveal>
            <h2 className="max-w-4xl text-[clamp(2.25rem,5vw,4.5rem)] leading-none font-semibold tracking-[-0.045em] text-balance">
              <Words effect="word-reveal">Pick up where your team left off.</Words>
            </h2>
            <p className="block-reveal mt-5 text-[1.0625rem] leading-relaxed text-muted">New here? An admin on your team can add you.</p>
            <div className="mt-8">
              <EntryLink large />
            </div>
            </ScrollReveal>
          </section>
        </div>
      </main>
    </>
  );
}
