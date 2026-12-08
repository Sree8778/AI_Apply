import { API_BASE_URL } from "../lib/api.js";
import { ArrowRight as IconArrowRight, Award as IconAward, MessageSquare as IconMessageSquare, Sparkles as IconSparkles, Zap as IconZap } from "lucide-react";
import { LandingPageDemoWidget } from "./LandingPageDemoWidget.jsx";

// Split out of App.jsx: its props are the App state and handlers it uses.
export default function LandingPage({
  navigateToRoute,
}) {
  return (
    <div
      className="landing-container"
      style={{
        paddingBottom: "80px",
      }}
    >
      <div className="landing-nav">
        <div
          className="logo-container"
          style={{
            marginBottom: 0,
          }}
        >
          <IconSparkles
            className="pulse-primary"
            style={{
              color: "var(--primary)",
            }}
          />
          <div className="logo-text">{"AI-Apply Pro"}</div>
        </div>
        <div className="landing-nav-links">
          <a href="#features" className="landing-nav-link">
            {"Features"}
          </a>
          <a href="#pricing" className="landing-nav-link">
            {"Pricing"}
          </a>
          <a href="#reviews" className="landing-nav-link">
            {"Reviews"}
          </a>
        </div>
        <button
          onClick={() => navigateToRoute("/dashboard")}
          className="btn btn-primary"
        >
          {"Launch Dashboard "}
          <IconArrowRight size={14} />
        </button>
      </div>
      <div className="hero-section">
        <h1 className="hero-title">
          {"Automate Your Entire Job Search With Privacy-First AI"}
        </h1>
        <p className="hero-subtitle">
          {
            "AI-Apply Pro finds high-match roles, tailors your resumes & cover letters, and auto-applies in the background—powered completely by your own API key."
          }
        </p>
        <div className="hero-buttons">
          <button
            onClick={() => navigateToRoute("/dashboard")}
            className="btn btn-primary"
            style={{
              padding: "16px 32px",
              fontSize: "15px",
            }}
          >
            {"Start for Free (BYOK)"}
          </button>
          <a
            href={`${API_BASE_URL}/sandbox.html`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-secondary"
            style={{
              padding: "16px 32px",
              fontSize: "15px",
            }}
          >
            {"Test Extension Sandbox"}
          </a>
        </div>
        <LandingPageDemoWidget />
      </div>
      <div
        id="features"
        style={{
          padding: "40px 0",
        }}
      >
        <h2 className="section-title">{"All-In-One AI Job Hunting Toolkit"}</h2>
        <p className="section-subtitle">
          {
            "Ditch the manual search fatigue. Get more responses with high-impact automated modules."
          }
        </p>
        <div
          className="grid-container"
          style={{
            marginBottom: "80px",
          }}
        >
          <div
            className="glass-panel dashboard-card"
            style={{
              padding: "32px",
            }}
          >
            <div
              style={{
                display: "flex",
                gap: "12px",
                alignItems: "center",
                marginBottom: "16px",
              }}
            >
              <IconZap
                style={{
                  color: "var(--primary)",
                }}
              />
              <h3
                style={{
                  margin: 0,
                }}
              >
                {"Auto-Apply Feed"}
              </h3>
            </div>
            <p
              style={{
                color: "var(--text-muted)",
                fontSize: "13px",
                lineHeight: "1.5",
                margin: 0,
              }}
            >
              {
                "Aggregate active remote jobs and trigger background Playwright browser sessions to auto-fill applications with one click."
              }
            </p>
          </div>
          <div
            className="glass-panel dashboard-card"
            style={{
              padding: "32px",
            }}
          >
            <div
              style={{
                display: "flex",
                gap: "12px",
                alignItems: "center",
                marginBottom: "16px",
              }}
            >
              <IconAward
                style={{
                  color: "var(--secondary)",
                }}
              />
              <h3
                style={{
                  margin: 0,
                }}
              >
                {"ATS Optimizer"}
              </h3>
            </div>
            <p
              style={{
                color: "var(--text-muted)",
                fontSize: "13px",
                lineHeight: "1.5",
                margin: 0,
              }}
            >
              {
                "Identify score compatibility against target roles, isolate missing keywords, and download tailored markdown resumes."
              }
            </p>
          </div>
          <div
            className="glass-panel dashboard-card"
            style={{
              padding: "32px",
            }}
          >
            <div
              style={{
                display: "flex",
                gap: "12px",
                alignItems: "center",
                marginBottom: "16px",
              }}
            >
              <IconMessageSquare
                style={{
                  color: "var(--success)",
                }}
              />
              <h3
                style={{
                  margin: 0,
                }}
              >
                {"Mock Coach"}
              </h3>
            </div>
            <p
              style={{
                color: "var(--text-muted)",
                fontSize: "13px",
                lineHeight: "1.5",
                margin: 0,
              }}
            >
              {
                "Simulate role-specific technical and behavioral mock interview sessions using voice-to-text inputs and receive structural grades."
              }
            </p>
          </div>
        </div>
      </div>
      <div
        id="pricing"
        style={{
          padding: "40px 0",
        }}
      >
        <h2 className="section-title">{"100% Free & Open Source"}</h2>
        <p className="section-subtitle">
          {
            "No subscriptions, no credits, no limitations. Run everything locally on your own terms."
          }
        </p>
        <div
          className="pricing-grid"
          style={{
            gridTemplateColumns: "1fr",
            maxWidth: "600px",
            margin: "0 auto 80px auto",
          }}
        >
          <div
            className="glass-panel pricing-card featured"
            style={{
              padding: "40px",
            }}
          >
            <span className="pricing-badge">{"UNLIMITED"}</span>
            <div>
              <h3
                style={{
                  fontSize: "22px",
                  margin: "0 0 8px 0",
                  color: "var(--primary)",
                }}
              >
                {"Self-Hosted BYOK Edition"}
              </h3>
              <div
                style={{
                  fontSize: "36px",
                  fontWeight: "800",
                  margin: "16px 0",
                  color: "var(--text-main)",
                }}
              >
                {"$0 "}
                <span
                  style={{
                    fontSize: "14px",
                    color: "var(--text-muted)",
                  }}
                >
                  {"/ forever"}
                </span>
              </div>
              <p
                style={{
                  fontSize: "14px",
                  color: "var(--text-muted)",
                  lineHeight: "1.6",
                  marginBottom: "24px",
                }}
              >
                {
                  "Enjoy all premium features without paying for marked-up SaaS subscriptions. Supply your personal Gemini API Key and pay only direct Google API costs (fractions of a cent)."
                }
              </p>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "16px",
                  textAlign: "left",
                  marginBottom: "24px",
                }}
              >
                <ul
                  style={{
                    paddingLeft: "20px",
                    fontSize: "13px",
                    color: "#cbd5e1",
                    lineHeight: "2",
                    margin: 0,
                  }}
                >
                  <li>{"100% Free & Open-Source"}</li>
                  <li>{"Bring Your Own Key (BYOK)"}</li>
                  <li>{"Unlimited Resume Tailoring"}</li>
                  <li>{"Unlimited Cover Letters"}</li>
                </ul>
                <ul
                  style={{
                    paddingLeft: "20px",
                    fontSize: "13px",
                    color: "#cbd5e1",
                    lineHeight: "2",
                    margin: 0,
                  }}
                >
                  <li>{"One-Click Auto-Apply Feed"}</li>
                  <li>{"Playwright Browser Automation"}</li>
                  <li>{"Speech-to-Text Mock Coach"}</li>
                  <li>{"Live Voice Interview Buddy"}</li>
                </ul>
              </div>
            </div>
            <button
              onClick={() => navigateToRoute("/dashboard")}
              className="btn btn-primary"
              style={{
                width: "100%",
                justifyContent: "center",
              }}
            >
              {"Launch Free Dashboard "}
              <IconArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
      <div
        id="reviews"
        style={{
          padding: "40px 0",
        }}
      >
        <h2 className="section-title">{"Success Stories From Our Users"}</h2>
        <p className="section-subtitle">
          {
            "Over 1,166,440+ experienced job seekers are automating their searches."
          }
        </p>
        <div className="testimonial-grid">
          <div className="glass-panel testimonial-card">
            <p className="testimonial-text">
              {
                '"Before AI Apply I was stuck in an underpaid role with a terrible boss. A couple of days later I gave AI Apply a try, and within 48 hours the interview requests started rolling in!"'
              }
            </p>
            <div>
              <div className="testimonial-author">{"Alexander K."}</div>
              <div className="testimonial-meta">
                {"Software Developer • Landed job in 2 weeks"}
              </div>
            </div>
          </div>
          <div className="glass-panel testimonial-card">
            <p className="testimonial-text">
              {
                '"I got hired by Truist bank! They wrote an amazing cover letter and highlighted my experience beautifully. The responses keep coming, and recruiters call me almost every day."'
              }
            </p>
            <div>
              <div className="testimonial-author">{"Jessica M."}</div>
              <div className="testimonial-meta">
                {"Financial Analyst • Landed Corporate Role"}
              </div>
            </div>
          </div>
          <div className="glass-panel testimonial-card">
            <p className="testimonial-text">
              {
                '"Having AIApply find the jobs, tailor my resume, and apply for me automatically makes the whole thing so much easier. I got 4 interviews booked in the first week!"'
              }
            </p>
            <div>
              <div className="testimonial-author">{"Daniel S."}</div>
              <div className="testimonial-meta">
                {"Product Manager • Landing 4 interviews in Week 1"}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div
        style={{
          textAlign: "center",
          paddingTop: "40px",
          borderTop: "1px solid var(--border-color)",
          fontSize: "13px",
          color: "var(--text-muted)",
        }}
      >
        {
          "© 2026 AI-Apply Pro Limited, All rights reserved. Powered by Google Gemini."
        }
      </div>
    </div>
  );
}
