import { useEffect, useMemo, useState } from "react";
import { Minus, Package, Plus, Search } from "lucide-react";
import { Skeleton, useProgressiveWindow } from "../components/UI";
import { brl, normalize, readableError, rpc } from "../lib";
import { useCart } from "./cart-context";
import { publicPhotoUrl } from "./photos";
import type { PublicCatalogItem } from "./order";

export function CatalogPage() {
  const { items: cart, add, setQuantity } = useCart();
  const [items, setItems] = useState<PublicCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  useEffect(() => {
    let alive = true;
    rpc<PublicCatalogItem[]>("list_public_catalog")
      .then((rows) => {
        if (alive) setItems(rows || []);
      })
      .catch((reason) => {
        if (alive) setError(readableError(reason));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  const categories = useMemo(
    () =>
      [...new Set(items.map((item) => item.category_name).filter(Boolean))].sort(
        (a, b) => String(a).localeCompare(String(b), "pt-BR"),
      ) as string[],
    [items],
  );
  const visible = items.filter((item) => {
    const text = normalize(`${item.name} ${item.category_name || ""}`);
    return (
      text.includes(normalize(query)) &&
      (!category || item.category_name === category)
    );
  });
  const { count, sentinel } = useProgressiveWindow<HTMLLIElement>(
    visible.length,
    `${query}|${category}`,
  );
  const shown = visible.slice(0, count);
  return (
    <main className="store-main">
      <div className="store-intro">
        <p className="eyebrow">CATÁLOGO</p>
        <h1>Monte o pedido do seu evento</h1>
        <p>
          Escolha os itens, conte como será a festa e envie. A Paty prepara o
          orçamento e fala com você no WhatsApp.
        </p>
      </div>
      <div className="store-search">
        <Search size={18} />
        <input
          aria-label="Buscar itens"
          value={query}
          placeholder="Buscar item…"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {categories.length > 0 && (
        <div className="store-chips" role="tablist" aria-label="Categorias">
          <button
            type="button"
            className={category ? "secondary" : ""}
            onClick={() => setCategory("")}
          >
            Todos
          </button>
          {categories.map((name) => (
            <button
              key={name}
              type="button"
              className={category === name ? "" : "secondary"}
              onClick={() => setCategory(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <ul className="store-grid" aria-busy="true" aria-label="Carregando o catálogo">
          {Array.from({ length: 8 }, (_, index) => (
            <li key={index}>
              <article className="store-card store-card-skeleton">
                <div className="store-photo">
                  <Skeleton />
                </div>
                <div className="store-card-body">
                  <Skeleton className="skeleton-line short" />
                  <Skeleton className="skeleton-line" />
                  <Skeleton className="skeleton-line short" />
                  <Skeleton className="skeleton-button" />
                </div>
              </article>
            </li>
          ))}
        </ul>
      ) : visible.length === 0 ? (
        <p className="store-status">Nenhum item encontrado.</p>
      ) : (
        <ul className="store-grid">
          {shown.map((item) => {
            const line = cart.find((entry) => entry.catalog_item_id === item.id);
            const photo = publicPhotoUrl(item.photo_path);
            return (
              <li key={item.id}>
                <article className="store-card">
                  <div className="store-photo">
                    {photo ? (
                      <img src={photo} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <Package size={28} />
                    )}
                  </div>
                  <div className="store-card-body">
                    {item.category_name && <small>{item.category_name}</small>}
                    {!item.category_name && <small>&nbsp;</small>}
                    <h2>{item.name}</h2>
                    <strong>{brl(item.unit_price)}</strong>
                    {line ? (
                      <div className="store-stepper">
                        <button
                          type="button"
                          className="secondary"
                          aria-label={`Diminuir ${item.name}`}
                          onClick={() =>
                            setQuantity(item.id, line.quantity - 1)
                          }
                        >
                          <Minus size={16} />
                        </button>
                        <span>{line.quantity}</span>
                        <button
                          type="button"
                          className="secondary"
                          aria-label={`Aumentar ${item.name}`}
                          onClick={() => add(toCartItem(item))}
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => add(toCartItem(item))}>
                        <Plus size={16} /> Adicionar
                      </button>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
          {count < visible.length && (
            <li className="store-sentinel" ref={sentinel} />
          )}
        </ul>
      )}
    </main>
  );
}

function toCartItem(item: PublicCatalogItem) {
  return {
    catalog_item_id: item.id,
    name: item.name,
    unit: item.unit || "unidade",
    unit_price: Number(item.unit_price) || 0,
    photo_path: item.photo_path || null,
  };
}
