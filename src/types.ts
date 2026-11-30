export type Money = number | string;
export interface Customer {
  id: string;
  name: string;
  tax_id: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  active: boolean;
}
export interface Category {
  id: string;
  name: string;
}
export interface CatalogItem {
  id: string;
  code: string;
  name: string;
  photo_path?: string | null;
  original_name?: string | null;
  kind: "rental" | "service";
  category_id: string | null;
  unit: string;
  unit_price: Money;
  physical_quantity: Money | null;
  dimensions?: string | null;
  notes: string | null;
  active: boolean;
  review_flags?: string[];
}
export interface RentalLine {
  id?: string;
  catalog_item_id?: string | null;
  description: string;
  kind: "rental" | "service";
  unit: string;
  quantity: Money;
  unit_price: Money;
  line_total?: Money;
  position?: number;
}
export interface Installment {
  id?: string;
  amount: Money;
  due_date: string | null;
  position?: number;
  invoice_id?: string | null;
}
export interface Rental {
  id?: string;
  version?: number;
  customer_id: string | null;
  event_name: string;
  event_date: string | null;
  event_location: string;
  setup_at: string | null;
  teardown_at: string | null;
  notes: string;
  terms: string;
  status: "draft" | "confirmed" | "cancelled";
  discount_type: "fixed" | "percent";
  discount_value: Money;
  subtotal?: Money;
  discount_amount?: Money;
  total?: Money;
  confirmed_at?: string | null;
  created_at?: string;
  rental_lines: RentalLine[];
  installments: Installment[];
}
export interface Company {
  id?: string | number;
  name: string;
  tax_id?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  bank_details?: string | null;
  pix?: string | null;
  logo_url?: string | null;
  terms?: string | null;
}
export interface Invoice {
  id: string;
  rental_id: string;
  installment_id: string;
  number: number;
  amount: Money;
  due_date: string | null;
  status: "issued" | "cancelled";
  issued_at: string;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  snapshot: {
    company: Company;
    customer: Customer;
    rental: Rental;
    lines: RentalLine[];
    installment?: { position: number; count: number };
    [key: string]: unknown;
  };
}
export interface Payment {
  id: string;
  invoice_id: string;
  amount: Money;
  payment_date?: string;
  date?: string;
  method: string;
  kind?: string;
  created_at?: string;
  [key: string]: unknown;
}
export interface Refund {
  id: string;
  invoice_id: string;
  amount: Money;
  refund_date?: string;
  refunded_on?: string;
  reason: string;
}
export interface Audit {
  id: string;
  rental_id?: string;
  entity_id?: string;
  action: string;
  created_at: string;
  details?: unknown;
}
export interface SiteRequestLine {
  id: string;
  request_id: string;
  catalog_item_id?: string | null;
  description: string;
  unit: string;
  unit_price: Money;
  quantity: Money;
  position?: number;
}
export interface SiteRequest {
  id: string;
  contact_name: string;
  phone: string;
  event_date: string;
  event_time: string;
  notes: string;
  fulfillment: "pickup" | "freight";
  postal_code: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  recipient_name: string;
  status: "novo" | "orcado" | "dispensado";
  rental_id?: string | null;
  created_at?: string;
  lines: SiteRequestLine[];
}
export interface DataSet {
  customers: Customer[];
  categories: Category[];
  catalog: CatalogItem[];
  rentals: Rental[];
  invoices: Invoice[];
  payments: Payment[];
  refunds: Refund[];
  audit: Audit[];
  company: Company;
  siteRequests: SiteRequest[];
}
