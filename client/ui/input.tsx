import { Input as InputPrimitive } from "@base-ui/react/input";
import type * as React from "react";

import { cn } from "~/lib/utils";

/** Grey-filled, no border until focus (PRD §14.7); 16px text on phones so
 * iOS doesn't zoom (§14.4). */
const fieldClass =
  "w-full min-w-0 rounded-lg border border-transparent bg-input px-3.5 text-base text-foreground outline-none transition-[background-color,border-color,box-shadow] duration-200 placeholder:text-faint focus-visible:border-foreground focus-visible:bg-background aria-invalid:border-brand disabled:cursor-not-allowed disabled:text-faint sm:text-sm";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(fieldClass, "h-11", className)}
      {...props}
    />
  );
}

export { fieldClass, Input };
