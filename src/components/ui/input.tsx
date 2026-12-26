import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  leftIcon?: React.ReactNode;
  rightAddon?: React.ReactNode;
  groupClassName?: string;
  /** Shows an inline X button and enables Delete / Cmd+Backspace full-clear (default: true for text-like inputs). */
  clearable?: boolean;
}

const NON_CLEARABLE_TYPES = new Set([
  "date",
  "time",
  "datetime-local",
  "month",
  "week",
  "color",
  "file",
  "hidden",
  "checkbox",
  "radio",
  "range",
]);

function assignRef<T>(ref: React.ForwardedRef<T>, value: T | null) {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref) {
    (ref as React.MutableRefObject<T | null>).current = value;
  }
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      type = "text",
      leftIcon,
      rightAddon,
      groupClassName,
      clearable,
      value,
      defaultValue,
      disabled,
      readOnly,
      onChange,
      onKeyDown,
      ...props
    },
    forwardedRef
  ) => {
    const { t } = useT();
    const innerRef = React.useRef<HTMLInputElement | null>(null);
    const isControlled = value !== undefined;
    const [uncontrolledHasValue, setUncontrolledHasValue] = React.useState(
      () => String(defaultValue ?? "").length > 0
    );

    const canClear =
      (clearable ?? !NON_CLEARABLE_TYPES.has(type)) && !disabled && !readOnly;
    const hasValue = isControlled
      ? String(value ?? "").length > 0
      : uncontrolledHasValue;
    const showClearButton = canClear && hasValue;

    const triggerClear = React.useCallback(() => {
      const el = innerRef.current;
      if (!el || disabled || readOnly) return;

      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      )?.set;
      if (nativeSetter) {
        nativeSetter.call(el, "");
      } else {
        el.value = "";
      }

      if (!isControlled) {
        setUncontrolledHasValue(false);
      }

      const inputEvent = new Event("input", { bubbles: true });
      el.dispatchEvent(inputEvent);
      el.focus();
    }, [disabled, readOnly, isControlled]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!isControlled) {
        setUncontrolledHasValue(e.target.value.length > 0);
      }
      onChange?.(e);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (
        canClear &&
        hasValue &&
        (e.key === "Delete" || ((e.metaKey || e.ctrlKey) && e.key === "Backspace"))
      ) {
        e.preventDefault();
        triggerClear();
        return;
      }
      onKeyDown?.(e);
    };

    const setCombinedRef = (node: HTMLInputElement | null) => {
      innerRef.current = node;
      assignRef(forwardedRef, node);
    };

    const useGroup = Boolean(leftIcon || rightAddon || canClear);

    if (useGroup) {
      return (
        <InputGroup className={groupClassName}>
          {leftIcon && <InputGroupAddon align="inline-start">{leftIcon}</InputGroupAddon>}
          <InputGroupInput
            ref={setCombinedRef}
            type={type}
            value={value}
            defaultValue={defaultValue}
            disabled={disabled}
            readOnly={readOnly}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            className={cn(
              leftIcon ? "pl-0.5" : "pl-2.5",
              showClearButton || rightAddon ? "pr-1" : "pr-2.5",
              className
            )}
            {...props}
          />
          {showClearButton && (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={triggerClear}
              title={t("common.clearContentTitle")}
              aria-label={t("common.clearContent")}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground/75 transition-colors hover:bg-muted hover:text-foreground mr-1"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          {rightAddon}
        </InputGroup>
      );
    }

    return (
      <input
        type={type}
        ref={setCombinedRef}
        value={value}
        defaultValue={defaultValue}
        disabled={disabled}
        readOnly={readOnly}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        className={cn(
          "flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-sm transition-colors file:border-0 file:bg-transparent file:text-xs file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
