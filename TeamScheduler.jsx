import { useState, useEffect, useCallback } from "react";

const MEMBERS = [
  { id: "A", name: "문승연", color: "#1B6B47", bg: "#D4EDDA", border: "#9ADBBE", text: "#155238" },
  { id: "B", name: "전소언", color: "#1A4A7A", bg: "#D1ECF1", border: "#8EC9DC", text: "#0C3A5C" },
  { id: "C", name: "김예린", color: "#7A1B1B", bg: "#FDE2E4", border: "#F0AABB", text: "#5C0F0F" },
];

const DAYS_KO = ["일", "월", "화", "수", "목", "금", "토"];

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}
function getFirstDay(year, month) {
  return new Date(year, month, 1).getDay();
}
function toKey(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// ── Storage helpers ──
async function load(key) {
  try {
    const r = await window.storage.get(key);
    return r ? JSON.parse(r.value) : null;
  } catch { return null; }
}
async function save(key, val) {
  try { await window.storage.set(key, JSON.stringify(val)); } catch {}
}

export default function TeamScheduler() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [tab, setTab] = useState("calendar"); // calendar | changes | meeting
  const [schedules, setSchedules] = useState({});   // { "2026-06-02": { A: "...", B: "..." } }
  const [changes, setChanges] = useState([]);        // pending change requests
  const [meetings, setMeetings] = useState([]);      // confirmed team meetings
  const [modal, setModal] = useState(null);          // { date, member } or { type:"meeting", date }
  const [inputVal, setInputVal] = useState("");
  const [activeMember, setActiveMember] = useState("A");
  const [loaded, setLoaded] = useState(false);

  // Load from storage
  useEffect(() => {
    (async () => {
      const s = await load("ts:schedules");
      const c = await load("ts:changes");
      const m = await load("ts:meetings");
      if (s) setSchedules(s);
      if (c) setChanges(c);
      if (m) setMeetings(m);
      setLoaded(true);
    })();
  }, []);

  // Save on change
  useEffect(() => { if (loaded) save("ts:schedules", schedules); }, [schedules, loaded]);
  useEffect(() => { if (loaded) save("ts:changes", changes); }, [changes, loaded]);
  useEffect(() => { if (loaded) save("ts:meetings", meetings); }, [meetings, loaded]);

  const totalDays = getDaysInMonth(year, month);
  const firstDay = getFirstDay(year, month);

  // ── Schedule input ──
  const openModal = (date, member) => {
    setModal({ date, member });
    const existing = schedules[date]?.[member] || "";
    setInputVal(existing);
  };

  const submitSchedule = () => {
    if (!modal) return;
    const { date, member } = modal;
    const existing = schedules[date]?.[member];

    if (existing && existing !== inputVal && inputVal.trim()) {
      // 기존 일정이 있고 내용이 달라지면 → 수정 요청으로 기록
      const change = {
        id: Date.now(),
        date,
        member,
        original: existing,
        proposed: inputVal.trim(),
        status: "pending",
        timestamp: new Date().toLocaleString("ko-KR"),
      };
      setChanges(prev => [...prev, change]);
    } else {
      // 신규 입력
      setSchedules(prev => ({
        ...prev,
        [date]: { ...prev[date], [member]: inputVal.trim() || undefined }
      }));
    }
    setModal(null);
    setInputVal("");
  };

  const deleteSchedule = (date, member) => {
    setSchedules(prev => {
      const updated = { ...prev };
      if (updated[date]) {
        const day = { ...updated[date] };
        delete day[member];
        updated[date] = day;
      }
      return updated;
    });
    setModal(null);
  };

  // ── Change management ──
  const approveChange = (id) => {
    const ch = changes.find(c => c.id === id);
    if (!ch) return;
    setSchedules(prev => ({
      ...prev,
      [ch.date]: { ...prev[ch.date], [ch.member]: ch.proposed }
    }));
    setChanges(prev => prev.map(c => c.id === id ? { ...c, status: "approved" } : c));
  };

  const rejectChange = (id) => {
    setChanges(prev => prev.map(c => c.id === id ? { ...c, status: "rejected" } : c));
  };

  // ── Meeting ──
  const openMeetingModal = (date) => {
    setModal({ type: "meeting", date });
    setInputVal("팀 회의");
  };

  const submitMeeting = () => {
    if (!modal) return;
    setMeetings(prev => [...prev, { id: Date.now(), date: modal.date, title: inputVal.trim() || "팀 회의" }]);
    setModal(null);
    setInputVal("");
  };

  const deleteMeeting = (id) => setMeetings(prev => prev.filter(m => m.id !== id));

  // ── Calendar cell data ──
  const getCellData = (date) => ({
    schedules: schedules[date] || {},
    pending: changes.filter(c => c.date === date && c.status === "pending"),
    meetings: meetings.filter(m => m.date === date),
  });

  // Free days: no one has a schedule & no meetings
  const getFreeDays = () => {
    const free = [];
    for (let d = 1; d <= totalDays; d++) {
      const date = toKey(year, month, d);
      const dow = new Date(year, month, d).getDay();
      if (dow === 0 || dow === 6) continue;
      const data = getCellData(date);
      const hasAny = MEMBERS.some(m => data.schedules[m.id]);
      const hasMeeting = data.meetings.length > 0;
      if (!hasAny && !hasMeeting) free.push({ date, d, dow });
    }
    return free;
  };

  const pendingCount = changes.filter(c => c.status === "pending").length;

  // ── Month nav ──
  const prevMonth = () => { if (month === 0) { setYear(y => y - 1); setMonth(11); } else setMonth(m => m - 1); };
  const nextMonth = () => { if (month === 11) { setYear(y => y + 1); setMonth(0); } else setMonth(m => m + 1); };

  const memberInfo = (id) => MEMBERS.find(m => m.id === id);

  return (
    <div style={{ fontFamily: "'Noto Sans KR', 'Apple SD Gothic Neo', sans-serif", background: "#F7F5F2", minHeight: "100vh", padding: "0" }}>

      {/* ── Header ── */}
      <div style={{ background: "#fff", borderBottom: "1px solid #E8E4DF", padding: "18px 28px 0" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <div>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#B0A89C", textTransform: "uppercase" }}>Campus Patent Universiade</span>
            <h1 style={{ fontSize: 20, fontWeight: 700, color: "#1C1C1C", margin: "4px 0 0", letterSpacing: "-0.02em" }}>
              캠퍼스 특허유니버시아드 일정관리
            </h1>
          </div>
          {/* Month nav */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button onClick={prevMonth} style={navBtn}>‹</button>
            <span style={{ fontSize: 16, fontWeight: 700, color: "#1C1C1C", minWidth: 100, textAlign: "center" }}>
              {year}년 {month + 1}월
            </span>
            <button onClick={nextMonth} style={navBtn}>›</button>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 0 }}>
          {[
            { id: "calendar", label: "📅 캘린더" },
            { id: "changes",  label: `✏️ 수정 내역${pendingCount ? ` (${pendingCount})` : ""}` },
            { id: "meeting",  label: "🤝 회의 일정" },
          ].map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              ...tabBtn,
              borderBottom: tab === t.id ? "2px solid #1B6B47" : "2px solid transparent",
              color: tab === t.id ? "#1B6B47" : "#888",
              fontWeight: tab === t.id ? 700 : 400,
            }}>{t.label}</button>
          ))}
        </div>
      </div>

      <div style={{ padding: "24px 28px" }}>

        {/* ══ CALENDAR TAB ══ */}
        {tab === "calendar" && (
          <div>
            {/* Member legend + selector */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
              <span style={{ fontSize: 12, color: "#999", marginRight: 4 }}>일정 입력:</span>
              {MEMBERS.map(m => (
                <button key={m.id} onClick={() => setActiveMember(m.id)} style={{
                  padding: "6px 14px", borderRadius: 20, border: `1.5px solid ${m.border}`,
                  background: activeMember === m.id ? m.bg : "#fff",
                  color: m.text, fontWeight: 700, fontSize: 13, cursor: "pointer",
                  boxShadow: activeMember === m.id ? `0 0 0 2px ${m.color}40` : "none",
                  transition: "all 0.15s"
                }}>{m.name}</button>
              ))}
              <span style={{ marginLeft: "auto", fontSize: 11, color: "#BBAA99" }}>날짜 클릭 → 일정 입력</span>
            </div>

            {/* Calendar grid */}
            <div style={{ background: "#fff", borderRadius: 14, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.07), 0 0 0 1px #EAE6E0" }}>
              {/* Day headers */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", borderBottom: "1px solid #F0EBE5" }}>
                {DAYS_KO.map((d, i) => (
                  <div key={d} style={{
                    textAlign: "center", padding: "10px 0", fontSize: 12, fontWeight: 700,
                    color: i === 0 ? "#CC2222" : i === 6 ? "#2255CC" : "#888",
                    background: "#FAFAF8"
                  }}>{d}</div>
                ))}
              </div>

              {/* Calendar cells */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)" }}>
                {/* Empty cells before first day */}
                {Array.from({ length: firstDay }).map((_, i) => (
                  <div key={`e${i}`} style={emptyCell} />
                ))}

                {Array.from({ length: totalDays }).map((_, i) => {
                  const d = i + 1;
                  const date = toKey(year, month, d);
                  const dow = new Date(year, month, d).getDay();
                  const isWeekend = dow === 0 || dow === 6;
                  const data = getCellData(date);
                  const hasPending = data.pending.length > 0;
                  const hasMeeting = data.meetings.length > 0;

                  return (
                    <div key={d}
                      onClick={() => openModal(date, activeMember)}
                      style={{
                        minHeight: 90, padding: "8px 7px 6px", cursor: "pointer",
                        borderRight: "1px solid #F0EBE5", borderBottom: "1px solid #F0EBE5",
                        background: isWeekend ? "#FAFAF8" : "#fff",
                        transition: "background 0.12s",
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = "#F4FBF7"}
                      onMouseLeave={e => e.currentTarget.style.background = isWeekend ? "#FAFAF8" : "#fff"}
                    >
                      <div style={{
                        fontSize: 13, fontWeight: 700, marginBottom: 5,
                        color: dow === 0 ? "#CC2222" : dow === 6 ? "#2255CC" : "#333",
                      }}>{d}</div>

                      {/* Meeting chip */}
                      {hasMeeting && data.meetings.map(mt => (
                        <div key={mt.id} style={{
                          fontSize: 10, padding: "2px 6px", borderRadius: 4, marginBottom: 3,
                          background: "#1B6B47", color: "#fff", fontWeight: 600, lineHeight: 1.4,
                        }}>🤝 {mt.title}</div>
                      ))}

                      {/* Member schedule chips */}
                      {MEMBERS.map(m => {
                        const task = data.schedules[m.id];
                        if (!task) return null;
                        return (
                          <div key={m.id} style={{
                            fontSize: 10, padding: "2px 6px", borderRadius: 4, marginBottom: 2,
                            background: m.bg, color: m.text, fontWeight: 500, lineHeight: 1.4,
                            border: `1px solid ${m.border}`,
                            whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"
                          }} title={`${m.name}: ${task}`}>
                            <span style={{ fontWeight: 700 }}>{m.id}</span> {task}
                          </div>
                        );
                      })}

                      {/* Pending change indicator */}
                      {hasPending && (
                        <div style={{ fontSize: 10, color: "#C47B00", fontWeight: 600, marginTop: 2 }}>
                          ✏️ 수정 대기 {data.pending.length}건
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ══ CHANGES TAB ══ */}
        {tab === "changes" && (
          <div>
            <p style={{ fontSize: 13, color: "#888", marginBottom: 18 }}>
              기존 일정이 수정되면 즉시 반영되지 않고 아래에 기록됩니다. 확인 후 승인하면 캘린더에 최종 반영돼요.
            </p>

            {changes.length === 0 && (
              <div style={emptyState}>수정 요청이 없습니다.</div>
            )}

            {/* Pending */}
            {changes.filter(c => c.status === "pending").length > 0 && (
              <div style={{ marginBottom: 28 }}>
                <h3 style={sectionTitle}>⏳ 승인 대기</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {changes.filter(c => c.status === "pending").map(ch => {
                    const m = memberInfo(ch.member);
                    return (
                      <div key={ch.id} style={{
                        background: "#fff", border: "1.5px solid #F5D878", borderRadius: 12,
                        padding: "14px 18px", boxShadow: "0 1px 4px rgba(0,0,0,0.05)"
                      }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                          <span style={{ background: m.bg, color: m.text, fontWeight: 700, fontSize: 12, padding: "3px 10px", borderRadius: 20, border: `1px solid ${m.border}` }}>{m.name}</span>
                          <span style={{ fontSize: 13, fontWeight: 600, color: "#333" }}>{ch.date}</span>
                          <span style={{ fontSize: 11, color: "#BBB", marginLeft: "auto" }}>{ch.timestamp}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12, fontSize: 13 }}>
                          <div style={{ background: "#F5F5F5", borderRadius: 6, padding: "6px 12px", color: "#777", textDecoration: "line-through", flex: 1 }}>
                            {ch.original}
                          </div>
                          <span style={{ color: "#CCC", fontSize: 18 }}>→</span>
                          <div style={{ background: "#FFFBEA", borderRadius: 6, padding: "6px 12px", color: "#7A6000", fontWeight: 600, flex: 1, border: "1px solid #F5D878" }}>
                            {ch.proposed}
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button onClick={() => approveChange(ch.id)} style={approveBtn}>✓ 승인하여 캘린더에 반영</button>
                          <button onClick={() => rejectChange(ch.id)} style={rejectBtn}>✕ 거절</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* History */}
            {changes.filter(c => c.status !== "pending").length > 0 && (
              <div>
                <h3 style={sectionTitle}>📋 처리 완료</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {changes.filter(c => c.status !== "pending").map(ch => {
                    const m = memberInfo(ch.member);
                    const approved = ch.status === "approved";
                    return (
                      <div key={ch.id} style={{
                        background: "#fff", border: `1px solid ${approved ? "#C2E8D4" : "#FECDD3"}`,
                        borderRadius: 10, padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, opacity: 0.8
                      }}>
                        <span style={{ background: m.bg, color: m.text, fontWeight: 700, fontSize: 11, padding: "2px 8px", borderRadius: 20 }}>{m.name}</span>
                        <span style={{ fontSize: 12, color: "#888" }}>{ch.date}</span>
                        <span style={{ fontSize: 12, color: "#777", flex: 1 }}>
                          <span style={{ textDecoration: "line-through", color: "#BBBBBB" }}>{ch.original}</span>
                          {" → "}
                          <span style={{ color: approved ? "#1B6B47" : "#999" }}>{ch.proposed}</span>
                        </span>
                        <span style={{
                          fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 20,
                          background: approved ? "#D4EDDA" : "#FECDD3",
                          color: approved ? "#1B6B47" : "#9B1C1C"
                        }}>{approved ? "승인됨" : "거절됨"}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══ MEETING TAB ══ */}
        {tab === "meeting" && (
          <div>
            <p style={{ fontSize: 13, color: "#888", marginBottom: 20 }}>
              최종 캘린더 기준으로 팀원 일정이 비어 있는 날(평일)을 표시합니다. 날짜를 선택해 회의 일정을 추가하세요.
            </p>

            {/* Confirmed meetings */}
            {meetings.length > 0 && (
              <div style={{ marginBottom: 28 }}>
                <h3 style={sectionTitle}>✅ 확정된 팀 회의</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {meetings.map(mt => (
                    <div key={mt.id} style={{
                      background: "#fff", border: "1px solid #C2E8D4", borderRadius: 10,
                      padding: "12px 16px", display: "flex", alignItems: "center", gap: 12
                    }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "#1B6B47" }}>🤝</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: "#333" }}>{mt.date}</span>
                      <span style={{ fontSize: 13, color: "#555", flex: 1 }}>{mt.title}</span>
                      <button onClick={() => deleteMeeting(mt.id)} style={{
                        border: "none", background: "none", color: "#CCC", cursor: "pointer", fontSize: 16, lineHeight: 1
                      }}>×</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Free days */}
            <h3 style={sectionTitle}>📭 빈 날 (모든 팀원 일정 없음)</h3>
            {(() => {
              const free = getFreeDays();
              if (free.length === 0) return <div style={emptyState}>비어 있는 평일이 없습니다.</div>;
              return (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 10 }}>
                  {free.map(({ date, d, dow }) => {
                    const alreadyMeeting = meetings.some(m => m.date === date);
                    return (
                      <button key={date} onClick={() => openMeetingModal(date)} style={{
                        background: alreadyMeeting ? "#D4EDDA" : "#fff",
                        border: alreadyMeeting ? "1.5px solid #9ADBBE" : "1.5px solid #E8E4DF",
                        borderRadius: 10, padding: "14px 12px", cursor: "pointer",
                        textAlign: "left", transition: "all 0.15s",
                      }}
                        onMouseEnter={e => !alreadyMeeting && (e.currentTarget.style.borderColor = "#1B6B47")}
                        onMouseLeave={e => !alreadyMeeting && (e.currentTarget.style.borderColor = "#E8E4DF")}
                      >
                        <div style={{ fontSize: 20, fontWeight: 800, color: "#1B6B47", lineHeight: 1 }}>{d}</div>
                        <div style={{ fontSize: 12, color: "#888", marginTop: 4 }}>{month + 1}월 {DAYS_KO[dow]}요일</div>
                        {alreadyMeeting && <div style={{ fontSize: 11, color: "#1B6B47", marginTop: 6, fontWeight: 600 }}>🤝 회의 예정</div>}
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            {/* Days with partial schedules */}
            <div style={{ marginTop: 24 }}>
              <h3 style={sectionTitle}>📅 전체 캘린더 일정 현황</h3>
              <div style={{ background: "#fff", borderRadius: 12, overflow: "hidden", border: "1px solid #EAE6E0" }}>
                {Array.from({ length: totalDays }).map((_, i) => {
                  const d = i + 1;
                  const date = toKey(year, month, d);
                  const dow = new Date(year, month, d).getDay();
                  if (dow === 0 || dow === 6) return null;
                  const data = getCellData(date);
                  const tasks = MEMBERS.filter(m => data.schedules[m.id]);
                  return (
                    <div key={d} style={{
                      display: "flex", alignItems: "center", gap: 12, padding: "10px 16px",
                      borderBottom: "1px solid #F5F2EE"
                    }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "#333", minWidth: 50 }}>
                        {month + 1}/{d} {DAYS_KO[dow]}
                      </span>
                      <div style={{ display: "flex", gap: 6, flex: 1, flexWrap: "wrap" }}>
                        {tasks.map(m => (
                          <span key={m.id} style={{ background: m.bg, color: m.text, fontSize: 11, padding: "2px 8px", borderRadius: 20, border: `1px solid ${m.border}`, fontWeight: 500 }}>
                            {m.name}: {data.schedules[m.id]}
                          </span>
                        ))}
                        {data.meetings.map(mt => (
                          <span key={mt.id} style={{ background: "#1B6B47", color: "#fff", fontSize: 11, padding: "2px 8px", borderRadius: 20, fontWeight: 600 }}>
                            🤝 {mt.title}
                          </span>
                        ))}
                        {tasks.length === 0 && data.meetings.length === 0 && (
                          <span style={{ fontSize: 11, color: "#CCC" }}>비어 있음</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ══ MODAL ══ */}
      {modal && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", display: "flex",
          alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20
        }} onClick={() => setModal(null)}>
          <div style={{
            background: "#fff", borderRadius: 16, padding: 28, width: "100%", maxWidth: 380,
            boxShadow: "0 20px 60px rgba(0,0,0,0.2)"
          }} onClick={e => e.stopPropagation()}>
            {modal.type === "meeting" ? (
              <>
                <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>팀 회의 추가</h2>
                <p style={{ fontSize: 13, color: "#888", marginBottom: 18 }}>{modal.date}</p>
                <input
                  autoFocus
                  value={inputVal}
                  onChange={e => setInputVal(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && submitMeeting()}
                  placeholder="회의 제목"
                  style={inputStyle}
                />
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <button onClick={submitMeeting} style={primaryBtn}>추가하기</button>
                  <button onClick={() => setModal(null)} style={secondaryBtn}>취소</button>
                </div>
              </>
            ) : (() => {
              const m = memberInfo(modal.member);
              const existing = schedules[modal.date]?.[modal.member];
              return (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
                    <span style={{ background: m.bg, color: m.text, fontWeight: 700, fontSize: 13, padding: "4px 12px", borderRadius: 20, border: `1px solid ${m.border}` }}>{m.name}</span>
                    <span style={{ fontSize: 15, fontWeight: 600, color: "#333" }}>{modal.date}</span>
                  </div>
                  {existing && (
                    <div style={{ background: "#F9F7F4", borderRadius: 8, padding: "8px 12px", fontSize: 12, color: "#888", marginBottom: 14 }}>
                      <span style={{ fontWeight: 600 }}>현재 일정:</span> {existing}
                      <br /><span style={{ color: "#BBAA99", fontSize: 11 }}>내용이 다르면 수정 요청으로 기록됩니다</span>
                    </div>
                  )}
                  <input
                    autoFocus
                    value={inputVal}
                    onChange={e => setInputVal(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && submitSchedule()}
                    placeholder={existing ? "수정할 일정 내용" : "일정 내용 입력"}
                    style={inputStyle}
                  />
                  <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                    <button onClick={submitSchedule} style={{ ...primaryBtn, background: m.color }}>
                      {existing ? (inputVal.trim() !== existing ? "수정 요청" : "저장") : "저장"}
                    </button>
                    {existing && (
                      <button onClick={() => deleteSchedule(modal.date, modal.member)} style={{ ...rejectBtn, fontSize: 13 }}>삭제</button>
                    )}
                    <button onClick={() => setModal(null)} style={secondaryBtn}>취소</button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Styles ──
const navBtn = {
  width: 32, height: 32, borderRadius: 8, border: "1px solid #E8E4DF",
  background: "#fff", cursor: "pointer", fontSize: 18, color: "#555",
  display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1
};
const tabBtn = {
  padding: "10px 18px", border: "none", background: "none",
  fontSize: 13, cursor: "pointer", transition: "all 0.15s"
};
const emptyCell = { minHeight: 90, borderRight: "1px solid #F0EBE5", borderBottom: "1px solid #F0EBE5" };
const inputStyle = {
  width: "100%", padding: "10px 14px", borderRadius: 10, border: "1.5px solid #E8E4DF",
  fontSize: 14, outline: "none", boxSizing: "border-box",
  fontFamily: "inherit"
};
const primaryBtn = {
  flex: 1, padding: "10px 0", borderRadius: 10, border: "none",
  background: "#1B6B47", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer"
};
const secondaryBtn = {
  padding: "10px 18px", borderRadius: 10, border: "1px solid #E8E4DF",
  background: "#fff", color: "#888", fontSize: 14, cursor: "pointer"
};
const approveBtn = {
  padding: "7px 16px", borderRadius: 8, border: "none",
  background: "#1B6B47", color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer"
};
const rejectBtn = {
  padding: "7px 16px", borderRadius: 8, border: "1px solid #FECDD3",
  background: "#fff", color: "#9B1C1C", fontWeight: 600, fontSize: 12, cursor: "pointer"
};
const sectionTitle = {
  fontSize: 14, fontWeight: 700, color: "#444", marginBottom: 12, letterSpacing: "-0.01em"
};
const emptyState = {
  background: "#fff", borderRadius: 12, padding: "32px", textAlign: "center",
  color: "#BBBBBB", fontSize: 14, border: "1px solid #EAE6E0"
};
