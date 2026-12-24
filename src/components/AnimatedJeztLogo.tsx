/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

"use client";

import { useEffect, useRef } from "react";

import { JEZT_LOGO_SVG } from "@/lib/jeztLogoSvg";

/**
 * The vector JEZT Technologies logo with its wake-up intro animation on a
 * continuous loop: the robot wakes alone, looks around, slides left, the JEZT
 * wordmark and TECHNOLOGIES tagline reveal, the finished logo holds with a
 * couple of blinks, then the intro restarts. With prefers-reduced-motion the
 * complete logo is shown statically.
 */
export function AnimatedJeztLogo({ className = "" }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const logo = host.querySelector<SVGSVGElement>("#jezt-logo");
    if (!logo) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const active = new Set<Animation>();
    const timers = new Set<number>();
    let cancelled = false;

    const byId = (id: string) => logo.querySelector<SVGElement>(`#${id}`);

    const animate = (
      id: string,
      frames: Keyframe[],
      options: KeyframeAnimationOptions & { origin?: string },
    ) => {
      const element = byId(id);
      if (!element) return null;
      const { origin = "center", ...timing } = options;
      element.style.transformBox = "fill-box";
      element.style.transformOrigin = origin;
      const animation = element.animate(frames, {
        fill: "backwards",
        ...timing,
      });
      active.add(animation);
      animation.finished
        .then(() => active.delete(animation))
        .catch(() => active.delete(animation));
      return animation;
    };

    const reset = () => {
      active.forEach((animation) => animation.cancel());
      active.clear();
    };

    const blink = () => {
      if (reduced.matches) return;
      ["eye-left", "eye-right"].forEach((id) => {
        animate(
          id,
          [
            { transform: "scaleY(1)", offset: 0 },
            { transform: "scaleY(.08)", offset: 0.4 },
            { transform: "scaleY(.08)", offset: 0.6 },
            { transform: "scaleY(1)", offset: 1 },
          ],
          { duration: 340, easing: "ease-in-out" },
        );
      });
    };

    const playIntro = () => {
      reset();
      if (reduced.matches) return;
      // One shared clock keeps every reveal in order even when a cycle restarts.
      const start = document.timeline.currentTime;
      const pace = 0.5;
      const cue = (
        id: string,
        frames: Keyframe[],
        delay: number,
        duration: number,
        extra: KeyframeAnimationOptions & { origin?: string } = {},
      ) => {
        const animation = animate(id, frames, {
          delay: delay * pace,
          duration: duration * pace,
          easing: "cubic-bezier(.22,.75,.2,1)",
          ...extra,
        });
        if (animation) animation.startTime = start;
        return animation;
      };

      // Wake up alone in the center, look toward the wordmark, move into place.
      cue(
        "robot",
        [
          {
            transform: "translate(2125px, 55px) scale(.92)",
            offset: 0,
            easing: "cubic-bezier(.22,.75,.2,1)",
          },
          { transform: "translate(2125px, 0) scale(1)", offset: 0.18 },
          { transform: "translate(2125px, 0) rotate(0deg)", offset: 0.43 },
          { transform: "translate(2125px, -18px) rotate(-3deg)", offset: 0.51 },
          { transform: "translate(2125px, 0) rotate(2deg)", offset: 0.59 },
          {
            transform: "translate(2125px, 0) rotate(0deg)",
            offset: 0.66,
            easing: "cubic-bezier(.65,0,.2,1)",
          },
          { transform: "translate(-22px, 0)", offset: 0.94 },
          { transform: "translate(0, 0)", offset: 1 },
        ],
        0,
        3000,
        { easing: "linear" },
      );
      cue(
        "robot-badge",
        [
          { opacity: 0, filter: "brightness(.6)" },
          { opacity: 1, filter: "brightness(1)" },
        ],
        0,
        550,
      );
      const face = byId("robot-face");
      if (face) face.style.strokeDasharray = "3200";
      cue(
        "robot-face",
        [
          { opacity: 0, strokeDashoffset: 3200 },
          { opacity: 1, strokeDashoffset: 0 },
        ],
        250,
        800,
      );
      cue(
        "antenna-stem",
        [
          { opacity: 0, transform: "scaleY(0)" },
          { opacity: 1, transform: "scaleY(1)" },
        ],
        350,
        400,
        { origin: "center bottom" },
      );
      cue(
        "antenna-tip",
        [
          {
            opacity: 0,
            transform: "scale(.3)",
            filter: "drop-shadow(0 0 0px #b8a4ff)",
          },
          {
            opacity: 1,
            transform: "scale(1.18)",
            filter: "drop-shadow(0 0 65px #b8a4ff)",
            offset: 0.6,
          },
          {
            opacity: 1,
            transform: "scale(1)",
            filter: "drop-shadow(0 0 0px #b8a4ff)",
          },
        ],
        550,
        700,
      );
      ["eye-left", "eye-right"].forEach((id, index) => {
        cue(
          id,
          [
            { opacity: 0, transform: "scaleY(.05)" },
            { opacity: 1, transform: "scaleY(1)" },
          ],
          820 + index * 100,
          420,
        );
        cue(
          id,
          [
            { transform: "scaleY(1)", offset: 0 },
            { transform: "scaleY(.07)", offset: 0.45 },
            { transform: "scaleY(1)", offset: 1 },
          ],
          1400,
          260,
          { fill: "none", easing: "ease-in-out" },
        );
        cue(
          id,
          [
            { transform: "translateX(0)" },
            { transform: "translateX(32px)", offset: 0.35 },
            { transform: "translateX(32px)", offset: 0.7 },
            { transform: "translateX(0)" },
          ],
          1800,
          1000,
          { fill: "none", easing: "ease-in-out" },
        );
      });
      cue(
        "robot-smile",
        [
          { opacity: 0, clipPath: "inset(0 0 100% 0)" },
          { opacity: 1, clipPath: "inset(0 0 0% 0)" },
        ],
        1120,
        650,
      );
      ["letter-j", "letter-e", "letter-z", "letter-t"].forEach((id, index) => {
        cue(
          id,
          [
            {
              opacity: 0,
              transform: "translateY(100px)",
              clipPath: "inset(0 0 100% 0)",
            },
            {
              opacity: 1,
              transform: "translateY(-12px)",
              clipPath: "inset(0 0 0% 0)",
              offset: 0.8,
            },
            {
              opacity: 1,
              transform: "translateY(0)",
              clipPath: "inset(0 0 0% 0)",
            },
          ],
          3100 + index * 540,
          500,
        );
      });
      cue(
        "tagline-rule",
        [
          { opacity: 0, transform: "scaleX(0)" },
          { opacity: 1, transform: "scaleX(1)" },
        ],
        5500,
        550,
        { origin: "left center" },
      );
      logo.querySelectorAll<SVGElement>("#tagline > path").forEach((element, index) => {
        cue(
          element.id,
          [
            { opacity: 0, transform: "translateY(40px)" },
            { opacity: 1, transform: "translateY(0)" },
          ],
          5650 + index * 60,
          320,
        );
      });
    };

    // Intro runs to the complete logo at 3.315 s, then holds with a couple of
    // blinks before the next loop starts (total cycle ~6.6 s).
    const INTRO_MS = 3315;
    const HOLD_MS = 3300;

    const clearTimers = () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };

    const later = (callback: () => void, ms: number) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        if (!cancelled && !reduced.matches) callback();
      }, ms);
      timers.add(timer);
    };

    const runCycle = () => {
      if (cancelled) return;
      if (reduced.matches) {
        reset();
        return;
      }
      playIntro();
      later(blink, INTRO_MS + 900);
      later(blink, INTRO_MS + 2200);
      later(runCycle, INTRO_MS + HOLD_MS);
    };

    const handleReducedChange = () => {
      clearTimers();
      reset();
      if (!reduced.matches) runCycle();
    };

    runCycle();
    reduced.addEventListener?.("change", handleReducedChange);

    return () => {
      cancelled = true;
      clearTimers();
      reset();
      reduced.removeEventListener?.("change", handleReducedChange);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={`animated-logo ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: JEZT_LOGO_SVG }}
    />
  );
}
