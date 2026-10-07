import { useState, type FormEvent } from "react";
import { Field, Modal } from "./UI";
import { rpc, readableError, brl, today, invoiceBalance } from "../lib";
import type { DataSet, Invoice } from "../types";
export type FinanceAction =
  | "payment"
  | "refund"
  | "cancel"
  | "replace"
  | "correct"
  | "transfer"
  | "cancelRental";
const titles: Record<FinanceAction, string> = {
  payment: "Registrar recebimento",
  refund: "Registrar reembolso",
  cancel: "Cancelar fatura",
  replace: "Substituir fatura",
  correct: "Corrigir lançamento",
  transfer: "Transferir recebimento",
  cancelRental: "Cancelar locação",
};
export function FinanceModal({
  action,
  invoice,
  rentalId,
  data,
  onClose,
  onDone,
}: {
  action: FinanceAction;
  invoice?: Invoice;
  rentalId: string;
  data: DataSet;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [requestId] = useState(() => crypto.randomUUID());
  const balance = invoice ? invoiceBalance(data, invoice.id) : 0;
  const positive = data.payments.filter(
    (p) =>
      p.invoice_id === invoice?.id &&
      Number(p.amount) > 0 &&
      !data.payments.some((child) => child.parent_id === p.id),
  );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) || "");
    const amount = Number(text("amount"));
    const reason = text("reason");
    try {
      if (action === "payment")
        await rpc("record_payment", {
          p_invoice_id: invoice?.id,
          p_amount: amount,
          p_date: text("date"),
          p_method: text("method"),
          p_request_id: requestId,
        });
      if (action === "refund")
        await rpc("record_refund", {
          p_invoice_id: invoice?.id,
          p_amount: amount,
          p_date: text("date"),
          p_reason: reason,
          p_request_id: requestId,
        });
      if (action === "cancel")
        await rpc("cancel_invoice", { p_id: invoice?.id, p_reason: reason });
      if (action === "replace")
        await rpc("replace_invoice", {
          p_id: invoice?.id,
          p_amount: amount,
          p_due_date: text("date") || null,
          p_reason: reason,
          p_request_id: requestId,
        });
      if (action === "correct")
        await rpc("correct_payment", {
          p_id: text("payment"),
          p_amount: amount,
          p_reason: reason,
        });
      if (action === "transfer")
        await rpc("transfer_payment", {
          p_id: text("payment"),
          p_target_invoice_id: text("target"),
          p_reason: reason,
        });
      if (action === "cancelRental")
        await rpc("cancel_rental", { p_id: rentalId, p_reason: reason });
      await onDone();
      onClose();
    } catch (err) {
      setError(readableError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={titles[action]} onClose={onClose}>
      <form onSubmit={submit}>
        {invoice && (
          <p className="callout">
            Fatura {String(invoice.number).padStart(5, "0")} ·{" "}
            {brl(invoice.amount)}
            <br />
            Saldo em aberto: <strong>{brl(balance)}</strong>
          </p>
        )}
        {action === "cancel" && (
          <p>
            O número será preservado no histórico. Recebimentos devem ser
            regularizados antes do cancelamento.
          </p>
        )}
        {action === "replace" && (
          <p>
            A nova fatura terá outro número e receberá os pagamentos da
            anterior. A fatura anterior será cancelada.
          </p>
        )}
        {action === "cancelRental" && (
          <p>
            Regularize as cobranças e devoluções antes de cancelar. O histórico
            será preservado.
          </p>
        )}
        {(action === "correct" || action === "transfer") &&
          !positive.length && (
            <p className="callout">
              Não há recebimentos disponíveis para esta ação. Lançamentos
              corrigidos ou transferidos ficam preservados no histórico.
            </p>
          )}
        {action === "refund" && Number(invoice?.amount) - balance <= 0 && (
          <p className="callout">
            Não há recebimentos líquidos disponíveis para reembolso.
          </p>
        )}
        {(action === "correct" || action === "transfer") && (
          <Field label="Recebimento original">
            <select name="payment" required>
              <option value="">Selecione</option>
              {positive.map((p) => (
                <option key={p.id} value={p.id}>
                  {brl(p.amount)} · {p.method} ·{" "}
                  {String(p.paid_on || p.payment_date || "")}
                </option>
              ))}
            </select>
          </Field>
        )}
        {action === "transfer" && (
          <Field label="Fatura de destino">
            <select name="target" required>
              <option value="">Selecione</option>
              {data.invoices
                .filter(
                  (i) =>
                    i.rental_id === rentalId &&
                    i.status === "issued" &&
                    i.id !== invoice?.id,
                )
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {String(i.number).padStart(5, "0")} · saldo{" "}
                    {brl(invoiceBalance(data, i.id))}
                  </option>
                ))}
            </select>
          </Field>
        )}
        {["payment", "refund", "replace", "correct"].includes(action) && (
          <Field
            label={
              action === "correct"
                ? "Valor correto do recebimento (R$)"
                : "Valor (R$)"
            }
          >
            <input
              name="amount"
              autoFocus
              type="number"
              inputMode="decimal"
              step="0.01"
              min={action === "correct" ? 0 : 0.01}
              max={
                action === "payment"
                  ? balance
                  : action === "refund"
                    ? Math.max(0, Number(invoice?.amount) - balance)
                    : undefined
              }
              defaultValue={
                action === "payment"
                  ? balance
                  : action === "replace"
                    ? Number(invoice?.amount)
                    : undefined
              }
              required
            />
          </Field>
        )}
        {["payment", "refund", "replace"].includes(action) && (
          <Field label={action === "replace" ? "Vencimento" : "Data"}>
            <input
              name="date"
              type="date"
              required
              defaultValue={
                action === "replace" ? invoice?.due_date || "" : today()
              }
            />
          </Field>
        )}
        {action === "payment" ? (
          <Field label="Forma de pagamento">
            <select name="method">
              <option>PIX</option>
              <option>Dinheiro</option>
              <option>Transferência</option>
              <option>Cartão</option>
              <option>Outro</option>
            </select>
          </Field>
        ) : (
          <Field label="Motivo">
            <textarea name="reason" minLength={3} required rows={3} />
          </Field>
        )}
        {action === "refund" && (
          <p className="hint">
            Registre somente dinheiro efetivamente devolvido ao cliente.
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Voltar
          </button>
          <button disabled={busy}>{busy ? "Processando…" : "Confirmar"}</button>
        </div>
      </form>
    </Modal>
  );
}
