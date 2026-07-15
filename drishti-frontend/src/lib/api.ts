import type {
  ClientProfile,
  PersistedClient,
  Recommendation,
  RecommendationStatus,
  ScanRunSummary,
  Source,
  SourceType,
} from "./types";

// Talks to the real drishti-engine backend (see the drishti-engine project).
// Override for a non-default port/host by setting NEXT_PUBLIC_API_BASE_URL.
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError(
      `Can't reach the Drishti engine at ${API_BASE_URL}. Is it running? (npm run dev in drishti-engine)`,
      0
    );
  }

  if (res.status === 204) return undefined as T;

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const message =
      body && typeof body === "object" && "error" in body
        ? String((body as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }

  return body as T;
}

export function scanWebsite(url: string): Promise<ClientProfile> {
  return request<ClientProfile>("/clients/scan", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export function createClient(profile: ClientProfile): Promise<PersistedClient> {
  return request<PersistedClient>("/clients", {
    method: "POST",
    body: JSON.stringify(profile),
  });
}

export function listSources(clientId: string): Promise<Source[]> {
  return request<Source[]>(`/clients/${clientId}/sources`);
}

export function addSource(
  clientId: string,
  input: { type: SourceType; value: string; apiKey?: string }
): Promise<Source> {
  return request<Source>(`/clients/${clientId}/sources`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function removeSource(clientId: string, sourceId: string): Promise<void> {
  return request<void>(`/clients/${clientId}/sources/${sourceId}`, { method: "DELETE" });
}

// Kicks off a full on-demand scan (ingest every non-paused source) and, by
// default, a rescore of the recommendation feed. Resolves when the run is done.
export function triggerScanRun(clientId: string): Promise<ScanRunSummary> {
  return request<ScanRunSummary>(`/clients/${clientId}/scan-runs`, { method: "POST" });
}

export function listRecommendations(
  clientId: string,
  status?: RecommendationStatus
): Promise<Recommendation[]> {
  const query = status ? `?status=${status}` : "";
  return request<Recommendation[]>(`/clients/${clientId}/recommendations${query}`);
}

export function updateRecommendation(
  clientId: string,
  recommendationId: string,
  status: RecommendationStatus
): Promise<Recommendation> {
  return request<Recommendation>(`/clients/${clientId}/recommendations/${recommendationId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}
