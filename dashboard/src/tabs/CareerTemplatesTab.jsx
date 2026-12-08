

// Split out of App.jsx: its props are the App state and handlers it uses.
export default function CareerTemplatesTab({
  compilingTemplate,
  copied,
  copyToClipboard,
  handleCompileCareerTemplate,
  setTemplateExtraContext,
  setTemplateType,
  templateExtraContext,
  templateOutput,
  templateType,
}) {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{"Career Templates Studio"}</h1>
          <div className="page-subtitle">
            {
              "Compile STAR stories, outreach template, or salary negotiation scripts"
            }
          </div>
        </div>
      </div>
      <div
        className="glass-panel"
        style={{
          padding: "32px",
          marginBottom: "24px",
        }}
      >
        <div
          className="grid-container"
          style={{
            gridTemplateColumns: "1fr 2fr",
            gap: "24px",
          }}
        >
          <div>
            <div className="form-group">
              <label className="form-label">{"Template Type"}</label>
              <select
                className="form-control"
                value={templateType}
                onChange={(D) => setTemplateType(D.target.value)}
              >
                <option value="STAR Story">
                  {"STAR Method Behavioral Answer"}
                </option>
                <option value="LinkedIn Outreach">
                  {"LinkedIn Recruiter Cold Message"}
                </option>
                <option value="Salary Negotiation">
                  {"Salary Counteroffer Negotiation Email"}
                </option>
                <option value="Professional Bio">
                  {"Professional Bio Generator"}
                </option>
                <option value="Subject Line Creator">
                  {"Networking Email Subject Line Creator"}
                </option>
                <option value="JD Keyword Finder">
                  {"Job Description Keyword Finder"}
                </option>
              </select>
            </div>
            <div
              className="form-group"
              style={{
                marginTop: "16px",
              }}
            >
              <label className="form-label">{"Extra Context"}</label>
              <textarea
                className="form-control"
                style={{
                  minHeight: "100px",
                }}
                placeholder="STAR situation prompt, company targets, target base salary details..."
                value={templateExtraContext}
                onChange={(D) => setTemplateExtraContext(D.target.value)}
              />
            </div>
            <button
              onClick={handleCompileCareerTemplate}
              className="btn btn-primary"
              style={{
                width: "100%",
                justifyContent: "center",
                marginTop: "16px",
              }}
              disabled={compilingTemplate}
            >
              {compilingTemplate
                ? "Compiling Template..."
                : "Compile Document"}
            </button>
          </div>
          <div
            className="glass-panel"
            style={{
              padding: "24px",
              background: "rgba(0,0,0,0.1)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "12px",
              }}
            >
              <h4
                style={{
                  margin: 0,
                }}
              >
                {"Generated Output"}
              </h4>
              {templateOutput && (
                <button
                  onClick={() => copyToClipboard(templateOutput)}
                  className="btn btn-secondary"
                  style={{
                    padding: "4px 10px",
                    fontSize: "11px",
                  }}
                >
                  {copied ? "Copied!" : "Copy"}
                </button>
              )}
            </div>
            {templateOutput ? (
              <div
                style={{
                  whiteSpace: "pre-wrap",
                  fontSize: "13px",
                  lineHeight: "1.5",
                  color: "#cbd5e1",
                  padding: "16px",
                  border: "1px solid var(--border-color)",
                  borderRadius: "6px",
                  background: "#020617",
                }}
              >
                {templateOutput}
              </div>
            ) : (
              <div
                style={{
                  padding: "40px 0",
                  textAlign: "center",
                  color: "var(--text-muted)",
                  fontSize: "13px",
                }}
              >
                {'Click "Compile Document" to generate template.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
