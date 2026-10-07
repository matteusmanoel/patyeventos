import { createClient } from "@supabase/supabase-js";
import type { Money, Rental, RentalLine, DataSet } from "./types";
const url = import.meta.env.VITE_SUPABASE_URL;
const key =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;
export const brl = (value: Money | undefined | null) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(value || 0),
  );
export const dateLabel = (date: string | null | undefined) =>
  date
    ? new Date(
        date.length === 10 ? `${date}T12:00:00` : date,
      ).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
    : "Não informada";
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
function scaled(value: Money, precision: number): bigint {
  let str = String(value);
  if (/[eE]/.test(str)) {
    const number = Number(str);
    if (!Number.isFinite(number) || Math.abs(number) > 1e14) return 0n;
    str = number.toFixed(10);
  }
  const negative = str.startsWith("-");
  const [whole, fraction = ""] = str.replace(/^[-+]/, "").split(".");
  const factor = 10n ** BigInt(precision);
  const digits = (fraction + "0".repeat(precision)).slice(0, precision);
  const rounded =
    BigInt(whole || "0") * factor +
    BigInt(digits || "0") +
    (Number(fraction[precision] || 0) >= 5 ? 1n : 0n);
  return negative ? -rounded : rounded;
}
export function lineAmount(line: RentalLine): number {
  return (
    Number(
      (scaled(line.quantity, 3) * scaled(line.unit_price, 2) + 500n) / 1000n,
    ) / 100
  );
}
export function decimal(value: Money): bigint {
  return scaled(value, 3);
}
export function totals(rental: Rental) {
  const cents = rental.rental_lines.reduce(
    (sum, line) =>
      sum +
      (scaled(line.quantity, 3) * scaled(line.unit_price, 2) + 500n) / 1000n,
    0n,
  );
  const discount =
    rental.discount_type === "percent"
      ? (cents * scaled(rental.discount_value, 4) + 500000n) / 1000000n
      : scaled(rental.discount_value, 2);
  return {
    subtotal: Number(cents) / 100,
    discount: Number(discount) / 100,
    total: Number(cents - discount) / 100,
  };
}
export function invoiceBalance(data: DataSet, id: string) {
  const invoice = data.invoices.find((i) => i.id === id);
  return (
    Math.round(
      (Number(invoice?.amount || 0) -
        data.payments
          .filter((p) => p.invoice_id === id)
          .reduce((s, p) => s + Number(p.amount), 0) +
        data.refunds
          .filter((p) => p.invoice_id === id)
          .reduce((s, p) => s + Number(p.amount), 0)) *
        100,
    ) / 100
  );
}
export const emptyRental = (terms = ""): Rental => ({
  customer_id: null,
  event_name: "",
  event_date: null,
  event_location: "",
  setup_at: null,
  teardown_at: null,
  notes: "",
  terms,
  status: "draft",
  discount_type: "fixed",
  discount_value: 0,
  rental_lines: [],
  installments: [],
});
export async function rpc<T>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (!supabase) throw new Error("Conexão ainda não configurada.");
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}
export function readableError(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error && "message" in error
        ? String(error.message)
        : "Não foi possível concluir. Tente novamente.";
  if (message.includes("duplicate key"))
    return "Já existe um cadastro com esses dados. Confira o nome ou CPF/CNPJ e selecione o cadastro existente.";
  if (message.includes("violates check constraint"))
    return "Confira os campos informados. Quantidades e parcelas devem ser positivas; itens cobrados por unidade exigem quantidade inteira.";
  if (message.includes("null value in column"))
    return "Há uma informação obrigatória faltando. Confira os campos e tente novamente.";
  if (message.includes("Invalid login")) return "E-mail ou senha incorretos.";
  if (
    message.includes("permission") ||
    message.includes("authorized") ||
    message.includes("autoriz")
  )
    return "Esta conta não está autorizada. Fale com o administrador.";
  if (message.includes("Failed to fetch"))
    return "Não foi possível conectar. Confira sua conexão e tente novamente.";
  return message;
}

export function localDateTime(value: string | null): string {
  if (!value) return "";
  if (!value.includes("Z") && !/[+-]\d\d:\d\d$/.test(value))
    return value.slice(0, 16);
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
  return parts.replace(" ", "T");
}
export function eventTimestamp(value: string | null): string | null {
  if (!value) return null;
  return new Date(
    value.includes("Z") || /[+-]\d\d:\d\d$/.test(value)
      ? value
      : value + "-03:00",
  ).toISOString();
}
