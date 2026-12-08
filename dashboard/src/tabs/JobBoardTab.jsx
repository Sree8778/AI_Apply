import { ExternalLink as IconExternalLink, Search as IconSearch, Terminal as IconTerminal, Zap as IconZap } from "lucide-react";
import { buildQueueItemFromUrl, groupJobResults } from "../lib/jobs.js";
import { toast } from "sonner";

// Split out of App.jsx: its props are the App state and handlers it uses.
export default function JobBoardTab({
  activeProfile,
  addingToWatchlist,
  autoApplyDailyCap,
  autoApplyLanes,
  autoApplyLogs,
  autoApplyRunning,
  autoApplyStatus,
  autoApplyUsageToday,
  autoApplyingJobId,
  checkingNow,
  discoveredFeed,
  expandedJobGroupKeys,
  handleAddToWatchlist,
  handleCheckNow,
  handleRemoveFromWatchlist,
  jobResults,
  jobSearchQuery,
  loadingFeed,
  personalizedSearch,
  runLaneNow,
  searchJobs,
  searchingJobs,
  setAutoApplyDailyCap,
  setAutoApplyLanes,
  setAutoApplyQueue,
  setAutoApplyingJobId,
  setExpandedJobGroupKeys,
  setJobSearchQuery,
  setPersonalizedSearch,
  setShowAddLaneModal,
  setWatchlistInput,
  startLiveApplyBoard,
  user,
  watchlist,
  watchlistInput,
}) {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{"Auto-Apply Feed"}</h1>
      {/* Custom Job URL Input Bar with Side-by-Side Workspace Launcher */}
      <div style={{ background: "rgba(15, 23, 42, 0.8)", padding: "16px 20px", borderRadius: "10px", border: "1px solid rgba(56, 189, 248, 0.3)", marginTop: "16px", marginBottom: "24px" }}>
        <div style={{ fontSize: "13px", fontWeight: "700", color: "#38bdf8", marginBottom: "8px", display: "flex", alignItems: "center", gap: "8px" }}>
          <span>⚡</span>
          <span>{"ADD YOUR OWN JOB LINK"}</span>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <input
            type="text"
            id="custom-job-url-input"
            placeholder="Paste any job application link here (e.g. Greenhouse, Workable, Lever, Aigo.ai)..."
            style={{ flex: 1, padding: "10px 14px", background: "rgba(30, 41, 59, 0.8)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "6px", color: "#f8fafc", fontSize: "13px" }}
          />
          <button
            onClick={() => {
              const inputEl = document.getElementById("custom-job-url-input");
              const urlVal = inputEl ? inputEl.value.trim() : "";
              if (!urlVal) { toast.error("Please paste a valid job application URL first."); return; }
              const newItem = buildQueueItemFromUrl(urlVal);
              setAutoApplyQueue((prev) => [newItem, ...prev]);
              toast.success(`✓ Added ${newItem.ats} job link to Auto-Apply Queue!`);
              if (inputEl) inputEl.value = "";
            }}
            className="btn btn-primary"
            style={{ padding: "10px 18px", fontSize: "13px", fontWeight: "700", background: "linear-gradient(135deg, #10b981 0%, #059669 100%)", border: "none", borderRadius: "6px", color: "#fff", cursor: "pointer" }}
          >
            {"⚡ Add to Auto-Apply Queue"}
          </button>
        </div>
      </div>
          <div className="page-subtitle">
            {
              "Browse active remote listings and trigger one-click automated submissions"
            }
          </div>
        </div>
      </div>

      {/* Lanes + shared daily cap -- the reference design's real Auto Apply model:
          multiple named parallel configs all drawing from one budget,
          rather than one flat manual queue. No subscription/tier
          gating -- real, always-available feature per explicit choice. */}
      <div className="glass-panel" style={{ padding: "24px", marginBottom: "24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <div>
            <h3 style={{ margin: 0 }}>{"Lanes"}</h3>
            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>
              {`${autoApplyLanes.filter((l) => l.active).length} of ${autoApplyLanes.length} active`}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "12px" }}>
          {autoApplyLanes.map((lane) => (
            <div
              key={lane.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "12px 16px",
                borderRadius: "8px",
                border: "1px solid var(--border-color)",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "700", fontSize: "13.5px" }}>
                  <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: lane.active ? "var(--success)" : "var(--text-muted)" }} />
                  {lane.name}
                </div>
                <div style={{ fontSize: "11.5px", color: "var(--text-muted)", marginTop: "2px" }}>
                  {lane.filters.role || lane.filters.location || lane.filters.degreeLevel
                    ? [lane.filters.role, lane.filters.location, lane.filters.degreeLevel].filter(Boolean).join(" · ")
                    : "No filters"}
                </div>
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <button onClick={() => runLaneNow(lane)} className="btn btn-primary" style={{ padding: "6px 14px", fontSize: "12px" }}>
                  {"Apply now"}
                </button>
                {lane.id !== "lane-default" && (
                  <button
                    onClick={() => setAutoApplyLanes((prev) => prev.filter((l) => l.id !== lane.id))}
                    className="btn btn-secondary"
                    style={{ padding: "6px 12px", fontSize: "12px" }}
                  >
                    {"Remove"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <button onClick={() => setShowAddLaneModal(true)} className="btn btn-secondary" style={{ fontSize: "12.5px", padding: "8px 14px" }}>
          {"+ Add a lane for another kind of role"}
        </button>

        <div style={{ marginTop: "20px", paddingTop: "16px", borderTop: "1px solid var(--border-color)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
            <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)" }}>{"Shared daily cap"}</div>
            <div style={{ fontSize: "12px", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "6px" }}>
              {`${autoApplyUsageToday.count} / `}
              <input
                type="number"
                min={1}
                value={autoApplyDailyCap}
                onChange={(e) => setAutoApplyDailyCap(Math.max(1, parseInt(e.target.value, 10) || 1))}
                style={{ width: "48px", padding: "2px 6px", fontSize: "12px", border: "1px solid var(--border-color)", borderRadius: "4px" }}
              />
              {" / day"}
            </div>
          </div>
          <div style={{ height: "8px", borderRadius: "4px", background: "rgba(0,0,0,0.06)", overflow: "hidden" }}>
            <div
              style={{
                height: "100%",
                width: `${Math.min(100, (autoApplyUsageToday.count / autoApplyDailyCap) * 100)}%`,
                background: "var(--primary)",
              }}
            />
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "6px" }}>
            {"Every lane draws from this one budget, best matches first. Another lane changes what gets considered, not how much gets applied to."}
          </div>
        </div>
      </div>

      {/* Watched Companies: background job discovery, continuous monitoring */}
      <div
        className="glass-panel"
        style={{ padding: "24px", marginBottom: "24px" }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "16px",
            flexWrap: "wrap",
            gap: "10px",
          }}
        >
          <div>
            <h3 style={{ margin: "0 0 4px 0", fontSize: "15px" }}>
              {"👁️ Watched Companies"}
            </h3>
            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
              {
                "Add companies to watch — new postings on their Greenhouse, Lever, or Ashby job board show up below automatically."
              }
            </div>
          </div>
          <button
            onClick={handleCheckNow}
            className="btn btn-secondary"
            disabled={checkingNow || watchlist.length === 0}
            style={{ fontSize: "12px", padding: "8px 14px" }}
          >
            {checkingNow ? "Checking..." : "🔄 Check Now"}
          </button>
        </div>

        {!user || !user.uid ? (
          <div
            style={{
              padding: "16px",
              textAlign: "center",
              color: "var(--text-muted)",
              fontSize: "12.5px",
            }}
          >
            {"Sign in (Settings → Firebase) to watch companies for new job postings."}
          </div>
        ) : (
          <>
            <div style={{ display: "flex", gap: "10px", marginBottom: "14px" }}>
              <input
                type="text"
                className="form-control"
                placeholder="Company name or career-page URL (e.g. 'stripe' or boards.greenhouse.io/stripe)"
                value={watchlistInput}
                onChange={(e) => setWatchlistInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddToWatchlist()}
              />
              <button
                onClick={handleAddToWatchlist}
                className="btn btn-primary"
                disabled={addingToWatchlist || !watchlistInput.trim()}
                style={{ padding: "8px 16px", fontSize: "13px", whiteSpace: "nowrap" }}
              >
                {addingToWatchlist ? "Adding..." : "+ Watch"}
              </button>
            </div>

            {watchlist.length > 0 && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "8px",
                  marginBottom: discoveredFeed.length > 0 ? "18px" : 0,
                }}
              >
                {watchlist.map((c) => (
                  <span
                    key={c.id}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "5px 6px 5px 12px",
                      borderRadius: "20px",
                      fontSize: "12px",
                      background: "rgba(56, 189, 248, 0.1)",
                      border: "1px solid rgba(56, 189, 248, 0.25)",
                      color: "#38bdf8",
                    }}
                  >
                    {c.name}
                    <span
                      style={{
                        fontSize: "9.5px",
                        opacity: 0.7,
                        textTransform: "uppercase",
                      }}
                    >
                      {c.atsType}
                    </span>
                    <button
                      onClick={() => handleRemoveFromWatchlist(c.id)}
                      title="Stop watching"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: "16px",
                        height: "16px",
                        padding: 0,
                        borderRadius: "50%",
                        border: "none",
                        cursor: "pointer",
                        background: "rgba(239, 68, 68, 0.15)",
                        color: "var(--error)",
                      }}
                    >
                      {"×"}
                    </button>
                  </span>
                ))}
              </div>
            )}

            {loadingFeed ? (
              <div
                style={{
                  padding: "16px 0",
                  textAlign: "center",
                  color: "var(--text-muted)",
                  fontSize: "12px",
                }}
              >
                {"Loading discovered jobs..."}
              </div>
            ) : discoveredFeed.length > 0 ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  maxHeight: "420px",
                  overflowY: "auto",
                }}
              >
                {discoveredFeed.map((job) => {
                  const isNew =
                    job.firstSeenAt &&
                    Date.now() - new Date(job.firstSeenAt).getTime() <
                      24 * 60 * 60 * 1000;
                  const applyUrl =
                    `/workspace?url=${encodeURIComponent(job.url)}` +
                    `&title=${encodeURIComponent(job.title)}` +
                    `&company=${encodeURIComponent(job.company)}` +
                    `&ats=${encodeURIComponent(job.source)}` +
                    `&jobId=${encodeURIComponent(job.id)}` +
                    `&userId=${encodeURIComponent((user && user.uid) || "")}`;
                  return (
                    <div
                      key={job.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1px solid var(--border-color)",
                        gap: "12px",
                      }}
                    >
                      <a
                        href={job.url}
                        target="_blank"
                        rel="noreferrer"
                        title="View original posting"
                        style={{ minWidth: 0, textDecoration: "none", color: "inherit" }}
                      >
                        <div
                          style={{
                            fontSize: "13px",
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {job.title}
                        </div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>
                          {job.company}
                          {job.location ? ` · ${job.location}` : ""}
                          {job.department ? ` · ${job.department}` : ""}
                        </div>
                      </a>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          flexShrink: 0,
                        }}
                      >
                        {isNew && (
                          <span
                            style={{
                              fontSize: "10px",
                              fontWeight: 700,
                              padding: "2px 8px",
                              borderRadius: "10px",
                              background: "rgba(34, 197, 94, 0.15)",
                              color: "var(--success)",
                            }}
                          >
                            {"NEW"}
                          </span>
                        )}
                        <span
                          style={{
                            fontSize: "10.5px",
                            color: "var(--text-muted)",
                            padding: "2px 8px",
                            borderRadius: "10px",
                            background: "rgba(255,255,255,0.05)",
                          }}
                        >
                          {job.source}
                        </span>
                        {job.appliedAt ? (
                          <span
                            style={{
                              fontSize: "11px",
                              fontWeight: 700,
                              padding: "6px 10px",
                              borderRadius: "6px",
                              background: "rgba(34, 197, 94, 0.12)",
                              color: "var(--success)",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {"✓ Applied"}
                          </span>
                        ) : (
                          <button
                            onClick={() => {
                              if (!user || !user.uid) {
                                alert("Please sign in to launch the auto-apply workspace.");
                                return;
                              }
                              window.open(applyUrl, "_blank");
                            }}
                            className="btn btn-primary"
                            style={{
                              fontSize: "11.5px",
                              padding: "6px 12px",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {"⚡ Apply"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                style={{
                  padding: "16px 0",
                  textAlign: "center",
                  color: "var(--text-muted)",
                  fontSize: "12px",
                }}
              >
                {watchlist.length === 0
                  ? "Add a company above to start watching for new postings."
                  : "No postings discovered yet — click \"Check Now\" or wait for the next scheduled check."}
              </div>
            )}
          </>
        )}
      </div>

      <div
        className="glass-panel"
        style={{
          padding: "24px",
          marginBottom: "24px",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: "12px",
          }}
        >
          <input
            type="text"
            className="form-control"
            placeholder={
              personalizedSearch
                ? "Search keywords (or leave empty to match your resume)..."
                : "Search job titles or keywords (e.g. react, python, designer)..."
            }
            value={jobSearchQuery}
            onChange={(D) => setJobSearchQuery(D.target.value)}
            onKeyDown={(D) => D.key === "Enter" && searchJobs()}
          />
          <button
            onClick={searchJobs}
            className="btn btn-primary"
            style={{
              display: "flex",
              gap: "6px",
              alignItems: "center",
            }}
          >
            <IconSearch size={16} />
            {" Search"}
          </button>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            paddingLeft: "4px",
          }}
        >
          <input
            type="checkbox"
            id="personalized-search-toggle"
            checked={personalizedSearch}
            onChange={(D) => setPersonalizedSearch(D.target.checked)}
            style={{
              width: "16px",
              height: "16px",
              cursor: "pointer",
            }}
          />
          <label
            htmlFor="personalized-search-toggle"
            style={{
              fontSize: "13px",
              color: "var(--text-main)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            {"🎯 "}
            <strong>{"Personalized Search:"}</strong>
            {" Scrape and filter matching my resume skills, location ("}
            {activeProfile?.personal?.location || "Remote"}
            {"), and role ("}
            {activeProfile?.work_history?.[0]?.role || "Developer"}
            {")"}
          </label>
        </div>
      </div>
      {searchingJobs ? (
        <div
          style={{
            padding: "60px",
            textAlign: "center",
            color: "var(--text-muted)",
          }}
        >
          {"Scraping live listings from LinkedIn and Indeed..."}
        </div>
      ) : (
        <div
          className="grid-container"
          style={{
            gridTemplateColumns: "1fr",
            gap: "16px",
          }}
        >
          {groupJobResults(jobResults).map((group) => {
            var W;
            const D = group.primary;
            const hasMultiplePostings = group.postings.length > 1;
            const isExpanded = !!expandedJobGroupKeys[group.key];
            return (
              <div
                className="glass-panel"
                style={{
                  padding: "20px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "14px",
                }}
                key={group.key}
              >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    gap: "16px",
                    alignItems: "center",
                  }}
                >
                  {D.logo ? (
                    <img
                      src={D.logo}
                      alt={D.company}
                      style={{
                        width: "48px",
                        height: "48px",
                        borderRadius: "8px",
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: "48px",
                        height: "48px",
                        borderRadius: "8px",
                        background: "rgba(255,255,255,0.05)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "18px",
                        fontWeight: "bold",
                      }}
                    >
                      {(W = D.company) == null ? void 0 : W[0]}
                    </div>
                  )}
                  <div>
                    <div
                      style={{
                        fontSize: "16px",
                        fontWeight: "700",
                        color: "var(--text-main)",
                      }}
                    >
                      {D.title}
                    </div>
                    <div
                      style={{
                        fontSize: "13px",
                        color: "var(--text-muted)",
                        marginTop: "2px",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        flexWrap: "wrap",
                      }}
                    >
                      <strong>{D.company}</strong>
                      <span>{"•"}</span>
                      <span>{D.location}</span>
                      <span>{"•"}</span>
                      <span
                        style={{
                          background:
                            D.source === "LinkedIn"
                              ? "rgba(10, 102, 194, 0.15)"
                              : "rgba(255, 98, 0, 0.15)",
                          color:
                            D.source === "LinkedIn"
                              ? "#0a66c2"
                              : "#ff6200",
                          padding: "2px 6px",
                          borderRadius: "4px",
                          fontSize: "11px",
                          fontWeight: "bold",
                        }}
                      >
                        {D.source}
                      </span>
                      {D.matchScore && (
                        <>
                          <span>{"•"}</span>
                          <span
                            style={{
                              color:
                                D.matchScore > 85
                                  ? "var(--success)"
                                  : "var(--primary)",
                              fontWeight: "bold",
                              fontSize: "11px",
                            }}
                          >
                            {"🎯 "}
                            {D.matchScore}
                            {"% Match"}
                          </span>
                        </>
                      )}
                      {hasMultiplePostings && (
                        <>
                          <span>{"•"}</span>
                          <button
                            type="button"
                            onClick={() => setExpandedJobGroupKeys((prev) => ({ ...prev, [group.key]: !prev[group.key] }))}
                            style={{
                              background: "rgba(167,139,250,0.15)",
                              color: "#a78bfa",
                              border: "1px solid rgba(167,139,250,0.3)",
                              padding: "2px 8px",
                              borderRadius: "10px",
                              fontSize: "11px",
                              fontWeight: "700",
                              cursor: "pointer",
                            }}
                          >
                            {`${group.postings.length} openings ${isExpanded ? "▲" : "▼"}`}
                          </button>
                        </>
                      )}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        gap: "6px",
                        flexWrap: "wrap",
                        marginTop: "8px",
                      }}
                    >
                      {D.tags.slice(0, 4).map((le, Se) => (
                        <span
                          style={{
                            fontSize: "10px",
                            padding: "2px 8px",
                            borderRadius: "4px",
                            background: "rgba(255,255,255,0.04)",
                            color: "var(--text-muted)",
                          }}
                          key={Se}
                        >
                          {le}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div
                  style={{
                    display: "flex",
                    gap: "12px",
                  }}
                >
                  <a
                    href={D.url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary"
                    style={{
                      padding: "8px 16px",
                      fontSize: "12px",
                    }}
                  >
                    {"View Job "}
                    <IconExternalLink size={12} />
                  </a>
                  <button
                    onClick={() => startLiveApplyBoard(D)}
                    className="btn btn-primary"
                    style={{
                      padding: "8px 16px",
                      fontSize: "12px",
                      display: "flex",
                      gap: "6px",
                      alignItems: "center",
                      background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
                      fontWeight: "700"
                    }}
                  >
                    <IconZap size={12} />
                    {"⚡ Apply"}
                  </button>
                </div>
              </div>
              {hasMultiplePostings && isExpanded && (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", paddingTop: "4px", borderTop: "1px solid var(--border-color)" }}>
                  {group.postings.map((posting, idx) => (
                    <div
                      key={posting.id || idx}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "8px 12px",
                        borderRadius: "8px",
                        background: "rgba(255,255,255,0.03)",
                      }}
                    >
                      <span style={{ fontSize: "13px", color: "var(--text-primary)" }}>{posting.location}</span>
                      <a
                        href={posting.url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary"
                        style={{ padding: "5px 12px", fontSize: "11.5px" }}
                      >
                        {"Apply"}
                      </a>
                    </div>
                  ))}
                </div>
              )}
              </div>
            );
          })}
        </div>
      )}
      {autoApplyingJobId && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.85)",
            display: "flex",
            alignItems: "center",
            justifycontent: "center",
            zIndex: 1e3,
            padding: "20px",
          }}
        >
          <div
            className="glass-panel"
            style={{
              maxWidth: "640px",
              width: "100%",
              padding: "32px",
              background: "#090d16",
              margin: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid var(--border-color)",
                paddingBottom: "12px",
                marginBottom: "20px",
              }}
            >
              <h3
                style={{
                  margin: 0,
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <IconTerminal
                  size={18}
                  style={{
                    color: "var(--primary)",
                  }}
                />
                {" Auto-Apply Execution Console"}
              </h3>
              <button
                onClick={() => setAutoApplyingJobId(null)}
                className="btn btn-secondary"
                disabled={autoApplyRunning}
                style={{
                  padding: "4px 10px",
                  fontSize: "11px",
                }}
              >
                {"Close Console"}
              </button>
            </div>
            <div
              style={{
                background: "#020617",
                border: "1px solid var(--border-color)",
                borderRadius: "8px",
                padding: "16px",
                fontFamily: "monospace",
                fontSize: "11px",
                height: "240px",
                overflowY: "auto",
                color: "#38bdf8",
                lineHeight: "1.4",
                marginBottom: "20px",
              }}
            >
              {autoApplyLogs.map((D, W) => (
                <div
                  style={{
                    marginBottom: "6px",
                    color:
                      D.includes("ERROR") || D.includes("❌")
                        ? "var(--error)"
                        : D.includes("✓") || D.includes("success")
                          ? "var(--success)"
                          : "#38bdf8",
                  }}
                  key={W}
                >
                  {D}
                </div>
              ))}
              {autoApplyRunning && (
                <div
                  className="pulse-primary"
                  style={{
                    display: "inline-block",
                    width: "8px",
                    height: "12px",
                    background: "var(--primary)",
                  }}
                />
              )}
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  fontSize: "13px",
                  color: autoApplyRunning
                    ? "var(--text-muted)"
                    : autoApplyStatus === "success"
                      ? "var(--success)"
                      : "var(--error)",
                }}
              >
                {autoApplyRunning
                  ? "🚀 Executing backend browser task..."
                  : autoApplyStatus === "success"
                    ? "✔ Application filled successfully (Review Mode)."
                    : "❌ Execution failed. Check logs."}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
