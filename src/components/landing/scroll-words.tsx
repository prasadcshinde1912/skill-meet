import * as React from "react";
import { cn } from "@/lib/utils/cn";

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
          <span className="word-mask">
            <span className="scroll-word">{word}</span>
          </span>
          {index < words.length - 1 ? " " : null}
        </React.Fragment>
      ))}
    </span>
  );
}
