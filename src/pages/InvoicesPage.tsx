import { useRef, useState } from "react";
import { Eye, Wallet } from "lucide-react";
import { FinanceModal } from "../components/FinanceModal";
import {
  brl,
  dateLabel,
  invoiceBalance,
  readableError,
  rpc,
} from "../lib";
import type { DataSet, Invoice, Rental } from "../types";
import "./pages.css";

export function InvoicesPage({
  data,
  refresh,
  counterConfigured,
  initialRentalId,
  preset = "all",
  onOpenSettings,
  onPrint,
}: {
  data: DataSet;
  refresh: () => Promise<void>;
  counterConfigured: boolean;
  initialRentalId?: string;
  preset?: string;
  onOpenSettings: () => void;
  onPrint: (rental: Rental, invoice: Invoice) => void;
}) {
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [receiving, setReceiving] = useState<Invoice | null>(null);
  const requests = useRef(new Map<string, string>());
  const scoped = data.rentals.find((rental) => rental.id === initialRentalId);
  const inScope = (rentalId: string | undefined) =>
    !scoped || rentalId === scoped.id;

  const pending = data.rentals
    .filter(
      (rental) => rental.status === "confirmed" && inScope(rental.id),
    )
    .flatMap((rental) =>
      rental.installments
        .filter(
          (installment) =>
            installment.id &&
            !data.invoices.some(
              (invoice) =>
                invoice.installment_id === installment.id &&
                invoice.status === "issued",
            ),
        )
        .map((installment) => ({ rental, installment })),
    )
    .sort((a, b) =>
      (a.installment.due_date || "").localeCompare(b.installment.due_date || ""),
    );

  const openInvoices = [...data.invoices]
    .filter(
      (invoice) =>
        invoice.status === "issued" &&
        inScope(invoice.rental_id) &&
        invoiceBalance(data, invoice.id) > 0,
    )
    .sort((a, b) => (a.due_date || "").localeCompare(b.due_date || ""));

  const rows =
    preset === "open"
      ? openInvoices.map((invoice) => ({ kind: "open" as const, invoice }))
      : [
          ...pending.map((item) => ({ kind: "pending" as const, ...item })),
          ...openInvoices.map((invoice) => ({ kind: "open" as const, invoice })),
        ];

  async function issue(installmentId: string, version?: number) {
    if (busyId) return;
    setBusyId(installmentId);
    setError("");
    setMessage("");
    try {
      let request = requests.current.get(installmentId);
      if (!request) {
        request = crypto.randomUUID();
        requests.current.set(installmentId, request);
      }
      await rpc("issue_invoice", {
        p_installment_id: installmentId,
        p_request_id: request,
        p_expected_version: version,
      });
      await refresh();
      setMessage("Fatura emitida.");
    } catch (reason) {
      setError(readableError(reason));
    } finally {
      setBusyId("");
    }
  }

  function customerOf(rental: Rental | undefined) {
    return (
      data.customers.find((customer) => customer.id === rental?.customer_id)
        ?.name || "Cliente"
    );
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Faturas</h1>
          {scoped && (
            <p>{scoped.event_name || "Locação sem nome"}</p>
          )}
        </div>
      </div>
      {message && (
        <p className="success" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!counterConfigured && (
        <p className="callout">
          A numeração das faturas ainda não foi configurada.
        </p>
      )}
      {!data.company.pix?.trim() && !data.company.bank_details?.trim() && (
        <div className="callout">
          <p>PIX e dados bancários estão em branco. A fatura sai sem forma de pagamento.</p>
          <button type="button" className="text-button" onClick={onOpenSettings}>
            Ir para Configurações
          </button>
        </div>
      )}
      <section className="panel list-panel">
        <div className="invoice-table-wrap">
          <table className="invoice-table">
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Evento</th>
                <th>Referência</th>
                <th>Vencimento</th>
                <th>Valor</th>
                <th>Saldo</th>
                <th>Situação</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td className="invoice-empty" colSpan={8}>
                    {preset === "open"
                      ? "Nenhuma fatura em aberto."
                      : "Nenhuma parcela pendente ou fatura em aberto."}
                  </td>
                </tr>
              )}
              {rows.map((row) => {
                if (row.kind === "pending") {
                  const { rental, installment } = row;
                  const position =
                    installment.position ||
                    rental.installments.findIndex(
                      (item) => item.id === installment.id,
                    ) + 1;
                  return (
                    <tr key={installment.id}>
                      <td>{customerOf(rental)}</td>
                      <td>{rental.event_name || "Sem nome"}</td>
                      <td>Parcela {position}</td>
                      <td>{dateLabel(installment.due_date)}</td>
                      <td>{brl(installment.amount)}</td>
                      <td>{brl(installment.amount)}</td>
                      <td>A emitir</td>
                      <td>
                        <div className="invoice-actions">
                          <button
                            type="button"
                            disabled={
                              !counterConfigured ||
                              !installment.id ||
                              busyId === installment.id
                            }
                            onClick={() =>
                              installment.id &&
                              void issue(installment.id, rental.version)
                            }
                          >
                            {busyId === installment.id ? "Emitindo…" : "Emitir"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }
                const invoice = row.invoice;
                const rental =
                  data.rentals.find((item) => item.id === invoice.rental_id) ||
                  invoice.snapshot.rental;
                const balance = invoiceBalance(data, invoice.id);
                return (
                  <tr key={invoice.id}>
                    <td>{invoice.snapshot.customer.name}</td>
                    <td>{rental.event_name || "Sem nome"}</td>
                    <td>Fatura {String(invoice.number).padStart(5, "0")}</td>
                    <td>{dateLabel(invoice.due_date)}</td>
                    <td>{brl(invoice.amount)}</td>
                    <td>{brl(balance)}</td>
                    <td>
                      {balance < Number(invoice.amount) ? "Parcial" : "Em aberto"}
                    </td>
                    <td>
                      <div className="invoice-actions">
                        <button
                          type="button"
                          className="secondary"
                          aria-label="Visualizar fatura"
                          onClick={() => onPrint(rental, invoice)}
                        >
                          <Eye size={16} />
                          Visualizar
                        </button>
                        <button
                          type="button"
                          aria-label="Registrar recebimento"
                          disabled={balance <= 0}
                          onClick={() => setReceiving(invoice)}
                        >
                          <Wallet size={16} />
                          Receber
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      {receiving && (
        <FinanceModal
          action="payment"
          invoice={receiving}
          rentalId={receiving.rental_id}
          data={data}
          onClose={() => setReceiving(null)}
          onDone={async () => {
            await refresh();
            setMessage("Recebimento registrado.");
          }}
        />
      )}
    </>
  );
}
