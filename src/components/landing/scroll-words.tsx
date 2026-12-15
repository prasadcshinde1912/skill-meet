import * as React from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Splits a heading into word spans so `ScrollExperience` can light them up as
 * the section travels through the viewport. The text stays in the normal
 * accessibility tree; only opacity, transform and filter are animated.
 */
export function ScrollWords({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const words = text.split(/\s+/).filter(Boolean);

  return (
    <span data-scroll-words className={cn("inline", className)}>
      {words.map((word, index) => (
        <React.Fragment key={`${word}-${index}`}>
          <span className="scroll-word inline-block">{word}</span>
          {index < words.length - 1 ? " " : null}
        </React.Fragment>
      ))}
    </span>
  );
}
