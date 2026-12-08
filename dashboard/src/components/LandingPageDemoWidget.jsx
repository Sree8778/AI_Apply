import { useEffect, useState } from "react";

export function LandingPageDemoWidget() {
  const [typedText, setTypedText] = useState(""),
    fullText = `Dear Hiring Manager,

I am writing to express my strong interest in the Software Engineer position. With 5+ years of experience building React applications and optimizing database metrics by 40%, I am excited to contribute to your engineering team...`;
  return (
    useEffect(() => {
      let r = 0;
      const i = setInterval(() => {
        (setTypedText(fullText.substring(0, r)),
          r++,
          r > fullText.length &&
            setTimeout(() => {
              r = 0;
            }, 3e3));
      }, 40);
      return () => clearInterval(i);
    }, []),
    (
      <div className="demo-widget">
        <div className="demo-pane">
          <div className="demo-title">{"📄 Candidate Resume"}</div>
          <div
            style={{
              fontSize: "12px",
              color: "var(--text-muted)",
              lineHeight: "1.6",
            }}
          >
            <strong>{"Name:"}</strong>
            {" Steve Jobs"}
            <br />
            <strong>{"Role:"}</strong>
            {" Product Leader"}
            <br />
            <strong>{"Skills:"}</strong>
            {" Product Management, React, Mobile Apps"}
            <br />
            <strong>{"Experience:"}</strong>
            <br />
            {"• CEO at Apple Inc (1997 - 2011)"}
            <br />
            {"• Founder & CEO at NeXT (1985 - 1996)"}
          </div>
        </div>
        <div
          className="demo-pane"
          style={{
            borderLeft: "1px solid var(--border-color)",
          }}
        >
          <div className="demo-title">{"✨ AI Cover Letter Generator"}</div>
          <div
            style={{
              fontSize: "11px",
              fontFamily: "monospace",
              color: "var(--text-main)",
              whiteSpace: "pre-wrap",
              minHeight: "120px",
              lineHeight: "1.4",
            }}
          >
            {typedText}
            <span
              className="pulse-primary"
              style={{
                display: "inline-block",
                width: "6px",
                height: "12px",
                background: "var(--primary)",
              }}
            />
          </div>
        </div>
      </div>
    )
  );
}
