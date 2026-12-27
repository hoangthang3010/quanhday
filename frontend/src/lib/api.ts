import type {
  AddressResult,
  Area,
  AuthUser,
  Business,
  BusinessFilters,
  BusinessPage,
  BusinessProposalInput,
  Category,
  ManagedBusinessPage,
  MenuItem,
  MenuOcrResult,
  TokenPair,
} from "./types";

const serverApiBase =
  process.env.API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://localhost:8000/api/v1";
const browserApiBase =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { revalidate?: number } = {},
): Promise<T> {
  const { revalidate, ...requestOptions } = options;
  const base = typeof window === "undefined" ? serverApiBase : browserApiBase;
  const url = `${base.replace(/\/$/, "")}${path}`;
  let response: Response;

  try {
    response = await fetch(url, {
      ...requestOptions,
      ...(revalidate === undefined
        ? {}
        : { next: { revalidate } }),
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApiError("Không thể kết nối máy chủ Quanh Đây. Vui lòng thử lại sau.");
    }
    throw error;
  }

  if (!response.ok) {
    let message = `Máy chủ trả về lỗi ${response.status}.`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) message = body.detail;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function callApi<T>(path: string, options: RequestInit = {}) {
  return request<T>(path, { ...options, cache: "no-store" });
}

export function login(email: string, password: string) {
  return callApi<TokenPair>("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

export function adminLogin(identifier: string, password: string) {
  return callApi<TokenPair>("/auth/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
}

export function register(email: string, password: string) {
  return callApi<TokenPair>("/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

export function refreshTokens(refreshToken: string) {
  return callApi<TokenPair>("/auth/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
}

export function getCurrentUser(accessToken: string) {
  return callApi<AuthUser>("/auth/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

export function getManagedBusinesses(
  token: string,
  route: "/owner/businesses" | "/admin/businesses",
  params: Record<string, string | boolean | number | undefined> = {},
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.set(key, String(value));
  }
  return callApi<ManagedBusinessPage>(`${route}?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function getOwnerMenu(token: string, businessId: string) {
  return callApi<MenuItem[]>(`/owner/businesses/${encodeURIComponent(businessId)}/menu`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function searchAddresses(query: string, options: { signal?: AbortSignal } = {}) {
  const params = new URLSearchParams({ q: query });
  return callApi<{ results: AddressResult[]; attribution: string }>(
    `/geocoding/search?${params.toString()}`,
    { signal: options.signal },
  );
}

export function suggestAddresses(query: string, options: { signal?: AbortSignal } = {}) {
  const params = new URLSearchParams({ q: query });
  return callApi<{ results: AddressResult[]; attribution: string }>(
    `/geocoding/suggest?${params.toString()}`,
    { signal: options.signal },
  );
}

export function getBusinesses(
  filters: BusinessFilters = {},
  options: { signal?: AbortSignal; revalidate?: number } = {},
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  }
  return request<BusinessPage>(`/businesses?${query.toString()}`, {
    signal: options.signal,
    revalidate: options.revalidate,
    cache: options.revalidate === undefined ? "no-store" : undefined,
  });
}

export function getCategories(options: { revalidate?: number } = {}) {
  return request<Category[]>("/categories", {
    revalidate: options.revalidate,
    cache: options.revalidate === undefined ? "no-store" : undefined,
  });
}

export function getAreas(options: { revalidate?: number } = {}) {
  return request<Area[]>("/areas", {
    revalidate: options.revalidate,
    cache: options.revalidate === undefined ? "no-store" : undefined,
  });
}

export function getOcrVocabulary() {
  return request<string[]>("/ocr-vocabulary", { cache: "no-store" });
}

export function correctRecognizedText(text: string) {
  return callApi<{ text: string }>("/text-correction", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}

export function getBusiness(slug: string, revalidate = 300) {
  return request<Business>(`/businesses/${encodeURIComponent(slug)}`, { revalidate });
}

export function getBusinessMenu(id: string, revalidate = 300) {
  return request<MenuItem[]>(`/businesses/${encodeURIComponent(id)}/menu`, { revalidate });
}

function proposalRequestBody(payload: BusinessProposalInput | { note: string }, images: File[]) {
  if (!images.length) {
    return {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    };
  }
  const formData = new FormData();
  formData.append("payload", JSON.stringify(payload));
  images.forEach((image) => formData.append("images", image));
  return { body: formData };
}

export function submitBusinessSuggestion(payload: BusinessProposalInput, images: File[] = []) {
  return callApi<{ id: string; status: "pending" }>("/business-suggestions", {
    method: "POST",
    ...proposalRequestBody(payload, images),
  });
}

export function submitBusinessEditSuggestion(
  slug: string,
  payload: BusinessProposalInput,
  images: File[] = [],
) {
  return callApi<{ id: string; status: "pending" }>(
    `/businesses/${encodeURIComponent(slug)}/suggestions`,
    {
      method: "POST",
      ...proposalRequestBody(payload, images),
    },
  );
}

export function submitBusinessClosedReport(slug: string, note: string) {
  return callApi<{ id: string; status: "pending" }>(
    `/businesses/${encodeURIComponent(slug)}/closed-suggestions`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: note.trim() || undefined }),
    },
  );
}

export function submitBusinessQualityComplaint(slug: string, note: string, images: File[]) {
  return callApi<{ id: string; status: "pending" }>(
    `/businesses/${encodeURIComponent(slug)}/quality-complaints`,
    {
      method: "POST",
      ...proposalRequestBody({ note: note.trim() }, images),
    },
  );
}

export function recognizeMenuImage(image: File) {
  const formData = new FormData();
  formData.append("image", image);
  return callApi<MenuOcrResult>("/menu-ocr", {
    method: "POST",
    body: formData,
  });
}

export function getApiOrigin() {
  return typeof window === "undefined" ? serverApiBase : browserApiBase;
}

export function isNotFound(error: unknown) {
  return error instanceof ApiError && error.status === 404;
}
