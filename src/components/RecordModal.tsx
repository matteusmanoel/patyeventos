import { ImagePlus, Trash2 } from "lucide-react";
import { uploadProductPhoto, getProductPhotoUrl } from "../storage";
import { useEffect, useState, type FormEvent } from "react";
import {
  Field,
  Modal,
  CurrencyInput,
  DocumentInput,
  NumericInput,
} from "./UI";
import { supabase, readableError } from "../lib";
import type { Customer, CatalogItem, Category } from "../types";
interface Props {
  kind: "customer" | "item";
  record?: Customer | CatalogItem;
  categories: Category[];
  onClose: () => void;
  onSave: (value: Customer | CatalogItem) => void;
}
export function RecordModal({
  kind,
  record,
  categories,
  onClose,
  onSave,
}: Props) {
  const customer = kind === "customer";
  const existing = record as (Customer & CatalogItem) | undefined;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState(existing?.kind || "rental");
  const [phone, setPhone] = useState(existing?.phone || "");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPath, setPhotoPath] = useState(existing?.photo_path || null);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (photo) {
      const url = URL.createObjectURL(photo);
      setPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    let alive = true;
    if (photoPath)
      void getProductPhotoUrl(photoPath)
        .then((url) => {
          if (alive) setPreview(url);
        })
        .catch(() => {
          if (alive) setPreview("");
        });
    else setPreview("");
    return () => {
      alive = false;
    };
  }, [photo, photoPath]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    const text = (key: string) => String(f.get(key) || "").trim();
    const payload: Record<string, unknown> = {
      name: customer ? text("name") : text("name").toUpperCase(),
      active: f.get("active") === "on",
    };
    if (record) payload.id = record.id;
    if (customer) {
      Object.assign(payload, {
        tax_id: text("tax_id").replace(/\D/g, ""),
        phone: text("phone"),
        address: text("address"),
        notes: text("notes"),
      });
    } else {
      Object.assign(payload, {
        code:
          existing?.code ||
          `PAT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        kind: type,
        category_id: text("category_id") || null,
        unit: text("unit"),
        unit_price: Number(text("unit_price")),
        physical_quantity: text("physical_quantity")
          ? Number(text("physical_quantity"))
          : null,
        dimensions: text("dimensions") || null,
        notes: text("notes"),
        review_flags:
          f.get("reviewed") === "on" ? [] : existing?.review_flags || [],
      });
    }
    try {
      if (!supabase) throw new Error("Conexão não configurada");
      if (customer && payload.tax_id) {
        const { data, error: duplicateError } = await supabase
          .from("customers")
          .select("*")
          .eq("tax_id_normalized", payload.tax_id)
          .maybeSingle();
        if (duplicateError) throw duplicateError;
        if (data && data.id !== record?.id) {
          if (
            window.confirm(
              `CPF/CNPJ já cadastrado para ${data.name}. Selecionar esse cliente?`,
            )
          ) {
            onSave(data);
            return;
          }
          throw new Error("Confira o CPF/CNPJ informado.");
        }
      }
      const similar =
        customer && !record
          ? await supabase
              .from("customers")
              .select("name")
              .ilike("name", payload.name as string)
          : null;
      if (
        similar?.data?.length &&
        !window.confirm(
          "Já existe cliente com esse nome. Deseja criar outro cadastro?",
        )
      )
        return;
      if (!customer)
        payload.photo_path = photo
          ? await uploadProductPhoto(photo)
          : photoPath;
      const { data, error: saveError } = await supabase
        .from(customer ? "customers" : "catalog_items")
        .upsert(payload)
        .select()
        .single();
      if (saveError) throw saveError;
      onSave(data);
    } catch (err) {
      setError(readableError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={`${record ? "Editar" : "Cadastrar"} ${customer ? "cliente" : "item"}`}
      onClose={onClose}
    >
      <form className="modal-form" onSubmit={submit}>
        <div className="modal-body">
        <Field label="Nome">
          <input
            name="name"
            required
            autoFocus
            defaultValue={existing?.name}
            onChange={(e) => {
              if (!customer) {
                const caret = e.currentTarget.selectionStart;
                e.currentTarget.value = e.currentTarget.value.toUpperCase();
                if (caret !== null)
                  e.currentTarget.setSelectionRange(caret, caret);
              }
            }}
          />
        </Field>
        {customer ? (
          <>
            <div className="form-grid">
              <Field label="CPF / CNPJ">
                <DocumentInput
                  name="tax_id"
                  defaultValue={existing?.tax_id || ""}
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
            <Field label="Endereço completo">
              <textarea
                name="address"
                rows={2}
                defaultValue={existing?.address || ""}
              />
            </Field>
          </>
        ) : (
          <>
            <div className="product-photo-field">
              <div className="product-photo-slot">
                {preview ? (
                  <img
                    src={preview}
                    alt="Foto do item"
                    className="product-photo-preview"
                  />
                ) : (
                  <ImagePlus size={24} aria-hidden="true" />
                )}
              </div>
              <Field label="Foto do produto" hint="JPG, PNG ou WebP · até 5 MB">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Foto do produto"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (
                      !["image/jpeg", "image/png", "image/webp"].includes(
                        file.type,
                      ) ||
                      file.size > 5 * 1024 * 1024
                    ) {
                      setError(
                        "Escolha uma imagem JPG, PNG ou WebP de até 5 MB.",
                      );
                      e.currentTarget.value = "";
                      return;
                    }
                    setError("");
                    setPhoto(file);
                  }}
                />
              </Field>
              {(preview || photoPath) && (
                <button
                  type="button"
                  className="icon-button danger-text"
                  title="Remover foto"
                  aria-label="Remover foto"
                  onClick={() => {
                    setPhoto(null);
                    setPhotoPath(null);
                  }}
                >
                  <Trash2 size={18} />
                </button>
              )}
            </div>
            <div className="form-grid">
              <Field label="Tipo">
                <select
                  value={type}
                  onChange={(e) =>
                    setType(e.target.value as "rental" | "service")
                  }
                >
                  <option value="rental">Bem para locação</option>
                  <option value="service">Serviço</option>
                </select>
              </Field>
              <Field label="Categoria">
                <select
                  name="category_id"
                  defaultValue={existing?.category_id || ""}
                >
                  <option value="">Sem categoria</option>
                  {categories.map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Unidade de cobrança">
                <select name="unit" defaultValue={existing?.unit || "un"}>
                  {[
                    ...new Set([
                      ...(existing?.unit ? [existing.unit] : []),
                      "un",
                      "m",
                      "m²",
                      "jogo",
                      "kit",
                      "diária",
                      "serviço",
                    ]),
                  ].map((u) => (
                    <option value={u} key={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Preço padrão (R$)">
                <CurrencyInput
                  name="unit_price"
                  min="0"
                  required
                  defaultValue={Number(existing?.unit_price || 0)}
                />
              </Field>
              <Field
                label="Quantidade física"
                hint="Deixe em branco se ainda não foi conferida."
              >
                <NumericInput
                  name="physical_quantity"
                  min="0"
                  step="0.001"
                  defaultValue={existing?.physical_quantity ?? ""}
                />
              </Field>
            </div>
            <Field label="Dimensões / medidas">
              <input
                name="dimensions"
                placeholder="Ex.: 1,20 m × 0,80 m"
                defaultValue={existing?.dimensions || ""}
              />
            </Field>
            {existing?.original_name && (
              <p className="callout">Origem: {existing.original_name}</p>
            )}
            {existing?.review_flags?.length ? (
              <label className="check">
                <input type="checkbox" name="reviewed" /> Revisei nome, preço e
                unidade deste item
              </label>
            ) : null}
          </>
        )}
        <Field label="Observações">
          <textarea
            name="notes"
            rows={2}
            defaultValue={existing?.notes || ""}
          />
        </Field>
        <label className="check">
          <input
            type="checkbox"
            name="active"
            defaultChecked={existing?.active ?? true}
          />{" "}
          Cadastro ativo
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        </div>
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button disabled={busy}>
            {busy ? "Salvando…" : "Salvar e selecionar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
