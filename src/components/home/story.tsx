"use client";

import { Rotate3d } from "lucide-react";
import { useTheme } from "next-themes";
import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { SOURCE_LABELS, STATUS_LABELS } from "@/lib/domain/constants";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { BOARD_STATUSES } from "./board";
import { BlockDetail, type OpenBlock } from "./block-detail";
import { Cost } from "./cost";
import { EntryLink } from "./entry-link";
import { reportLoaded, sceneGate } from "./opening";
import { CHAIN, describe, OWN_ID } from "./sample";
import type { SceneHandle } from "./scene";
import type { SectionName } from "./sections";
import { scrollToPosition } from "./smooth-scroll";
import { Telegram } from "./telegram";
import { TryIt } from "./try-it";

/** Where the lead card has reached the last column. */
const BOARD_END = 4.98;

const clamp = (n: number) => Math.min(Math.max(n, 0), 1);

/** The sections told by the 3D scene. Each is held on screen while scrolling plays it through. */
export function Story() {
    const root = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const handle = useRef<SceneHandle>(null);
    const [column, setColumn] = useState(0);
    const [shown, setShown] = useState(false);
    const [turned, setTurned] = useState(false);
    /** The request that the reader typed in. */
    const [own, setOwn] = useState<string | null>(null);
    const ownNow = useRef<string | null>(null);
    const [open, setOpen] = useState<(OpenBlock & { face: string }) | null>(
        null,
    );
    /** Scroll position for a point of the story, counted like the scene's progress. */
    const scrollFor = useRef<(at: number) => number>(() => 0);

    const openBlock = useCallback(
        (face: string | null, x: number, y: number) => {
            const detail = face && describe(face, ownNow.current);
            if (detail) setTurned(true);
            setOpen(detail ? { detail, face: face!, x, y } : null);
        },
        [],
    );
    const closeBlock = useCallback(() => setOpen(null), []);
    const openFace = open?.face ?? null;
    useEffect(() => handle.current?.raise(openFace), [openFace]);

    /** Prints the request on the lead card and plays it: into the inbox, then across the board. */
    const send = (request: string) => {
        ownNow.current = request;
        setOwn(request);
        setOpen(null);
        handle.current?.setRequest(request);
        scrollToPosition(scrollFor.current(BOARD_END), { duration: 9 });
    };
    const dark = useTheme().resolvedTheme === "dark";
    const darkNow = useRef(dark);

    useEffect(() => {
        darkNow.current = dark;
        handle.current?.setDark(dark);
    }, [dark]);

    useEffect(() => {
        let cancelled = false;
        const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
        const wide = window.matchMedia("(min-width: 1024px)");
        const tall = window.matchMedia("(min-height: 35rem)");
        const sections = [...root.current!.querySelectorAll("section")];

        /** Where each section is on the page. Measured once, since reading it on every frame is slow. */
        let places: { top: number; height: number }[] = [];
        const measure = () => {
            places = sections.map((section) => {
                const { top, height } = section.getBoundingClientRect();
                return { top: top + window.scrollY, height };
            });
        };
        measure();

        /** Section n runs from 2n to 2n + 1 while it is held, and moves on to the next in the unit after. */
        const position = () => {
            // On small screens the scene covers the top, and sections are held below it.
            const top = wide.matches ? 0 : window.innerHeight * 0.46;
            const room = window.innerHeight - top;
            let at = 0;
            places.forEach((place, n) => {
                const passed = top + window.scrollY - place.top;
                if (passed < 0) return;
                const held = Math.max(place.height - room, 1);
                at =
                    passed <= held
                        ? 2 * n + passed / held
                        : 2 * n + 1 + clamp((passed - held) / room);
            });
            return at;
        };
        scrollFor.current = (at) => {
            const top = wide.matches ? 0 : window.innerHeight * 0.46;
            const room = window.innerHeight - top;
            const n = Math.floor(at / 2);
            const place = places[n]!;
            // Nothing is held when motion is off, so the start of the section is all there is.
            if (motion.matches || !tall.matches) return place.top - 56;
            const held = Math.max(place.height - room, 1);
            const within = at - 2 * n;
            return (
                place.top -
                top +
                held * Math.min(within, 1) +
                room * Math.max(within - 1, 0)
            );
        };
        /** The scene has nothing to move on to after the last section. */
        const progress = () => Math.min(position(), sections.length * 2 - 1);

        let frame = 0;
        const left: number[] = [];
        const animateText = () => {
            const at = position();
            sections.forEach((section, n) => {
                const { style } = section.firstElementChild as HTMLElement;
                // The old text is gone before the new text comes into view.
                // On large screens the last text leaves beside the scene, so it can stay.
                const stays = wide.matches && n === sections.length - 1;
                const held = motion.matches || !tall.matches || stays;
                const leave = held
                    ? 0
                    : clamp((at - 2 * n - 1) / (wide.matches ? 0.4 : 0.16));
                // Most of the time nothing changes, and then nothing is touched.
                if (leave === left[n]) return;
                left[n] = leave;
                style.opacity = leave ? String(1 - leave) : "";
                style.transform = leave ? `translateY(${leave * -2.5}rem)` : "";
            });
        };
        const schedule = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(animateText);
        };
        animateText();
        window.addEventListener("scroll", schedule, { passive: true });
        const resizing = new ResizeObserver(() => {
            measure();
            schedule();
        });
        resizing.observe(document.body);
        window.addEventListener("resize", schedule);

        // The font has to be there before it can be drawn on the blocks.
        void Promise.all([import("./scene"), document.fonts.ready])
            .then(([{ createScene }]) => {
                if (cancelled) return;
                reportLoaded(0.7);
                handle.current = createScene({
                    canvas: canvas.current!,
                    progress,
                    still: motion.matches,
                    onColumn: setColumn,
                    onTurn: () => setTurned(true),
                    opens: (face) => describe(face, null) !== null,
                    onOpen: openBlock,
                });
                if (ownNow.current) handle.current.setRequest(ownNow.current);
                handle.current.setDark(darkNow.current);
                return handle.current.ready
                    .then(() => {
                        reportLoaded(1);
                        return sceneGate.promise;
                    })
                    .then(() => {
                        if (cancelled) return;
                        setShown(true);
                        handle.current?.enter();
                    });
            })
            // Without WebGL the text stands on its own.
            .catch((error: unknown) => {
                reportLoaded(1);
                console.warn(
                    "[diffly] The homepage scene could not start",
                    error,
                );
            });

        return () => {
            cancelled = true;
            cancelAnimationFrame(frame);
            window.removeEventListener("scroll", schedule);
            window.removeEventListener("resize", schedule);
            resizing.disconnect();
            handle.current?.dispose();
            handle.current = null;
        };
    }, [openBlock]);

    return (
        <div
            ref={root}
            className="relative"
        >
            {/* On large screens the scene lies behind the whole story and leaves with it. On small ones it sits above the text. */}
            <div className="contents lg:absolute lg:inset-0 lg:block">
                <div className="sticky top-0 z-10 hidden h-[46dvh] pt-14 tall:block motion-reduce:bg-bg lg:z-0 lg:h-dvh lg:pt-0 lg:pr-14 lg:pl-[42%] xl:pr-44 motion-reduce:lg:bg-transparent">
                    <canvas
                        ref={canvas}
                        aria-hidden
                        className={cn(
                            // Sideways a finger turns the scene, up and down it still scrolls the page.
                            "block size-full cursor-grab touch-pan-y transition-opacity duration-700 select-none data-dragging:cursor-grabbing",
                            shown ? "opacity-100" : "opacity-0",
                        )}
                    />
                    {shown && (
                        <p
                            aria-hidden
                            className={cn(
                                "pointer-events-none absolute inset-x-0 bottom-1 flex justify-center text-sm text-muted transition-opacity duration-500 lg:bottom-8 lg:pr-14 lg:pl-[42%] xl:pr-44",
                                turned && "opacity-0",
                            )}
                        >
                            <span className="rise-in flex items-center gap-2 [animation-delay:1.5s]">
                                <Rotate3d className="size-4" />
                                Drag to turn, click a block to open it
                            </span>
                        </p>
                    )}
                </div>
            </div>

            <Chapter
                name="Overview"
                first
            >
                <h1 className="text-[clamp(2.75rem,6vw,5.5rem)] leading-[0.98] font-semibold tracking-[-0.045em] text-balance">
                    <Telegram>Every change, under control.</Telegram>
                </h1>
                <Lead>
                    Diffly is one place for every request to change a website:
                    who asked for it, who did the work and how long it took.
                </Lead>
                <div className="mt-8">
                    <div className="rise-in">
                        <EntryLink large />
                    </div>
                </div>
            </Chapter>

            <Chapter name="Inbox">
                <Title>
                    Requests come from everywhere. They land in one inbox.
                </Title>
                <Lead spare>
                    Record a request from any source, or import it from Gmail.
                    Each one waits as a draft until an admin or project manager
                    has checked it.
                </Lead>
                <ul className="mt-6 hidden flex-wrap gap-x-5 gap-y-2 text-base text-muted sm:flex">
                    {Object.values(SOURCE_LABELS).map((label, index) => (
                        <li key={label}>
                            <Telegram delay={0.9 + index * 0.07}>
                                {label}
                            </Telegram>
                        </li>
                    ))}
                </ul>
                <TryIt onSend={send} />
            </Chapter>

            <Chapter name="Status">
                <Title>Always know where a change stands.</Title>
                <Lead>
                    Every request has a status, a priority, the people working
                    on it and the hours they logged.
                </Lead>
                <ol className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-base">
                    {BOARD_STATUSES.map((status, index) => (
                        <li
                            key={status}
                            className={cn(
                                "transition-colors duration-300",
                                index === column ? "text-accent" : "text-muted",
                            )}
                        >
                            <Telegram delay={0.7 + index * 0.07}>
                                {STATUS_LABELS[status]}
                            </Telegram>
                        </li>
                    ))}
                </ol>
                {own && (
                    <p className="mt-5 max-w-[30rem] text-base text-pretty break-words">
                        <span className="text-muted">Yours is {OWN_ID}: </span>
                        {own}
                    </p>
                )}
            </Chapter>

            <Chapter name="Change chain">
                <Title>
                    When the same thing changes again, you see the whole chain.
                </Title>
                <Lead>
                    A new change to finished work becomes a follow-up, linked to
                    the requests before it. Open any one of them to see how the
                    feature got here.
                </Lead>
                <ol className="mt-6 flex max-w-[30rem] flex-wrap gap-2 sm:mt-8">
                    {CHAIN.map(({ id, nth, lines }, index) => (
                        <li key={id}>
                            <Button
                                data-opens-block
                                aria-expanded={openFace === `feature:${index}`}
                                aria-label={`${nth} change: ${lines.join(" ")}`}
                                className="aria-expanded:border-accent aria-expanded:text-accent"
                                onClick={(event) => {
                                    // Beside the whole row, so the other buttons stay in reach.
                                    const row = event.currentTarget
                                        .closest("ol")!
                                        .lastElementChild!.getBoundingClientRect();
                                    openBlock(
                                        openFace === `feature:${index}`
                                            ? null
                                            : `feature:${index}`,
                                        row.right,
                                        row.top,
                                    );
                                }}
                            >
                                {nth}
                            </Button>
                        </li>
                    )).reverse()}
                </ol>
            </Chapter>

            <Chapter name="Reports">
                <Title>See what repeated changes cost.</Title>
                <Lead spare>
                    Reports add up the hours spent on repeats, and show which
                    pages, projects and departments change most, month by month.
                </Lead>
                <Cost onChange={(scale) => handle.current?.setCost(scale)} />
            </Chapter>
            {open && (
                <BlockDetail
                    open={open}
                    onClose={closeBlock}
                />
            )}
        </div>
    );
}

