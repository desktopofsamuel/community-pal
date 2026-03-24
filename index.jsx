import { useState, useCallback, useMemo, useEffect } from "react";
import {
  addMonths,
  addQuarters,
  addYears,
  differenceInCalendarDays,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  endOfYear,
  format,
  startOfDay,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { DateRangePicker } from "@/components/date-range-picker.jsx";
import { Button } from "@/components/ui/button.jsx";

const FONT = "'Instrument Sans', sans-serif";
const C = {
  bg: "#0c0c0c", card: "#141414", border: "#242424",
  text: "#f0f0f0", muted: "#666", sub: "#999",
  accent: "#4a9eed", accentMid: "#2b6fa8", accentDim: "#1a3a52",
  danger: "#e24b4a",
};

const LINE_RE = new RegExp(
  "^\\[(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4}),\\s*(\\d{1,2}):(\\d{2}):\\d{2}\\s*(AM|PM)\\]\\s*([^:]+):\\s*(.*)",
  "i"
);
const SKIP_RE = new RegExp("(omitted|This message was deleted|left|joined using|security code|was edited)", "i");
const OMIT_RE = new RegExp("omitted", "i");
const TILDE_RE = new RegExp("^~\\s*");

function extractEvents(text) {
  const events = [];
  for (const line of text.split("\n")) {
    const m = line.match(LINE_RE);
    if (!m) continue;
    const day = m[1], month = m[2], year = m[3], ampm = m[6].toUpperCase();
    const name = m[7].replace(TILDE_RE, "").trim();
    const msg = m[8];
    const mk = year + "-" + month.padStart(2, "0");
    const dk = mk + "-" + day.padStart(2, "0");
    let h = parseInt(m[4], 10);
    if (ampm === "PM" && h !== 12) h += 12;
    if (ampm === "AM" && h === 12) h = 0;
    if (SKIP_RE.test(msg)) {
      if (OMIT_RE.test(msg)) events.push({ kind: "media", dateKey: dk, hour: h });
      continue;
    }
    events.push({ kind: "message", dateKey: dk, hour: h, name });
  }
  return events;
}

function aggregateEvents(events) {
  const monthMap = {}, dayMap = {}, hourMap = {}, userMap = {};
  let total = 0, media = 0;
  for (const ev of events) {
    if (ev.kind === "media") {
      media++;
      continue;
    }
    const dk = ev.dateKey;
    const mk = dk.slice(0, 7);
    monthMap[mk] = (monthMap[mk] || 0) + 1;
    dayMap[dk] = (dayMap[dk] || 0) + 1;
    hourMap[ev.hour] = (hourMap[ev.hour] || 0) + 1;
    userMap[ev.name] = (userMap[ev.name] || 0) + 1;
    total++;
  }
  const months = Object.keys(monthMap).sort().map((k) => {
    const parts = k.split("-");
    return { label: new Date(+parts[0], +parts[1] - 1, 1).toLocaleDateString("en", { month: "short", year: "2-digit" }), count: monthMap[k] };
  });
  const hours = Array.from({ length: 24 }, (_, i) => ({
    label: (i % 12 || 12) + (i < 12 ? "a" : "p"),
    count: hourMap[i] || 0,
  }));
  const topUsers = Object.entries(userMap).sort((a, b) => b[1] - a[1]).slice(0, 15);
  const monthKeys = Object.keys(monthMap).sort();
  return {
    total,
    media,
    uniqueUsers: Object.keys(userMap).length,
    activeMonths: months.length,
    months,
    hours,
    topUsers,
    dayMap,
    latestMonthKey: monthKeys[monthKeys.length - 1] || "",
  };
}

function parseChat(text) {
  const events = extractEvents(text);
  return { events, ...aggregateEvents(events) };
}

function parseDateKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return startOfDay(new Date(y, m - 1, d));
}

function eventBounds(events) {
  const keys = events.map((e) => e.dateKey).sort();
  if (!keys.length) return { min: null, max: null };
  return { min: parseDateKey(keys[0]), max: parseDateKey(keys[keys.length - 1]) };
}

