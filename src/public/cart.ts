export const CART_KEY = "paty-site-cart";

export type CartItem = {
  catalog_item_id: string;
  name: string;
  unit: string;
  unit_price: number;
  quantity: number;
  photo_path: string | null;
};

const INTEGER_UNITS = new Set(["unidade", "un", "un.", "pacote"]);

export function isIntegerUnit(unit: string): boolean {
  return INTEGER_UNITS.has(unit);
}

export function clampQuantity(unit: string, quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 1;
  const capped = Math.min(9999, quantity);
  if (isIntegerUnit(unit)) return Math.max(1, Math.trunc(capped));
  return Math.round(capped * 1000) / 1000;
}

export function addToCart(
  items: CartItem[],
  item: Omit<CartItem, "quantity">,
  quantity = 1,
): CartItem[] {
  const qty = clampQuantity(item.unit, quantity);
  const index = items.findIndex(
    (line) => line.catalog_item_id === item.catalog_item_id,
  );
  if (index < 0) return [...items, { ...item, quantity: qty }];
  return items.map((line, position) =>
    position === index
      ? {
          ...line,
          ...item,
          quantity: clampQuantity(item.unit, line.quantity + qty),
        }
      : line,
  );
}

export function setCartQuantity(
  items: CartItem[],
  id: string,
  quantity: number,
): CartItem[] {
  return items.flatMap((line) => {
    if (line.catalog_item_id !== id) return [line];
    if (quantity <= 0) return [];
    return [{ ...line, quantity: clampQuantity(line.unit, quantity) }];
  });
}

export function cartUnits(items: CartItem[]): number {
  return items.reduce((sum, line) => sum + line.quantity, 0);
}

export function parseCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (
        !item ||
        typeof item !== "object" ||
        typeof (item as CartItem).catalog_item_id !== "string" ||
        typeof (item as CartItem).name !== "string"
      )
        return [];
      const source = item as Partial<CartItem>;
      const unit = typeof source.unit === "string" ? source.unit : "unidade";
      return [
        {
          catalog_item_id: source.catalog_item_id as string,
          name: source.name as string,
          unit,
          unit_price: Number(source.unit_price) || 0,
          quantity: clampQuantity(unit, Number(source.quantity)),
          photo_path:
            typeof source.photo_path === "string" ? source.photo_path : null,
        },
      ];
    });
  } catch {
    return [];
  }
}
