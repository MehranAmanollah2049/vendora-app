"use client";

import { Search01Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Form from "next/form";
import { useState, type ReactNode } from "react";

import { useRouter } from "~/i18n/navigation";
import { localePath, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";
import { resultsPath } from "~/widgets/search/search-start";
import {
  useVoiceField,
  VoiceButton,
  VoiceStatus,
} from "~/widgets/search/voice";

/** A plain search field that opens the results, without suggestions: the 404
 * page's. Everywhere else it is `widgets/search/search-box`. */
export function SearchForm({
  hint,
  className,
  fieldClassName,
  children,
}: {
  /** Instead of "Search in Vendora". */
  hint?: string;
  className?: string;
  fieldClassName?: string;
  /** After the input, e.g. a submit button. */
  children?: ReactNode;
}) {
  const t = useT("shell");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [text, setText] = useState("");
  const [scope, voice] = useVoiceField({
    onText: setText,
    onDone: (asked) => {
      setText(asked);
      router.push(resultsPath(asked));
    },
  });
  return (
    <div ref={scope} className={className}>
      <Form
        role="search"
        action={localePath(locale, "/products")}
        className={cn(
          "bg-muted focus-within:ring-ring flex items-center transition-shadow duration-200 focus-within:ring-2",
          fieldClassName,
        )}
      >
        <Icon icon={Search01Icon} size={18} className="text-faint" />
        <input
          type="search"
          name="q"
          value={text}
          onChange={(event) => {
            voice.stop();
            setText(event.target.value);
          }}
          required
          autoComplete="off"
          aria-label={t("search")}
          placeholder={hint ?? t("searchHint")}
          className="placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <VoiceButton voice={voice} />
        {children}
      </Form>
      <VoiceStatus state={voice.state} className="px-1" />
    </div>
  );
}
