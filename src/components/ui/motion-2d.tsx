"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface Reveal2DProps extends React.HTMLAttributes<HTMLDivElement> {
  direction?: "up" | "left" | "right" | "scale";
  delay?: number;
}

/**
 * Pure 2D scroll-triggered spring reveal container.
 * Uses IntersectionObserver so sections animate smoothly as they enter view,
 * with an immediate fallback if IntersectionObserver is unavailable.
 */
export function Reveal2D({
  direction = "up",
  delay = 0,
  className,
  style,
  children,
  ...props
}: Reveal2DProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            obs.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -32px 0px" }
    );

    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const hiddenTransform =
    direction === "left"
      ? "-translate-x-7 opacity-0"
      : direction === "right"
      ? "translate-x-7 opacity-0"
      : direction === "scale"
      ? "scale-[0.94] translate-y-4 opacity-0"
      : "translate-y-7 scale-[0.98] opacity-0";

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: `${delay}ms`,
        ...style,
      }}
      className={cn(
        "transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform",
        visible
          ? "translate-x-0 translate-y-0 scale-100 opacity-100"
          : hiddenTransform,
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

interface SpotlightSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  magnetic?: boolean;
}

/**
 * Pure 2D cursor-tracking spotlight + optional subtle magnetic 2D pull.
 */
export function SpotlightSurface({
  magnetic = false,
  className,
  style,
  onMouseMove,
  onMouseLeave,
  children,
  ...props
}: SpotlightSurfaceProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    const el = ref.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      el.style.setProperty("--mx", `${x}px`);
      el.style.setProperty("--my", `${y}px`);
      if (magnetic) {
        const dx = ((x - rect.width / 2) / (rect.width / 2)) * 4;
        const dy = ((y - rect.height / 2) / (rect.height / 2)) * 4;
        el.style.setProperty("--tx", `${dx.toFixed(2)}px`);
        el.style.setProperty("--ty", `${(dy - 7).toFixed(2)}px`);
      }
    }
    onMouseMove?.(e);
  }

  function handleLeave(e: React.MouseEvent<HTMLDivElement>) {
    const el = ref.current;
    if (el && magnetic) {
      el.style.setProperty("--tx", "0px");
      el.style.setProperty("--ty", "0px");
    }
    onMouseLeave?.(e);
  }

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={
        magnetic
          ? {
              transform: "translate3d(var(--tx, 0px), var(--ty, 0px), 0)",
              ...style,
            }
          : style
      }
      className={cn("oz-spotlight", className)}
      {...props}
    >
      {children}
    </div>
  );
}