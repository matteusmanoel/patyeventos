import {
  useCallback,
  useEffect,
  useState,
  lazy,
  Suspense,
  type FormEvent,
} from "react";
import type { Session } from "@supabase/supabase-js";
import {
  CalendarDays,
  Users,
  Package,
  Settings,
  Plus,
  Search,
  LogOut,
  ArrowUpRight,
  Download,
  Printer,
  RefreshCw,
  LayoutDashboard,
  FileText,
  Inbox,
  X,
} from "lucide-react";
import {
  supabase,
  rpc,
  readableError,
  brl,
  dateLabel,
  emptyRental,
  normalize,
} from "./lib";
import type {
  DataSet,
  Rental,
  Customer,
  CatalogItem,
  Invoice,
  Company,
} from "./types";
import {
  Empty,
  Badge,
  Field,
  DocumentInput,
  PhoneAction,
  AdminSkeleton,
  useProgressiveWindow,
} from "./components/UI";
import { RecordModal } from "./components/RecordModal";
import { RentalEditor } from "./components/RentalEditor";
import { PrintDocument } from "./documents/PrintDocument";
const Dashboard = lazy(() =>
  import("./pages/Dashboard").then((module) => ({ default: module.Dashboard })),
);
import { InvoicesPage } from "./pages/InvoicesPage";
import { SiteRequestsPage } from "./pages/SiteRequestsPage";
import { getProductPhotoUrl, withProductPhotos } from "./storage";

