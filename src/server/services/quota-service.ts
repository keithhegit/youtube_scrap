import type { AppRepository } from "../db";
import type { QuotaSummary } from "../../shared/types";
import { getPacificDateKey } from "../utils";

export class QuotaService {
  constructor(
    private readonly repository: AppRepository,
    private readonly quotaLimit: number,
  ) {}

  logUsage(input: {
    endpoint: string;
    requests: number;
    unitsPerRequest: number;
    jobId: string | null;
    metadata: Record<string, unknown>;
  }) {
    this.repository.addQuotaUsage({
      jobId: input.jobId,
      bucketDatePt: getPacificDateKey(),
      endpoint: input.endpoint,
      requests: input.requests,
      units: input.requests * input.unitsPerRequest,
      metadata: input.metadata,
    });
  }

  getSummary(): QuotaSummary {
    return this.repository.getQuotaSummary(getPacificDateKey(), this.quotaLimit);
  }
}
