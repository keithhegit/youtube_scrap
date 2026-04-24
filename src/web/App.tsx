import { useEffect, useState } from "react";
import { DEFAULT_SEARCH_PARAMS } from "../shared/rules";
import type { DashboardPayload, ResultRecord, SearchRequest } from "../shared/types";
import { createSearchJob, exportResults, fetchDashboard, generateShortlist } from "./api";

type TableSortKey = "preScore" | "subscribers" | "views" | "searchPosition";
type SortDirection = "asc" | "desc";

const metricHints = {
  engagementRate: "Formula: (likes + comments * 2) / max(views, 1)",
  commentRate: "Formula: comments / max(views, 1)",
  viewSubRatio: "Formula: views / max(subscribers, 1)",
  relativeVelocity: "Formula: views / days_since_publish / max(subscribers, 1)",
} as const;

function formatCompactNumber(value: number) {
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: value < 10_000 ? 1 : 0,
  }).format(value);
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(2)}%`;
}

function formatStage(stage: string) {
  return stage[0].toUpperCase() + stage.slice(1);
}

function byTableSort(sortKey: TableSortKey, direction: SortDirection, left: ResultRecord, right: ResultRecord) {
  const multiplier = direction === "asc" ? 1 : -1;
  if (sortKey === "preScore") {
    return (left.preScore - right.preScore) * multiplier;
  }
  if (sortKey === "subscribers") {
    return (left.subscribers - right.subscribers) * multiplier;
  }
  if (sortKey === "views") {
    return (left.views - right.views) * multiplier;
  }
  return (left.searchPosition - right.searchPosition) * multiplier;
}

export function App() {
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState<SearchRequest>({
    ...DEFAULT_SEARCH_PARAMS,
    keyword: "",
  });
  const [filters, setFilters] = useState({
    minSubscribers: DEFAULT_SEARCH_PARAMS.minSubscribers,
    maxSubscribers: DEFAULT_SEARCH_PARAMS.maxSubscribers,
    minimumPreScore: DEFAULT_SEARCH_PARAMS.minimumPreScore,
    opportunityTier: "all",
    status: "all",
  });
  const [sortKey, setSortKey] = useState<TableSortKey>("preScore");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [message, setMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadDashboard(jobId?: string | null) {
    try {
      const payload = await fetchDashboard(jobId ?? selectedJobId);
      setDashboard(payload);
      if (!selectedJobId && payload.activeJob) {
        setSelectedJobId(payload.activeJob.id);
      }
      if (payload.results.length > 0) {
        setSelectedResultId((current) => {
          if (current && payload.results.some((result) => result.id === current)) {
            return current;
          }
          return payload.results[0].id;
        });
      }
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load dashboard.");
    }
  }

  useEffect(() => {
    void loadDashboard(selectedJobId);
  }, [selectedJobId]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void loadDashboard(selectedJobId);
    }, 3000);
    return () => window.clearInterval(interval);
  }, [selectedJobId]);

  const activeJob = dashboard?.activeJob ?? null;
  const baseResults = dashboard?.results ?? [];
  const visibleResults = [...baseResults]
    .filter((result) => result.subscribers >= filters.minSubscribers)
    .filter((result) => result.subscribers <= filters.maxSubscribers)
    .filter((result) => result.preScore >= filters.minimumPreScore)
    .filter((result) => (filters.opportunityTier === "all" ? true : result.opportunityTier === filters.opportunityTier))
    .filter((result) => (filters.status === "all" ? true : result.status === filters.status))
    .sort((left, right) => byTableSort(sortKey, sortDirection, left, right));

  const selectedResult =
    baseResults.find((result) => result.id === selectedResultId) ?? visibleResults[0] ?? null;
  const tierCounts = visibleResults.reduce<Record<string, number>>((accumulator, result) => {
    accumulator[result.opportunityTier] = (accumulator[result.opportunityTier] ?? 0) + 1;
    return accumulator;
  }, {});

  async function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusyAction("search");
    setMessage("Search job queued. Pulling recent candidates now.");
    try {
      const job = await createSearchJob(searchInput);
      setSelectedJobId(job.id);
      await loadDashboard(job.id);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Failed to create search job.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleShortlist() {
    if (!activeJob) {
      return;
    }
    setBusyAction("shortlist");
    setMessage("Generating shortlist with the current thresholds.");
    try {
      await generateShortlist(activeJob.id, {
        minSubscribers: filters.minSubscribers,
        maxSubscribers: filters.maxSubscribers,
        minimumPreScore: filters.minimumPreScore,
        lookbackDays: searchInput.lookbackDays,
        shortlistSize: searchInput.shortlistSize,
      });
      await loadDashboard(activeJob.id);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Failed to generate shortlist.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleExport(shortlistedOnly: boolean) {
    if (!activeJob) {
      return;
    }
    setBusyAction("export");
    setMessage(shortlistedOnly ? "Packaging shortlisted channels to XLSX." : "Packaging current results to XLSX.");
    try {
      const payload = await exportResults(activeJob.id, shortlistedOnly);
      window.open(payload.downloadUrl, "_blank", "noopener,noreferrer");
      await loadDashboard(activeJob.id);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Failed to export XLSX.");
    } finally {
      setBusyAction(null);
    }
  }

  const isHome = !activeJob;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand-card">
          <p className="eyebrow">YouTube Scrap</p>
          <h1>Creator discovery, minus the vanity metrics.</h1>
          <p className="muted">
            Search recent videos, enrich metrics, score creators, shortlist channels, export the work.
          </p>
        </div>

        <section className="panel">
          <div className="panel-heading">
            <span>Quota Ledger</span>
            <strong>{dashboard?.quota.usedUnits ?? 0}/{dashboard?.quota.quotaLimit ?? 10_000}</strong>
          </div>
          <div className="quota-meter">
            <div
              className="quota-meter-fill"
              style={{ width: `${dashboard?.quota.usagePercent ?? 0}%` }}
            />
          </div>
          <div className="quota-grid">
            <div>
              <span>Bucket</span>
              <strong>{dashboard?.quota.bucketDatePt ?? "PT"}</strong>
            </div>
            <div>
              <span>Remaining</span>
              <strong>{dashboard?.quota.remainingUnits ?? 0}</strong>
            </div>
            <div>
              <span>Usage</span>
              <strong>{dashboard?.quota.usagePercent ?? 0}%</strong>
            </div>
            <div>
              <span>Source</span>
              <strong>{dashboard?.dataSource ?? "mock"}</strong>
            </div>
          </div>
          <div className="quota-breakdown">
            {(dashboard?.quota.endpointBreakdown ?? []).map((entry) => (
              <div key={entry.endpoint}>
                <span>{entry.endpoint}</span>
                <strong>{entry.units}u / {entry.requests} req</strong>
              </div>
            ))}
          </div>
        </section>

        <section className="panel jobs-panel">
          <div className="panel-heading">
            <span>Recent Jobs</span>
            <strong>{dashboard?.jobs.length ?? 0}</strong>
          </div>
          {(dashboard?.jobs ?? []).length === 0 ? (
            <p className="muted">No jobs yet. Start from the search hero.</p>
          ) : (
            <div className="job-list">
              {dashboard?.jobs.map((job) => (
                <button
                  key={job.id}
                  className={`job-item ${job.id === activeJob?.id ? "is-active" : ""}`}
                  onClick={() => setSelectedJobId(job.id)}
                >
                  <span>{job.keyword}</span>
                  <strong>{formatStage(job.stage)}</strong>
                </button>
              ))}
            </div>
          )}
        </section>
      </aside>

      <main className="workspace">
        <section className={`hero ${isHome ? "hero-home" : ""}`}>
          <div>
            <p className="eyebrow">Stable MVP Chain</p>
            <h2>Search -&gt; enrich -&gt; score -&gt; shortlist -&gt; export</h2>
            <p className="muted">
              Rules stay explainable, shortlist stays manual, every result keeps scoring and raw snapshot context.
            </p>
          </div>
          <form className="search-form" onSubmit={handleSearchSubmit}>
            <label>
              Keyword
              <input
                value={searchInput.keyword}
                onChange={(event) =>
                  setSearchInput((current) => ({ ...current, keyword: event.target.value }))
                }
                placeholder="gaming chair, creator economy, productivity desk..."
              />
            </label>
            <div className="grid two-col">
              <label>
                Lookback Days
                <input
                  type="number"
                  value={searchInput.lookbackDays}
                  onChange={(event) =>
                    setSearchInput((current) => ({
                      ...current,
                      lookbackDays: Number(event.target.value),
                    }))
                  }
                />
              </label>
              <label>
                Search Size
                <input
                  type="number"
                  value={searchInput.maxResults}
                  onChange={(event) =>
                    setSearchInput((current) => ({
                      ...current,
                      maxResults: Number(event.target.value),
                    }))
                  }
                />
              </label>
            </div>
            <div className="grid three-col">
              <label>
                Min Subs
                <input
                  type="number"
                  value={filters.minSubscribers}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      minSubscribers: Number(event.target.value),
                    }))
                  }
                />
              </label>
              <label>
                Max Subs
                <input
                  type="number"
                  value={filters.maxSubscribers}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      maxSubscribers: Number(event.target.value),
                    }))
                  }
                />
              </label>
              <label>
                Min Pre Score
                <input
                  type="number"
                  value={filters.minimumPreScore}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      minimumPreScore: Number(event.target.value),
                    }))
                  }
                />
              </label>
            </div>
            <div className="grid two-col">
              <label>
                Shortlist Size
                <input
                  type="number"
                  value={searchInput.shortlistSize}
                  onChange={(event) =>
                    setSearchInput((current) => ({
                      ...current,
                      shortlistSize: Number(event.target.value),
                    }))
                  }
                />
              </label>
              <label>
                Source Mode
                <select
                  value={searchInput.sourceMode}
                  onChange={(event) =>
                    setSearchInput((current) => ({
                      ...current,
                      sourceMode: event.target.value as SearchRequest["sourceMode"],
                    }))
                  }
                >
                  <option value="auto">Auto</option>
                  <option value="mock">Mock</option>
                  <option value="youtube">YouTube API</option>
                </select>
              </label>
            </div>
            <div className="hero-actions">
              <button className="primary" type="submit" disabled={busyAction === "search"}>
                {busyAction === "search" ? "Searching..." : "Run Search"}
              </button>
              {activeJob ? (
                <>
                  <button type="button" onClick={handleShortlist} disabled={busyAction === "shortlist"}>
                    Generate Shortlist
                  </button>
                  <button type="button" onClick={() => void handleExport(false)} disabled={busyAction === "export"}>
                    Export All XLSX
                  </button>
                  <button type="button" onClick={() => void handleExport(true)} disabled={busyAction === "export"}>
                    Export Shortlist
                  </button>
                </>
              ) : null}
            </div>
          </form>
        </section>

        {message ? <div className="notice">{message}</div> : null}
        {error ? <div className="notice error">{error}</div> : null}

        {isHome ? (
          <section className="welcome-grid">
            <article className="panel">
              <h3>Why this MVP is sturdy</h3>
              <ul className="bullet-list">
                <li>No AI in the core path. The pipeline stays deterministic and explainable.</li>
                <li>Channel-level dedupe prevents one creator from flooding the shortlist.</li>
                <li>Every row carries scoring version, filter version, and raw snapshots for replay.</li>
              </ul>
            </article>
            <article className="panel">
              <h3>What ships now</h3>
              <ul className="bullet-list">
                <li>React workbench with sortable candidates and a rich detail drawer.</li>
                <li>Node + SQLite backend with task stages, quota ledger, exports, and audit events.</li>
                <li>Mock mode for demos plus real YouTube mode when an API key is configured.</li>
              </ul>
            </article>
          </section>
        ) : (
          <>
            <section className="stats-grid">
              <article className="stat-card">
                <span>Stage</span>
                <strong>{formatStage(activeJob?.stage ?? "idle")}</strong>
              </article>
              <article className="stat-card">
                <span>Results</span>
                <strong>{activeJob?.resultCount ?? 0}</strong>
              </article>
              <article className="stat-card">
                <span>Shortlisted</span>
                <strong>{activeJob?.shortlistedCount ?? 0}</strong>
              </article>
              <article className="stat-card">
                <span>Avg Pre Score</span>
                <strong>{activeJob?.averagePreScore ?? 0}</strong>
              </article>
              <article className="stat-card accent">
                <span>Tier A / B</span>
                <strong>{(tierCounts.A ?? 0) + (tierCounts.B ?? 0)}</strong>
              </article>
            </section>

            <section className="content-grid">
              <article className="panel table-panel">
                <div className="panel-heading spread">
                  <span>Candidate Table</span>
                  <div className="inline-controls">
                    <select
                      value={filters.opportunityTier}
                      onChange={(event) =>
                        setFilters((current) => ({ ...current, opportunityTier: event.target.value }))
                      }
                    >
                      <option value="all">All Tiers</option>
                      <option value="A">Tier A</option>
                      <option value="B">Tier B</option>
                      <option value="C">Tier C</option>
                      <option value="D">Tier D</option>
                    </select>
                    <select
                      value={filters.status}
                      onChange={(event) =>
                        setFilters((current) => ({ ...current, status: event.target.value }))
                      }
                    >
                      <option value="all">All Statuses</option>
                      <option value="candidate">Candidate</option>
                      <option value="shortlisted">Shortlisted</option>
                    </select>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Title</th>
                        <th>Channel</th>
                        <th>
                          <button className="sort-button" onClick={() => {
                            setSortKey("subscribers");
                            setSortDirection((current) => current === "desc" ? "asc" : "desc");
                          }}>
                            Subs
                          </button>
                        </th>
                        <th>
                          <button className="sort-button" onClick={() => {
                            setSortKey("views");
                            setSortDirection((current) => current === "desc" ? "asc" : "desc");
                          }}>
                            Views
                          </button>
                        </th>
                        <th>Engagement</th>
                        <th>View/Sub</th>
                        <th>
                          <button className="sort-button" onClick={() => {
                            setSortKey("preScore");
                            setSortDirection((current) => current === "desc" ? "asc" : "desc");
                          }}>
                            Pre Score
                          </button>
                        </th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleResults.map((result) => (
                        <tr
                          key={result.id}
                          className={result.id === selectedResult?.id ? "is-selected" : ""}
                          onClick={() => setSelectedResultId(result.id)}
                        >
                          <td>
                            <strong>{result.title}</strong>
                            <span>{new Date(result.publishedAt).toLocaleDateString()}</span>
                          </td>
                          <td>
                            <strong>{result.channelTitle}</strong>
                            <span>{result.country ?? "Unknown"}</span>
                          </td>
                          <td>{formatCompactNumber(result.subscribers)}</td>
                          <td>{formatCompactNumber(result.views)}</td>
                          <td>{formatPercent(result.scoreBreakdown.engagementRate)}</td>
                          <td>{result.scoreBreakdown.viewSubRatio.toFixed(2)}</td>
                          <td>
                            <strong>{result.preScore.toFixed(2)}</strong>
                            <span>Tier {result.opportunityTier}</span>
                          </td>
                          <td>
                            <span className={`status-pill ${result.status}`}>{result.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>

              <aside className="detail-column">
                <section className="panel detail-panel">
                  {selectedResult ? (
                    <>
                      <div className="detail-header">
                        {selectedResult.avatarUrl ? (
                          <img src={selectedResult.avatarUrl} alt={selectedResult.channelTitle} />
                        ) : (
                          <div className="avatar-fallback">{selectedResult.channelTitle.slice(0, 2)}</div>
                        )}
                        <div>
                          <p className="eyebrow">Selected Creator</p>
                          <h3>{selectedResult.channelTitle}</h3>
                          <p className="muted">{selectedResult.title}</p>
                        </div>
                      </div>
                      <div className="metric-grid">
                        <div>
                          <span>Country</span>
                          <strong>{selectedResult.country ?? "Unknown"}</strong>
                        </div>
                        <div>
                          <span>Subscribers</span>
                          <strong>{formatCompactNumber(selectedResult.subscribers)}</strong>
                        </div>
                        <div>
                          <span>Views</span>
                          <strong>{formatCompactNumber(selectedResult.views)}</strong>
                        </div>
                        <div>
                          <span>Candidate Videos</span>
                          <strong>{selectedResult.candidateVideoCount}</strong>
                        </div>
                      </div>
                      <div className="metric-stack">
                        <div title={metricHints.engagementRate}>
                          <span>Engagement Rate</span>
                          <strong>{formatPercent(selectedResult.scoreBreakdown.engagementRate)}</strong>
                        </div>
                        <div title={metricHints.commentRate}>
                          <span>Comment Rate</span>
                          <strong>{formatPercent(selectedResult.scoreBreakdown.commentRate)}</strong>
                        </div>
                        <div title={metricHints.viewSubRatio}>
                          <span>View/Sub Ratio</span>
                          <strong>{selectedResult.scoreBreakdown.viewSubRatio.toFixed(2)}</strong>
                        </div>
                        <div title={metricHints.relativeVelocity}>
                          <span>Relative Velocity</span>
                          <strong>{selectedResult.scoreBreakdown.relativeVelocity.toFixed(4)}</strong>
                        </div>
                      </div>
                      <div className="version-strip">
                        <span>{selectedResult.scoringVersion}</span>
                        <span>{selectedResult.filterVersion}</span>
                        <span>{selectedResult.dedupeVersion}</span>
                      </div>
                    </>
                  ) : (
                    <p className="muted">Select a result to inspect creator metrics and scoring context.</p>
                  )}
                </section>

                <section className="panel">
                  <div className="panel-heading">
                    <span>Run Timeline</span>
                    <strong>{dashboard?.events.length ?? 0}</strong>
                  </div>
                  <div className="timeline">
                    {(dashboard?.events ?? []).map((event) => (
                      <div key={event.id} className="timeline-item">
                        <span>{formatStage(event.stage)}</span>
                        <strong>{event.message}</strong>
                        <small>{new Date(event.createdAt).toLocaleString()}</small>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-heading">
                    <span>Exports</span>
                    <strong>{dashboard?.exports.length ?? 0}</strong>
                  </div>
                  <div className="timeline">
                    {(dashboard?.exports ?? []).map((item) => (
                      <a key={item.id} href={`/downloads/${item.fileName}`} target="_blank" rel="noreferrer">
                        {item.fileName}
                      </a>
                    ))}
                  </div>
                </section>
              </aside>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
