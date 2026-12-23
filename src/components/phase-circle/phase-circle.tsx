import clsx from "clsx";
import React from "react";

import "./phase-circle.scss";

export type PhaseCircleProps = Omit<
  React.ComponentProps<"span">,
  "children"
> & {
  /** Accessible name, describes the status to screen reader users. */
  label?: string;
  title?: string;

  /** The variant (style). */
  variant?: "creation" | "handling" | "finalization" | "finalized";
};

/**
 * PhaseCircle component, shows a small colored circle representing a status.
 * @param className
 * @param label
 * @param variant
 * @param props
 * @constructor
 */
export const PhaseCircle: React.FC<PhaseCircleProps> = ({
  className,
  label,
  variant = "creation",
  ...props
}) => (
  <span
    className={clsx(
      "mykn-phase-circle",
      `mykn-phase-circle--variant-${variant}`,
      className,
    )}
    role={label ? "img" : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
    {...props}
  />
);
