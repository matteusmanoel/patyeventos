import { Link, useLocation } from "react-router-dom";
import { requestCode } from "../lib";

export function SentPage() {
  const requestId = (
    useLocation().state as { requestId?: string } | null
  )?.requestId;
  const code = requestId ? requestCode(requestId) : "";
  return (
    <main className="store-main">
      <div className="store-empty">
        <p className="eyebrow">PEDIDO ENVIADO</p>
        <h1>Recebemos seu pedido</h1>
        {code && <p className="store-request-code">Pedido {code}</p>}
        <p>
          A Paty monta o orçamento e fala com você no WhatsApp.
        </p>
        <Link to="/" className="store-link-button">
          Voltar ao catálogo
        </Link>
      </div>
    </main>
  );
}
