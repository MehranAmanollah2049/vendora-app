import { SquareLock02Icon } from "@hugeicons/core-free-icons";

import { Logo } from "~/components/logo";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { Icon } from "~/ui/icon";

import { StepBar, type Step } from "./step-bar";

/** The checkout and result pages' minimal header (PRD §12.5): logo · step bar
 * · "Secure checkout". `children` is the phone's own top bar. */
export function CheckoutHeader({
  step,
  children,
}: {
  step: Step | "done";
  children: React.ReactNode;
}) {
  const t = useT();
  return (
    <header className="bg-background border-border max-md:sticky max-md:top-0 max-md:z-30 max-md:pt-[env(safe-area-inset-top)] md:border-b">
      <div className="mx-auto max-w-[1320px] items-center gap-6 md:grid md:h-19 md:grid-cols-[auto_minmax(0,1fr)] md:px-6 lg:grid-cols-[200px_minmax(0,1fr)_200px]">
        <Link
          href="/"
          aria-label={t("shell.homeLabel")}
          className="focus-visible:ring-ring flex w-max rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-offset-4 max-md:hidden"
        >
          <Logo size={32} />
        </Link>
        {children}
        <StepBar current={step} className="md:mb-0 md:max-w-[620px]" />
        <p className="text-muted-foreground flex items-center gap-1.5 justify-self-end text-[13px] max-lg:hidden">
          <Icon icon={SquareLock02Icon} size={16} className="text-ok" />
          {t("checkout.secure")}
        </p>
      </div>
    </header>
  );
}
