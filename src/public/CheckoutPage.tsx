import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, MapPin, Minus, Plus, Store } from "lucide-react";
import { brl, lineAmount, maskPhone, readableError, rpc } from "../lib";
import { useCart } from "./cart-context";
import { publicPhotoUrl } from "./photos";
import {
  checkoutPayload,
  emptyCheckout,
  formatCep,
  validateCheckout,
  type CheckoutErrors,
  type CheckoutValues,
} from "./order";
import { fetchAddressByCep } from "./viacep";

export function CheckoutPage() {
  const navigate = useNavigate();
  const { items, setQuantity, clear } = useCart();
  const [values, setValues] = useState<CheckoutValues>(emptyCheckout);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [recipientTouched, setRecipientTouched] = useState(false);
  const [cepMessage, setCepMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (recipientTouched) return;
    setValues((current) =>
      current.recipientName === current.contactName
        ? current
        : { ...current, recipientName: current.contactName },
    );
  }, [values.contactName, recipientTouched]);

  useEffect(() => {
    if (values.fulfillment !== "freight") return;
    const digits = values.postalCode.replace(/\D/g, "");
    if (digits.length !== 8) return;
    let cancelled = false;
    setCepMessage("Buscando endereço…");
    void fetchAddressByCep(digits).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setCepMessage(
          result.reason === "not_found"
            ? "CEP não encontrado. Preencha o endereço."
            : "Não foi possível consultar o CEP. Preencha o endereço.",
        );
        return;
      }
      setCepMessage("Endereço preenchido pelo CEP.");
      setValues((current) => ({
        ...current,
        street: result.address.street || current.street,
        neighborhood: result.address.neighborhood || current.neighborhood,
        city: result.address.city || current.city,
        state: result.address.state || current.state,
        complement: current.complement || result.address.complement,
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [values.postalCode, values.fulfillment]);

  function update<K extends keyof CheckoutValues>(key: K, value: CheckoutValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setFormError("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next = validateCheckout(values, items.length);
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setFormError("Confira os campos destacados.");
      return;
    }
    setPending(true);
    setFormError("");
    try {
      const created = await rpc<{ id: string }>("submit_site_request", {
        p_payload: checkoutPayload(
          values,
          items.map((item) => ({
            catalog_item_id: item.catalog_item_id,
            quantity: item.quantity,
          })),
        ),
      });
      clear();
      navigate("/pedido/enviado", {
        state: created?.id ? { requestId: created.id } : undefined,
      });
    } catch (reason) {
      setFormError(readableError(reason));
      setPending(false);
    }
  }

  if (items.length === 0) {
    return (
      <main className="store-main">
        <div className="store-empty">
          <h1>Seu pedido está vazio</h1>
          <p>Escolha os itens do catálogo para continuar.</p>
          <Link to="/" className="store-link-button">
            Ver catálogo
          </Link>
        </div>
      </main>
    );
  }

  const total = items.reduce(
    (sum, item) =>
      sum +
      lineAmount({
        description: item.name,
        kind: "rental",
        unit: item.unit,
        quantity: item.quantity,
        unit_price: item.unit_price,
      }),
    0,
  );
  const contactSummary = values.contactName
    ? `${values.contactName}${values.phone ? ` · ${maskPhone(values.phone)}` : ""}`
    : undefined;

  return (
    <main className="store-main">
      <div className="store-intro">
        <p className="eyebrow">SEU PEDIDO</p>
        <h1>Quase lá</h1>
        <p>Contato, data do evento e como você prefere receber.</p>
      </div>
      <form className="store-checkout" onSubmit={(event) => void submit(event)}>
        <div className="store-sections">
          <Section step={1} title="Contato" summary={contactSummary}>
            <label>
              Nome completo
              <input
                autoComplete="name"
                value={values.contactName}
                onChange={(event) => update("contactName", event.target.value)}
                placeholder="Seu nome completo"
                aria-invalid={Boolean(errors.contactName)}
              />
              <FieldError message={errors.contactName} />
            </label>
            <label>
              Telefone
              <input
                inputMode="tel"
                autoComplete="tel"
                value={maskPhone(values.phone)}
                onChange={(event) => update("phone", event.target.value)}
                placeholder="(45) 99999-9999"
                aria-invalid={Boolean(errors.phone)}
              />
              <FieldError message={errors.phone} />
            </label>
          </Section>
          <Section
            step={2}
            title="Evento"
            summary={
              values.eventDate
                ? `${values.eventDate.split("-").reverse().join("/")}${values.eventTime ? ` · ${values.eventTime}` : ""}`
                : undefined
            }
          >
            <div className="store-split store-split-event">
              <label>
                Data do evento
                <input
                  type="date"
                  value={values.eventDate}
                  onChange={(event) => update("eventDate", event.target.value)}
                  aria-invalid={Boolean(errors.eventDate)}
                />
                <FieldError message={errors.eventDate} />
              </label>
              <label>
                Hora do evento
                <input
                  type="time"
                  value={values.eventTime}
                  onChange={(event) => update("eventTime", event.target.value)}
                  aria-invalid={Boolean(errors.eventTime)}
                />
                <FieldError message={errors.eventTime} />
              </label>
            </div>
            <label>
              Observações
              <textarea
                rows={3}
                value={values.notes}
                onChange={(event) => update("notes", event.target.value)}
                placeholder="Tema, horário de montagem ou o que for útil"
                aria-invalid={Boolean(errors.notes)}
              />
              <FieldError message={errors.notes} />
            </label>
          </Section>
          <Section
            step={3}
            title="Entrega"
            summary={values.fulfillment === "freight" ? "Frete" : "Retirar na loja"}
          >
            <div className="store-choice">
              <Choice
                selected={values.fulfillment === "pickup"}
                title="Retirar na loja"
                detail="Você busca os itens com a Paty"
                icon={<Store size={18} />}
                onSelect={() => update("fulfillment", "pickup")}
              />
              <Choice
                selected={values.fulfillment === "freight"}
                title="Frete"
                detail="A Paty combina a entrega no orçamento"
                icon={<MapPin size={18} />}
                onSelect={() => update("fulfillment", "freight")}
              />
            </div>
            {values.fulfillment === "freight" && (
              <div className="store-address">
                <label>
                  CEP
                  <input
                    inputMode="numeric"
                    autoComplete="postal-code"
                    value={formatCep(values.postalCode)}
                    onChange={(event) =>
                      update(
                        "postalCode",
                        event.target.value.replace(/\D/g, "").slice(0, 8),
                      )
                    }
                    placeholder="00000-000"
                    aria-invalid={Boolean(errors.postalCode)}
                  />
                  <FieldError message={errors.postalCode} />
                </label>
                {cepMessage && (
                  <p className="store-cep" role="status">
                    {cepMessage}
                  </p>
                )}
                <label>
                  Endereço
                  <input
                    autoComplete="street-address"
                    value={values.street}
                    onChange={(event) => update("street", event.target.value)}
                    aria-invalid={Boolean(errors.street)}
                  />
                  <FieldError message={errors.street} />
                </label>
                <div className="store-split store-split-number">
                  <label>
                    Número
                    <input
                      value={values.number}
                      onChange={(event) => update("number", event.target.value)}
                      aria-invalid={Boolean(errors.number)}
                    />
                    <FieldError message={errors.number} />
                  </label>
                  <label>
                    Complemento
                    <input
                      value={values.complement}
                      onChange={(event) =>
                        update("complement", event.target.value)
                      }
                    />
                  </label>
                </div>
                <label>
                  Bairro
                  <input
                    value={values.neighborhood}
                    onChange={(event) =>
                      update("neighborhood", event.target.value)
                    }
                    aria-invalid={Boolean(errors.neighborhood)}
                  />
                  <FieldError message={errors.neighborhood} />
                </label>
                <div className="store-split store-split-state">
                  <label>
                    Cidade
                    <input
                      autoComplete="address-level2"
                      value={values.city}
                      onChange={(event) => update("city", event.target.value)}
                      aria-invalid={Boolean(errors.city)}
                    />
                    <FieldError message={errors.city} />
                  </label>
                  <label>
                    Estado
                    <input
                      autoComplete="address-level1"
                      maxLength={2}
                      value={values.state}
                      onChange={(event) =>
                        update("state", event.target.value.toUpperCase())
                      }
                      aria-invalid={Boolean(errors.state)}
                    />
                    <FieldError message={errors.state} />
                  </label>
                </div>
                <label>
                  Nome do destinatário
                  <input
                    autoComplete="name"
                    value={values.recipientName}
                    onChange={(event) => {
                      setRecipientTouched(true);
                      update("recipientName", event.target.value);
                    }}
                    aria-invalid={Boolean(errors.recipientName)}
                  />
                  <FieldError message={errors.recipientName} />
                </label>
              </div>
            )}
          </Section>
          <div className="store-honeypot" aria-hidden="true">
            <label>
              Site
              <input
                tabIndex={-1}
                autoComplete="off"
                value={values.companyWebsite}
                onChange={(event) =>
                  update("companyWebsite", event.target.value)
                }
              />
            </label>
          </div>
        </div>
        <aside className="store-summary">
          <h2>Resumo</h2>
          <ul>
            {items.map((item) => {
              const photo = publicPhotoUrl(item.photo_path);
              return (
                <li key={item.catalog_item_id}>
                  <div className="store-summary-photo">
                    {photo ? <img src={photo} alt="" /> : null}
                  </div>
                  <div>
                    <strong>{item.name}</strong>
                    <span>
                      {brl(
                        lineAmount({
                          description: item.name,
                          kind: "rental",
                          unit: item.unit,
                          quantity: item.quantity,
                          unit_price: item.unit_price,
                        }),
                      )}
                    </span>
                  </div>
                  <div className="store-stepper">
                    <button
                      type="button"
                      className="secondary"
                      aria-label={`Diminuir ${item.name}`}
                      onClick={() =>
                        setQuantity(item.catalog_item_id, item.quantity - 1)
                      }
                    >
                      <Minus size={16} />
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      className="secondary"
                      aria-label={`Aumentar ${item.name}`}
                      onClick={() =>
                        setQuantity(item.catalog_item_id, item.quantity + 1)
                      }
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="store-total">
            <span>Referência</span>
            <strong>{brl(total)}</strong>
          </p>
          <p className="store-note">
            O valor final sai no orçamento, depois que a Paty conferir o pedido.
          </p>
          {errors.lines && <FieldError message={errors.lines} />}
          {formError && (
            <p className="error" role="alert">
              {formError}
            </p>
          )}
          <button className="store-primary full" disabled={pending}>
            {pending ? "Enviando…" : "Enviar pedido"}
          </button>
        </aside>
      </form>
    </main>
  );
}

function Section({
  step,
  title,
  summary,
  children,
}: {
  step: number;
  title: string;
  summary?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const sync = () => {
      setDesktop(media.matches);
      if (media.matches) setOpen(true);
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const shown = desktop || open;
  return (
    <section className="store-section">
      <button
        type="button"
        className="store-section-toggle"
        aria-expanded={shown}
        onClick={() => {
          if (!desktop) setOpen((current) => !current);
        }}
      >
        <span>{step}</span>
        <span>
          <strong>{title}</strong>
          {!shown && summary ? <small>{summary}</small> : null}
        </span>
        {!desktop && (
          <ChevronDown size={18} className={shown ? "open" : ""} />
        )}
      </button>
      {shown && <div className="store-fields">{children}</div>}
    </section>
  );
}

function Choice({
  selected,
  title,
  detail,
  icon,
  onSelect,
}: {
  selected: boolean;
  title: string;
  detail: string;
  icon: ReactNode;
  onSelect: () => void;
}) {
  return (
    <label className={selected ? "store-option selected" : "store-option"}>
      <input
        type="radio"
        name="fulfillment"
        checked={selected}
        onChange={onSelect}
      />
      {icon}
      <span>
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
    </label>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <small className="store-field-error" role="alert">
      {message}
    </small>
  );
}
