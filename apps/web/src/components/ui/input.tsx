import { cn } from "cn";
import type * as React from "react";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      data-slot="input"
      className={cn(
        "h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-[15px] placeholder:text-muted-foreground aria-invalid:bg-muted",
        className,
      )}
      {...props}
    />
  );
}
