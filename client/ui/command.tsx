"use client";

import { Search01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Command as CommandPrimitive } from "cmdk";
import type * as React from "react";

import { cn } from "~/lib/utils";

import { Icon } from "./icon";

// Searchable or many values → `Popover` + `Command` (PRD §14.6).

function Command({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn(
        "bg-popover text-popover-foreground flex size-full flex-col overflow-hidden",
        className,
      )}
      {...props}
    />
  );
}

/** The search field: grey fill, 38px (40px on phones), like a filter row. */
function CommandInput({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div
      data-slot="command-input-wrapper"
      className="bg-input text-muted-foreground has-focus-visible:border-foreground has-focus-visible:bg-background m-0.5 mb-1 flex h-10 items-center gap-2 rounded-lg border border-transparent px-3 transition-colors duration-200 sm:h-[38px]"
    >
      <Icon icon={Search01Icon} size={18} />
      <CommandPrimitive.Input
        data-slot="command-input"
        className={cn(
          "text-foreground placeholder:text-faint w-full bg-transparent text-base outline-none sm:text-sm",
          className,
        )}
        {...props}
      />
    </div>
  );
}

function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn(
        "max-h-72 scroll-py-1 overflow-x-hidden overflow-y-auto outline-none",
        className,
      )}
      {...props}
    />
  );
}

function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className={cn(
        "text-muted-foreground py-6 text-center text-sm",
        className,
      )}
      {...props}
    />
  );
}

function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        "text-foreground **:[[cmdk-group-heading]]:text-faint overflow-hidden **:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium",
        className,
      )}
      {...props}
    />
  );
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn("bg-border -mx-1.5 my-1.5 h-px", className)}
      {...props}
    />
  );
}

/** A 40px row. Pass `checked` for multi-select: the Tick02 stays mounted
 * and fades in, so the row never shifts. */
function CommandItem({
  className,
  children,
  checked,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item> & {
  checked?: boolean;
}) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      data-checked={checked}
      className={cn(
        "group/item relative flex h-10 cursor-pointer items-center gap-2 rounded-lg ps-2.5 pe-9 text-sm outline-none select-none",
        "data-[disabled=true]:text-faint data-[selected=true]:bg-muted transition-colors duration-150 data-[checked=true]:font-medium data-[disabled=true]:cursor-not-allowed",
        className,
      )}
      {...props}
    >
      {children}
      {checked !== undefined && (
        <Icon
          icon={Tick02Icon}
          size={18}
          className="text-brand absolute end-2.5 scale-75 opacity-0 transition-[opacity,scale] duration-200 group-data-[checked=true]/item:scale-100 group-data-[checked=true]/item:opacity-100"
        />
      )}
    </CommandPrimitive.Item>
  );
}

export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
};
