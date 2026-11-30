import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Trash2,
  FileText,
  Check,
  Save,
  Pencil,
  Receipt,
} from "lucide-react";
import {
  Badge,
  Empty,
  Field,
  Picker,
  CurrencyInput,
  NumericInput,
  PhoneAction,
} from "./UI";
import { FinanceModal, type FinanceAction } from "./FinanceModal";
import { RecordModal } from "./RecordModal";
import {
  brl,
  invoiceBalance,
  readableError,
  rpc,
  totals,
  today,
  localDateTime,
  eventTimestamp,
  lineAmount,
} from "../lib";
import type {
  CatalogItem,
  Customer,
  DataSet,
  Invoice,
  Rental,
  RentalLine,
} from "../types";
interface Props {
  counterConfigured: boolean;
  onInvoices: (rentalId: string) => void;
  initial: Rental;
  data: DataSet;
  refresh: () => Promise<void>;
  onBack: () => void;
  onPrint: (
    kind: "quote" | "order" | "invoice",
    rental: Rental,
    invoice?: Invoice,
  ) => void;
  onDirty: (dirty: boolean) => void;
}
export function RentalEditor({
  initial,
  data,
  refresh,
  onBack,
  onPrint,
  onDirty,
  onInvoices,
}: Props) {
  const [rental, setRental] = useState<Rental>(() => structuredClone(initial));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [record, setRecord] = useState<{
    kind: "customer" | "item";
    record?: Customer | CatalogItem;
  } | null>(null);
  const [finance, setFinance] = useState<{
    action: FinanceAction;
    invoice?: Invoice;
  } | null>(null);
  const [split, setSplit] = useState(1);
  const customer = data.customers.find((c) => c.id === rental.customer_id);
  const values = totals(rental);
  const invoices = data.invoices
    .filter((i) => i.rental_id === rental.id)
    .sort((a, b) => a.number - b.number);
  const pending = invoices.filter((i) => i.status === "issued");
  const received = pending.reduce(
    (s, i) => s + Number(i.amount) - invoiceBalance(data, i.id),
    0,
  );
  const locked = rental.status === "cancelled";
  useEffect(() => {
    onDirty(dirty);
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, onDirty]);
  function edit(patch: Partial<Rental>) {
    setRental((r) => {
      const next = { ...r, ...patch };
      if (
        !("installments" in patch) &&
        pending.length === 0 &&
        next.installments.length <= 1
      ) {
        const amount = totals(next).total;
        if (amount > 0)
          next.installments = [
            {
              ...next.installments[0],
              amount,
              due_date: next.installments[0]?.due_date || today(),
            },
          ];
        else next.installments = [];
      }
      return next;
    });
    setDirty(true);
    setMessage("");
  }
  function line(index: number, patch: Partial<RentalLine>) {
    edit({
      rental_lines: rental.rental_lines.map((l, i) =>
        i === index ? { ...l, ...patch } : l,
      ),
    });
  }
  function add(item: CatalogItem) {
    edit({
      rental_lines: [
        ...rental.rental_lines,
        {
          catalog_item_id: item.id,
          description: item.name.toUpperCase(),
          kind: item.kind,
          unit: item.unit,
          quantity: 1,
          unit_price: item.unit_price,
        },
      ],
    });
  }
  async function saved(): Promise<Rental> {
    const payload = {
      ...rental,
      setup_at: eventTimestamp(rental.setup_at),
      teardown_at: eventTimestamp(rental.teardown_at),
      lines: rental.rental_lines,
      installments: rental.installments,
    };
    const result = await rpc<Rental>("save_rental", { p_payload: payload });
    setRental(result);
    setDirty(false);
    onDirty(false);
    await refresh();
    return result;
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  const updateFromServer = async () => {
    await refresh();
    if (rental.id) {
      const result = await rpc<Rental>("get_rental", { p_id: rental.id }).catch(
        () => null,
      );
      if (result) {
        if (dirty && result.status !== "cancelled") {
          setRental((current) => ({
            ...current,
            version: result.version,
            status: result.status,
            installments: result.installments,
          }));
          setMessage(
            "Dados financeiros atualizados. Suas alterações permanecem no editor; confira as parcelas e salve.",
          );
        } else {
          setRental(result);
          setDirty(false);
        }
      }
    }
  };
  function divide() {
    const fixed = rental.installments.filter(
      (i) => i.id && pending.some((f) => f.installment_id === i.id),
    );
    const lastFixed = rental.installments.reduce(
      (max, i, index) =>
        i.id && pending.some((f) => f.installment_id === i.id) ? index : max,
      -1,
    );
    const remaining =
      Math.round(values.total * 100) -
      fixed.reduce((s, i) => s + Math.round(Number(i.amount) * 100), 0);
    if (remaining < 0) {
      setError("Regularize as faturas emitidas antes de reduzir o total.");
      return;
    }
    if (remaining === 0) {
      setMessage("Não há saldo para novas parcelas.");
      return;
    }
    const n = Math.max(1, Math.min(36, split || 1));
    if (n + fixed.length <= lastFixed) {
      setError(
        "A divisão precisa preservar a posição das parcelas já emitidas. Aumente a quantidade de parcelas pendentes.",
      );
      return;
    }
    const part = Math.floor(remaining / n);
    const fresh = Array.from({ length: n }, (_, i) => ({
      amount: (i === n - 1 ? remaining - part * (n - 1) : part) / 100,
      due_date: today(),
    }));
    let cursor = 0;
    const plan = rental.installments
      .slice(0, lastFixed + 1)
      .map((i) =>
        i.id && pending.some((f) => f.installment_id === i.id)
          ? i
          : fresh[cursor++],
      );
    edit({ installments: [...plan, ...fresh.slice(cursor)] });
  }
  const planTotal =
    rental.installments.reduce(
      (s, i) => s + Math.round(Number(i.amount) * 100),
      0,
    ) / 100;
  const missing = [
    !customer && "Selecione um cliente",
    customer &&
      ![11, 14].includes((customer.tax_id || "").replace(/\D/g, "").length) &&
      "Complete o CPF/CNPJ do cliente (11 ou 14 dígitos)",
    customer && !customer.address?.trim() && "Complete o endereço do cliente",
    !data.company.name?.trim() &&
      "Complete o nome da empresa nas configurações",
    !data.company.tax_id?.trim() &&
      "Complete o CPF/CNPJ da empresa nas configurações",
    !data.company.address?.trim() &&
      "Complete o endereço da empresa nas configurações",
    !rental.event_name.trim() && "Informe o nome do evento",
    !rental.event_date && "Informe a data do evento",
    !rental.rental_lines.length && "Adicione ao menos um item",
    values.total <= 0 && "O total contratado deve ser positivo",
    rental.installments.some((i) => !i.due_date) &&
      "Informe o vencimento de cada parcela",
    Math.round(planTotal * 100) !== Math.round(values.total * 100) &&
      "Ajuste as parcelas para fechar o total",
  ].filter(Boolean);
  return (
    <>
      <div className="page-heading editor-heading">
        <div>
          <button type="button" className="back" onClick={onBack}>
            <ArrowLeft size={16} /> Locações
          </button>
          <h1>{rental.event_name || "Nova locação"}</h1>
          <Badge
            tone={
              locked
                ? "danger"
                : rental.status === "confirmed"
                  ? "success"
                  : "neutral"
            }
          >
            {locked
              ? "Cancelada"
              : rental.status === "confirmed"
                ? "Confirmada"
                : "Rascunho"}
          </Badge>
          {dirty && <span className="dirty">Alterações não salvas</span>}
        </div>
        <div className="editor-actions">
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() =>
              onPrint("quote", {
                ...rental,
                subtotal: values.subtotal,
                discount_amount: values.discount,
                total: values.total,
                rental_lines: rental.rental_lines.map((l) => ({
                  ...l,
                  line_total: lineAmount(l),
                })),
              })
            }
          >
            <FileText size={16} /> Orçamento
          </button>
          <button
            type="button"
            className="secondary"
            disabled={rental.status !== "confirmed"}
            onClick={() => onPrint("order", rental)}
          >
            <FileText size={16} /> Ordem de serviço
          </button>
          <button
            disabled={busy || locked}
            onClick={() =>
              void run(async () => {
                await saved();
                setMessage("Locação salva.");
              })
            }
          >
            <Save size={17} />
            {busy ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </div>
      {message && (
        <p className="success notice" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="error notice" role="alert">
          {error}
        </p>
      )}
      <div className="editor-layout">
        <div className="editor-main">
          <section className="panel">
            <div className="section-heading">
              <h2>Cliente e evento</h2>
            </div>
            <fieldset disabled={locked} className="form-fieldset">
              <Picker
                label="Cliente"
                value={customer?.name}
                items={data.customers.filter((c) => c.active)}
                onSelect={(c) => edit({ customer_id: c.id })}
                onCreate={() => setRecord({ kind: "customer" })}
                createLabel="Cadastrar novo cliente"
              />
              {customer && (
                <div className="customer-selected">
                  <div>
                    <strong>{customer.name}</strong>
                    <small>
                      {customer.phone && (
                        <span className="phone-inline">
                          {customer.phone}
                          <PhoneAction phone={customer.phone} />
                        </span>
                      )}{" "}
                      {customer.tax_id || "CPF/CNPJ pendente"}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Editar cliente"
                    title="Editar cliente"
                    onClick={() =>
                      setRecord({ kind: "customer", record: customer })
                    }
                  >
                    <Pencil size={18} />
                  </button>
                </div>
              )}
            </fieldset>
            <div className="form-grid">
              <Field label="Nome do evento">
                <input
                  disabled={locked}
                  value={rental.event_name}
                  placeholder="Ex.: Casamento de Ana e Lucas"
                  onChange={(e) => edit({ event_name: e.target.value })}
                />
              </Field>
              <Field label="Data do evento">
                <input
                  disabled={locked}
                  type="date"
                  value={rental.event_date || ""}
                  onChange={(e) => edit({ event_date: e.target.value || null })}
                />
              </Field>
            </div>
            <Field label="Local / endereço do evento">
              <input
                disabled={locked}
                value={rental.event_location || ""}
                onChange={(e) => edit({ event_location: e.target.value })}
              />
            </Field>
            <div className="form-grid">
              <Field label="Montagem">
                <input
                  disabled={locked}
                  type="datetime-local"
                  value={localDateTime(rental.setup_at)}
                  onChange={(e) => edit({ setup_at: e.target.value || null })}
                />
              </Field>
              <Field label="Retirada">
                <input
                  disabled={locked}
                  type="datetime-local"
                  value={localDateTime(rental.teardown_at)}
                  onChange={(e) =>
                    edit({ teardown_at: e.target.value || null })
                  }
                />
              </Field>
            </div>
          </section>
          <section className="panel">
            <div className="section-heading">
              <h2>Itens e serviços</h2>
              <span className="muted">{rental.rental_lines.length} itens</span>
            </div>
            {!locked && (
              <Picker
                label="Adicionar do catálogo"
                items={data.catalog.filter((i) => i.active)}
                onSelect={add}
                onCreate={() => setRecord({ kind: "item" })}
                createLabel="Cadastrar novo item"
              />
            )}
            {!rental.rental_lines.length ? (
              <Empty
                title="Comece pelos itens"
                detail="Pesquise no catálogo ou cadastre um novo item acima."
              />
            ) : (
              <div className="rental-lines">
                {rental.rental_lines.map((l, index) => (
                  <article className="line-row" key={l.id || index}>
                    <Field label={`Descrição do item ${index + 1}`}>
                      <input
                        disabled={locked}
                        value={l.description.toUpperCase()}
                        onChange={(e) =>
                          line(index, {
                            description: e.target.value.toUpperCase(),
                          })
                        }
                      />
                    </Field>
                    <Field label={`Quantidade (${l.unit})`}>
                      <NumericInput
                        disabled={locked}
                        type="number"
                        min="0.001"
                        step={
                          ["unidade", "un", "un.", "pacote"].includes(l.unit)
                            ? "1"
                            : "0.001"
                        }
                        inputMode="decimal"
                        value={l.quantity}
                        onChange={(e) =>
                          line(index, { quantity: e.target.value })
                        }
                      />
                    </Field>
                    <Field label="Preço (R$)">
                      <CurrencyInput
                        disabled={locked}
                        min="0"
                        value={l.unit_price}
                        onValueChange={(value) =>
                          line(index, { unit_price: value })
                        }
                      />
                    </Field>
                    <div className="line-total">
                      <small>Total</small>
                      <strong>{brl(lineAmount(l))}</strong>
                    </div>
                    <button
                      className="icon-button danger-text"
                      disabled={locked}
                      aria-label={`Remover ${l.description}`}
                      onClick={() =>
                        edit({
                          rental_lines: rental.rental_lines.filter(
                            (_, i) => i !== index,
                          ),
                        })
                      }
                    >
                      <Trash2 size={17} />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
          <section className="panel">
            <div className="section-heading">
              <h2>Valores e parcelas</h2>
            </div>
            <div className="form-grid">
              <Field label="Tipo de desconto">
                <select
                  disabled={locked}
                  value={rental.discount_type}
                  onChange={(e) =>
                    edit({
                      discount_type: e.target.value as "fixed" | "percent",
                    })
                  }
                >
                  <option value="fixed">Em reais (R$)</option>
                  <option value="percent">Percentual (%)</option>
                </select>
              </Field>
              <Field label="Desconto">
                {rental.discount_type === "fixed" ? (
                  <CurrencyInput
                    disabled={locked}
                    min="0"
                    value={rental.discount_value}
                    onValueChange={(value) => edit({ discount_value: value })}
                  />
                ) : (
                  <NumericInput
                    disabled={locked}
                    min="0"
                    max="100"
                    step="0.01"
                    value={rental.discount_value}
                    onChange={(e) => edit({ discount_value: e.target.value })}
                  />
                )}
              </Field>
            </div>
            <div className="split-controls">
              <Field label="Dividir saldo em">
                <NumericInput
                  type="number"
                  min="1"
                  max="36"
                  value={split}
                  onChange={(e) => setSplit(Number(e.target.value))}
                />
              </Field>
              <button className="secondary" disabled={locked} onClick={divide}>
                Gerar parcelas iguais
              </button>
            </div>
            {rental.installments.map((i, index) => {
              const invoice = i.id
                ? pending.find((f) => f.installment_id === i.id)
                : undefined;
              return (
                <div className="installment" key={i.id || index}>
                  <span className="installment-index">{index + 1}</span>
                  <Field label="Valor (R$)">
                    <CurrencyInput
                      min="0.01"
                      disabled={!!invoice || locked}
                      value={i.amount}
                      onValueChange={(value) =>
                        edit({
                          installments: rental.installments.map((v, n) =>
                            n === index ? { ...v, amount: value } : v,
                          ),
                        })
                      }
                    />
                  </Field>
                  <Field label="Vencimento">
                    <input
                      type="date"
                      disabled={!!invoice || locked}
                      value={i.due_date || ""}
                      onChange={(e) =>
                        edit({
                          installments: rental.installments.map((v, n) =>
                            n === index
                              ? { ...v, due_date: e.target.value || null }
                              : v,
                          ),
                        })
                      }
                    />
                  </Field>
                  {invoice && <Badge tone="success">Emitida</Badge>}
                  {!invoice && !locked && (
                    <button
                      className="icon-button"
                      aria-label={`Remover parcela ${index + 1}`}
                      onClick={() =>
                        edit({
                          installments: rental.installments.filter(
                            (_, n) => n !== index,
                          ),
                        })
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              );
            })}
            <p
              className={
                Math.round(planTotal * 100) === Math.round(values.total * 100)
                  ? "hint"
                  : "error"
              }
            >
              Total das parcelas: {brl(planTotal)} · Total contratado:{" "}
              {brl(values.total)}
            </p>
          </section>
          {rental.id && (
            <details className="panel rental-history">
              <summary>Histórico</summary>
              {data.audit
                .filter(
                  (a) => a.rental_id === rental.id || a.entity_id === rental.id,
                )
                .slice(0, 20)
                .map((a) => (
                  <div className="history" key={a.id}>
                    <span>{a.action.replace(/_/g, " ")}</span>
                    <time>
                      {new Date(a.created_at).toLocaleString("pt-BR", {
                        timeZone: "America/Sao_Paulo",
                      })}
                    </time>
                  </div>
                ))}
            </details>
          )}
        </div>
        <aside className="rental-summary panel">
          <span className="eyebrow">RESUMO DA LOCAÇÃO</span>
          <dl>
            <div>
              <dt>Subtotal</dt>
              <dd>{brl(values.subtotal)}</dd>
            </div>
            <div>
              <dt>Desconto</dt>
              <dd>− {brl(values.discount)}</dd>
            </div>
            <div className="summary-total">
              <dt>Total contratado</dt>
              <dd>{brl(values.total)}</dd>
            </div>
            <div>
              <dt>Faturado</dt>
              <dd>{brl(pending.reduce((s, i) => s + Number(i.amount), 0))}</dd>
            </div>
            <div>
              <dt>Recebido líquido</dt>
              <dd>{brl(received)}</dd>
            </div>
            <div>
              <dt>{locked ? "Saldo das cobranças" : "A receber"}</dt>
              <dd>
                {brl(
                  (locked
                    ? pending.reduce((s, i) => s + Number(i.amount), 0)
                    : values.total) - received,
                )}
              </dd>
            </div>
          </dl>
          {missing.length > 0 && (
            <div className="callout">
              <strong>Antes de emitir</strong>
              <ul>
                {missing.map((m) => (
                  <li key={String(m)}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {rental.id && (
            <button
              className="secondary full"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const current = dirty ? await saved() : rental;
                  if (current.id) onInvoices(current.id);
                })
              }
            >
              <Receipt size={18} /> Ver faturas
            </button>
          )}
          {rental.status === "draft" && (
            <button
              className="full"
              disabled={busy || missing.length > 0}
              onClick={() =>
                void run(async () => {
                  const current = await saved();
                  const confirmed = await rpc<Rental>("confirm_rental", {
                    p_id: current.id,
                  });
                  setRental({ ...current, ...confirmed, status: "confirmed" });
                  await refresh();
                  setMessage(
                    "Locação confirmada. Emita as cobranças em Faturas.",
                  );
                })
              }
            >
              <Check size={17} /> Confirmar locação
            </button>
          )}
          {rental.id && rental.status !== "cancelled" && (
            <button
              className="text-button danger-text full"
              disabled={busy}
              onClick={() => {
                if (
                  dirty &&
                  !window.confirm(
                    "Há alterações não salvas. Cancelar usará os dados já salvos. Deseja continuar?",
                  )
                )
                  return;
                setFinance({ action: "cancelRental" });
              }}
            >
              Cancelar locação
            </button>
          )}
        </aside>
      </div>
      {record && (
        <RecordModal
          {...record}
          categories={data.categories}
          onClose={() => setRecord(null)}
          onSave={(v) => {
            if (record.kind === "customer") edit({ customer_id: v.id });
            else add(v as CatalogItem);
            setRecord(null);
            void refresh();
          }}
        />
      )}
      {finance && rental.id && (
        <FinanceModal
          {...finance}
          rentalId={rental.id}
          data={data}
          onClose={() => setFinance(null)}
          onDone={updateFromServer}
        />
      )}
    </>
  );
}
