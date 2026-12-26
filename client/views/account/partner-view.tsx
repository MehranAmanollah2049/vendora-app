"use client";

import {
  AlertCircleIcon,
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Store01Icon,
  Tick02Icon,
  UserShield01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { EmptyState } from "~/components/empty-state";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { appUrl } from "~/lib/app-url";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useMe } from "~/modules/auth/queries";
import { useErrorText } from "~/modules/auth/use-error-text";
import { SellerForm } from "~/modules/requests/components/seller-form";
import {
  COMMISSION,
  useCancelRequest,
  useMyRequests,
  useSendRequest,
} from "~/modules/requests/queries";
import type { MyStore, PartnerRequest } from "~/modules/requests/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { PanelPage } from "~/widgets/account-shell/panel-page";

const CARD =
  "bg-background flex flex-col gap-4 px-4 py-5 max-md:border-t-8 max-md:border-muted max-md:first:border-t-0 md:gap-[18px] md:rounded-2xl md:border md:border-border md:p-6";
const BOX: Record<Shown, string> = {
  pending: "bg-muted",
  approved: "bg-ok/10",
  rejected: "bg-brand-soft",
};
const TONE: Record<Shown, StatusTone> = {
  pending: "wait",
  approved: "ok",
  rejected: "danger",
};
type Shown = "pending" | "approved" | "rejected";
/** What a card shows: nothing sent yet, or the latest request's state. */
const stateOf = (request: PartnerRequest | null): Shown | "none" =>
  request && request.status !== "cancelled" ? request.status : "none";

/**
 * Become a partner (PRD §4.23, boards `AccountRequests`,
 * `MobileAccountRequests`): a card to become a seller and one to become an
 * admin, each with its live state (Pusher refreshes them, `useChannel`).
 */
