import { Link, Outlet, useLocation } from "react-router-dom";
import { ShoppingBag } from "lucide-react";
import { brl, lineAmount } from "../lib";
import { cartUnits } from "./cart";
import { useCart } from "./cart-context";

export function StoreLayout() {
  const { items } = useCart();
  const location = useLocation();
  const units = cartUnits(items);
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
  const showBar = location.pathname === "/" && units > 0;
  return (
    <div className={showBar ? "store store-with-bar" : "store"}>
      <header className="store-header">
        <Link to="/" className="store-brand">
          <img src="/brand/logo-round.png" alt="" />
          <span>
            Paty Eventos
            <small>LOCAÇÃO PARA O SEU EVENTO</small>
          </span>
        </Link>
        <Link
          to="/pedido"
          className="store-bag"
          aria-label={
            units > 0
              ? `Abrir pedido, ${units} ${units === 1 ? "item" : "itens"}`
              : "Abrir pedido"
          }
        >
          <ShoppingBag size={20} />
          {units > 0 && <span>{units > 9 ? "9+" : units}</span>}
        </Link>
      </header>
      <Outlet />
      <footer className="store-footer">
        <p>Os valores são de referência. A Paty confirma o orçamento com você.</p>
        <Link to="/admin">Área da gestora</Link>
      </footer>
      {showBar && (
        <div className="store-bar">
          <div>
            <strong>
              {units} {units === 1 ? "item" : "itens"}
            </strong>
            <span>{brl(total)}</span>
          </div>
          <Link to="/pedido">Continuar</Link>
        </div>
      )}
    </div>
  );
}
