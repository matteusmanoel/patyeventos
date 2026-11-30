import { phoneDigits } from "../lib";

export type PublicCatalogItem = {
  id: string;
  name: string;
  photo_path?: string | null;
  category_name?: string | null;
  unit: string;
  unit_price: number | string;
};

export type CheckoutValues = {
  contactName: string;
  phone: string;
  eventDate: string;
  eventTime: string;
  notes: string;
  fulfillment: "pickup" | "freight";
  postalCode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  recipientName: string;
  companyWebsite: string;
};

export type CheckoutErrors = Partial<
  Record<keyof CheckoutValues | "lines", string>
>;

export const emptyCheckout: CheckoutValues = {
  contactName: "",
  phone: "",
  eventDate: "",
  eventTime: "",
  notes: "",
  fulfillment: "pickup",
  postalCode: "",
  street: "",
  number: "",
  complement: "",
  neighborhood: "",
  city: "",
  state: "",
  recipientName: "",
  companyWebsite: "",
};

export function formatCep(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

export function validateCheckout(
  values: CheckoutValues,
  itemCount: number,
): CheckoutErrors {
  const errors: CheckoutErrors = {};
  if (itemCount < 1) errors.lines = "Adicione ao menos um item.";
  if (values.contactName.trim().length < 2)
    errors.contactName = "Informe o nome completo.";
  if (!/^\d{10,11}$/.test(phoneDigits(values.phone)))
    errors.phone = "Informe o telefone com DDD.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.eventDate))
    errors.eventDate = "Informe a data do evento.";
  if (
    values.eventTime &&
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(values.eventTime)
  )
    errors.eventTime = "Informe um horário válido.";
  if (values.notes.trim().length > 2000)
    errors.notes = "As observações estão longas demais.";
  if (values.fulfillment === "freight") {
    if (!/^\d{8}$/.test(values.postalCode.replace(/\D/g, "")))
      errors.postalCode = "Informe um CEP válido.";
    if (values.street.trim().length < 2) errors.street = "Informe o endereço.";
    if (values.number.trim().length < 1) errors.number = "Informe o número.";
    if (values.neighborhood.trim().length < 2)
      errors.neighborhood = "Informe o bairro.";
    if (values.city.trim().length < 2) errors.city = "Informe a cidade.";
    if (!/^[A-Za-z]{2}$/.test(values.state.trim()))
      errors.state = "Informe o estado.";
    if (values.recipientName.trim().length < 2)
      errors.recipientName = "Informe o nome do destinatário.";
  }
  return errors;
}

export function checkoutPayload(
  values: CheckoutValues,
  lines: { catalog_item_id: string; quantity: number }[],
) {
  const freight = values.fulfillment === "freight";
  return {
    contact_name: values.contactName.trim(),
    phone: phoneDigits(values.phone),
    event_date: values.eventDate,
    event_time: values.eventTime,
    notes: values.notes.trim(),
    fulfillment: values.fulfillment,
    postal_code: freight ? values.postalCode.replace(/\D/g, "") : "",
    street: freight ? values.street.trim() : "",
    number: freight ? values.number.trim() : "",
    complement: freight ? values.complement.trim() : "",
    neighborhood: freight ? values.neighborhood.trim() : "",
    city: freight ? values.city.trim() : "",
    state: freight ? values.state.trim().toUpperCase() : "",
    recipient_name: freight ? values.recipientName.trim() : "",
    lines: lines.map((line) => ({
      catalog_item_id: line.catalog_item_id,
      quantity: line.quantity,
    })),
    company_website: values.companyWebsite,
  };
}
