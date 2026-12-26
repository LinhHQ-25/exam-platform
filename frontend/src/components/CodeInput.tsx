import { forwardRef, useId } from "react";

/** Ô nhập mã chia sẵn từng ký tự: mã phòng sáu chữ hoặc mã sáu số trong thư. Vẫn là một ô nhập nên dán và tự điền được. */
const CodeInput = forwardRef<
  HTMLInputElement,
  { label: string; value: string; onChange: (value: string) => void; length?: number; numeric?: boolean; error?: string; hideLabel?: boolean }
>(function CodeInput({ label, value, onChange, length = 6, numeric = false, error, hideLabel = false }, ref) {
  const id = useId();
  const tidy = (text: string) => text.toUpperCase().replace(numeric ? /\D/g : /[^A-Z0-9]/g, "").slice(0, length);
  return (
    <div className={error ? "field field-invalid" : "field"}>
      <label className={hideLabel ? "sr-only" : "field-label"} htmlFor={id}>
        {label}
      </label>
      <span className={numeric ? "code-input is-numeric" : "code-input"}>
        <input
          ref={ref}
          id={id}
          value={value}
          inputMode={numeric ? "numeric" : undefined}
          autoComplete={numeric ? "one-time-code" : "off"}
          autoCapitalize={numeric ? undefined : "characters"}
          autoFocus
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => onChange(tidy(event.target.value))}
        />
        <span aria-hidden="true">
          {Array.from({ length }, (_, index) => (
            <i key={index} className={index === value.length ? "is-next" : undefined}>
              {value[index] ?? ""}
            </i>
          ))}
        </span>
      </span>
      {error && (
        <p id={`${id}-error`} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
});

export default CodeInput;