export function PartnerView() {
  const t = useT("account.partner");
  const ts = useT("shell");
  const me = useMe().data;
  const query = useMyRequests();
  const state = query.isError
    ? "error"
    : query.data && me
      ? "ready"
      : "loading";

  return (
    <PanelPage
      title={ts("partner")}
      heading={
        <div className="flex min-h-11 items-center max-md:hidden">
          <div>
            <h1 className="text-[26px] font-bold">{ts("partner")}</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              {t("subtitle")}
            </p>
          </div>
        </div>
      }
    >
      <Swap id={state}>
        {state === "loading" && <CardsSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={Store01Icon}
            title={t("loadFailed")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "ready" && (
          <div className="flex flex-col md:gap-4 md:pt-5">
            {query.data!.store ? (
              <StoreCard
                store={query.data!.store}
                request={query.data!.closeStore}
              />
            ) : (
              <SellerCard request={query.data!.seller} />
            )}
            <AdminCard
              request={query.data!.admin}
              isAdmin={me!.role === "admin"}
            />
          </div>
        )}
      </Swap>
    </PanelPage>
  );
}

function SellerCard({ request }: { request: PartnerRequest | null }) {
  const t = useT("account.partner");
  const locale = useLocale() as Locale;
  const [form, setForm] = useState(false);
  const state = stateOf(request);
  const store = request?.store?.storeName ?? "";
  const open = () => setForm(true);

  return (
    <Card
      label={t("seller.title")}
      icon={Store01Icon}
      iconClass="bg-brand"
      text={t("seller.text")}
      state={state}
      action={
        state === "none" ? (
          <Button onClick={open}>{t("seller.start")}</Button>
        ) : state === "pending" ? (
          <CancelButton id={request!.id} />
        ) : state === "approved" ? (
          <PanelLink href="/seller">{t("seller.open")}</PanelLink>
        ) : (
          <Button onClick={open}>{t("again")}</Button>
        )
      }
      points={[
        t("seller.points.commission", {
          rate: formatNumber(COMMISSION, locale, { style: "percent" }),
        }),
        t("seller.points.earnings"),
        t("seller.points.store"),
      ]}
      box={
        state === "pending"
          ? [t("seller.pending", { store }), t("waiting")]
          : state === "approved"
            ? [t("seller.approved", { store }), t("seller.approvedText")]
            : state === "rejected"
              ? [t("rejected"), t("reason", { reason: request!.reason ?? "" })]
              : null
      }
    >
      <SellerForm open={form} onOpenChange={setForm} />
    </Card>
  );
}

/** A seller's store: its status, and asking an admin to close it (PRD §4.23). */
function StoreCard({
  store,
  request,
}: {
  store: MyStore;
  request: PartnerRequest | null;
}) {
  const t = useT("account.partner");
  const ts = useT("account.partner.store");
  const [asking, setAsking] = useState(false);
  const closing = stateOf(request);
  const name = store.name;
  // An open store shows as the green "approved" box; suspended as the red one.
  const state =
    closing !== "none"
      ? closing
      : store.status === "active"
        ? "approved"
        : "rejected";

  return (
    <Card
      label={ts("title")}
      icon={Store01Icon}
      iconClass="bg-brand"
      text={ts("text")}
      state={state}
      badge={
        closing === "pending"
          ? ts("statusClosing")
          : store.status === "active"
            ? ts("statusOpen")
            : ts("statusSuspended")
      }
      action={
        closing === "pending" ? (
          <CancelButton id={request!.id} />
        ) : (
          <div className="flex gap-2.5 [&>*]:max-md:flex-1">
            <Button variant="secondary" onClick={() => setAsking(true)}>
              {ts("close")}
            </Button>
            <PanelLink href="/seller">{t("seller.open")}</PanelLink>
          </div>
        )
      }
      points={[]}
      box={
        closing === "pending"
          ? [ts("pending", { store: name }), t("waiting")]
          : closing === "rejected"
            ? [ts("rejected"), t("reason", { reason: request!.reason ?? "" })]
            : store.status === "active"
              ? [
                  ts("open", { store: name }),
                  ts("openText", {
                    link: appUrl(`/stores/${store.slug}`).replace(
                      /^https?:\/\//,
                      "",
                    ),
                  }),
                ]
              : [ts("suspended", { store: name }), ts("suspendedText")]
      }
    >
      <AskCloseDialog open={asking} onClose={() => setAsking(false)} />
    </Card>
  );
}

function AdminCard({
  request,
  isAdmin,
}: {
  request: PartnerRequest | null;
  isAdmin: boolean;
}) {
  const t = useT("account.partner");
  const [asking, setAsking] = useState(false);
  // An admin made another way is done too.
  const state = isAdmin ? "approved" : stateOf(request);
  const ask = () => setAsking(true);

  return (
    <Card
      label={t("admin.title")}
      icon={UserShield01Icon}
      iconClass="bg-primary"
      text={t("admin.text")}
      state={state}
      action={
        state === "none" ? (
          <Button onClick={ask}>{t("admin.start")}</Button>
        ) : state === "pending" ? (
          <CancelButton id={request!.id} />
        ) : state === "approved" ? (
          <PanelLink href="/admin">{t("admin.open")}</PanelLink>
        ) : (
          <Button onClick={ask}>{t("again")}</Button>
        )
      }
      points={[
        t("admin.points.products"),
        t("admin.points.sellers"),
        t("admin.points.settings"),
      ]}
      box={
        state === "pending"
          ? [t("admin.pending"), t("waiting")]
          : state === "approved"
            ? [t("admin.approved"), t("admin.approvedText")]
            : state === "rejected"
              ? [t("rejected"), t("reason", { reason: request!.reason ?? "" })]
              : null
      }
    >
      <AskAdminDialog open={asking} onClose={() => setAsking(false)} />
    </Card>
  );
}

const BOX_ICON: Record<Shown, IconSvgElement> = {
  pending: Clock01Icon,
  approved: CheckmarkCircle02Icon,
  rejected: AlertCircleIcon,
};

function Card({
  label,
  icon,
  iconClass,
  text,
  state,
  badge,
  action,
  points,
  box,
  children,
}: {
  label: string;
  icon: IconSvgElement;
  iconClass: string;
  text: string;
  state: Shown | "none";
  /** The badge's text, when not the plain request status. */
  badge?: string;
  action: ReactNode;
  /** What it brings, shown until something is sent. */
  points: string[];
  /** The state box: its bold line and the text under it. */
  box: [string, string] | null;
  children: ReactNode;
}) {
  const t = useT("account.partner");
  return (
    <section aria-label={label} className={CARD}>
      <div className="grid grid-cols-[48px_minmax(0,1fr)] items-start gap-3.5 md:grid-cols-[56px_minmax(0,1fr)_auto] md:items-center md:gap-5">
        <span
          className={cn(
            "grid size-12 place-items-center rounded-[14px] text-white md:size-14 md:rounded-2xl",
            iconClass,
          )}
        >
          <Icon icon={icon} size={24} />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[17px] font-bold md:text-[19px]">{label}</h2>
            {state !== "none" && (
              <StatusBadge tone={TONE[state]} live={state === "pending"}>
                {badge ?? t(`status.${state}`)}
              </StatusBadge>
            )}
          </div>
          <p className="text-muted-foreground text-[13px] leading-normal md:text-sm">
            {text}
          </p>
        </div>
        <div className="col-span-full flex md:col-span-1 [&>*]:max-md:flex-1">
          {action}
        </div>
      </div>
      <Swap id={state}>
        {state === "none" ? (
          <ul className="border-border flex flex-col gap-2 border-t pt-3.5 md:flex-row md:flex-wrap md:gap-x-7 md:gap-y-2.5 md:pt-4">
            {points.map((point) => (
              <li
                key={point}
                className="text-foreground/80 flex items-start gap-2 text-sm leading-[1.45]"
              >
                <Icon
                  icon={Tick02Icon}
                  size={16}
                  className="text-ok mt-px shrink-0"
                />
                {point}
              </li>
            ))}
          </ul>
        ) : (
          box && (
            <div
              role="status"
              className={cn(
                "text-foreground/80 flex flex-col gap-2.5 rounded-xl px-4 py-3.5 text-sm leading-normal",
                BOX[state],
              )}
            >
              <div className="flex items-center gap-2">
                <Icon icon={BOX_ICON[state]} size={18} className="shrink-0" />
                <b className="text-foreground font-semibold">{box[0]}</b>
              </div>
              <span className="wrap-anywhere">{box[1]}</span>
            </div>
          )
        )}
      </Swap>
      {children}
    </section>
  );
}

function PanelLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className={buttonVariants({ variant: "primary" })}>
      {children}
      <Icon icon={ArrowRight01Icon} size={18} className="rtl:-scale-x-100" />
    </Link>
  );
}

