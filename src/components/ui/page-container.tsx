import React from "react";
import { cn } from "@/lib/utils";

export interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  /** When true, spans 100% width without max-width breakpoints. */
  fluid?: boolean;
}

/**
 * Reusable centered responsive container (Bootstrap container-fluid inspired,
 * with multi-step desktop & ultrawide breakpoints defined in `.page-container`).
 */
export const PageContainer: React.FC<PageContainerProps> = ({
  fluid = false,
  className,
  children,
  ...props
}) => {
  return (
    <div
      className={cn(
        "w-full mx-auto",
        !fluid && "page-container",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};
