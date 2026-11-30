import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { Badge } from "../components/UI";
import {
  brl,
  dateLabel,
  deliveryAddress,
  formatQuantity,
  formatQuoteMessage,
  lineAmount,
  maskPhone,
  quoteWhatsappUrl,
  readableError,
  requestCode,
  rpc,
  totals,
} from "../lib";
import type { DataSet, Rental, SiteRequest } from "../types";

export function SiteRequestsPage({
  data,
  refresh,
  onOpenRental,
}: {
  data: DataSet;
  refresh: () => Promise<void>;
  onOpenRental: (rental: Rental) => void;
}) {
  const [filter, setFilter] = useState<"novo" | "todos">("novo");
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const rows = [...data.siteRequests].sort((a, b) =>
    (b.created_at || "").localeCompare(a.created_at || ""),
  );
  const visible =
    filter === "novo" ? rows.filter((row) => row.status === "novo") : rows;
  const current = rows.find((row) => row.id === selected) || null;

  async function quote(request: SiteRequest) {
    setBusy(request.id);
    setError("");
    try {
      const rental = await rpc<Rental>("open_site_request_quote", {
        p_id: request.id,
      });
      await refresh();
      onOpenRental(rental);
    } catch (reason) {
      setError(readableError(reason));
    } finally {
      setBusy("");
    }
  }

  async function dismiss(request: SiteRequest) {
    if (!window.confirm("Dispensar este pedido do site?")) return;
    setBusy(request.id);
    setError("");
    try {
      await rpc("dismiss_site_request", { p_id: request.id });
      await refresh();
      setSelected(null);
    } catch (reason) {
      setError(readableError(reason));
    } finally {
      setBusy("");
    }
  }

  if (current) {
    const rental = data.rentals.find((item) => item.id === current.rental_id);
    const reference = current.lines.reduce(
      (sum, line) =>
        sum +
        lineAmount({
          description: line.description,
          kind: "rental",
          unit: line.unit,
          quantity: line.quantity,
          unit_price: line.unit_price,
        }),
      0,
    );
    const address =
      current.fulfillment === "freight"
        ? deliveryAddress(current)
        : rental?.event_location || "";
    const href = quoteWhatsappUrl(
      current.phone,
      formatQuoteMessage({
        contactName: current.contact_name,
        eventDate: rental?.event_date || current.event_date,
        eventTime: current.event_time,
        fulfillment: current.fulfillment,
        address,
        lines: rental?.rental_lines?.length ? rental.rental_lines : current.lines,
        total: rental ? totals(rental).total : reference,
      }),
    );
    return (
      <div className="site-request">
        <button className="text-button" onClick={() => setSelected(null)}>
          Voltar para a fila
        </button>
        <div className="page-heading">
          <div>
            <h1>{current.contact_name}</h1>
            <p>
              Pedido {requestCode(current.id)} · {maskPhone(current.phone)} ·{" "}
              {dateLabel(current.event_date)}
              {current.event_time ? ` às ${current.event_time}` : ""}
            </p>
          </div>
          <Badge>{statusLabel(current.status)}</Badge>
        </div>
        <section className="panel">
          <p>
            {current.fulfillment === "freight"
              ? `Frete · ${address}`
              : "Retirada na loja"}
          </p>
          {current.recipient_name && current.fulfillment === "freight" && (
            <p>Destinatário: {current.recipient_name}</p>
          )}
          {current.notes && <p>{current.notes}</p>}
          <ul className="site-request-lines">
            {current.lines.map((line) => (
              <li key={line.id}>
                <span>
                  {line.description} × {formatQuantity(line.quantity)}
                </span>
                <strong>
                  {brl(
                    lineAmount({
                      description: line.description,
                      kind: "rental",
                      unit: line.unit,
                      quantity: line.quantity,
                      unit_price: line.unit_price,
                    }),
                  )}
                </strong>
              </li>
            ))}
          </ul>
          <p className="site-request-total">
            Referência <strong>{brl(reference)}</strong>
          </p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button disabled={busy === current.id} onClick={() => void quote(current)}>
              {current.status === "orcado" ? "Abrir orçamento" : "Gerar orçamento"}
            </button>
            {href ? (
              <a className="button-link" href={href} target="_blank" rel="noreferrer">
                <MessageCircle size={16} /> Enviar no WhatsApp
              </a>
            ) : (
              <p className="hint">Telefone insuficiente para abrir o WhatsApp.</p>
            )}
            {current.status === "novo" && (
              <button
                className="text-button danger-text"
                disabled={busy === current.id}
                onClick={() => void dismiss(current)}
              >
                Dispensar
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Pedidos do site</h1>
          <p>Pedidos enviados pelo catálogo público, prontos para virar orçamento.</p>
        </div>
        <div className="page-tabs" role="tablist" aria-label="Pedidos">
          <button
            type="button"
            role="tab"
            aria-selected={filter === "novo"}
            className={filter === "novo" ? "" : "secondary"}
            onClick={() => setFilter("novo")}
          >
            Novos
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "todos"}
            className={filter === "todos" ? "" : "secondary"}
            onClick={() => setFilter("todos")}
          >
            Todos
          </button>
        </div>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {visible.length === 0 ? (
        <section className="panel">
          <p>Nenhum pedido {filter === "novo" ? "novo" : ""} por aqui.</p>
        </section>
      ) : (
        <ul className="site-request-list">
          {visible.map((request) => {
            const brief = requestBrief(request, data);
            return (
              <li key={request.id} className="site-request-card">
                <button
                  type="button"
                  className="site-request-open"
                  onClick={() => setSelected(request.id)}
                >
                  <span>
                    <strong>{request.contact_name}</strong>
                    <small>Pedido {requestCode(request.id)}</small>
                    <small>
                      {dateLabel(request.event_date)} · {request.lines.length}{" "}
                      {request.lines.length === 1 ? "item" : "itens"} ·{" "}
                      {request.fulfillment === "freight" ? "Frete" : "Retirada"}
                    </small>
                    <small>Referência {brl(brief.reference)}</small>
                  </span>
                  <Badge>{statusLabel(request.status)}</Badge>
                </button>
                <div className="site-request-actions">
                  <button
                    type="button"
                    disabled={busy === request.id}
                    onClick={() => void quote(request)}
                  >
                    {request.status === "orcado"
                      ? "Abrir orçamento"
                      : "Gerar orçamento"}
                  </button>
                  {brief.href ? (
                    <a
                      className="button-link"
                      href={brief.href}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle size={16} /> WhatsApp
                    </a>
                  ) : (
                    <span className="hint">Sem WhatsApp</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function requestBrief(request: SiteRequest, data: DataSet) {
  const rental = data.rentals.find((item) => item.id === request.rental_id);
  const reference = request.lines.reduce(
    (sum, line) =>
      sum +
      lineAmount({
        description: line.description,
        kind: "rental",
        unit: line.unit,
        quantity: line.quantity,
        unit_price: line.unit_price,
      }),
    0,
  );
  const address =
    request.fulfillment === "freight"
      ? deliveryAddress(request)
      : rental?.event_location || "";
  const href = quoteWhatsappUrl(
    request.phone,
    formatQuoteMessage({
      contactName: request.contact_name,
      eventDate: rental?.event_date || request.event_date,
      eventTime: request.event_time,
      fulfillment: request.fulfillment,
      address,
      lines: rental?.rental_lines?.length ? rental.rental_lines : request.lines,
      total: rental ? totals(rental).total : reference,
    }),
  );
  return { reference, href };
}

function statusLabel(status: SiteRequest["status"]): string {
  if (status === "orcado") return "Orçado";
  if (status === "dispensado") return "Dispensado";
  return "Novo";
}
