import { Logo } from "~/components/logo";
import { FOOTER_COLUMNS, TRUST_ITEMS } from "~/config/nav";
import { SOCIALS } from "~/config/site";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { BackToTop, FooterAccordion } from "./footer-parts";

function Copyright() {
  const t = useT("shell");
  // As text: a number would be grouped ("2,026").
  return t("copyright", { year: String(new Date().getFullYear()) });
}

/** The desktop footer (PRD §12.1, board `Main`). */
export function SiteFooter() {
  const t = useT("shell");
  return (
    <footer className="border-border bg-background border-t max-md:hidden">
      <div className="mx-auto max-w-[1320px] px-6">
        <ul className="border-border grid grid-cols-4 gap-6 border-b py-7 max-lg:grid-cols-2">
          {TRUST_ITEMS.map(({ key, icon }) => (
            <li key={key} className="flex items-center gap-3">
              <span className="bg-brand-soft text-brand grid size-11 shrink-0 place-items-center rounded-[14px]">
                <Icon icon={icon} size={22} />
              </span>
              <span className="flex flex-col gap-[3px]">
                <strong className="font-semibold">
                  {t(`trust.${key}.title`)}
                </strong>
                <span className="text-muted-foreground text-[13px]">
                  {t(`trust.${key}.text`)}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] gap-10 py-10 max-lg:gap-6">
          <div className="flex flex-col items-start gap-4">
            <Link
              href="/"
              aria-label={t("homeLabel")}
              className="focus-visible:ring-ring flex rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-offset-4"
            >
              <Logo size={30} />
            </Link>
            <p className="text-muted-foreground max-w-80 leading-[1.65]">
              {t("pitch")}
            </p>
            <div className="flex gap-2">
              {SOCIALS.map(({ name, href, icon }) => (
                <a
                  key={name}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={name}
                  className="border-border text-badge-text hover:border-brand hover:bg-brand-soft hover:text-brand focus-visible:ring-ring relative grid size-9 place-items-center rounded-lg border transition-colors duration-200 outline-none focus-visible:ring-2"
                >
                  <Ripple />
                  <Icon icon={icon} size={18} />
                </a>
              ))}
            </div>
          </div>
          {FOOTER_COLUMNS.map(({ key, links }) => (
            <nav
              key={key}
              aria-label={t(key)}
              className="flex flex-col items-start gap-3"
            >
              <strong className="font-display mb-1 text-[15px] font-bold">
                {t(key)}
              </strong>
              {links.map((link) => (
                <Link
                  key={link.key}
                  href={link.href}
                  className="text-muted-foreground hover:text-brand focus-visible:ring-ring rounded-sm transition-colors duration-200 outline-none focus-visible:ring-2"
                >
                  {t(link.key)}
                </Link>
              ))}
            </nav>
          ))}
        </div>
        <div className="border-border text-muted-foreground flex items-center gap-4 border-t pt-[18px] pb-[22px] text-[13px]">
          <span>
            <Copyright />
          </span>
          <BackToTop />
        </div>
      </div>
    </footer>
  );
}

/** The phone footer, at the end of the home page only (board `MobileHome`). */
export function PhoneFooter() {
  const t = useT("shell");
  return (
    <footer className="border-border mt-8 flex flex-col gap-6 border-t pt-6 md:hidden">
      {/* 16px at both scroll ends: a 4px spacer plus the 12px gap. */}
      <ul className="flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto before:w-1 before:shrink-0 after:w-1 after:shrink-0 [&::-webkit-scrollbar]:hidden">
        {TRUST_ITEMS.map(({ key, icon }) => (
          <li
            key={key}
            className="border-border flex w-39 shrink-0 snap-start flex-col gap-2.5 rounded-2xl border p-3.5"
          >
            <span className="bg-brand-soft text-brand grid size-9 place-items-center rounded-xl">
              <Icon icon={icon} />
            </span>
            <span className="flex flex-col gap-[3px]">
              <strong className="text-[13px] font-semibold">
                {t(`trust.${key}.title`)}
              </strong>
              <span className="text-muted-foreground text-xs leading-[1.4]">
                {t(`trust.${key}.text`)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-col px-4">
        {FOOTER_COLUMNS.map(({ key, links }) => (
          <FooterAccordion key={key} title={t(key)}>
            {links.map((link) => (
              <Link
                key={link.key}
                href={link.href}
                className="text-muted-foreground focus-visible:ring-ring relative flex h-11 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-inset"
              >
                <Ripple className="-inset-x-2" />
                {t(link.key)}
              </Link>
            ))}
          </FooterAccordion>
        ))}
      </div>
      <div className="flex flex-col gap-3.5 px-4">
        <p className="text-muted-foreground text-[13px] leading-[1.6]">
          {t("pitch")}
        </p>
        <div className="flex gap-2.5">
          {SOCIALS.map(({ name, href, icon }) => (
            <a
              key={name}
              href={href}
              target="_blank"
              rel="noreferrer"
              aria-label={name}
              className="border-border text-badge-text focus-visible:ring-ring relative grid size-11 place-items-center rounded-xl border outline-none focus-visible:ring-2"
            >
              <Ripple />
              <Icon icon={icon} />
            </a>
          ))}
        </div>
      </div>
      <p className="border-border text-muted-foreground border-t px-4 pt-4 text-xs leading-normal">
        <Copyright />
      </p>
    </footer>
  );
}