function Chapter({
    name,
    first,
    children,
}: {
    name: SectionName;
    first?: boolean;
    children: ReactNode;
}) {
    return (
        <section
            data-section={name}
            data-held
            className={cn(
                // Lets the scene behind be dragged beside the text.
                "pointer-events-none relative mx-auto max-w-[1600px] px-5 sm:px-10",
                first
                    ? "tall:motion-safe:h-[100dvh] tall:motion-safe:lg:h-[160dvh]"
                    : "tall:motion-safe:h-[150dvh] tall:motion-safe:lg:h-[230dvh]",
            )}
        >
            <div className="flex items-center py-16 tall:sticky tall:top-[46dvh] tall:min-h-[54dvh] tall:py-6 tall:lg:top-0 tall:lg:min-h-dvh">
                <div
                    className={cn(
                        "pointer-events-auto w-full",
                        first ? "lg:max-w-[44%]" : "max-w-xl lg:max-w-[36%]",
                    )}
                >
                    {children}
                </div>
            </div>
        </section>
    );
}

const Title = ({ children }: { children: string }) => (
    <h2 className="text-[clamp(1.75rem,3.2vw,3rem)] leading-[1.06] font-semibold tracking-[-0.035em] text-balance">
        <Telegram>{children}</Telegram>
    </h2>
);

/** Follows its title. A `spare` one makes room on short phones, where the controls below it matter more. */
const Lead = ({ spare, children }: { spare?: boolean; children: string }) => (
    <p
        className={cn(
            "mt-5 max-w-[34rem] text-[1.0625rem] leading-relaxed text-pretty",
            spare &&
                "[@media(max-width:63.99rem)_and_(max-height:46rem)]:hidden",
        )}
    >
        <Telegram
            delay={0.45}
            by="word"
        >
            {children}
        </Telegram>
    </p>
);
