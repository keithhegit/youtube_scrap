import type { DashboardPayload, JobRecord, SearchRequest } from "../shared/types";

async function parseJson<T>(response: Response) {
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return (await response.json()) as T;
}

export async function fetchDashboard(jobId?: string | null) {
  const search = jobId ? `?jobId=${encodeURIComponent(jobId)}` : "";
  const response = await fetch(`/api/dashboard${search}`);
  return parseJson<DashboardPayload>(response);
}

export async function createSearchJob(input: SearchRequest) {
  const response = await fetch("/api/jobs/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  return parseJson<JobRecord>(response);
}

export async function generateShortlist(jobId: string, input: Partial<SearchRequest>) {
  const response = await fetch(`/api/jobs/${jobId}/shortlist`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  return parseJson<{ ok: true }>(response);
}

export async function exportResults(jobId: string, shortlistedOnly: boolean) {
  const response = await fetch(`/api/jobs/${jobId}/export`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ shortlistedOnly }),
  });
  return parseJson<{ ok: true; downloadUrl: string }>(response);
}
