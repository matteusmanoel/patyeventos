import type {
  Company,
  Customer,
  Invoice,
  Rental,
  RentalLine,
  Money,
} from "../types";
import "./print.css";

export interface PrintDocumentProps {
  kind: "quote" | "order" | "invoice";
  rental: Rental;
  customer: Customer;
  company: Company;
  invoice?: Invoice;
}

const brl = (value: Money | undefined) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(value ?? 0),
  );
const quantity = (value: Money) =>
  new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(
    Number(value),
  );
const date = (value: string | null | undefined) => {
  if (!value) return "Não informado";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
};
const schedule = (value: string | null | undefined) => {
  if (!value) return "A combinar";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        dateStyle: "short",
        timeStyle: "short",
      });
};
const totalLine = (line: RentalLine) =>
  line.line_total ??
  Math.round(Number(line.quantity) * Number(line.unit_price) * 100) / 100;

/** Invoice render always reads its immutable snapshot, never today's company/client. */
export function PrintDocument({
  kind,
  rental,
  customer,
  company,
  invoice,
}: PrintDocumentProps) {
  if (kind === "invoice" && !invoice)
    return <p role="alert">Selecione uma fatura emitida para visualizar.</p>;
  if (
    kind === "invoice" &&
    (!invoice?.snapshot?.company ||
      !invoice.snapshot.customer ||
      !invoice.snapshot.rental ||
      !invoice.snapshot.lines)
  ) {
    return (
      <p role="alert">
        A cópia histórica desta fatura está incompleta. A impressão foi
        bloqueada para preservar os dados originais.
      </p>
    );
  }
  const historical = kind === "invoice" ? invoice?.snapshot : undefined;
  const displayedRental = historical?.rental ?? rental;
  const displayedCustomer = historical?.customer ?? customer;
  const displayedCompany = historical?.company ?? company;
  const lines = historical?.lines ?? rental.rental_lines;
  const isOrder = kind === "order";
  const title = isOrder
    ? "Ordem de serviço"
    : kind === "quote"
      ? "Orçamento"
      : "Fatura de locação";
  const subtotal =
    displayedRental.subtotal ??
    lines.reduce(
      (sum, line) => sum + Math.round(Number(totalLine(line)) * 100),
      0,
    ) / 100;
  const discount =
    displayedRental.discount_amount ??
    (displayedRental.discount_type === "percent"
      ? Math.round(Number(subtotal) * Number(displayedRental.discount_value)) /
        100
      : Number(displayedRental.discount_value));
  const total =
    displayedRental.total ??
    Math.round((Number(subtotal) - Number(discount)) * 100) / 100;
  const installment = historical?.installment;
  return (
    <article className="paty-document" aria-label={title}>
      <header className="doc-header">
        <img
          src={
            displayedCompany.logo_url || "/brand/paty-eventos-logo-original.png"
          }
          alt="Logo Paty Eventos"
          className="doc-logo"
        />
        <div className="doc-company">
          <strong>{displayedCompany.name}</strong>
          {displayedCompany.tax_id && (
            <span>CNPJ/CPF: {displayedCompany.tax_id}</span>
          )}
          {displayedCompany.address && <span>{displayedCompany.address}</span>}
          <span>
            {[displayedCompany.phone, displayedCompany.email]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        <div className="doc-id">
          <h1>{title}</h1>
          {kind === "invoice" && invoice && (
            <>
              <strong>Nº {String(invoice.number).padStart(5, "0")}</strong>
              <span>Emissão: {date(invoice.issued_at)}</span>
            </>
          )}
          {kind !== "invoice" && (
            <span>
              Locação:{" "}
              {displayedRental.id?.slice(0, 8).toUpperCase() || "Rascunho"}
            </span>
          )}
        </div>
      </header>
      {kind === "invoice" && invoice?.status === "cancelled" && (
        <div className="doc-cancelled">
          FATURA CANCELADA · {date(invoice.cancelled_at)}
          <br />
          {invoice.cancellation_reason}
        </div>
      )}
      <section className="doc-details">
        <div>
          <h2>Cliente</h2>
          <strong>{displayedCustomer.name}</strong>
          {displayedCustomer.tax_id && (
            <p>CPF/CNPJ: {displayedCustomer.tax_id}</p>
          )}
          {displayedCustomer.address && <p>{displayedCustomer.address}</p>}
          {displayedCustomer.phone && <p>Contato: {displayedCustomer.phone}</p>}
        </div>
        <div>
          <h2>Evento</h2>
          <strong>{displayedRental.event_name || "Não informado"}</strong>
          <p>Data: {date(displayedRental.event_date)}</p>
          {displayedRental.event_location && (
            <p>Local: {displayedRental.event_location}</p>
          )}
          {isOrder && (
            <>
              <p>Montagem: {schedule(displayedRental.setup_at)}</p>
              <p>Retirada: {schedule(displayedRental.teardown_at)}</p>
            </>
          )}
        </div>
      </section>
      <table className="doc-lines">
        <thead>
          <tr>
            <th>Item</th>
            <th>Descrição</th>
            <th>Unidade</th>
            <th className="doc-number" aria-label="Quantidade">
              Qtde.
            </th>
            {!isOrder && (
              <>
                <th className="doc-number" aria-label="Valor unitário">
                  Valor unit.
                </th>
                <th className="doc-number">Total</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {lines.map((line, index) => (
            <tr key={line.id || index}>
              <td>{String(index + 1).padStart(2, "0")}</td>
              <td>{line.description}</td>
              <td>{line.unit}</td>
              <td className="doc-number">{quantity(line.quantity)}</td>
              {!isOrder && (
                <>
                  <td className="doc-number">{brl(line.unit_price)}</td>
                  <td className="doc-number">{brl(totalLine(line))}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!isOrder && (
        <section className="doc-totals">
          <dl>
            <div>
              <dt>Subtotal dos itens e serviços</dt>
              <dd>{brl(subtotal)}</dd>
            </div>
            <div>
              <dt>Desconto</dt>
              <dd>{brl(discount)}</dd>
            </div>
            <div className="doc-total">
              <dt>Total da locação</dt>
              <dd>{brl(total)}</dd>
            </div>
          </dl>
          {kind === "invoice" && invoice && (
            <div className="doc-charge">
              <p>
                {installment
                  ? `Parcela ${installment.position} de ${installment.count}`
                  : "Cobrança desta fatura"}
              </p>
              <strong>Valor desta fatura: {brl(invoice.amount)}</strong>
              <p>Vencimento: {date(invoice.due_date)}</p>
            </div>
          )}
        </section>
      )}
      {!isOrder &&
        kind === "invoice" &&
        (displayedCompany.bank_details || displayedCompany.pix) && (
          <section className="doc-section">
            <h2>Dados para pagamento</h2>
            {displayedCompany.bank_details && (
              <p>{displayedCompany.bank_details}</p>
            )}
            {displayedCompany.pix && <p>PIX: {displayedCompany.pix}</p>}
          </section>
        )}
      {displayedRental.notes && (
        <section className="doc-section">
          <h2>Observações</h2>
          <p>{displayedRental.notes}</p>
        </section>
      )}
      {!isOrder && displayedRental.terms && (
        <section className="doc-section">
          <h2>Condições comerciais</h2>
          <p>{displayedRental.terms}</p>
        </section>
      )}
      {isOrder && (
        <section className="doc-signatures">
          <span>Responsável pela montagem</span>
          <span>Conferência dos itens</span>
        </section>
      )}
      <footer className="doc-footer">
        {displayedCompany.name} · {title}
        {kind === "quote" ? " · Sujeito à confirmação da empresa" : ""}
      </footer>
    </article>
  );
}
