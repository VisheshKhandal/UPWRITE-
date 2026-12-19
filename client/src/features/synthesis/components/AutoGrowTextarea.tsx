import { useEffect, useLayoutEffect, useRef, type TextareaHTMLAttributes } from "react";
import { cn } from "../../../utils/cn";

interface AutoGrowTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  minRows?: number;
}

export function AutoGrowTextarea({
  value,
  className,
  minRows = 3,
  onChange,
  ...props
}: AutoGrowTextareaProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  const resize = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };

  useLayoutEffect(() => {
    resize();
  }, [value]);

  useEffect(() => {
    const handleResize = () => resize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <textarea
      ref={ref}
      value={value}
      rows={minRows}
      onChange={(event) => {
        resize();
        onChange?.(event);
      }}
      className={cn(
        "w-full resize-none overflow-hidden bg-transparent text-content-primary outline-none placeholder:text-content-muted/55 disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      {...props}
    />
  );
}