function ProductPhoto({ path }: { path?: string | null }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let active = true;
    setUrl("");
    if (path)
      void getProductPhotoUrl(path)
        .then((u) => {
          if (active) setUrl(u);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [path]);
  return url ? (
    <img src={url} alt="" loading="lazy" decoding="async" />
  ) : path ? (
    <span className="skeleton" />
  ) : (
    <Package size={22} />
  );
}
function CatalogRows({
  items,
  categories,
  resetKey,
  onOpen,
}: {
  items: CatalogItem[];
  categories: { id: string; name: string }[];
  resetKey: string;
  onOpen: (item: CatalogItem) => void;
}) {
  const { count, sentinel } = useProgressiveWindow(items.length, resetKey);
  const shown = items.slice(0, count);
  return (
    <>
      <div className="catalog-list">
        {shown.map((item) => (
          <button
            key={item.id}
            className="catalog-row"
            onClick={() => onOpen(item)}
          >
            <div className="catalog-icon">
              <ProductPhoto path={item.photo_path} />
            </div>
            <div className="catalog-details">
              <strong>{item.name.toLocaleUpperCase("pt-BR")}</strong>
              <small>
                {item.code} ·{" "}
                {categories.find((category) => category.id === item.category_id)
                  ?.name || "Sem categoria"}{" "}
                · {item.kind === "service" ? "Serviço" : "Locação"}
              </small>
              {item.review_flags?.length ? (
                <Badge tone="warning">A revisar</Badge>
              ) : null}
            </div>
            <div className="catalog-price">
              <strong>{brl(item.unit_price)}</strong>
              <small>
                por {item.unit} ·{" "}
                {item.physical_quantity === null
                  ? "Quantidade não informada"
                  : `${item.physical_quantity} em estoque`}
              </small>
            </div>
            <ArrowUpRight size={17} />
          </button>
        ))}
        {count < items.length && <div ref={sentinel} className="list-sentinel" />}
      </div>
      <p className="list-count">{items.length} itens encontrados</p>
    </>
  );
}
const empty: DataSet = {
  customers: [],
  categories: [],
  catalog: [],
  rentals: [],
  invoices: [],
  payments: [],
  refunds: [],
  audit: [],
  company: { name: "Paty Eventos" },
  siteRequests: [],
};
async function allRows(table: string, selection = "*") {
  if (!supabase) throw new Error("Conexão não configurada.");
  const rows: Record<string, unknown>[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await supabase
      .from(table)
      .select(selection)
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    rows.push(...((data || []) as unknown as Record<string, unknown>[]));
    if ((data?.length || 0) < 1000) return rows;
  }
}
function Login({
  recovery,
  onRecovered,
}: {
  recovery: boolean;
  onRecovered: () => void;
}) {
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      if (!supabase)
        throw new Error(
          "O administrador precisa configurar a conexão com o Supabase.",
        );
      const email = String(f.get("email") || "");
      const password = String(f.get("password") || "");
      if (recovery) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMessage("Senha atualizada.");
        window.history.replaceState({}, "", window.location.pathname);
        onRecovered();
      } else if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + "/admin?recovery=1",
        });
        if (error) throw error;
        setMessage(
          "Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.",
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      }
    } catch (err) {
      setError(readableError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <div className="login-brand">
        <img src="/brand/logo-round.png" alt="Logo Paty Eventos" />
        <span className="eyebrow">DECORAÇÃO & LOCAÇÃO</span>
        <h1>
          Detalhes que transformam
          <br />
          momentos.
        </h1>
        <p>Decoração e locação, em um só lugar.</p>
      </div>
      <div className="login-card">
        <div className="mobile-brand">
          <img src="/brand/logo-round.png" alt="" />
          <strong>Paty Eventos</strong>
        </div>
        <h2>
          {recovery
            ? "Escolha uma nova senha"
            : mode === "reset"
              ? "Recuperar acesso"
              : "Bem-vinda de volta"}
        </h2>
        <p>
          {recovery
            ? "Use pelo menos 8 caracteres."
            : mode === "reset"
              ? "Enviaremos um link para o seu e-mail."
              : "Entre para organizar suas locações."}
        </p>
        <form onSubmit={submit}>
          {!recovery && (
            <Field label="E-mail">
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                autoFocus
                placeholder="seu@email.com"
              />
            </Field>
          )}
          {(mode === "login" || recovery) && (
            <Field label={recovery ? "Nova senha" : "Senha"}>
              <input
                name="password"
                type="password"
                autoComplete={recovery ? "new-password" : "current-password"}
                required
                minLength={recovery ? 8 : 1}
              />
            </Field>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="success" role="status">
              {message}
            </p>
          )}
          <button className="full" disabled={busy || !supabase}>
            {busy
              ? "Aguarde…"
              : recovery
                ? "Salvar nova senha"
                : mode === "reset"
                  ? "Enviar link de recuperação"
                  : "Entrar"}
            <ArrowUpRight size={17} />
          </button>
        </form>
        {!recovery && (
          <button
            className="text-button full"
            onClick={() => {
              setMode(mode === "login" ? "reset" : "login");
              setError("");
              setMessage("");
            }}
          >
            {mode === "login" ? "Esqueci minha senha" : "Voltar para o login"}
          </button>
        )}
        {!supabase && (
          <p className="error">
            Conexão pendente de configuração pelo administrador.
          </p>
        )}
      </div>
    </main>
  );
}
function SettingsPage({
  data,
  refresh,
  onNotice,
  invoiceNextNumber,
}: {
  data: DataSet;
  refresh: () => Promise<void>;
  onNotice: (text: string) => void;
  invoiceNextNumber: number | null;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [phone, setPhone] = useState(data.company.phone || "");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!supabase) throw new Error("Conexão indisponível");
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      const { error } = await supabase
        .from("company_settings")
        .upsert({ ...fields, id: 1 });
      if (error) throw error;
      await refresh();
      onNotice("Dados da empresa atualizados.");
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  async function backup() {
    setBusy(true);
    setError("");
    try {
      const backup = await withProductPhotos(await rpc("export_backup"));
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `paty-eventos-backup-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotice("Backup exportado. Guarde o arquivo em um local seguro.");
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  async function saveCounter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const next = Number(new FormData(e.currentTarget).get("next_number"));
      await rpc("set_invoice_next_number", { p_next_number: next });
      await refresh();
      onNotice("Próximo número da fatura atualizado.");
    } catch (reason) {
      setError(readableError(reason));
    } finally {
      setBusy(false);
    }
  }
  async function category(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    try {
      const f = new FormData(form);
      const id = String(f.get("category_id") || "");
      const name = String(f.get("category") || "").trim();
      const { error } = await supabase!
        .from("categories")
        .upsert({ ...(id ? { id } : {}), name });
      if (error) throw error;
      await refresh();
      form.reset();
      onNotice("Categoria salva.");
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Configurações</h1>
        </div>
      </div>
      <div className="settings-layout">
        <section className="panel">
          <h2>Dados da empresa</h2>
          <div className="catalog-share">
            <p>
              Link do catálogo
              <strong>{`${window.location.origin}/`}</strong>
            </p>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                void navigator.clipboard
                  .writeText(`${window.location.origin}/`)
                  .then(() => onNotice("Link do catálogo copiado."))
                  .catch(() =>
                    setError("Não foi possível copiar o link do catálogo."),
                  );
              }}
            >
              Copiar link do catálogo
            </button>
          </div>
          <form onSubmit={save}>
            <Field label="Nome / razão social">
              <input name="name" required defaultValue={data.company.name} />
            </Field>
            <div className="form-grid">
              <Field label="CPF / CNPJ">
                <DocumentInput
                  name="tax_id"
                  defaultValue={data.company.tax_id || ""}
                />
              </Field>
              <Field label="Telefone">
                <input
                  name="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Endereço">
              <textarea
                name="address"
                defaultValue={data.company.address || ""}
              />
            </Field>
            <Field label="E-mail">
              <input
                name="email"
                type="email"
                defaultValue={data.company.email || ""}
              />
            </Field>
            <Field label="Chave PIX">
              <input name="pix" defaultValue={data.company.pix || ""} />
            </Field>
            <Field label="Dados bancários">
              <textarea
                name="bank_details"
                defaultValue={data.company.bank_details || ""}
              />
            </Field>
            <Field
              label="Condições comerciais padrão"
              hint="Entra nas locações novas e nos documentos impressos."
            >
              <textarea
                name="terms"
                rows={6}
                defaultValue={data.company.terms || ""}
              />
            </Field>
            <input
              name="logo_url"
              type="hidden"
              value="/brand/logo-round.png"
            />
            <button className="full" disabled={busy}>
              {busy ? "Salvando…" : "Salvar configurações"}
            </button>
          </form>
          <form onSubmit={(e) => void saveCounter(e)}>
            <Field
              label="Próxima fatura"
              hint="Se a última fatura de papel foi 120, informe 121. A próxima emissão usa este número."
            >
              <input
                name="next_number"
                type="number"
                min={1}
                step={1}
                required
                key={invoiceNextNumber ?? "empty"}
                defaultValue={invoiceNextNumber ?? ""}
              />
            </Field>
            <button className="secondary full" disabled={busy} type="submit">
              Atualizar numeração
            </button>
          </form>
        </section>
        <div>
          <section className="panel">
            <h2>Backup manual</h2>
            <p>Exporte semanalmente e antes de alterações importantes.</p>
            <button
              disabled={busy}
              className="secondary full"
              onClick={() => void backup()}
            >
              <Download size={17} /> Exportar dados completos
            </button>
            <p className="hint">Restauração pelo administrador.</p>
          </section>
          <section className="panel">
            <h2>Categorias do catálogo</h2>
            <div className="category-chips">
              {data.categories.map((c) => (
                <Badge key={c.id}>{c.name}</Badge>
              ))}
            </div>
            <form onSubmit={category}>
              <Field label="Categoria para editar">
                <select name="category_id">
                  <option value="">Criar uma categoria</option>
                  {data.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Nome da categoria">
                <input name="category" required />
              </Field>
              <button className="secondary full" disabled={busy}>
                Salvar categoria
              </button>
            </form>
          </section>
        </div>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [recovery, setRecovery] = useState(
    () => new URLSearchParams(window.location.search).get("recovery") === "1",
  );
  const [authorized, setAuthorized] = useState(false);
  const [data, setData] = useState<DataSet>(empty);
  const [page, setPage] = useState<
    | "dashboard"
    | "invoices"
    | "rentals"
    | "requests"
    | "customers"
    | "catalog"
    | "settings"
  >("dashboard");
  const [invoiceRentalId, setInvoiceRentalId] = useState<string | undefined>();
  const [invoicePreset, setInvoicePreset] = useState("all");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [filter, setFilter] = useState("active");
  const [loading, setLoading] = useState(false);
  const [booted, setBooted] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rental, setRental] = useState<Rental | null>(null);
  const [dirty, setDirty] = useState(false);
  const [counterConfigured, setCounterConfigured] = useState(true);
  const [invoiceNextNumber, setInvoiceNextNumber] = useState<number | null>(
    null,
  );
  const [record, setRecord] = useState<{
    kind: "customer" | "item";
    record?: Customer | CatalogItem;
  } | null>(null);
  const [print, setPrint] = useState<{
    kind: "quote" | "order" | "invoice";
    rental: Rental;
    invoice?: Invoice;
  } | null>(null);
  const refresh = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError("");
    try {
      const [
        customers,
        categories,
        catalog,
        rentals,
        invoices,
        payments,
        refunds,
        siteRequests,
        siteRequestLines,
        audit,
        company,
        counter,
      ] = await Promise.all([
        allRows("customers"),
        allRows("categories"),
        allRows("catalog_items"),
        allRows("rentals", "*,rental_lines(*),installments(*)"),
        allRows("invoices"),
        allRows("payment_entries"),
        allRows("refunds"),
        allRows("site_requests"),
        allRows("site_request_lines"),
        supabase
          .from("audit_events")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(500),
        supabase.from("company_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("invoice_counter").select("*").eq("id", 1).maybeSingle(),
      ]);
      for (const result of [audit, company, counter])
        if (result.error) throw result.error;
      setData({
        customers,
        categories,
        catalog,
        rentals: rentals.map((r) => ({
          ...r,
          rental_lines: (r.rental_lines as { position: number }[]).sort(
            (a, b) => a.position - b.position,
          ),
          installments: (
            r.installments as { position: number; active: boolean }[]
          )
            .filter((i) => i.active !== false)
            .sort((a, b) => a.position - b.position),
        })),
        invoices,
        payments,
        refunds,
        siteRequests: (siteRequests as { id: string }[]).map((request) => ({
          ...request,
          lines: (siteRequestLines as { request_id: string; position?: number }[])
            .filter((line) => line.request_id === request.id)
            .sort((a, b) => (a.position || 0) - (b.position || 0)),
        })),
        audit: (audit.data || []).map((a) => ({ ...a, action: a.operation })),
        company: company.data || empty.company,
      } as unknown as DataSet);
      setCounterConfigured(!!counter.data?.next_number);
      setInvoiceNextNumber(
        counter.data?.next_number == null
          ? null
          : Number(counter.data.next_number),
      );
    } catch (e) {
      setError(readableError(e));
    } finally {
      setLoading(false);
      setBooted(true);
    }
  }, []);
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, current) => {
      setSession(current);
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let alive = true;
    if (!session) {
      setAuthorized(false);
      setBooted(false);
      setData(empty);
      return;
    }
    setLoading(true);
    rpc<boolean>("is_authorized_operator")
      .then((value) => {
        if (!alive) return;
        setAuthorized(value);
        if (value) void refresh();
        else {
          setError("Esta conta não está autorizada a acessar os dados.");
          setLoading(false);
        }
      })
      .catch((e) => {
        if (alive) {
          setError(readableError(e));
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [session?.user.id, refresh]);
  useEffect(() => {
    if (!authorized) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [authorized, refresh]);
  function navigate(next: typeof page) {
    if (
      dirty &&
      !window.confirm("Há alterações não salvas. Deseja sair e descartá-las?")
    )
      return;
    setDirty(false);
    setRental(null);
    setSearch("");
    setFilter("active");
    setInvoicePreset("all");
    setInvoiceRentalId(undefined);
    setPage(next);
    setNotice("");
  }
  function leaveEditor(next: typeof page) {
    if (
      dirty &&
      !window.confirm("Há alterações não salvas. Deseja sair e descartá-las?")
    )
      return false;
    setDirty(false);
    setRental(null);
    setSearch("");
    setNotice("");
    setPage(next);
    return true;
  }
  function openDrafts() {
    if (!leaveEditor("rentals")) return;
    setFilter("draft");
    setInvoicePreset("all");
  }
  function openReceivables() {
    if (!leaveEditor("invoices")) return;
    setFilter("active");
    setInvoiceRentalId(undefined);
    setInvoicePreset("open");
  }
  function back() {
    if (
      dirty &&
      !window.confirm("Há alterações não salvas. Deseja descartá-las?")
    )
      return;
    setRental(null);
    setDirty(false);
  }
  const dirtyCallback = useCallback((value: boolean) => setDirty(value), []);
  if (authLoading) return <AdminSkeleton fullscreen />;
  if (!session || recovery)
    return <Login recovery={recovery} onRecovered={() => setRecovery(false)} />;
  const nav = [
    { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
    { id: "invoices", label: "Faturas", Icon: FileText },
    { id: "rentals", label: "Locações", Icon: CalendarDays },
    { id: "requests", label: "Pedidos do site", Icon: Inbox },
    { id: "customers", label: "Clientes", Icon: Users },
    { id: "catalog", label: "Catálogo", Icon: Package },
    { id: "settings", label: "Configurações", Icon: Settings },
  ] as const;
  const newRequests = data.siteRequests.filter(
    (request) => request.status === "novo",
  ).length;
  const q = normalize(search);
  const recent = [...data.rentals].sort((a, b) =>
    (b.created_at || "").localeCompare(a.created_at || ""),
  );
  const matchingRentals = recent.filter((r) => {
    const customer = data.customers.find((c) => c.id === r.customer_id);
    const number = data.invoices
      .filter((i) => i.rental_id === r.id)
      .map((i) => String(i.number).padStart(5, "0"))
      .join(" ");
    return (
      normalize(`${r.event_name} ${customer?.name || ""} ${number}`).includes(
        q,
      ) &&
      (filter === "active" || r.status === filter)
    );
  });
  const matchingCustomers = data.customers.filter(
    (c) =>
      normalize(`${c.name} ${c.tax_id || ""} ${c.phone || ""}`).includes(q) &&
      (filter === "all" || c.active),
  );
  const matchingCatalog = data.catalog.filter(
    (i) =>
      normalize(`${i.name} ${i.code} ${i.original_name || ""}`).includes(q) &&
      (!category || i.category_id === category) &&
      (filter === "photo"
        ? !i.photo_path
        : filter === "all" || filter === "review"
          ? filter !== "review" || (i.review_flags?.length || 0) > 0
          : i.active),
  );
  const awaitingData = !booted;
  return (
    <>
      <div className="app-shell" inert={!!print}>
        <aside className="sidebar">
          <a
            className="brand"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              navigate("dashboard");
            }}
          >
            <img src="/brand/logo-round.png" alt="" />
            <span>
              Paty Eventos<small>GESTÃO DE LOCAÇÕES</small>
            </span>
          </a>
          <span className="sidebar-label">ESPAÇO DE TRABALHO</span>
          <nav>
            {nav.map(({ id, label, Icon }) => (
              <button
                key={id}
                className={page === id ? "nav-item active" : "nav-item"}
                onClick={() => navigate(id)}
              >
                <Icon size={19} />
                <span className="nav-label">{label}</span>
                {id === "requests" && newRequests > 0 && (
                  <span className="nav-count">{newRequests}</span>
                )}
                {page === id && <span className="nav-dot" />}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <span className="avatar">P</span>
            <div>
              <strong>Gestora</strong>
              <small>{session.user.email}</small>
            </div>
            <button
              className="icon-button"
              aria-label="Sair"
              onClick={() => {
                if (dirty && !window.confirm("Descartar alterações e sair?"))
                  return;
                void supabase?.auth.signOut();
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </aside>
        <nav className="bottom-nav" aria-label="Navegação principal">
          {nav.map(({ id, label, Icon }) => (
            <button
              key={id}
              className={page === id ? "nav-item active" : "nav-item"}
              onClick={() => navigate(id)}
            >
              <Icon size={18} />
              <span className="nav-label">{label}</span>
              {id === "requests" && newRequests > 0 && (
                <span className="nav-count">{newRequests}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="workspace">
          <header className="topbar">
            <span>{nav.find((n) => n.id === page)?.label}</span>
            <div>
              <span className="connection">
                <i /> Ambiente de trabalho
              </span>
              <button
                className="icon-button"
                aria-label="Atualizar dados"
                disabled={loading}
                onClick={() => void refresh()}
              >
                <RefreshCw size={16} className={loading ? "spinning" : ""} />
              </button>
              <button
                className="icon-button topbar-logout"
                aria-label="Sair"
                onClick={() => {
                  if (dirty && !window.confirm("Descartar alterações e sair?"))
                    return;
                  void supabase?.auth.signOut();
                }}
              >
                <LogOut size={17} />
              </button>
            </div>
          </header>
          <main className="content">
            {error && (
              <div role="alert" className="error notice">
                {error}
                <button className="text-button" onClick={() => void refresh()}>
                  Tentar novamente
                </button>
              </div>
            )}
            {notice && (
              <p className="success notice" role="status">
                {notice}
              </p>
            )}
            {!authorized ? (
              <Empty
                title={loading ? "Validando acesso…" : "Acesso restrito"}
                detail="Somente a conta da gestora autorizada pode acessar este sistema."
              />
            ) : (
              <>
                {!counterConfigured && (
                  <div className="callout">
                    Antes da primeira emissão, o administrador precisa conferir
                    a última fatura usada e configurar a sequência. Você já pode
                    preparar os cadastros e orçamentos.
                  </div>
                )}
                {awaitingData ? (
                  <AdminSkeleton />
                ) : rental ? (
                  <RentalEditor
                    key={rental.id || "new"}
                    initial={rental}
                    data={data}
                    refresh={refresh}
                    onBack={back}
                    onDirty={dirtyCallback}
                    counterConfigured={counterConfigured}
                    onInvoices={(id?: string) => {
                      setInvoiceRentalId(id);
                      setInvoicePreset("all");
                      setDirty(false);
                      setRental(null);
                      setPage("invoices");
                      setNotice("");
                    }}
                    onPrint={(kind, rental, invoice) =>
                      setPrint({ kind, rental, invoice })
                    }
                  />
                ) : page === "dashboard" ? (
                  <Suspense fallback={<AdminSkeleton />}>
                    <Dashboard
                      data={data}
                      onNew={() => {
                        setPage("rentals");
                        setRental(emptyRental(data.company.terms || ""));
                      }}
                      onInvoices={() => {
                        setInvoiceRentalId(undefined);
                        navigate("invoices");
                      }}
                      onOpenRequests={() => navigate("requests")}
                      onOpenReceivables={openReceivables}
                      onOpenDrafts={openDrafts}
                    />
                  </Suspense>
                ) : page === "invoices" ? (
                  <InvoicesPage
                    data={data}
                    refresh={refresh}
                    counterConfigured={counterConfigured}
                    initialRentalId={invoiceRentalId}
                    preset={invoicePreset}
                    onOpenSettings={() => navigate("settings")}
                    onPrint={(rental, invoice) =>
                      setPrint({ kind: "invoice", rental, invoice })
                    }
                  />
                ) : page === "requests" ? (
                  <SiteRequestsPage
                    data={data}
                    refresh={refresh}
                    onOpenRental={(next) => {
                      setDirty(false);
                      setRental(next);
                      setNotice("");
                    }}
                  />
                ) : page === "settings" ? (
                  <SettingsPage
                    data={data}
                    refresh={refresh}
                    onNotice={setNotice}
                    invoiceNextNumber={invoiceNextNumber}
                  />
                ) : (
                  <>
                    <div className="page-heading">
                      <div>
                        <h1>
                          {page === "rentals"
                            ? "Locações"
                            : page === "customers"
                              ? "Clientes"
                              : "Catálogo"}
                        </h1>
                      </div>
                      <button
                        onClick={() =>
                          page === "rentals"
                            ? setRental(emptyRental(data.company.terms || ""))
                            : setRecord({
                                kind:
                                  page === "customers" ? "customer" : "item",
                              })
                        }
                      >
                        <Plus size={18} />
                        {page === "rentals"
                          ? "Nova locação"
                          : page === "customers"
                            ? "Novo cliente"
                            : "Novo item"}
                      </button>
                    </div>
                    <section className="panel list-panel">
                      <div className="list-toolbar">
                        <div className="search">
                          <Search size={18} />
                          <input
                            aria-label="Pesquisar"
                            value={search}
                            placeholder={
                              page === "rentals"
                                ? "Buscar evento, cliente ou fatura…"
                                : page === "customers"
                                  ? "Buscar nome, CPF/CNPJ ou telefone…"
                                  : "Buscar nome ou código…"
                            }
                            onChange={(e) => setSearch(e.target.value)}
                          />
                        </div>
                        <select
                          aria-label="Filtrar situação"
                          value={filter}
                          onChange={(e) => setFilter(e.target.value)}
                        >
                          {page === "rentals" ? (
                            <>
                              <option value="active">Todas as locações</option>
                              <option value="draft">Rascunhos</option>
                              <option value="confirmed">Confirmadas</option>
                              <option value="cancelled">Canceladas</option>
                            </>
                          ) : (
                            <>
                              <option value="active">Cadastros ativos</option>
                              <option value="all">Todos os cadastros</option>
                              {page === "catalog" && (
                                <>
                                  <option value="review">A revisar</option>
                                  <option value="photo">Sem foto</option>
                                </>
                              )}
                            </>
                          )}
                        </select>
                        {page === "catalog" && (
                          <select
                            aria-label="Filtrar categoria"
                            value={category}
                            onChange={(e) => setCategory(e.target.value)}
                          >
                            <option value="">Todas as categorias</option>
                            {data.categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                      {page === "rentals" ? (
                        matchingRentals.length ? (
                          <div className="rental-list">
                            {matchingRentals.map((r) => (
                              <button
                                key={r.id}
                                className="rental-row"
                                onClick={() => setRental(r)}
                              >
                                <span className="rental-date">
                                  <strong>
                                    {r.event_date
                                      ? new Date(
                                          r.event_date + "T12:00:00",
                                        ).getDate()
                                      : "—"}
                                  </strong>
                                  <small>
                                    {r.event_date
                                      ? new Date(
                                          r.event_date + "T12:00:00",
                                        ).toLocaleDateString("pt-BR", {
                                          month: "short",
                                        })
                                      : "Data"}
                                  </small>
                                </span>
                                <span className="rental-details">
                                  <strong>
                                    {r.event_name || "Evento sem nome"}
                                  </strong>
                                  <small>
                                    {data.customers.find(
                                      (c) => c.id === r.customer_id,
                                    )?.name || "Cliente pendente"}
                                  </small>
                                </span>
                                <Badge
                                  tone={
                                    r.status === "confirmed"
                                      ? "success"
                                      : r.status === "cancelled"
                                        ? "danger"
                                        : "neutral"
                                  }
                                >
                                  {r.status === "confirmed"
                                    ? "Confirmada"
                                    : r.status === "cancelled"
                                      ? "Cancelada"
                                      : "Rascunho"}
                                </Badge>
                                <strong className="row-total">
                                  {brl(r.total)}
                                </strong>
                                <ArrowUpRight size={18} />
                              </button>
                            ))}
                          </div>
                        ) : (
                          <Empty
                            title="Seu próximo evento começa aqui"
                            detail="Crie uma locação, selecione os itens e prepare o orçamento."
                          />
                        )
                      ) : page === "customers" ? (
                        matchingCustomers.length ? (
                          <div className="customer-grid">
                            {matchingCustomers.map((c) => (
                              <div className="customer-card-wrap" key={c.id}>
                                <button
                                  className="customer-card"
                                  key={c.id}
                                  onClick={() =>
                                    setRecord({ kind: "customer", record: c })
                                  }
                                >
                                  <span className="avatar">
                                    {c.name.charAt(0).toUpperCase()}
                                  </span>
                                  <strong>{c.name}</strong>
                                  <small>
                                    {c.phone || "Telefone não informado"}
                                  </small>
                                  <small>
                                    {c.tax_id || "CPF/CNPJ pendente"}
                                  </small>
                                  <Badge
                                    tone={c.active ? "success" : "neutral"}
                                  >
                                    {c.active ? "Ativo" : "Inativo"}
                                  </Badge>
                                </button>
                                <span className="customer-phone-action">
                                  <PhoneAction phone={c.phone} />
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <Empty
                            title="Nenhum cliente encontrado"
                            detail="Cadastre seu primeiro cliente ou ajuste a busca."
                          />
                        )
                      ) : matchingCatalog.length ? (
                        <CatalogRows
                          items={matchingCatalog}
                          categories={data.categories}
                          resetKey={`${search}|${category}|${filter}`}
                          onOpen={(item) =>
                            setRecord({ kind: "item", record: item })
                          }
                        />
                      ) : (
                        <Empty
                          title="Nenhum item encontrado"
                          detail="Ajuste os filtros ou cadastre um item."
                        />
                      )}
                    </section>
                  </>
                )}
              </>
            )}
          </main>
          <footer>
            Paty Eventos <span>·</span> Decoração & locação
          </footer>
        </div>
      </div>
      {record && (
        <RecordModal
          {...record}
          categories={data.categories}
          onClose={() => setRecord(null)}
          onSave={() => {
            setRecord(null);
            void refresh();
            setNotice("Cadastro salvo com sucesso.");
          }}
        />
      )}
      {print && (
        <div
          className="document-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Prévia do documento"
          onKeyDown={(event) => {
            if (event.key === "Escape") setPrint(null);
            if (event.key === "Tab") {
              const buttons =
                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button",
                );
              const first = buttons[0],
                last = buttons[buttons.length - 1];
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last?.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first?.focus();
              }
            }
          }}
        >
          <div className="document-toolbar">
            <button
              autoFocus
              className="secondary"
              onClick={() => setPrint(null)}
            >
              <X size={17} /> Fechar prévia
            </button>

            <button onClick={() => window.print()}>
              <Printer size={17} /> Imprimir / salvar PDF
            </button>
          </div>
          <PrintDocument
            {...print}
            company={data.company}
            customer={
              data.customers.find((c) => c.id === print.rental.customer_id) || {
                id: "",
                name: "Cliente não informado",
                tax_id: null,
                phone: null,
                address: null,
                notes: null,
                active: true,
              }
            }
          />
        </div>
      )}
    </>
  );
}