function filterEventsByRange(events, from, to) {
  const a = format(from, "yyyy-MM-dd");
  const b = format(to, "yyyy-MM-dd");
  return events.filter((e) => e.dateKey >= a && e.dateKey <= b);
}

function getEffectiveRange(dateRange, boundsMin, boundsMax) {
  const from = dateRange?.from ?? boundsMin;
  const to = dateRange?.to ?? dateRange?.from ?? boundsMax;
  return { from, to };
}

function resolveGranularity(presetMode, from, to) {
  if (!from || !to) return "month";
  if (presetMode === "month") return "day";
  if (presetMode === "quarter") return "week";
  if (presetMode === "year") return "month";
  const days = differenceInCalendarDays(startOfDay(to), startOfDay(from)) + 1;
  if (days <= 45) return "day";
  if (days <= 100) return "week";
  return "month";
}

function buildMessagesTimeSeries(messageEvents, granularity) {
  const bucket = {};
  for (const ev of messageEvents) {
    let k;
    if (granularity === "day") k = ev.dateKey;
    else if (granularity === "week") {
      const d = parseDateKey(ev.dateKey);
      k = format(startOfWeek(d, { weekStartsOn: 0 }), "yyyy-MM-dd");
    } else k = ev.dateKey.slice(0, 7);
    bucket[k] = (bucket[k] || 0) + 1;
  }
  const keys = Object.keys(bucket).sort();
  return keys.map((key) => {
    let label;
    if (granularity === "day") {
      const p = key.split("-").map(Number);
      label = format(new Date(p[0], p[1] - 1, p[2]), "MMM d");
    } else if (granularity === "week") {
      const p = key.split("-").map(Number);
      const ws = new Date(p[0], p[1] - 1, p[2]);
      const we = endOfWeek(ws, { weekStartsOn: 0 });
      label = format(ws, "MMM d") + " – " + format(we, "MMM d");
    } else {
      const parts = key.split("-");
      label = new Date(+parts[0], +parts[1] - 1, 1).toLocaleDateString("en", { month: "short", year: "2-digit" });
    }
    return { label, count: bucket[key] };
  });
}

function timeSeriesTitle(granularity) {
  if (granularity === "day") return "Messages by day";
  if (granularity === "week") return "Messages by week";
  return "Messages by month";
}

function monthKeyFromDate(d) {
  return format(startOfMonth(d), "yyyy-MM");
}

function getNavMonthBounds(boundsMin, boundsMax, dateRange) {
  const from = dateRange?.from ?? boundsMin;
  const to = dateRange?.to ?? dateRange?.from ?? boundsMax;
  if (!from || !to) return { minM: "", maxM: "" };
  let minM = monthKeyFromDate(from);
  let maxM = monthKeyFromDate(to);
  if (minM > maxM) {
    const t = minM;
    minM = maxM;
    maxM = t;
  }
  return { minM, maxM };
}

function shiftMonthKey(monthKey, delta) {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return format(d, "yyyy-MM");
}

function clampTime(t, lo, hi) {
  if (t < lo) return lo;
  if (t > hi) return hi;
  return t;
}

function clampDateToBounds(d, boundsMin, boundsMax) {
  const t = startOfDay(d).getTime();
  const lo = startOfDay(boundsMin).getTime();
  const hi = startOfDay(boundsMax).getTime();
  return new Date(clampTime(t, lo, hi));
}

function clampDateRange(from, to, boundsMin, boundsMax) {
  let f = from.getTime() < startOfDay(boundsMin).getTime() ? startOfDay(boundsMin) : startOfDay(from);
  let t = to.getTime() > startOfDay(boundsMax).getTime() ? startOfDay(boundsMax) : startOfDay(to);
  if (f.getTime() > t.getTime()) return { from: startOfDay(boundsMin), to: startOfDay(boundsMax) };
  return { from: f, to: t };
}

function normalizePresetAnchor(mode, d) {
  if (mode === "month") return startOfMonth(d);
  if (mode === "quarter") return startOfQuarter(d);
  if (mode === "year") return startOfYear(d);
  return startOfDay(d);
}

