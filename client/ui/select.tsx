"use client";

import { Select as SelectPrimitive } from "@base-ui/react/select";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { cn } from "~/lib/utils";

import { Icon } from "./icon";

// One value → `Select` (PRD §14.6). The list renders in a portal, so a
// dialog or an `overflow: hidden` card never clips it, and flips up when
// there's no room below.

const Select = SelectPrimitive.Root;

function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn("scroll-my-1 p-1", className)}
      {...props}
    />
  );
}

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn("flex flex-1 truncate text-start", className)}
      {...props}
    />
  );
}

/** The trigger's look, shared with the phone sheet's trigger
 * (`ResponsiveSelect`). */
const selectTriggerClass = cn(
  "group/select bg-input text-foreground flex w-full items-center justify-between gap-2 rounded-lg border border-transparent ps-3.5 pe-2.5 text-base whitespace-nowrap outline-none select-none sm:text-sm",
  "focus-visible:border-foreground data-popup-open:border-foreground data-popup-open:bg-background transition-[background-color,border-color] duration-200",
  "data-placeholder:text-faint data-disabled:text-faint aria-invalid:border-brand data-disabled:cursor-not-allowed",
  "data-[size=md]:h-11 data-[size=sm]:h-10 sm:data-[size=sm]:h-[38px]",
);

/** Grey-filled like the inputs. `sm` is 38px (filter rows), 40px on
 * phones; `md` is the 44px form field. */
function SelectTrigger({
  className,
  size = "md",
  children,
  ...props
}: SelectPrimitive.Trigger.Props & { size?: "sm" | "md" }) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(selectTriggerClass, className)}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon className="text-muted-foreground flex transition-transform duration-200 group-data-popup-open/select:rotate-180">
        <Icon icon={ArrowDown01Icon} size={18} />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  className,
  children,
  side = "bottom",
  sideOffset = 6,
  align = "start",
  alignOffset = 0,
  alignItemWithTrigger = false,
  ...props
}: SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger"
  >) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        alignItemWithTrigger={alignItemWithTrigger}
        collisionPadding={8}
        className="isolate z-50"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(
            "bg-popover text-popover-foreground shadow-float relative isolate z-50 max-h-(--available-height) w-(--anchor-width) min-w-40 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-xl p-1.5 outline-none",
            "transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-[.97] data-ending-style:opacity-0 data-starting-style:scale-[.97] data-starting-style:opacity-0",
            className,
          )}
          {...props}
        >
          <SelectPrimitive.ScrollUpArrow className="bg-popover text-muted-foreground top-0 z-10 flex w-full justify-center py-1">
            <Icon icon={ArrowUp01Icon} size={16} />
          </SelectPrimitive.ScrollUpArrow>
          <SelectPrimitive.List>{children}</SelectPrimitive.List>
          <SelectPrimitive.ScrollDownArrow className="bg-popover text-muted-foreground bottom-0 z-10 flex w-full justify-center py-1">
            <Icon icon={ArrowDown01Icon} size={16} />
          </SelectPrimitive.ScrollDownArrow>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn("text-faint px-2.5 py-1.5 text-xs font-medium", className)}
      {...props}
    />
  );
}

/** A 40px row; the Tick02 stays mounted and fades in, so selecting never
 * shifts the row (PRD §12.4). */
function SelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "group/item relative flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg ps-2.5 pe-9 text-sm outline-none select-none",
        "data-highlighted:bg-muted data-disabled:text-faint transition-colors duration-150 data-disabled:cursor-not-allowed data-selected:font-medium",
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="flex flex-1 items-center gap-2 truncate">
        {children}
      </SelectPrimitive.ItemText>
      <Icon
        icon={Tick02Icon}
        size={18}
        className="text-brand pointer-events-none absolute end-2.5 scale-75 opacity-0 transition-[opacity,scale] duration-200 group-data-selected/item:scale-100 group-data-selected/item:opacity-100"
      />
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: SelectPrimitive.Separator.Props) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn(
        "bg-border pointer-events-none -mx-1.5 my-1.5 h-px",
        className,
      )}
      {...props}
    />
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  selectTriggerClass,
};
