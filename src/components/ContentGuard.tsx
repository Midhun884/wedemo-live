/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

"use client";

import { useEffect, useState } from "react";

import { BRAND_LOGO_COMPACT_SRC } from "@/lib/brand";

/**
 * Client-side content guard and deterrent: blocks the right-click context
 * menu, common developer-tools / view-source / save shortcuts, image dragging
 * and copying outside form fields, and covers the page with a notice while
 * developer tools appear to be open. Browser-delivered code can never be fully
 * hidden — these measures only deter casual inspection and copying.
 */
export function ContentGuard() {
  const [devtoolsOpen, setDevtoolsOpen] = useState(false);

  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      const element = target as HTMLElement | null;
      if (!element || typeof element.tagName !== "string") return false;
      return (
        element.tagName === "INPUT" ||
        element.tagName === "TEXTAREA" ||
        element.isContentEditable
      );
    };

    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;
      const blocked =
        event.key === "F12" ||
        (mod && event.shiftKey && ["i", "j", "c", "k"].includes(key)) ||
        (mod && key === "u") ||
        (mod && key === "s");
      if (blocked) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const handleDragStart = (event: DragEvent) => {
      event.preventDefault();
    };

    const handleCopy = (event: ClipboardEvent) => {
      if (!isEditable(event.target)) event.preventDefault();
    };

    const handleSelectStart = (event: Event) => {
      if (!isEditable(event.target)) event.preventDefault();
    };

    document.addEventListener("contextmenu", handleContextMenu, true);
    document.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("dragstart", handleDragStart, true);
    document.addEventListener("copy", handleCopy, true);
    document.addEventListener("cut", handleCopy, true);
    document.addEventListener("selectstart", handleSelectStart, true);

    // Docked dev tools shrink the viewport relative to the browser window; an
    // open debugger also pauses this probe long enough to register.
    let detected = false;
    const probe = () => {
      const widthGap = window.outerWidth - window.innerWidth;
      const heightGap = window.outerHeight - window.innerHeight;
      let paused = false;
      try {
        const started = performance.now();
        debugger;
        paused = performance.now() - started > 140;
      } catch {
        paused = false;
      }
      const open =
        widthGap > 170 ||
        (heightGap > 230 && window.innerWidth > 700) ||
        paused;
      if (open !== detected) {
        detected = open;
        setDevtoolsOpen(open);
      }
    };
    const timer = window.setInterval(probe, 1200);
    probe();

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("contextmenu", handleContextMenu, true);
      document.removeEventListener("keydown", handleKeyDown, true);
      document.removeEventListener("dragstart", handleDragStart, true);
      document.removeEventListener("copy", handleCopy, true);
      document.removeEventListener("cut", handleCopy, true);
      document.removeEventListener("selectstart", handleSelectStart, true);
    };
  }, []);

  if (!devtoolsOpen) return null;

  return (
    <div
      role="alertdialog"
      aria-label="Developer tools disabled"
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-5 bg-[#0b0b0e]/97 px-6 text-center text-white backdrop-blur-2xl"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={BRAND_LOGO_COMPACT_SRC}
        alt="JEZT Technologies"
        draggable={false}
        className="h-11 w-auto select-none object-contain"
      />
      <div>
        <p className="font-display text-[22px] font-medium leading-tight tracking-[-0.02em] sm:text-[26px]">
          Developer tools are disabled
        </p>
        <p className="mx-auto mt-2 max-w-[430px] text-[13.5px] leading-[1.6] text-white/70">
          This is a proprietary JEZT Technologies demo. Close the developer
          tools window or panel to continue.
        </p>
      </div>
    </div>
  );
}