function CancelButton({ id }: { id: string }) {
  const t = useT("account.partner");
  const errorText = useErrorText();
  const cancel = useCancelRequest();
  return (
    <Button
      variant="secondary"
      loading={cancel.isPending}
      onClick={() =>
        cancel.mutate(id, {
          onSuccess: () => toast.success(t("cancelled")),
          onError: (error) =>
            toast.error(errorText(error), { duration: TOAST_MS.error }),
        })
      }
    >
      {t("cancel")}
    </Button>
  );
}

function AskAdminDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const t = useT("account.partner");
  const errorText = useErrorText();
  const send = useSendRequest();
  const confirm = () => {
    if (send.isPending) return;
    send.mutate(
      { type: "admin" },
      {
        onSuccess: () => {
          onClose();
          toast.success(t("sent"));
        },
        onError: (error) =>
          toast.error(errorText(error), { duration: TOAST_MS.error }),
      },
    );
  };
  return (
    <ResponsiveDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("admin.askTitle")} />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {t("admin.askText")}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button loading={send.isPending} onClick={confirm}>
            {t("send")}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {t("keep")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function AskCloseDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const t = useT("account.partner");
  const ts = useT("account.partner.store");
  const errorText = useErrorText();
  const send = useSendRequest();
  const confirm = () => {
    if (send.isPending) return;
    send.mutate(
      { type: "close_store" },
      {
        onSuccess: ({ status }) => {
          onClose();
          toast.success(t(status === "approved" ? "closed" : "sent"));
        },
        onError: (error) =>
          toast.error(errorText(error), { duration: TOAST_MS.error }),
      },
    );
  };
  return (
    <ResponsiveDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={ts("askTitle")} />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {ts("askText")}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            variant="destructive"
            loading={send.isPending}
            onClick={confirm}
          >
            {ts("confirm")}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {ts("keep")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function CardsSkeleton() {
  return (
    <div aria-hidden className="flex flex-col md:gap-4 md:pt-5">
      {[0, 1].map((i) => (
        <div key={i} className={CARD}>
          <div className="flex items-center gap-5">
            <Skeleton className="size-12 rounded-[14px] md:size-14" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          </div>
          <Skeleton className="h-3.5 w-1/2" />
        </div>
      ))}
    </div>
  );
}
