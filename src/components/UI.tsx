import { X, MessageCircle, Plus } from "lucide-react";
import {
  maskDocument,
  formatCurrencyInput,
  parseCurrencyInput,
  whatsappUrl,
} from "../lib";
import {
  cloneElement,
  isValidElement,
  useId,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type InputHTMLAttributes,
} from "react";
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    return () => previous?.focus();
  }, []);
  return (
    <dialog ref={ref} onCancel={onClose} aria-labelledby={heading}>
      <div className="modal-heading">
        <h2 id={heading}>{title}</h2>
        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label="Fechar"
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Field({
  label,
  children,
  hint,
  action,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  action?: ReactNode;
}) {
  const generatedId = useId();
  const controlId =
    isValidElement(children) &&
    typeof (children.props as { id?: string }).id === "string"
      ? (children.props as { id: string }).id
      : generatedId;
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<{ id?: string }>, { id: controlId })
    : children;
  return (
    <div className="field">
      <div className="field-label">
        <label htmlFor={controlId}>{label}</label>
        {action}
      </div>
      {control}
      {hint && <small>{hint}</small>}
    </div>
  );
}
export function Empty({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-symbol">◇</div>
      <h3>{title}</h3>
      <p>{detail}</p>
      {children}
    </div>
  );
}
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
export function Skeleton({ className = "" }: { className?: string }) {
  return <span className={`skeleton ${className}`} aria-hidden="true" />;
}
export function AdminSkeleton({ fullscreen = false }: { fullscreen?: boolean }) {
  return (
    <div
      className={fullscreen ? "admin-skeleton fullscreen" : "admin-skeleton"}
      aria-busy="true"
      aria-label="Carregando"
    >
      <div className="skeleton-metrics">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="skeleton-card" />
        ))}
      </div>
      <Skeleton className="skeleton-panel" />
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="skeleton-row" />
      ))}
    </div>
  );
}
export function useProgressiveWindow<T extends HTMLElement = HTMLDivElement>(
  total: number,
  resetKey: string,
  pageSize = 24,
) {
  const [count, setCount] = useState(pageSize);
  const sentinel = useRef<T>(null);
  useEffect(() => {
    setCount(pageSize);
  }, [resetKey, pageSize]);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || count >= total) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting))
          setCount((current) => Math.min(total, current + pageSize));
      },
      { rootMargin: "280px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [count, total, pageSize]);
  return { count, sentinel };
}
export function Picker<T extends { id: string; name: string }>({
  label,
  items,
  value,
  onSelect,
  onCreate,
  createLabel,
}: {
  label: string;
  items: T[];
  value?: string | null;
  onSelect: (item: T) => void;
  onCreate: () => void;
  createLabel: string;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const normalize = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const filtered = items
    .filter((i) => normalize(i.name).includes(normalize(query)))
    .slice(0, 40);
  return (
    <div className="picker">
      <label htmlFor={id}>{label}</label>
      <button type="button" className="picker-create" onClick={onCreate}>
        <Plus size={16} /> {createLabel}
      </button>
      <input
        id={id}
        placeholder={value || "Digite para pesquisar…"}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        aria-expanded={open}
        aria-controls={`${id}-options`}
      />
      {open && (
        <div id={`${id}-options`} className="picker-options">
          <button type="button" className="picker-create" onClick={onCreate}>
            <Plus size={16} /> {createLabel}
          </button>
          {filtered.map((i) => (
            <button
              type="button"
              className="picker-option"
              key={i.id}
              onClick={() => {
                onSelect(i);
                setQuery("");
                setOpen(false);
              }}
            >
              {i.name}
            </button>
          ))}
          {!filtered.length && (
            <p>Nenhum resultado. Cadastre uma nova opção acima.</p>
          )}
          <button
            type="button"
            className="picker-option muted"
            onClick={() => setOpen(false)}
          >
            Fechar seleção
          </button>
        </div>
      )}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement>;
export function NumericInput({ onFocus, onClick, ...props }: InputProps) {
  return (
    <input
      {...props}
      type="number"
      inputMode={props.inputMode || "decimal"}
      onFocus={(e) => {
        e.currentTarget.select();
        onFocus?.(e);
      }}
      onClick={(e) => {
        e.currentTarget.select();
        onClick?.(e);
      }}
    />
  );
}

type MaskedProps = Omit<InputProps, "value" | "defaultValue" | "onChange"> & {
  value?: string | number;
  defaultValue?: string | number;
  onValueChange?: (value: string) => void;
};
export function CurrencyInput({
  value,
  defaultValue = "",
  onValueChange,
  name,
  min,
  max,
  onFocus,
  onClick,
  ...props
}: MaskedProps) {
  const [local, setLocal] = useState(String(defaultValue));
  const canonical = value === undefined ? local : String(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const number = Number(canonical);
    const invalid =
      canonical !== "" &&
      ((min !== undefined && number < Number(min)) ||
        (max !== undefined && number > Number(max)));
    ref.current?.setCustomValidity(
      invalid
        ? `Informe um valor ${min !== undefined ? `a partir de ${formatCurrencyInput(String(min))}` : ""}${max !== undefined ? ` até ${formatCurrencyInput(String(max))}` : ""}.`
        : "",
    );
  }, [canonical, min, max]);
  return (
    <>
      <input
        {...props}
        ref={ref}
        type="text"
        inputMode="numeric"
        value={canonical === "" ? "" : formatCurrencyInput(canonical)}
        onChange={(e) => {
          const next = parseCurrencyInput(e.target.value);
          setLocal(next);
          onValueChange?.(next);
        }}
        onFocus={(e) => {
          e.currentTarget.select();
          onFocus?.(e);
        }}
        onClick={(e) => {
          e.currentTarget.select();
          onClick?.(e);
        }}
      />
      {name && <input type="hidden" name={name} value={canonical} />}
    </>
  );
}
export function DocumentInput({
  value,
  defaultValue = "",
  onValueChange,
  onFocus,
  onClick,
  ...props
}: MaskedProps) {
  const [local, setLocal] = useState(String(defaultValue));
  const current = value === undefined ? local : String(value);
  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      maxLength={18}
      value={maskDocument(current)}
      onFocus={(e) => {
        e.currentTarget.select();
        onFocus?.(e);
      }}
      onClick={(e) => {
        e.currentTarget.select();
        onClick?.(e);
      }}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "").slice(0, 14);
        setLocal(digits);
        onValueChange?.(digits);
      }}
    />
  );
}
export function PhoneAction({ phone }: { phone?: string | null }) {
  const href = whatsappUrl(phone);
  return href ? (
    <a
      className="phone-action icon-button"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title="Abrir WhatsApp"
      aria-label="Abrir WhatsApp"
      onClick={(e) => e.stopPropagation()}
    >
      <MessageCircle size={17} />
    </a>
  ) : null;
}
