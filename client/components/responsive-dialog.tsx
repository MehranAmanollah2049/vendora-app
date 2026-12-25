"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { useT } from "~/i18n/use-t";
import {
  createContext,
  memo,
  useContext,
  type ComponentProps,
  type ReactNode,
} from "react";

import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "~/ui/drawer";
import { Icon } from "~/ui/icon";

// Every dialog in the app (PRD §14.7): a centered 480px dialog on desktop,
// a bottom sheet with a grab handle on phones, from one markup. Anatomy:
// header (title + ×, hairline under) · scrolling body · footer (hairline
// above, one full-width primary button, optional note). Ported from
// inventory-app's `responsive-dialog`.

const PhoneContext = createContext(false);
/** A full-screen phone dialog (PRD §14.4). */
const FullContext = createContext(false);

/** The dialog's content as it was last open: while it closes, nothing the
 * page changes (a cleared selection, a reset mode) reaches it, so it leaves
 * exactly as it was (owner, 2026-12-25). State inside it still updates. */
const Held = memo(
  function Held({ children }: { open: boolean; children: ReactNode }) {
    return children;
  },
  (_, next) => !next.open,
);

export function ResponsiveDialog({
  open,
  onOpenChange,
  onOpenChangeComplete,
  full = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Runs once the open or close animation has finished. */
  onOpenChangeComplete?: (open: boolean) => void;
  /** Phones: the whole screen instead of a bottom sheet, the × first. */
  full?: boolean;
  children: ReactNode;
}) {
  // Unknown while hydrating: nothing is open then, so a dialog is fine.
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const Root = phone ? Drawer : Dialog;
  return (
    <PhoneContext.Provider value={phone}>
      <FullContext.Provider value={phone && full}>
        <Root
          open={open}
          onOpenChange={(next) => onOpenChange(next)}
          onOpenChangeComplete={onOpenChangeComplete}
          {...(phone && { showSwipeHandle: !full })}
        >
          <Held open={open}>{children}</Held>
        </Root>
      </FullContext.Provider>
    </PhoneContext.Provider>
  );
}

export function ResponsiveDialogContent({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const phone = useContext(PhoneContext);
  const full = useContext(FullContext);
  return phone ? (
    <DrawerContent
      className={cn(
        "pb-[env(safe-area-inset-bottom)]",
        full && [
          "h-dvh pt-[env(safe-area-inset-top)] data-[swipe-axis=y]:[--drawer-content-max-height:100dvh] data-[swipe-direction=down]:rounded-t-none",
          // A sheet over it (a long select) only dims it: no shrinking behind.
          "[--peek:0px] [--stack-step:0] data-[swipe-axis=y]:data-nested-drawer-open:h-dvh data-nested-drawer-open:[&>*]:opacity-100!",
        ],
        className,
      )}
    >
      {children}
    </DrawerContent>
  ) : (
    <DialogContent className={className}>{children}</DialogContent>
  );
}

/** Title (16px/600, 15px on phones) on the start side, the close × on the end side. */
export function ResponsiveDialogHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Beside the ×. */
  actions?: ReactNode;
}) {
  const phone = useContext(PhoneContext);
  const full = useContext(FullContext);
  const t = useT("common");
  const Title = phone ? DrawerTitle : DialogTitle;
  const Description = phone ? DrawerDescription : DialogDescription;
  const Close = phone ? DrawerClose : DialogClose;
  const close = (
    <Close render={<Button variant="icon" aria-label={t("close")} />}>
      <Icon icon={Cancel01Icon} />
    </Close>
  );
  return (
    <div
      className={cn(
        "border-border flex shrink-0 items-center border-b",
        full ? "h-14 gap-1 ps-1 pe-4" : "gap-3 py-2 ps-5 pe-2 max-sm:pt-0",
      )}
    >
      {full && close}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-1.5">
        <Title
          className={cn(
            "font-display text-foreground font-semibold",
            phone ? "text-[15px]" : "text-base",
          )}
        >
          {title}
        </Title>
        {description && (
          <Description className="text-muted-foreground text-[13px]">
            {description}
          </Description>
        )}
      </div>
      {actions && (
        // Right up to the ×, so a title still fits beside them at 360px.
        <div
          className={cn("flex shrink-0 items-center gap-2", !full && "-me-3")}
        >
          {actions}
        </div>
      )}
      {!full && close}
    </div>
  );
}

/** For a dialog that starts with something else than the header. */
export function ResponsiveDialogTitle(
  props: ComponentProps<typeof DialogTitle>,
) {
  return useContext(PhoneContext) ? (
    <DrawerTitle {...(props as ComponentProps<typeof DrawerTitle>)} />
  ) : (
    <DialogTitle {...props} />
  );
}

/** Scrolls when the content is taller than the dialog. */
export function ResponsiveDialogBody({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Pinned under the body: one full-width primary button, then an optional
 * small muted note. `confirm`: "Delete?" and the like, where a desktop shows
 * both buttons small, side by side at the end, the first one last. */
export function ResponsiveDialogFooter({
  note,
  confirm = false,
  children,
}: {
  note?: ReactNode;
  confirm?: boolean;
  children: ReactNode;
}) {
  const phone = useContext(PhoneContext);
  const full = useContext(FullContext);
  return (
    <div
      className={cn(
        "border-border flex shrink-0 gap-2.5 border-t",
        confirm && !phone
          ? "flex-row-reverse [&>[data-slot=button]]:h-10 [&>[data-slot=button]]:px-4 [&>[data-slot=button]]:text-sm"
          : "flex-col [&>[data-slot=button]]:w-full",
        full ? "px-4 pt-3 pb-4" : "px-5 pt-4 pb-5",
      )}
    >
      {children}
      {note && (
        <p className="text-faint text-center text-xs leading-4">{note}</p>
      )}
    </div>
  );
}

/** Closes the dialog or the drawer, whichever is showing. */
export function ResponsiveDialogClose(
  props: ComponentProps<typeof DialogClose>,
) {
  const phone = useContext(PhoneContext);
  return phone ? (
    <DrawerClose {...(props as ComponentProps<typeof DrawerClose>)} />
  ) : (
    <DialogClose {...props} />
  );
}
