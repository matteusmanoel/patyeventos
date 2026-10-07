import { useEffect, useId, useRef, useState, type ReactNode } from "react";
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
          ×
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
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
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
        ＋ {createLabel}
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
            ＋ {createLabel}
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
