"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { useT } from "~/i18n/use-t";
import {
  createContext,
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

export function ResponsiveDialog({
  open,
  onOpenChange,
  onOpenChangeComplete,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Runs once the open or close animation has finished. */
  onOpenChangeComplete?: (open: boolean) => void;
  children: ReactNode;
}) {
  // Unknown while hydrating: nothing is open then, so a dialog is fine.
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const Root = phone ? Drawer : Dialog;
  return (
    <PhoneContext.Provider value={phone}>
      <Root
        open={open}
        onOpenChange={(next) => onOpenChange(next)}
        onOpenChangeComplete={onOpenChangeComplete}
        {...(phone && { showSwipeHandle: true })}
      >
        {children}
      </Root>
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
  return phone ? (
    <DrawerContent
      className={cn("pb-[env(safe-area-inset-bottom)]", className)}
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
  const t = useT("common");
  const Title = phone ? DrawerTitle : DialogTitle;
  const Description = phone ? DrawerDescription : DialogDescription;
  const Close = phone ? DrawerClose : DialogClose;
  return (
    <div className="border-border flex shrink-0 items-center gap-3 border-b py-2 ps-5 pe-2 max-sm:pt-0">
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
        <div className="-me-3 flex shrink-0 items-center gap-2">{actions}</div>
      )}
      <Close render={<Button variant="icon" aria-label={t("close")} />}>
        <Icon icon={Cancel01Icon} />
      </Close>
    </div>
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
 * small muted note. */
export function ResponsiveDialogFooter({
  note,
  children,
}: {
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="border-border flex shrink-0 flex-col gap-2.5 border-t px-5 pt-4 pb-5 [&>[data-slot=button]]:w-full">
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