function getPresetPeriodBounds(mode, anchor) {
  const a = normalizePresetAnchor(mode, anchor);
  if (mode === "month") return { from: startOfMonth(a), to: endOfMonth(a) };
  if (mode === "quarter") return { from: startOfQuarter(a), to: endOfQuarter(a) };
  if (mode === "year") return { from: startOfYear(a), to: endOfYear(a) };
  return { from: a, to: a };
}

function shiftPresetAnchor(mode, anchor, dir) {
  if (mode === "month") return normalizePresetAnchor(mode, addMonths(anchor, dir));
  if (mode === "quarter") return normalizePresetAnchor(mode, addQuarters(anchor, dir));
  if (mode === "year") return normalizePresetAnchor(mode, addYears(anchor, dir));
  return anchor;
}

function periodTouchesBounds(from, to, boundsMin, boundsMax) {
  return from.getTime() <= startOfDay(boundsMax).getTime() && to.getTime() >= startOfDay(boundsMin).getTime();
}

function canShiftPreset(mode, anchor, dir, boundsMin, boundsMax) {
  const next = shiftPresetAnchor(mode, anchor, dir);
  const { from, to } = getPresetPeriodBounds(mode, next);
  return periodTouchesBounds(from, to, boundsMin, boundsMax);
}

const ttStyle = {
  contentStyle: { background: "#1c1c1c", border: "1px solid #242424", borderRadius: 8, color: "#f0f0f0", fontSize: 12, fontFamily: FONT },
  cursor: { fill: "rgba(255,255,255,0.03)" },
  itemStyle: { color: "#999" },
  labelStyle: { color: "#f0f0f0", fontWeight: 500 },
};

function StatCard({ label, value }) {
  return (
    <div style={{ background: C.card, border: "0.5px solid #242424", borderRadius: 12, padding: "1rem" }}>
      <div style={{ fontSize: 11, color: C.muted, marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 600 }}>{value}</div>
    </div>
  );
}

function Card({ title, header, children, className = "", style: styleProp }) {
  return (
    <div
      className={className}
      style={{
        background: C.card,
        border: "0.5px solid #242424",
        borderRadius: 14,
        padding: "1.25rem 1.25rem 1rem",
        marginBottom: "1rem",
        minWidth: 0,
        ...styleProp,
      }}
    >
      {header != null ? header : (
        <div style={{ fontSize: 11, fontWeight: 500, color: C.muted, marginBottom: "1rem", textTransform: "uppercase", letterSpacing: "0.06em" }}>{title}</div>
      )}
      {children}
    </div>
  );
}

function getMonthCalendar(dayMap, monthKey) {
  if (!monthKey) return null;
  const parts = monthKey.split("-");
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells = [];
  let maxDayCount = 1;
  let monthTotal = 0;

  for (let i = 0; i < firstWeekday; i++) cells.push(null);

  for (let day = 1; day <= daysInMonth; day++) {
    const key = monthKey + "-" + String(day).padStart(2, "0");
    const count = dayMap[key] || 0;
    monthTotal += count;
    if (count > maxDayCount) maxDayCount = count;
    cells.push({ day, count, key });
  }

  while (cells.length % 7 !== 0) cells.push(null);

  return {
    label: new Date(year, month - 1, 1).toLocaleDateString("en", { month: "long", year: "numeric" }),
    shortLabel: year + "/" + String(month).padStart(2, "0"),
    cells,
    maxDayCount,
    monthTotal,
  };
}

