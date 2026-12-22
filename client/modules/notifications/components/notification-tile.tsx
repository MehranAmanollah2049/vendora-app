import {
  BubbleChatQuestionIcon,
  DiscountTag01Icon,
  LockPasswordIcon,
  PackageIcon,
  SecurityCheckIcon,
  StarIcon,
  Store01Icon,
  UserCheck01Icon,
  UserShield01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";

import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Icon, type IconSvgElement } from "~/ui/icon";

import { signInMark } from "../sign-in-mark";
import type { Notification, NotificationCategory } from "../types";

const INK = "bg-muted text-foreground";
const AMBER = "bg-place text-place-foreground";
export const CATEGORY_LOOKS: Record<
  NotificationCategory,
  { icon: IconSvgElement; tile: string }
> = {
  orders: { icon: PackageIcon, tile: INK },
  payments: { icon: Wallet01Icon, tile: "bg-like/10 text-like" },
  requests: { icon: UserCheck01Icon, tile: INK },
  qa: { icon: BubbleChatQuestionIcon, tile: AMBER },
  reviews: { icon: StarIcon, tile: AMBER },
  seller: { icon: Store01Icon, tile: INK },
  admin: { icon: UserShield01Icon, tile: INK },
  security: { icon: SecurityCheckIcon, tile: INK },
  promotions: { icon: DiscountTag01Icon, tile: INK },
};

/** A category's icon on its colored tile. */
export function CategoryTile({
  category,
  children,
}: {
  category: NotificationCategory;
  children?: React.ReactNode;
}) {
  const { icon, tile } = CATEGORY_LOOKS[category] ?? CATEGORY_LOOKS.orders;
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-xl",
        tile,
      )}
    >
      {children ?? <Icon icon={icon} />}
    </span>
  );
}

/** What a notification is about, with a red dot on its corner while
 * unread. A sign-in shows the brand it came through. */
export function NotificationTile({ item }: { item: Notification }) {
  const t = useT("notifications");
  const unread = !item.readAt;
  return (
    <span className="relative shrink-0">
      <CategoryTile category={item.category}>
        {signInMark(item) ??
          (item.type === "password.reset" ? (
            <Icon icon={LockPasswordIcon} />
          ) : undefined)}
      </CategoryTile>
      <span
        role="img"
        aria-label={t("unread")}
        aria-hidden={!unread}
        className={cn(
          "bg-brand ring-background absolute -end-0.5 -top-0.5 size-2.5 rounded-full ring-2 transition-[scale,opacity] duration-300",
          !unread && "scale-0 opacity-0",
        )}
      />
    </span>
  );
}
