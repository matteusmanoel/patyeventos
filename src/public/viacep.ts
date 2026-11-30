export type ViaCepAddress = {
  postalCode: string;
  street: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
};

export type ViaCepResult =
  | { ok: true; address: ViaCepAddress }
  | { ok: false; reason: "invalid_cep" | "not_found" | "network" };

export async function fetchAddressByCep(rawCep: string): Promise<ViaCepResult> {
  const postalCode = rawCep.replace(/\D/g, "");
  if (postalCode.length !== 8) return { ok: false, reason: "invalid_cep" };
  try {
    const response = await fetch(`https://viacep.com.br/ws/${postalCode}/json/`);
    if (!response.ok) return { ok: false, reason: "network" };
    const data = (await response.json()) as {
      logradouro?: string;
      complemento?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
      erro?: boolean;
    };
    if (data.erro || !data.localidade || !data.uf)
      return { ok: false, reason: "not_found" };
    return {
      ok: true,
      address: {
        postalCode,
        street: data.logradouro ?? "",
        complement: data.complemento ?? "",
        neighborhood: data.bairro ?? "",
        city: data.localidade,
        state: data.uf.toUpperCase(),
      },
    };
  } catch {
    return { ok: false, reason: "network" };
  }
}