function chunkWeeks(cells) {
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

function dayCellHeatBackground(count, maxInMonth) {
  if (count <= 0) return "transparent";
  const maxC = Math.max(maxInMonth, 1);
  const ratio = count / maxC;
  const a = (0.12 + ratio * 0.68).toFixed(3);
  return "rgba(74,158,237," + a + ")";
}

export default function App() {
  const [events, setEvents] = useState(null);
  const [dateRange, setDateRange] = useState(undefined);
  const [boundsMin, setBoundsMin] = useState(null);
  const [boundsMax, setBoundsMax] = useState(null);
  const [fname, setFname] = useState("");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [calendarMonthKey, setCalendarMonthKey] = useState(null);
  const [presetMode, setPresetMode] = useState("custom");
  const [presetAnchor, setPresetAnchor] = useState(null);

  const fullData = useMemo(() => {
    if (!events) return null;
    return aggregateEvents(events);
  }, [events]);

  const data = useMemo(() => {
    if (!events) return null;
    if (!dateRange?.from) return aggregateEvents(events);
    const end = dateRange.to ?? dateRange.from;
    return aggregateEvents(filterEventsByRange(events, dateRange.from, end));
  }, [events, dateRange]);

  const navMonthBounds = useMemo(
    () => (boundsMin && boundsMax ? getNavMonthBounds(boundsMin, boundsMax, dateRange) : { minM: "", maxM: "" }),
    [boundsMin, boundsMax, dateRange]
  );

  const filteredMessageEvents = useMemo(() => {
    if (!events || !boundsMin || !boundsMax) return [];
    const { from, to } = getEffectiveRange(dateRange, boundsMin, boundsMax);
    if (!from || !to) return events.filter((e) => e.kind === "message");
    return filterEventsByRange(events, from, to).filter((e) => e.kind === "message");
  }, [events, dateRange, boundsMin, boundsMax]);

  const granularity = useMemo(() => {
    if (!boundsMin || !boundsMax) return "month";
    const { from, to } = getEffectiveRange(dateRange, boundsMin, boundsMax);
    return resolveGranularity(presetMode, from, to);
  }, [presetMode, dateRange, boundsMin, boundsMax]);

  const timeSeries = useMemo(
    () => buildMessagesTimeSeries(filteredMessageEvents, granularity),
    [filteredMessageEvents, granularity]
  );

  useEffect(() => {
    if (!boundsMin || !boundsMax || !navMonthBounds.minM) return;
    const { from, to } = getEffectiveRange(dateRange, boundsMin, boundsMax);
    if (!from || !to) return;
    const endMonth = monthKeyFromDate(to);
    let target = endMonth;
    if (target < navMonthBounds.minM || target > navMonthBounds.maxM) {
      const lk = data?.latestMonthKey;
      if (lk && lk >= navMonthBounds.minM && lk <= navMonthBounds.maxM) target = lk;
      else target = navMonthBounds.maxM;
    }
    setCalendarMonthKey(target);
  }, [dateRange, boundsMin, boundsMax, navMonthBounds.minM, navMonthBounds.maxM, data?.latestMonthKey, fname]);

  const handleFile = (f) => {
    if (!f) return;
    const n = f.name;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = parseChat(e.target.result);
        if (parsed.total === 0 && parsed.media === 0) {
          setError("No messages found — check the file format.");
          return;
        }
        const { min, max } = eventBounds(parsed.events);
        setEvents(parsed.events);
        setBoundsMin(min);
        setBoundsMax(max);
        setDateRange(min && max ? { from: min, to: max } : undefined);
        setPresetMode("custom");
        setPresetAnchor(null);
        setFname(n);
        setError("");
      } catch (err) {
        setError("Parse error: " + err.message);
      }
    };
    reader.readAsText(f, "utf-8");
  };

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files[0]);
  }, []);

  const resetToFullRange = useCallback(() => {
    if (boundsMin && boundsMax) setDateRange({ from: boundsMin, to: boundsMax });
    setPresetMode("custom");
    setPresetAnchor(null);
  }, [boundsMin, boundsMax]);

  const showAllData = useCallback(() => {
    setDateRange(undefined);
    setPresetMode("custom");
    setPresetAnchor(null);
  }, []);

  const applyPreset = useCallback(
    (mode) => {
      if (!boundsMin || !boundsMax) return;
      const ref = clampDateToBounds(new Date(), boundsMin, boundsMax);
      const anchor = normalizePresetAnchor(mode, ref);
      const { from, to } = getPresetPeriodBounds(mode, anchor);
      setPresetMode(mode);
      setPresetAnchor(anchor);
      setDateRange(clampDateRange(from, to, boundsMin, boundsMax));
    },
    [boundsMin, boundsMax]
  );

  const shiftPreset = useCallback(
    (dir) => {
      if (!boundsMin || !boundsMax || presetMode === "custom" || !presetAnchor) return;
      if (!canShiftPreset(presetMode, presetAnchor, dir, boundsMin, boundsMax)) return;
      const next = shiftPresetAnchor(presetMode, presetAnchor, dir);
      const { from, to } = getPresetPeriodBounds(presetMode, next);
      setPresetAnchor(next);
      setDateRange(clampDateRange(from, to, boundsMin, boundsMax));
    },
    [boundsMin, boundsMax, presetMode, presetAnchor]
  );

  const onDateRangePickerChange = useCallback((r) => {
    setPresetMode("custom");
    setPresetAnchor(null);
    setDateRange(r);
  }, []);

  const canPresetPrev =
    presetMode !== "custom" &&
    presetAnchor &&
    boundsMin &&
    boundsMax &&
    canShiftPreset(presetMode, presetAnchor, -1, boundsMin, boundsMax);
  const canPresetNext =
    presetMode !== "custom" &&
    presetAnchor &&
    boundsMin &&
    boundsMax &&
    canShiftPreset(presetMode, presetAnchor, 1, boundsMin, boundsMax);

  const maxH = data ? Math.max(...data.hours.map((h) => h.count), 1) : 1;
  const maxU = data ? (data.topUsers[0] ? data.topUsers[0][1] : 1) : 1;
  const viewMonthKey = calendarMonthKey ?? data?.latestMonthKey ?? "";
  const calendar = data && viewMonthKey ? getMonthCalendar(data.dayMap, viewMonthKey) : null;
  const calendarWeeks = calendar ? chunkWeeks(calendar.cells) : [];
  const canCalPrev = viewMonthKey && navMonthBounds.minM && viewMonthKey > navMonthBounds.minM;
  const canCalNext = viewMonthKey && navMonthBounds.maxM && viewMonthKey < navMonthBounds.maxM;
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const calRowBorder = "1px solid " + C.border;
  const calNavBtn = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 36,
    height: 36,
    padding: 0,
    borderRadius: 8,
    border: "none",
    background: "transparent",
    color: C.text,
    cursor: "pointer",
    flexShrink: 0,
  };

  const panelStyle = { marginBottom: 0 };

  return (
    <div className="page-shell">
      <style>{`
@import url('https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&display=swap');
.page-shell {
  font-family: ${FONT};
  background: ${C.bg};
  min-height: 100vh;
  color: ${C.text};
  box-sizing: border-box;
}
.page-shell *, .page-shell *::before, .page-shell *::after { box-sizing: border-box; }
.page-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  max-width: 1360px;
  margin: 0 auto;
  padding: 1.25rem;
  align-content: start;
}
.page-title {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.2;
}
.page-drop { width: 100%; }
.page-body {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
  align-items: start;
  width: 100%;
}
.page-sidebar-alltime {
  min-width: 0;
}
.page-main-selected {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.page-panel-card {
  padding: 1rem 1.1rem;
  background: ${C.card};
  border: 0.5px solid ${C.border};
  border-radius: 14px;
  height: 100%;
}
.page-stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 118px), 1fr));
  gap: 10px;
}
.page-stat-grid--sidebar {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.page-selected-controls-top {
  width: 100%;
}
.page-selected-two-col {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
}
.page-selected-period-stats {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid ${C.border};
}
.page-main-split {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
  align-items: start;
}
@media (min-width: 960px) {
  .page-body {
    grid-template-columns: minmax(220px, 0.26fr) minmax(0, 1fr);
  }
  .page-sidebar-alltime {
    position: sticky;
    top: 1.25rem;
  }
  .page-selected-two-col {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .page-main-split {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
}
`}</style>

      <div className="page-grid">
      <h1 className="page-title">WhatsApp Group Analyzer</h1>
      <div
        className="page-drop"
        onClick={() => document.getElementById("fi").click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        style={{
          border: "1.5px dashed " + (dragging ? C.accent : C.border),
          borderRadius: 14, padding: "2rem", textAlign: "center", cursor: "pointer",
          background: dragging ? C.accentDim : "transparent", transition: "all .15s",
        }}
      >
        <input type="file" id="fi" accept=".txt" style={{ display: "none" }} onChange={(e) => handleFile(e.target.files[0])} />
        <div style={{ fontSize: 15, fontWeight: 500 }}>{events ? "✓ " + fname : "Drop or click to upload _chat.txt"}</div>
        <div style={{ fontSize: 13, color: C.muted, marginTop: 8, lineHeight: 1.45, maxWidth: 520, marginLeft: "auto", marginRight: "auto" }}>
          {events
            ? "Click to upload a different export. Export chat from your WhatsApp group, unzip the folder, and upload the .txt file. Turn off Advanced chat privacy in WhatsApp first, or the export may be incomplete."
            : "Export chat from your WhatsApp group, unzip the archive, and upload the _chat.txt file. Turn off Advanced chat privacy in WhatsApp settings first—otherwise the export can be incomplete. Everything is parsed in your browser."}
        </div>
        {error && <div style={{ color: C.danger, fontSize: 13, marginTop: 8 }}>{error}</div>}
      </div>

      {events && boundsMin && boundsMax && fullData && (
        <div className="page-body">
          <aside className="page-sidebar-alltime">
            <div className="page-panel-card">
              <div style={{ fontSize: 11, color: C.muted, marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                All time records
              </div>
              <div className="page-stat-grid page-stat-grid--sidebar">
                <StatCard label="Total messages" value={fullData.total.toLocaleString()} />
                <StatCard label="Members" value={fullData.uniqueUsers} />
                <StatCard label="Media shared" value={fullData.media.toLocaleString()} />
                <StatCard label="Active months" value={fullData.activeMonths} />
              </div>
              <div style={{ fontSize: 11, color: C.muted, marginTop: 14, marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Messages (all time)
              </div>
              <ResponsiveContainer width="100%" height={132}>
                <BarChart data={fullData.months} margin={{ top: 8, right: 10, left: 6, bottom: 22 }}>
                  <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: 9, fontFamily: FONT }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis hide width={0} />
                  <Tooltip {...ttStyle} formatter={(v) => [v.toLocaleString(), "Messages"]} />
                  <Bar dataKey="count" fill={C.accentMid} radius={[3, 3, 0, 0]} barCategoryGap="12%" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </aside>

          <div className="page-main-selected">
            <div className="page-selected-controls-top">
              <div className="page-panel-card">
                <div className="page-selected-two-col">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11, color: C.muted, marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      Date range
                    </div>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "nowrap",
                        alignItems: "center",
                        gap: 8,
                        minWidth: 0,
                      }}
                    >
                      <DateRangePicker
                        className="min-w-0 flex-1"
                        value={dateRange}
                        onChange={onDateRangePickerChange}
                        minDate={boundsMin}
                        maxDate={boundsMax}
                      />
                      <div style={{ display: "flex", flexWrap: "nowrap", gap: 8, flexShrink: 0 }}>
                        <Button type="button" variant="outline" onClick={resetToFullRange}>
                          Full span
                        </Button>
                        <Button type="button" variant="ghost" onClick={showAllData}>
                          All data
                        </Button>
                      </div>
                    </div>
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11, color: C.muted, marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      Quick period
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                      <button
                        type="button"
                        aria-label="Previous period"
                        disabled={!canPresetPrev}
                        onClick={() => shiftPreset(-1)}
                        style={{
                          ...calNavBtn,
                          width: 34,
                          height: 34,
                          opacity: canPresetPrev ? 1 : 0.35,
                          cursor: canPresetPrev ? "pointer" : "not-allowed",
                        }}
                      >
                        <ChevronLeft size={18} strokeWidth={2} />
                      </button>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        <Button
                          type="button"
                          variant={presetMode === "month" ? "default" : "outline"}
                          onClick={() => applyPreset("month")}
                        >
                          This month
                        </Button>
                        <Button
                          type="button"
                          variant={presetMode === "quarter" ? "default" : "outline"}
                          onClick={() => applyPreset("quarter")}
                        >
                          This quarter
                        </Button>
                        <Button
                          type="button"
                          variant={presetMode === "year" ? "default" : "outline"}
                          onClick={() => applyPreset("year")}
                        >
                          This year
                        </Button>
                      </div>
                      <button
                        type="button"
                        aria-label="Next period"
                        disabled={!canPresetNext}
                        onClick={() => shiftPreset(1)}
                        style={{
                          ...calNavBtn,
                          width: 34,
                          height: 34,
                          opacity: canPresetNext ? 1 : 0.35,
                          cursor: canPresetNext ? "pointer" : "not-allowed",
                        }}
                      >
                        <ChevronRight size={18} strokeWidth={2} />
                      </button>
                    </div>
                  </div>
                </div>
                <div className="page-selected-period-stats">
                  <div style={{ fontSize: 11, color: C.muted, marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                    Selected period
                  </div>
                  {data && (
                    <div className="page-stat-grid">
                      <StatCard label="Total messages" value={data.total.toLocaleString()} />
                      <StatCard label="Members" value={data.uniqueUsers} />
                      <StatCard label="Media shared" value={data.media.toLocaleString()} />
                      <StatCard label="Active months" value={data.activeMonths} />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {data && (
              <>
                <Card style={panelStyle} title={timeSeriesTitle(granularity) + " (selected period)"}>
                  <ResponsiveContainer width="100%" height={288}>
                    <BarChart
                      data={timeSeries}
                      margin={{
                        top: 12,
                        right: 14,
                        left: 8,
                        bottom:
                          granularity === "day" && timeSeries.length > 14
                            ? 42
                            : granularity === "day"
                              ? 18
                              : 16,
                      }}
                    >
                      <XAxis
                        dataKey="label"
                        tick={{ fill: C.muted, fontSize: granularity === "day" ? 9 : 10, fontFamily: FONT }}
                        axisLine={false}
                        tickLine={false}
                        interval={timeSeries.length > 18 ? Math.ceil(timeSeries.length / 12) - 1 : 0}
                        angle={granularity === "day" && timeSeries.length > 14 ? -35 : 0}
                        textAnchor={granularity === "day" && timeSeries.length > 14 ? "end" : "middle"}
                        height={granularity === "day" && timeSeries.length > 14 ? 42 : 22}
                      />
                      <YAxis tick={{ fill: C.muted, fontSize: 11, fontFamily: FONT }} axisLine={false} tickLine={false} width={44} />
                      <Tooltip {...ttStyle} formatter={(v) => [v.toLocaleString(), "Messages"]} />
                      <Bar dataKey="count" fill={C.accent} radius={[4, 4, 0, 0]} barCategoryGap="10%" />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>

                <Card style={panelStyle} title="Activity by hour of day (selected period)">
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart data={data.hours} margin={{ top: 12, right: 14, left: 8, bottom: 14 }}>
                      <XAxis
                        dataKey="label"
                        tick={{ fill: C.muted, fontSize: 10, fontFamily: FONT }}
                        axisLine={false}
                        tickLine={false}
                        interval={1}
                        height={20}
                      />
                      <YAxis tick={{ fill: C.muted, fontSize: 10, fontFamily: FONT }} axisLine={false} tickLine={false} width={40} />
                      <Tooltip {...ttStyle} formatter={(v) => [v.toLocaleString(), "Messages"]} />
                      <Bar dataKey="count" radius={[3, 3, 0, 0]} barCategoryGap="8%">
                        {data.hours.map((entry, i) => {
                          const r = entry.count / maxH;
                          const fill = r > 0.7 ? C.accent : r > 0.35 ? C.accentMid : "#1e3d56";
                          return <Cell key={i} fill={fill} />;
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </Card>

                <div className="page-main-split">
          {calendar && (
            <Card
              style={panelStyle}
              header={
                <>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      marginBottom: "1rem",
                    }}
                  >
                    <button
                      type="button"
                      aria-label="Previous month"
                      disabled={!canCalPrev}
                      onClick={() => canCalPrev && setCalendarMonthKey(shiftMonthKey(viewMonthKey, -1))}
                      style={{
                        ...calNavBtn,
                        opacity: canCalPrev ? 1 : 0.35,
                        cursor: canCalPrev ? "pointer" : "not-allowed",
                      }}
                    >
                      <ChevronLeft size={18} strokeWidth={2} />
                    </button>
                    <div
                      style={{
                        flex: 1,
                        textAlign: "center",
                        fontSize: 15,
                        fontWeight: 500,
                        color: C.text,
                        letterSpacing: "0.02em",
                      }}
                    >
                      {calendar.shortLabel}
                    </div>
                    <button
                      type="button"
                      aria-label="Next month"
                      disabled={!canCalNext}
                      onClick={() => canCalNext && setCalendarMonthKey(shiftMonthKey(viewMonthKey, 1))}
                      style={{
                        ...calNavBtn,
                        opacity: canCalNext ? 1 : 0.35,
                        cursor: canCalNext ? "pointer" : "not-allowed",
                      }}
                    >
                      <ChevronRight size={18} strokeWidth={2} />
                    </button>
                  </div>
                  <div style={{ fontSize: 11, color: C.muted, textAlign: "center", marginTop: -6, marginBottom: 4, lineHeight: 1.35 }}>
                    Opens on the last month of the selected period · use arrows to browse other months in range
                  </div>
                </>
              }
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-end",
                  paddingBottom: "1rem",
                  marginBottom: "0.25rem",
                  borderBottom: calRowBorder,
                }}
              >
                <div>
                  <div style={{ fontSize: 12, color: C.muted, marginBottom: 6 }}>{calendar.label}</div>
                  <div style={{ fontSize: 28, fontWeight: 600, color: C.text, letterSpacing: "-0.02em", lineHeight: 1.1 }}>
                    {calendar.monthTotal.toLocaleString()}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  rowGap: 5,
                }}
              >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(7, 1fr)",
                  columnGap: 5,
                  borderBottom: calRowBorder,
                  padding: "12px 0 10px",
                }}
              >
                {weekdays.map((d) => (
                  <div key={d} style={{ fontSize: 12, color: C.muted, textAlign: "center", fontWeight: 400 }}>
                    {d}
                  </div>
                ))}
              </div>

              {calendarWeeks.map((week, wi) => (
                <div
                  key={"w-" + wi}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(7, 1fr)",
                    columnGap: 5,
                    borderBottom: calRowBorder,
                  }}
                >
                  {week.map((cell, di) => {
                    const idx = wi * 7 + di;
                    if (!cell) {
                      return <div key={"e-" + idx} style={{ minHeight: 80 }} />;
                    }
                    const heat = dayCellHeatBackground(cell.count, calendar.maxDayCount);
                    const countColor = cell.count > 0 ? C.text : C.sub;
                    return (
                      <div
                        key={cell.key}
                        style={{
                          minHeight: 80,
                          padding: "14px 4px 16px",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "flex-start",
                          textAlign: "center",
                          gap: 6,
                          background: heat,
                          borderRadius: 6,
                          transition: "background 0.15s ease",
                        }}
                      >
                        <span style={{ fontSize: 15, fontWeight: 500, color: C.text, lineHeight: 1 }}>{cell.day}</span>
                        <span style={{ fontSize: 14, fontWeight: 600, color: countColor, lineHeight: 1 }}>{cell.count.toLocaleString()}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
              </div>
            </Card>
          )}

                  <Card style={panelStyle} title="Top members (selected period)">
                    {data.topUsers.map(([name, count], i) => (
                      <div key={name} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderBottom: i < data.topUsers.length - 1 ? "0.5px solid #242424" : "none" }}>
                        <span style={{ fontSize: 12, color: C.muted, minWidth: 20 }}>{i + 1}</span>
                        <span style={{ flex: "1 1 0", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
                        <div style={{ flex: "1 1 0", height: 4, background: "#1e1e1e", borderRadius: 2, overflow: "hidden" }}>
                          <div style={{ width: Math.round(count / maxU * 100) + "%", height: "100%", background: C.accent, borderRadius: 2 }} />
                        </div>
                        <span style={{ fontSize: 13, color: C.sub, minWidth: 44, textAlign: "right" }}>{count.toLocaleString()}</span>
                      </div>
                    ))}
                  </Card>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
