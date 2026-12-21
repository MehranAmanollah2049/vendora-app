import {
  Briefcase01Icon,
  Home01Icon,
  Location01Icon,
} from "@hugeicons/core-free-icons";

import { useT } from "~/i18n/use-t";

/** An address's icon and name. The form's own words (PRD §12.5) are
 * translated, anyone else's are not. */
export function useAddressLabel() {
  const t = useT("delivery");
  return (label: string) => {
    if (label === "Home") return { icon: Home01Icon, title: t("home") };
    if (label === "Work") return { icon: Briefcase01Icon, title: t("work") };
    return {
      icon: Location01Icon,
      title: label === "Other" ? t("other") : label,
    };
  };
}
