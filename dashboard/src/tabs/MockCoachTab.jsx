import { Mic as IconMic } from "lucide-react";

// Split out of App.jsx: its props are the App state and handlers it uses.
export default function MockCoachTab({
  aiSpeechText,
  answerGrade,
  endVoiceSession,
  generatingMockQuestions,
  gradingAnswer,
  handleGenerateMockQuestions,
  handleGradeWrittenAnswer,
  handleToggleMicRecording,
  interviewDifficulty,
  interviewRole,
  interviewType,
  jobCompany,
  jobDescription,
  jobTitle,
  mockQuestions,
  recordingAnswer,
  selectedQuestionIndex,
  setAnswerGrade,
  setInterviewDifficulty,
  setInterviewRole,
  setInterviewType,
  setSelectedQuestionIndex,
  setShowJobContextEditor,
  setVoiceMode,
  setVoiceRoomStage,
  setWrittenAnswer,
  startVoiceInterview,
  stopVoiceListening,
  submitVoiceAnswer,
  voiceFinalFeedback,
  voiceMode,
  voiceRoomStage,
  voiceRoomState,
  voiceTranscript,
  voiceTurnNumber,
  writtenAnswer,
}) {
  return (
    <div>
      <div
        className="page-header"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <h1 className="page-title">{"AI Mock Interview Coach"}</h1>
          <div className="page-subtitle">
            {
              "Simulate real-time interviews with voice captures and AI evaluations"
            }
          </div>
        </div>
        <div
          style={{
            display: "flex",
            gap: "8px",
          }}
        >
          <button
            onClick={() => {
              (setVoiceMode(!1), stopVoiceListening());
            }}
            className={`btn ${voiceMode ? "btn-secondary" : "btn-primary"}`}
            style={{
              fontSize: "12px",
              padding: "8px 16px",
            }}
          >
            {"Written Mode"}
          </button>
          <button
            onClick={() => {
              (setVoiceMode(!0), setVoiceRoomStage("setup"));
            }}
            className={`btn ${voiceMode ? "btn-primary" : "btn-secondary"}`}
            style={{
              fontSize: "12px",
              padding: "8px 16px",
              display: "flex",
              gap: "6px",
              alignItems: "center",
            }}
          >
            <IconMic size={14} />
            {" Voice AI Room (Alex)"}
          </button>
        </div>
      </div>
      {jobDescription ? (
        voiceMode ? (
          <div>
            {voiceRoomStage === "setup" && (
              <div
                className="glass-panel"
                style={{
                  padding: "32px",
                }}
              >
                <h3
                  style={{
                    margin: "0 0 24px 0",
                    borderBottom: "1px solid var(--border-color)",
                    paddingBottom: "12px",
                  }}
                >
                  {"Configure Voice Interview Session"}
                </h3>
                <div
                  className="grid-container"
                  style={{
                    gridTemplateColumns: "1fr 1fr 1fr",
                    gap: "20px",
                  }}
                >
                  <div className="form-group">
                    <label className="form-label">
                      {"Interview Role"}
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      value={interviewRole}
                      onChange={(D) => setInterviewRole(D.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">
                      {"Interview Type"}
                    </label>
                    <select
                      className="form-control"
                      value={interviewType}
                      onChange={(D) => setInterviewType(D.target.value)}
                    >
                      <option value="Technical">{"Technical"}</option>
                      <option value="Behavioral">{"Behavioral"}</option>
                      <option value="HR">{"HR"}</option>
                      <option value="Mixed">{"Mixed"}</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">
                      {"Difficulty Level"}
                    </label>
                    <select
                      className="form-control"
                      value={interviewDifficulty}
                      onChange={(D) =>
                        setInterviewDifficulty(D.target.value)
                      }
                    >
                      <option value="Junior">{"Junior"}</option>
                      <option value="Mid">{"Mid / Intermediate"}</option>
                      <option value="Senior">{"Senior"}</option>
                    </select>
                  </div>
                </div>
                <div
                  style={{
                    marginTop: "16px",
                    marginBottom: "16px",
                    background: "rgba(79,70,229,0.04)",
                    padding: "12px 16px",
                    borderRadius: "8px",
                    border: "1px solid rgba(79,70,229,0.1)",
                  }}
                >
                  <span
                    style={{
                      fontSize: "11px",
                      textTransform: "uppercase",
                      tracking: "0.05em",
                      color: "var(--primary)",
                      fontWeight: "bold",
                    }}
                  >
                    {"Active Job Target Context"}
                  </span>
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: "bold",
                      color: "var(--text-main)",
                    }}
                  >
                    {jobTitle}
                    {" at "}
                    {jobCompany}
                  </div>
                </div>
                <button
                  onClick={startVoiceInterview}
                  className="btn btn-primary"
                  style={{
                    padding: "12px 24px",
                    fontSize: "14px",
                    display: "flex",
                    gap: "8px",
                    alignItems: "center",
                  }}
                >
                  <IconMic size={16} />
                  {" Start Voice Practice Room"}
                </button>
              </div>
            )}
            {voiceRoomStage === "room" && (
              <div
                className="glass-panel"
                style={{
                  padding: "40px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  textAlign: "center",
                }}
              >
                <div
                  style={{
                    position: "relative",
                    width: "160px",
                    height: "160px",
                    marginBottom: "24px",
                  }}
                >
                  {voiceRoomState === "ai-speaking" && (
                    <>
                      <div
                        className="pulse-primary"
                        style={{
                          position: "absolute",
                          inset: 0,
                          borderRadius: "50%",
                          border: "4px solid var(--primary)",
                          opacity: 0.3,
                        }}
                      />
                      <div
                        className="pulse-primary"
                        style={{
                          position: "absolute",
                          inset: "-12px",
                          borderRadius: "50%",
                          border: "2px solid var(--primary)",
                          opacity: 0.15,
                        }}
                      />
                    </>
                  )}
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      borderRadius: "50%",
                      background:
                        "linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "56px",
                      boxShadow: "0 10px 30px rgba(56, 189, 248, 0.2)",
                    }}
                  >
                    {voiceRoomState === "loading" ||
                    voiceRoomState === "processing"
                      ? "⚙"
                      : "🤖"}
                  </div>
                  <div
                    style={{
                      position: "absolute",
                      bottom: 0,
                      right: 0,
                      padding: "4px 10px",
                      borderRadius: "12px",
                      fontSize: "11px",
                      fontWeight: "bold",
                      color: "white",
                      background:
                        voiceRoomState === "listening"
                          ? "var(--success)"
                          : "var(--primary)",
                    }}
                  >
                    {voiceRoomState === "ai-speaking"
                      ? "SPEAKING"
                      : voiceRoomState === "listening"
                        ? "LISTENING"
                        : "PROCESSING"}
                  </div>
                </div>
                <div
                  style={{
                    fontSize: "18px",
                    fontWeight: "800",
                    marginBottom: "6px",
                  }}
                >
                  {"Alex (AI Interviewer)"}
                </div>
                <div
                  style={{
                    fontSize: "12px",
                    color: "var(--text-muted)",
                    marginBottom: "32px",
                  }}
                >
                  {"Question "}
                  {voiceTurnNumber}
                  {" of 5 • "}
                  {interviewType}
                  {" Mode ("}
                  {interviewDifficulty}
                  {")"}
                </div>
                <div
                  className="glass-panel"
                  style={{
                    width: "100%",
                    maxWidth: "640px",
                    padding: "24px",
                    background: "#020617",
                    textAlign: "left",
                    marginBottom: "32px",
                    minHeight: "120px",
                  }}
                >
                  <div
                    style={{
                      fontSize: "12px",
                      textTransform: "uppercase",
                      color: "var(--primary)",
                      fontWeight: "bold",
                      marginBottom: "6px",
                    }}
                  >
                    {"Alex:"}
                  </div>
                  <div
                    style={{
                      fontSize: "15px",
                      color: "var(--text-main)",
                      lineHeight: "1.5",
                      marginBottom: "20px",
                      fontStyle: "italic",
                    }}
                  >
                    {aiSpeechText ||
                      "Initializing conversation thread..."}
                  </div>
                  {voiceTranscript && (
                    <>
                      <div
                        style={{
                          fontSize: "12px",
                          textTransform: "uppercase",
                          color: "var(--success)",
                          fontWeight: "bold",
                          marginBottom: "6px",
                        }}
                      >
                        {"You:"}
                      </div>
                      <div
                        style={{
                          fontSize: "14px",
                          color: "#cbd5e1",
                          lineHeight: "1.4",
                        }}
                      >
                        {voiceTranscript}
                      </div>
                    </>
                  )}
                </div>
                <div
                  style={{
                    display: "flex",
                    gap: "16px",
                  }}
                >
                  <button
                    onClick={submitVoiceAnswer}
                    className="btn btn-primary"
                    disabled={voiceRoomState !== "listening"}
                    style={{
                      padding: "12px 24px",
                      fontSize: "14px",
                    }}
                  >
                    {"Submit Response & Continue"}
                  </button>
                  <button
                    onClick={endVoiceSession}
                    className="btn btn-secondary"
                    style={{
                      padding: "12px 24px",
                      fontSize: "14px",
                      color: "var(--error)",
                      borderColor: "rgba(239, 68, 68, 0.2)",
                    }}
                  >
                    {"End Session"}
                  </button>
                </div>
              </div>
            )}
            {voiceRoomStage === "results" && voiceFinalFeedback && (
              <div
                className="glass-panel"
                style={{
                  padding: "40px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    borderBottom: "1px solid var(--border-color)",
                    paddingBottom: "16px",
                    marginBottom: "32px",
                  }}
                >
                  <div>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: "22px",
                      }}
                    >
                      {"Holistic Performance Evaluation"}
                    </h3>
                    <p
                      style={{
                        margin: "4px 0 0 0",
                        fontSize: "13px",
                        color: "var(--text-muted)",
                      }}
                    >
                      {
                        "Feedback provided by senior interviewer coach AI"
                      }
                    </p>
                  </div>
                  <div
                    style={{
                      textAlign: "right",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "12px",
                        color: "var(--text-muted)",
                        textTransform: "uppercase",
                        fontWeight: "bold",
                      }}
                    >
                      {"Overall Score"}
                    </div>
                    <div
                      style={{
                        fontSize: "36px",
                        fontWeight: "800",
                        color: "var(--primary)",
                      }}
                    >
                      {voiceFinalFeedback.overallScore}{" "}
                      <span
                        style={{
                          fontSize: "16px",
                          color: "var(--text-muted)",
                        }}
                      >
                        {"/ 10"}
                      </span>
                    </div>
                  </div>
                </div>
                <div
                  className="grid-container"
                  style={{
                    gridTemplateColumns: "2fr 1.2fr",
                    gap: "32px",
                  }}
                >
                  <div>
                    <h4
                      style={{
                        margin: "0 0 12px 0",
                      }}
                    >
                      {"Coaching Summary"}
                    </h4>
                    <p
                      style={{
                        fontSize: "14px",
                        lineHeight: "1.6",
                        color: "#cbd5e1",
                        marginBottom: "32px",
                        background: "rgba(0,0,0,0.1)",
                        padding: "16px",
                        borderRadius: "8px",
                        border: "1px solid var(--border-color)",
                      }}
                    >
                      {voiceFinalFeedback.summary}
                    </p>
                    <h4
                      style={{
                        margin: "0 0 12px 0",
                      }}
                    >
                      {"Key Strengths"}
                    </h4>
                    <ul
                      style={{
                        paddingLeft: "20px",
                        fontSize: "13px",
                        color: "#e2e8f0",
                        lineHeight: "2",
                        marginBottom: "32px",
                      }}
                    >
                      {voiceFinalFeedback.strengths &&
                        voiceFinalFeedback.strengths.map((D, W) => (
                          <li
                            style={{
                              color: "var(--success)",
                            }}
                            key={W}
                          >
                            {"✔ "}
                            {D}
                          </li>
                        ))}
                    </ul>
                  </div>
                  <div
                    className="glass-panel"
                    style={{
                      padding: "24px",
                    }}
                  >
                    <h4
                      style={{
                        margin: "0 0 16px 0",
                        color: "var(--warning)",
                      }}
                    >
                      {"Areas for Improvement"}
                    </h4>
                    <ul
                      style={{
                        paddingLeft: "20px",
                        fontSize: "13px",
                        color: "#e2e8f0",
                        lineHeight: "1.8",
                      }}
                    >
                      {voiceFinalFeedback.improvements &&
                        voiceFinalFeedback.improvements.map((D, W) => (
                          <li
                            style={{
                              marginBottom: "8px",
                            }}
                            key={W}
                          >
                            {"• "}
                            {D}
                          </li>
                        ))}
                    </ul>
                  </div>
                </div>
                <button
                  onClick={() => setVoiceRoomStage("setup")}
                  className="btn btn-primary"
                  style={{
                    marginTop: "32px",
                  }}
                >
                  {"Start New Voice Session"}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div>
            <div
              className="glass-panel"
              style={{
                padding: "32px",
                marginBottom: "24px",
                background:
                  "linear-gradient(135deg, rgba(79,70,229,0.02) 0%, rgba(255,255,255,0.01) 100%)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "16px",
                }}
              >
                <div>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: "16px",
                      fontWeight: "700",
                    }}
                  >
                    {"Written Interview Simulation"}
                  </h3>
                  <p
                    style={{
                      margin: "4px 0 0 0",
                      fontSize: "13px",
                      color: "var(--text-muted)",
                    }}
                  >
                    {
                      "Prepare answers to custom behavioral and technical questions for "
                    }
                    <strong>{jobTitle}</strong>
                    {" at "}
                    <strong>{jobCompany}</strong>
                    {"."}
                  </p>
                </div>
                <button
                  onClick={handleGenerateMockQuestions}
                  className="btn btn-primary"
                  disabled={generatingMockQuestions}
                >
                  {generatingMockQuestions
                    ? "Generating Questions..."
                    : "Generate Mock Questions"}
                </button>
              </div>
            </div>
            {mockQuestions.length > 0 && (
              <div
                className="grid-container"
                style={{
                  gridTemplateColumns: "1fr 1fr",
                  gap: "24px",
                }}
              >
                <div
                  className="glass-panel"
                  style={{
                    padding: "24px",
                  }}
                >
                  <h3
                    style={{
                      margin: "0 0 16px 0",
                      borderBottom: "1px solid var(--border-color)",
                      paddingBottom: "8px",
                    }}
                  >
                    {"Select Question"}
                  </h3>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    {mockQuestions.map((D, W) => (
                      <button
                        onClick={() => {
                          (setSelectedQuestionIndex(W),
                            setAnswerGrade(null),
                            setWrittenAnswer(""));
                        }}
                        className="nav-item"
                        style={{
                          textAlign: "left",
                          border: "1px solid var(--border-color)",
                          background:
                            selectedQuestionIndex === W
                              ? "rgba(56, 189, 248, 0.08)"
                              : "transparent",
                          borderColor:
                            selectedQuestionIndex === W
                              ? "var(--primary)"
                              : "var(--border-color)",
                          color:
                            selectedQuestionIndex === W
                              ? "var(--text-main)"
                              : "var(--text-muted)",
                        }}
                        key={W}
                      >
                        {W + 1}
                        {". "}
                        {D}
                      </button>
                    ))}
                  </div>
                </div>
                <div
                  className="glass-panel"
                  style={{
                    padding: "24px",
                  }}
                >
                  {selectedQuestionIndex !== null ? (
                    <div>
                      <h4
                        style={{
                          margin: "0 0 16px 0",
                          color: "var(--primary)",
                        }}
                      >
                        {"Q: "}
                        {mockQuestions[selectedQuestionIndex]}
                      </h4>
                      <div className="form-group">
                        <label className="form-label">
                          {"Your Response"}
                        </label>
                        <div
                          style={{
                            position: "relative",
                          }}
                        >
                          <textarea
                            className="form-control"
                            style={{
                              minHeight: "120px",
                              paddingRight: "48px",
                            }}
                            placeholder="Type your response, or click the mic button to speak your answer..."
                            value={writtenAnswer}
                            onChange={(D) =>
                              setWrittenAnswer(D.target.value)
                            }
                          />
                          <button
                            onClick={handleToggleMicRecording}
                            className="btn btn-secondary"
                            style={{
                              position: "absolute",
                              right: "12px",
                              bottom: "12px",
                              padding: "8px",
                              borderRadius: "50%",
                              background: recordingAnswer
                                ? "var(--error)"
                                : "rgba(255,255,255,0.05)",
                              color: recordingAnswer
                                ? "white"
                                : "var(--text-main)",
                            }}
                          >
                            <IconMic
                              size={16}
                              className={
                                recordingAnswer ? "pulse-primary" : ""
                              }
                            />
                          </button>
                        </div>
                        {recordingAnswer && (
                          <div
                            style={{
                              fontSize: "11px",
                              color: "var(--error)",
                              marginTop: "4px",
                              fontStyle: "italic",
                            }}
                          >
                            {
                              "🎙 Capture in progress... speak now. Click mic again or stop to end."
                            }
                          </div>
                        )}
                      </div>
                      <button
                        onClick={handleGradeWrittenAnswer}
                        className="btn btn-primary"
                        style={{
                          width: "100%",
                          justifycontent: "center",
                        }}
                        disabled={gradingAnswer || !writtenAnswer}
                      >
                        {gradingAnswer
                          ? "Evaluating Answer..."
                          : "Submit Answer for Grading"}
                      </button>
                    </div>
                  ) : (
                    <div
                      style={{
                        padding: "40px 0",
                        textAlign: "center",
                        color: "var(--text-muted)",
                      }}
                    >
                      {
                        "Select an interview question to start responding."
                      }
                    </div>
                  )}
                </div>
              </div>
            )}
            {answerGrade && (
              <div
                className="glass-panel"
                style={{
                  padding: "32px",
                  marginTop: "24px",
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
                    }}
                  >
                    {"AI Evaluation Results"}
                  </h3>
                  <div
                    style={{
                      fontSize: "20px",
                      fontWeight: "800",
                      color: "var(--primary)",
                    }}
                  >
                    {"Grade Score: "}
                    {answerGrade.score}
                    {"/100"}
                  </div>
                </div>
                <div
                  className="grid-container"
                  style={{
                    gridTemplateColumns: "1.5fr 1fr",
                    gap: "24px",
                  }}
                >
                  <div>
                    <h4
                      style={{
                        margin: "0 0 8px 0",
                      }}
                    >
                      {"Structural Evaluation"}
                    </h4>
                    <p
                      style={{
                        fontSize: "14px",
                        lineHeight: "1.5",
                        color: "#cbd5e1",
                        margin: "0 0 20px 0",
                      }}
                    >
                      {answerGrade.feedback}
                    </p>
                    <h4
                      style={{
                        margin: "0 0 8px 0",
                      }}
                    >
                      {"Clarity & Style"}
                    </h4>
                    <p
                      style={{
                        fontSize: "14px",
                        lineHeight: "1.5",
                        color: "#cbd5e1",
                        margin: "0 0 20px 0",
                      }}
                    >
                      {answerGrade.clarity}
                    </p>
                    <h4
                      style={{
                        margin: "0 0 8px 0",
                      }}
                    >
                      {"Grammar Status"}
                    </h4>
                    <p
                      style={{
                        fontSize: "14px",
                        lineHeight: "1.5",
                        color: "#cbd5e1",
                        margin: 0,
                      }}
                    >
                      {answerGrade.grammar}
                    </p>
                  </div>
                  <div
                    className="glass-panel"
                    style={{
                      padding: "20px",
                      background: "rgba(0,0,0,0.1)",
                    }}
                  >
                    <h4
                      style={{
                        margin: "0 0 12px 0",
                        color: "var(--warning)",
                      }}
                    >
                      {"Suggested Improvements:"}
                    </h4>
                    <ul
                      style={{
                        margin: 0,
                        paddingLeft: "16px",
                        fontSize: "13px",
                        color: "#e2e8f0",
                        lineHeight: "1.6",
                      }}
                    >
                      {answerGrade.suggestedImprovement &&
                        answerGrade.suggestedImprovement.map((D, W) => (
                          <li
                            style={{
                              marginBottom: "8px",
                            }}
                            key={W}
                          >
                            {D}
                          </li>
                        ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      ) : (
        <div
          className="glass-panel"
          style={{
            padding: "48px",
            textAlign: "center",
            background: "rgba(255,255,255,0.01)",
            border: "1px dashed var(--border-color)",
            borderRadius: "12px",
            marginTop: "24px",
          }}
        >
          <div
            style={{
              fontSize: "48px",
              marginBottom: "16px",
            }}
          >
            {"💼"}
          </div>
          <h3
            style={{
              fontSize: "18px",
              fontWeight: "800",
              margin: "0 0 8px 0",
              color: "var(--text-main)",
            }}
          >
            {"No Target Job Description Configured"}
          </h3>
          <p
            style={{
              fontSize: "13px",
              color: "var(--text-muted)",
              maxWidth: "440px",
              margin: "0 auto 24px auto",
              lineHeight: "1.5",
            }}
          >
            {
              "Paste a target job description to customize mock interview questions and voice practice scenarios."
            }
          </p>
          <button
            onClick={() => setShowJobContextEditor(!0)}
            className="btn btn-primary"
            style={{
              display: "inline-flex",
              gap: "8px",
              alignItems: "center",
            }}
          >
            {"💼 Configure Active Job Requirements"}
          </button>
        </div>
      )}
    </div>
  );
}
