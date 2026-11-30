import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  CART_KEY,
  addToCart,
  parseCart,
  setCartQuantity,
  type CartItem,
} from "./cart";

type CartContextValue = {
  items: CartItem[];
  add: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  setQuantity: (id: string, quantity: number) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() =>
    typeof localStorage === "undefined"
      ? []
      : parseCart(localStorage.getItem(CART_KEY)),
  );
  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  }, [items]);
  const value = useMemo<CartContextValue>(
    () => ({
      items,
      add: (item, quantity) =>
        setItems((current) => addToCart(current, item, quantity)),
      setQuantity: (id, quantity) =>
        setItems((current) => setCartQuantity(current, id, quantity)),
      clear: () => setItems([]),
    }),
    [items],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const value = useContext(CartContext);
  if (!value) throw new Error("O carrinho só existe na vitrine.");
  return value;
}
