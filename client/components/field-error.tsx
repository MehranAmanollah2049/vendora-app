import { AlertCircleIcon } from "@hugeicons/core-free-icons";

import { Icon } from "~/ui/icon";

import { Collapse } from "./collapse";

/** A red message with its alert icon; opens and closes smoothly. */
export function FieldError({ id, message }: { id: string; message?: string }) {
  return (
    <Collapse show={!!message}>
      <p
        id={id}
        role="alert"
        className="text-link flex items-center gap-1.5 pt-1.5 text-[13px]"
      >
        <Icon icon={AlertCircleIcon} size={14} />
        {message}
      </p>
    </Collapse>
  );
}
