"use client";

import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

const graphemeSegmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

type RotatingTextProps = {
  texts: string[];
  rotationInterval?: number;
  className?: string;
};

/**
 * A compact adaptation of React Bits' RotatingText. Characters leave upward
 * and enter from below with a staggered spring, while screen readers receive
 * one stable description instead of every animation frame.
 */
export function RotatingText({ texts, rotationInterval = 2800, className }: RotatingTextProps) {
  const [index, setIndex] = useState(0);
  const reduceMotion = useReducedMotion();
  const activeIndex = texts.length > 0 ? index % texts.length : 0;
  const currentText = texts[activeIndex] ?? "";
  const words = currentText.split(" ").map((word) => Array.from(graphemeSegmenter.segment(word), ({ segment }) => segment));
  const characterOffset = (wordIndex: number) =>
    words.slice(0, wordIndex).reduce((total, word) => total + word.length, 0);

  useEffect(() => {
    if (reduceMotion || texts.length < 2) return;

    const interval = window.setInterval(() => {
      setIndex((current) => (current + 1) % texts.length);
    }, rotationInterval);

    return () => window.clearInterval(interval);
  }, [reduceMotion, rotationInterval, texts.length]);

  if (texts.length === 0) return null;

  return (
    <MotionConfig reducedMotion="user">
      <span
        className={cn("inline-flex flex-wrap items-baseline", className)}
        aria-label={`I'm a ${texts.join(" or ")}`}
      >
        <span aria-hidden="true">I&apos;m a&nbsp;</span>
        <span className="relative inline-flex overflow-hidden align-baseline" aria-hidden="true">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={activeIndex} className="inline-flex whitespace-pre">
              {words.map((word, wordIndex) => (
                <span key={wordIndex} className="inline-flex">
                  {word.map((character, characterIndex) => {
                    const delay = (characterOffset(wordIndex) + characterIndex) * 0.025;

                    return (
                      <motion.span
                        key={`${character}-${characterIndex}`}
                        className="inline-block"
                        initial={{ y: "100%", opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: "-120%", opacity: 0 }}
                        transition={{ type: "spring", damping: 30, stiffness: 400, delay }}
                      >
                        {character}
                      </motion.span>
                    );
                  })}
                  {wordIndex < words.length - 1 ? <span>&nbsp;</span> : null}
                </span>
              ))}
            </motion.span>
          </AnimatePresence>
        </span>
      </span>
    </MotionConfig>
  );
}
