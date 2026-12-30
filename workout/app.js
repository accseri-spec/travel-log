/* 상진의 운동 로그 — 화면 그리기와 기기 저장
   외부 라이브러리 없이 혼자 동작합니다(SVG 차트 직접 그림).
   종목: 수영(swim) · 러닝(run) · 걷기(walk) · 하이킹(hike) · 근력(strength) · 멀티스포츠(multi) */
(function () {
  "use strict";

  var KEY = "workoutlog.v1";
  var D = (typeof WORKOUT_DATA !== "undefined") ? WORKOUT_DATA : window.WORKOUT_DATA;
  var SPORTS = {
    swim: { name: "수영", icon: "🏊", color: "#1D5FA8" },
    run: { name: "러닝", icon: "🏃", color: "#E9A23B" },
    walk: { name: "걷기", icon: "🚶", color: "#2E8B74" },
    hike: { name: "하이킹", icon: "🥾", color: "#6E8B2E" },
    multi: { name: "멀티스포츠", icon: "🔀", color: "#7A5AA8" },
    strength: { name: "근력", icon: "🏋️", color: "#B4503A" }
  };
  // 거리로 세는 종목 (걷기·하이킹은 km, 수영은 m)
  var KM_SPORTS = { run: 1, walk: 1, hike: 1, multi: 1 };
  var DIST_SPORTS = ["swim", "run", "walk", "hike"];
  var DOW = ["일", "월", "화", "수", "목", "금", "토"];
  var state = { memos: {}, manual: [], big: false, filter: "all", month: null, selDay: null };

  /* ---------------- 저장 ---------------- */
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (s && typeof s === "object") {
        state.memos = s.memos && typeof s.memos === "object" ? s.memos : {};
        state.manual = Array.isArray(s.manual) ? s.manual : [];
        state.big = !!s.big;
        state.filter = s.filter || "all";
        state.month = s.month || null;
      }
    } catch (e) { /* 저장값이 깨졌으면 빈 상태로 시작 */ }
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        version: 1, savedAt: new Date().toISOString(),
        memos: state.memos, manual: state.manual, big: state.big,
        filter: state.filter, month: state.month
      }));
      updateStorageLine();
    } catch (e) { toast("이 브라우저에는 저장할 수 없습니다"); }
  }
  function updateStorageLine() {
    var el = document.getElementById("storageLine");
    if (!el) return;
    var memoCount = Object.keys(state.memos).filter(function (k) { return state.memos[k] && state.memos[k].trim(); }).length;
    el.textContent = "지금 이 기기에 저장된 것: 컨디션 메모 " + memoCount + "개 · 직접 추가한 운동 " + state.manual.length + "건";
  }

  /* ---------------- 도우미 ---------------- */
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function parseDate(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  // 기록이 모두 가민 표시 날짜(현지) 기준이라 D-day도 한국 날짜로 셉니다.
  function todayKST() {
    try {
      var s = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return parseDate(s);
    } catch (e) { /* 시간대를 못 읽으면 기기 시간으로 */ }
    var t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  }
  function todayStr() { var t = new Date(); return t.getFullYear() + "-" + pad(t.getMonth() + 1) + "-" + pad(t.getDate()); }
  function prefixOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
  function mmdd(s) { var p = s.split("-"); return (+p[1]) + "/" + (+p[2]); }
  function dowOf(s) { return DOW[parseDate(s).getDay()]; }
  function fmtDur(sec) {
    if (sec == null || isNaN(sec)) return "—";
    sec = Math.round(sec);
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h > 0 ? h + ":" + pad(m) + ":" + pad(s) : m + ":" + pad(s);
  }
  function km(n) { return (Math.round(n * 100) / 100).toFixed(2).replace(/\.?0+$/, ""); }
  function km1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function int(n) { return Number(n).toLocaleString("ko-KR"); }
  function daysBetween(a, b) {
    var A = new Date(a.getFullYear(), a.getMonth(), a.getDate());
    var B = new Date(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((B - A) / 86400000);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var toastTimer;
  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }

  /* ---------------- 기록 합치기 ---------------- */
  function allRecords() {
    var all = D.records.slice();
    state.manual.forEach(function (m) {
      all.push({
        id: m.id, date: m.date, time: m.time || "", sport: m.sport,
        place: m.place || (SPORTS[m.sport] ? SPORTS[m.sport].name : ""),
        distanceM: m.distanceM || null, distanceKm: m.distanceKm || null,
        seconds: m.seconds || null, pace: m.pace || "",
        hrAvg: m.hrAvg || null, hrMax: m.hrMax || null, kcal: m.kcal || null,
        sets: m.sets || null, extra: m.extra || "", manual: true
      });
    });
    all.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (b.time || "99:99") < (a.time || "99:99") ? -1 : 1;
    });
    return all;
  }
  function emptyTotals() {
    return {
      swim: { n: 0, km: 0 }, run: { n: 0, km: 0 }, walk: { n: 0, km: 0 },
      hike: { n: 0, km: 0 }, multi: { n: 0, km: 0 }, strength: 0, seconds: 0, kcal: 0
    };
  }
  function addRecord(t, r) {
    if (r.noTotal) { if (t[r.sport]) t[r.sport].n++; return; }
    if (r.sport === "swim") { t.swim.n++; t.swim.km += (r.distanceM || 0) / 1000; }
    else if (r.sport === "run" || r.sport === "walk" || r.sport === "hike" || r.sport === "multi") {
      t[r.sport].n++; t[r.sport].km += (r.distanceKm || 0);
    } else if (r.sport === "strength") { t.strength++; }
    t.seconds += r.seconds || 0;
    t.kcal += r.kcal || 0;
  }
  function monthTotals(prefix) {
    var t = emptyTotals();
    allRecords().forEach(function (r) {
      if (r.date.slice(0, 7) === prefix) addRecord(t, r);
    });
    return t;
  }
  function totalsBetween(fromStr, toStr) {
    var t = emptyTotals();
    allRecords().forEach(function (r) {
      if (r.date >= fromStr && r.date <= toStr) addRecord(t, r);
    });
    return t;
  }
  function distOf(t) {
    var s = 0;
    DIST_SPORTS.forEach(function (k) { s += t[k].km; });
    return s;
  }
  function monthKeys() {
    var set = {};
    D.monthly.forEach(function (m) { set[m.month] = true; });
    allRecords().forEach(function (r) { set[r.date.slice(0, 7)] = true; });
    return Object.keys(set).sort().reverse();
  }
  function monthLabel(key) {
    var p = key.split("-");
    return (+p[1]) + "월";
  }
  function curMonth() {
    if (state.month) return state.month;
    var keys = monthKeys();
    var now = prefixOf(todayKST());
    if (keys.indexOf(now) > -1) return now;
    return keys[0];
  }

  /* ---------------- ① 요약 & D-day ---------------- */
  function renderHeader() {
    document.getElementById("syncLine").textContent =
      "마지막 동기화 " + D.meta.syncedAt + " · " + D.meta.source + " · " + D.meta.autoSync + " · 기간 " + D.meta.coverage;
  }

  function ddText(d) { return d > 0 ? "D-" + d : (d === 0 ? "D-DAY" : "D+" + (-d)); }

  /* 대회 D-day — 평상시엔 이름과 D-day만, 누르면 상세가 펼쳐집니다 */
  function renderRaces() {
    var today = todayKST();
    var open = -1;
    D.races.forEach(function (r, i) {
      if (open < 0 && daysBetween(today, parseDate(r.date)) >= 0) open = i;
    });
    var html = D.races.map(function (r, i) {
      var d = daysBetween(today, parseDate(r.date));
      var det = (r.detail || []).map(function (row) {
        return "<div class=\"rrow\"><span class=\"rk\">" + esc(row[0]) + "</span><span class=\"rv\">" + row[1] + "</span></div>";
      }).join("");
      var prep = "";
      if (r.prep) {
        var start = parseDate(D.meta.coverage.split(" ~ ")[0].replace(/\./g, "-").slice(0, 10));
        var total = daysBetween(start, parseDate(r.date)) || 1;
        var done = Math.max(0, Math.min(1, daysBetween(start, today) / total));
        prep = "<div class=\"prep\"><div class=\"prep-bar\"><i style=\"width:" + (done * 100).toFixed(1) + "%\"></i></div>" +
          "<p class=\"hint\">준비 " + int(total) + "일 중 " + Math.round(done * 100) + "% 지남 · 한국 날짜 기준</p></div>";
      }
      return "<div class=\"race" + (i === open ? " is-next" : "") + "\">" +
        "<button class=\"race-btn\" type=\"button\" aria-expanded=\"false\">" +
          "<span class=\"race-nm\">" + esc(r.short || r.name) + "</span>" +
          "<span class=\"race-dday\"><b>" + ddText(d) + "</b><span class=\"chev\"></span></span>" +
        "</button>" +
        "<div class=\"race-det\">" + det + prep + "</div>" +
      "</div>";
    }).join("");

    var box = document.getElementById("raceList");
    if (!box) return;
    box.innerHTML = html;
    Array.prototype.forEach.call(box.querySelectorAll(".race-btn"), function (btn) {
      btn.addEventListener("click", function () {
        var card = btn.parentNode;
        var isOpen = card.classList.toggle("is-open");
        btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      });
    });
  }

  /* 이번 달 합계 */
  function tcell(k, v, unit) {
    return "<div class=\"tcell\"><div class=\"k\">" + k + "</div><div class=\"v\">" + v +
      (unit ? "<small>" + unit + "</small>" : "") + "</div></div>";
  }
  function typeBreakdown(t, opts) {
    var parts = [];
    if (t.swim.n) parts.push("수영 " + t.swim.n + "회 " + km(t.swim.km) + " km");
    if (t.run.n) parts.push("러닝 " + t.run.n + "회 " + km(t.run.km) + " km");
    if (t.walk.n) parts.push("걷기 " + t.walk.n + "회 " + km(t.walk.km) + " km");
    if (t.hike.n) parts.push("하이킹 " + t.hike.n + "회 " + km(t.hike.km) + " km");
    if (t.strength) parts.push("근력 " + t.strength + "회");
    if (opts && opts.showMulti && t.multi.n) parts.push("멀티스포츠 " + t.multi.n + "회");
    return parts.join(" · ");
  }
  function renderMonthTotal() {
    var prefix = prefixOf(todayKST());
    if (!monthTotals(prefix).swim.n && !monthTotals(prefix).run.n && !monthTotals(prefix).walk.n &&
        !monthTotals(prefix).hike.n && !monthTotals(prefix).strength) {
      prefix = monthKeys()[0];
    }
    var t = monthTotals(prefix);
    var el = document.getElementById("monthTotal");
    if (!el) return;
    var p = prefix.split("-");
    var lastDay = lastRecordDay(prefix);
    el.innerHTML =
      "<div class=\"totalhead\"><span>이번 달 합계</span><em>" + (+p[1]) + "월 · 1~" + lastDay + "일</em></div>" +
      "<div class=\"tgrid\">" +
        tcell("총 거리", km(distOf(t)), "km") +
        tcell("운동 시간", fmtDur(t.seconds), "") +
        tcell("칼로리", int(t.kcal), "kcal") +
      "</div>" +
      "<p class=\"tn\">" + typeBreakdown(t, { showMulti: true }) + "</p>";
  }
  /* 2026 운동 결산 — 해별 합계. 숫자는 data.js 의 yearSummary 에서 읽고, 여기서는 표·한 줄로만 그립니다. */
  function renderYearSummary() {
    var el = document.getElementById("yearSummaryCard");
    if (!el) return;
    var y = D.yearSummary;
    if (!y || !y.rows) { el.innerHTML = "<p class=\"empty\">아직 연간 결산이 없습니다.</p>"; return; }
    function h1(n) { return (Math.round(Number(n) * 10) / 10).toFixed(1); }
    var body = y.rows.map(function (r) {
      return "<tr><td>" + (r.icon ? r.icon + " " : "") + esc(r.name) + "</td>" +
        "<td class=\"num\">" + int(r.count) + "</td>" +
        "<td class=\"num\">" + (r.km == null ? "—" : h1(r.km) + " km") + "</td>" +
        "<td class=\"num\">" + (r.hours == null ? "—" : h1(r.hours) + "시간") + "</td></tr>";
    }).join("");
    el.innerHTML =
      "<div class=\"totalhead\"><span>" + esc(y.from) + " ~ " + esc(y.to) + "</span><em>가민 기록 · 활동한 날 " + int(y.activeDays) + "일</em></div>" +
      "<div class=\"tablewrap\"><table class=\"tbl inbtbl\"><thead><tr><th>종목</th><th>횟수</th><th>거리</th><th>시간</th></tr></thead><tbody>" +
        body +
        "<tr><td><strong>합계</strong></td><td class=\"num\"><strong>" + int(y.totalCount) + "</strong></td><td class=\"num\"></td><td class=\"num\"><strong>" + h1(y.totalHours) + "시간</strong></td></tr>" +
      "</tbody></table></div>" +
      (y.highlights || []).map(function (h) {
        return "<p class=\"segline\"><b>" + esc(h.label) + "</b> " + esc(h.text) + "</p>";
      }).join("") +
      (y.kcal != null ? "<p class=\"segline\"><b>소모 칼로리</b> " + int(y.kcal) + " kcal</p>" : "") +
      (y.note ? "<p class=\"source\">" + esc(y.note) + "</p>" : "");
  }

  /* 몸 구성(인바디) — 결과지·앱 캡처에서 읽은 값만. 최신 측정과 연중 추이를 함께 보여 줍니다. */
  function renderInbody() {
    var el = document.getElementById("inbodyCard");
    if (!el) return;
    var b = D.inbody;
    if (!b || !b.now) { el.innerHTML = "<p class=\"empty\">아직 인바디 기록이 없습니다.</p>"; return; }
    var n = b.now, pv = b.prev || null, dt = b.detail || null, hist = b.history || [];
    var t0 = todayKST(), d0 = parseDate(n.date);
    var days = Math.round((t0 - d0) / 86400000);
    var months = Math.max(0, (t0.getFullYear() - d0.getFullYear()) * 12 + (t0.getMonth() - d0.getMonth()));
    var ago = days <= 0 ? "오늘" : (days < 7 ? days + "일 전" : (days < 60 ? "약 " + Math.round(days / 7) + "주 전" : "약 " + months + "개월 전"));
    function ymd(s) { var q = s.split("-"); return q[0] + "." + q[1] + "." + q[2]; }
    function n1(v) { return Number(v).toFixed(1); }
    function diff(cur, old, unit, digits) {
      if (old == null) return "";
      var v = cur - old;
      if (Math.abs(v) < 0.05) return "<small>변화 없음</small>";
      var t = (digits ? v.toFixed(digits) : Math.round(v)) + (unit || "");
      return "<small>" + (v > 0 ? "+" : "") + t + "</small>";
    }
    function cell(k, v, unit, sub) {
      return "<div class=\"tcell\"><div class=\"k\">" + k + "</div><div class=\"v\">" + v +
        (unit ? "<small>" + unit + "</small>" : "") + "</div>" + (sub || "") + "</div>";
    }
    function seg(arr, d) {
      return arr.map(function (s) { return s.part + " <b>" + (d ? n1(s.kg) : s.kg) + "</b>"; }).join(" · ");
    }
    function segPct(arr) {
      return arr.map(function (s) { return s.pct + "%"; }).join(" · ");
    }
    var yr = n.date.slice(0, 4);
    var thisYear = hist.filter(function (h) { return h.date.slice(0, 4) === yr; });
    function vals(k) {
      return thisYear.map(function (h) { return h[k]; }).filter(function (v) { return v != null; });
    }
    function range(k) {
      var a = vals(k);
      if (!a.length) return "—";
      return n1(Math.min.apply(null, a)) + "~" + n1(Math.max.apply(null, a));
    }
    el.innerHTML =
      "<div class=\"pr-head\"><h3>🧬 몸 구성</h3><span class=\"badge teal\">" + esc(ymd(n.date)) + " 측정</span></div>" +
      "<div class=\"tgrid\">" +
        cell("체중", n1(n.weight), "kg", diff(n.weight, pv ? pv.weight : null, " kg", 1)) +
        cell("골격근량", n1(n.smm), "kg", diff(n.smm, pv ? pv.smm : null, " kg", 1)) +
        cell("체지방률", n1(n.pbf), "%", diff(n.pbf, pv ? pv.pbf : null, " %p", 1)) +
      "</div>" +
      "<div class=\"tgrid\">" +
        cell("체지방량", n1(n.fat), "kg", diff(n.fat, pv ? pv.fat : null, " kg", 1)) +
        cell("내장지방 레벨", n.visceral, "", "") +
        cell("BMI", n1(n.bmi), "", diff(n.bmi, pv ? pv.bmi : null, "", 1)) +
      "</div>" +
      "<p class=\"segline\"><b>" + yr + "년 " + thisYear.length + "회 측정</b> 체중 " + range("weight") + " kg · 골격근량 " +
        range("smm") + " kg · 체지방률 " + range("pbf") + " %</p>" +
      "<div class=\"tablewrap\"><table class=\"tbl inbtbl\"><thead><tr><th>측정일</th><th>체중</th><th>골격근량</th><th>체지방률</th></tr></thead><tbody>" +
        hist.slice().reverse().map(function (h) {
          return "<tr><td>" + esc(ymd(h.date)) + (h.date === n.date ? " <b>최근</b>" : "") + "</td><td class=\"num\">" + n1(h.weight) +
            " kg</td><td class=\"num\">" + n1(h.smm) + " kg</td><td class=\"num\">" + n1(h.pbf) + " %</td></tr>";
        }).join("") +
      "</tbody></table></div>" +
      (dt ?
      "<p class=\"segline\"><b>상세 결과지 " + esc(ymd(dt.date)) + "</b> 인바디 점수 " + dt.score + "/100 · 기초대사량 " + int(dt.bmr) +
        " kcal · 적정체중 " + n1(dt.targetWeight) + " kg · 지방조절 " + dt.fatControl + " kg · 근육조절 " + dt.muscleControl.toFixed(1) + " kg</p>" +
      "<p class=\"segline\"><b>부위 근육</b> " + seg(b.muscle) + " kg <span class=\"segpct\">(표준 " + segPct(b.muscle) + ")</span></p>" +
      "<p class=\"segline\"><b>부위 지방</b> " + seg(b.fatseg, 1) + " kg <span class=\"segpct\">(표준 " + segPct(b.fatseg) + ")</span></p>" +
      "<p class=\"segline\"><b>수분</b> 세포내 " + n1(dt.icf) + " L · 세포외 " + n1(dt.ecf) + " L · 세포외수분비 " + dt.ecw +
        " (정상 0.32~0.40) · SMI " + dt.smi + " kg/㎡ · 복부지방률 " + dt.abdominal + "</p>" : "") +
      "<div class=\"coach\"><div class=\"ch\">🧑‍🏫 코치가 전하는 말</div><p>" + esc(b.coach) + "</p></div>" +
      "<p class=\"source\">" + esc(b.source) + "에서 읽은 값 그대로입니다. 최근 측정은 <b>" + ago + "</b>이고 그 뒤 새 측정은 아직 없습니다. " +
        "측정이 올라오면 이 카드에 바로 반영합니다. 부위별·점수·기초대사량은 최근 상세 결과지(" + esc(ymd(dt ? dt.date : n.date)) + ") 값입니다. " +
        "결과지의 회원번호·개인정보는 넣지 않았습니다.</p>";
  }
  function lastRecordDay(prefix) {
    var d = 1;
    allRecords().forEach(function (r) { if (r.date.slice(0, 7) === prefix) d = Math.max(d, +r.date.slice(8, 10)); });
    var last = new Date(+prefix.split("-")[0], +prefix.split("-")[1], 0).getDate();
    return Math.min(d, last);
  }

  /* 이번 달 / 지난 주 / 최근 30일 — 작은 여닫이. 숫자는 기록에서 그때그때 계산합니다. */
  function windowRanges() {
    var today = todayKST();
    var dow = today.getDay();                     // 0=일
    var mondayThis = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((dow + 6) % 7));
    var mondayLast = new Date(mondayThis.getFullYear(), mondayThis.getMonth(), mondayThis.getDate() - 7);
    var sundayLast = new Date(mondayThis.getFullYear(), mondayThis.getMonth(), mondayThis.getDate() - 1);
    var d30 = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
    function s(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
    return [
      { label: "이번 달", sub: (today.getMonth() + 1) + "/1 ~ " + (today.getMonth() + 1) + "/" + today.getDate(), from: prefixOf(today) + "-01", to: s(today), note: "가민에 올라온 날짜 그대로" },
      { label: "지난 주", sub: (mondayLast.getMonth() + 1) + "/" + mondayLast.getDate() + " ~ " + (sundayLast.getMonth() + 1) + "/" + sundayLast.getDate(), from: s(mondayLast), to: s(sundayLast), note: "월~일 기준" },
      { label: "최근 30일", sub: (d30.getMonth() + 1) + "/" + d30.getDate() + " ~ " + (today.getMonth() + 1) + "/" + today.getDate(), from: s(d30), to: s(today), note: "오늘 포함 30일" }
    ];
  }
  function renderWindows() {
    var box = document.getElementById("windowAcc");
    if (!box) return;
    box.innerHTML = windowRanges().map(function (w) {
      var t = totalsBetween(w.from, w.to);
      var rows = [
        ["🏊 수영", t.swim.n + "회 · " + km(t.swim.km) + " km"],
        ["🏃 러닝", t.run.n + "회 · " + km(t.run.km) + " km"],
        ["🚶 걷기", t.walk.n + "회 · " + km(t.walk.km) + " km"],
        ["🥾 하이킹", t.hike.n + "회 · " + km(t.hike.km) + " km"],
        ["🏋️ 근력", t.strength + "회"]
      ];
      return "<div class=\"acc-item\">" +
        "<button class=\"acc-btn\" type=\"button\" aria-expanded=\"false\">" +
          "<span class=\"ak\">" + esc(w.label) + "</span>" +
          "<span class=\"as\">" + esc(w.sub) + "</span>" +
          "<span class=\"chev\"></span>" +
        "</button>" +
        "<div class=\"acc-body\">" +
          rows.map(function (r) {
            return "<div class=\"arow\"><span class=\"an\">" + r[0] + "</span><span class=\"av\">" + esc(r[1]) + "</span></div>";
          }).join("") +
          "<p class=\"anote\">" + esc(w.note || "") + "</p>" +
        "</div>" +
      "</div>";
    }).join("");
    Array.prototype.forEach.call(box.querySelectorAll(".acc-btn"), function (btn) {
      btn.addEventListener("click", function () {
        var item = btn.parentNode;
        var isOpen = item.classList.toggle("is-open");
        btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      });
    });
  }

  /* 달력 — 운동한 날은 종목 색 점으로 표시 */
  function renderCalendars() {
    var recs = allRecords();
    var nowPrefix = prefixOf(todayKST());
    var sumPrefix = monthTotals(nowPrefix).swim.n || monthTotals(nowPrefix).run.n || monthTotals(nowPrefix).walk.n ||
      monthTotals(nowPrefix).strength ? nowPrefix : monthKeys()[0];
    var t = document.getElementById("calSummaryTitle");
    if (t) t.textContent = sumPrefix.split("-")[0] + "년 " + (+sumPrefix.split("-")[1]) + "월";
    renderCal(document.getElementById("calSummary"), sumPrefix, recs, { interactive: false });
    var m = curMonth();
    var rt = document.getElementById("calRecordsTitle");
    if (rt) rt.textContent = m.split("-")[0] + "년 " + (+m.split("-")[1]) + "월";
    renderCal(document.getElementById("calRecords"), m, recs, { interactive: true });
  }

  function renderCal(el, prefix, recs, opts) {
    if (!el) return;
    var p = prefix.split("-");
    var y = +p[0], mo = +p[1];
    var daysInMonth = new Date(y, mo, 0).getDate();
    var firstDow = new Date(y, mo - 1, 1).getDay();
    var byDate = {};
    recs.forEach(function (r) {
      if (r.date.slice(0, 7) !== prefix) return;
      var o = byDate[r.date] || (byDate[r.date] = {});
      o[r.sport] = (o[r.sport] || 0) + 1;
    });
    var today = todayKST();
    var dotsOrder = ["swim", "run", "walk", "hike", "multi", "strength"];

    var html = DOW.map(function (w, i) {
      return "<div class=\"cw" + (i === 0 ? " sun" : "") + "\">" + w + "</div>";
    }).join("");
    for (var b = 0; b < firstDow; b++) html += "<div class=\"cblank\"></div>";

    for (var d = 1; d <= daysInMonth; d++) {
      var ds = prefix + "-" + pad(d);
      var sp = byDate[ds];
      var dt = new Date(y, mo - 1, d);
      var isToday = daysBetween(dt, today) === 0;
      var isFuture = dt > today;
      var cls = (sp ? "is-rec" : (isFuture ? "is-future" : "is-empty")) +
        (isToday ? " is-today" : "") + (state.selDay === ds ? " is-sel" : "");
      var dots = "<span class=\"dots\"></span>";
      if (sp) {
        dots = "<span class=\"dots\">" + dotsOrder.filter(function (k) { return sp[k]; })
          .map(function (k) { return "<i class=\"" + k + "\"></i>"; }).join("") + "</span>";
      }
      var inner = "<span class=\"dn\">" + d + "</span>" + dots;
      var clickable = opts.interactive && !isFuture && !!sp;
      if (clickable) {
        html += "<button class=\"cday " + cls + "\" type=\"button\" data-date=\"" + ds +
          "\" aria-pressed=\"" + (state.selDay === ds ? "true" : "false") +
          "\" aria-label=\"" + mo + "월 " + d + "일 · " + (sp ? "기록 있음" : "기록 없음") + "\">" + inner + "</button>";
      } else {
        html += "<div class=\"cday " + cls + "\">" + inner + "</div>";
      }
    }
    el.innerHTML = html;

    if (opts.interactive) {
      el.onclick = function (e) {
        var btn = e.target && e.target.closest ? e.target.closest("button.cday[data-date]") : null;
        if (btn) jumpToDay(btn.getAttribute("data-date"));
      };
    }
  }

  /* 달력에서 날짜를 누르면 그날 기록 카드로 이동 + 잠깐 강조 */
  function jumpToDay(ds) {
    state.selDay = ds;
    Array.prototype.forEach.call(document.querySelectorAll("#calRecords button.cday[data-date]"), function (b) {
      var on = b.getAttribute("data-date") === ds;
      b.classList.toggle("is-sel", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var card = document.querySelector("#recordList .rec[data-date=\"" + ds + "\"]");
    if (!card && state.filter !== "all") {
      state.filter = "all";
      syncFilterChips();
      save();
      renderRecords();
      card = document.querySelector("#recordList .rec[data-date=\"" + ds + "\"]");
    }
    if (!card) card = document.querySelector("#emptyDays .rec[data-date=\"" + ds + "\"]");
    if (!card) return;
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    highlightCard(card);
  }
  var flashTimer;
  function highlightCard(card) {
    Array.prototype.forEach.call(document.querySelectorAll(".rec.flash"), function (c) { c.classList.remove("flash"); });
    card.classList.add("flash");
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { card.classList.remove("flash"); }, 2600);
  }

  /* 3K 메달권 페이스 비교 바 (1,500 m 내 기록 vs 메달권) */
  function paceText(sec) {
    var m = Math.floor(sec / 60);
    var s = sec - m * 60;
    var t = (Math.round(s * 10) / 10).toFixed(1);
    return m + ":" + (s < 10 ? "0" + t : t);
  }
  function renderPaceBars() {
    var box = document.getElementById("paceBars");
    if (!box) return;
    var rows = [
      { key: "mine", name: "내 1,500 m 최고", sec: 90.1, note: "1:30.1 /100m · 22:32 (2026-11-11)" },
      { key: "doha", name: "2024 도하 메달권", sec: 81.2, note: "1:21.2 /100m · 40:35 (3,000 m 3위)" }
    ];
    box.innerHTML = rows.map(function (r) {
      var w = Math.max(6, Math.min(100, r.sec / 100 * 100));
      return "<div class=\"pbar " + r.key + "\">" +
        "<span class=\"pn\">" + r.name + "</span>" +
        "<span class=\"pv\">" + paceText(r.sec) + "</span>" +
        "<span class=\"ptrack\"><i class=\"pfill\" style=\"width:" + w.toFixed(1) + "%\"></i></span>" +
        "<span class=\"pnote\">" + r.note + "</span>" +
      "</div>";
    }).join("");
  }

  /* ---------------- ② 차트 ---------------- */
  var tip = null;
  function showTip(evt, text) {
    if (!tip) tip = document.getElementById("tip");
    tip.innerHTML = text;
    tip.hidden = false;
    var x, y;
    if (evt && evt.clientX != null && evt.clientX !== 0) { x = evt.clientX; y = evt.clientY; }
    else if (evt && evt.target && evt.target.getBoundingClientRect) {
      var r = evt.target.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top;
    } else return;
    var w = tip.offsetWidth || 140, h = tip.offsetHeight || 34;
    var left = Math.min(Math.max(8, x - w / 2), window.innerWidth - w - 8);
    var top = y - h - 10 < 8 ? y + 16 : y - h - 10;
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  }
  function hideTip() { if (!tip) tip = document.getElementById("tip"); tip.hidden = true; }

  function niceMax(v) {
    if (v <= 0) return 1;
    var steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10];
    var mag = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
    for (var k = 0; k < 4; k++) {
      for (var i = 0; i < steps.length; i++) {
        var cand = steps[i] * mag;
        if (cand >= v) return cand;
      }
      mag *= 10;
    }
    return 10 * mag;
  }
  function axisNum(v) {
    return (Math.abs(v - Math.round(v)) < 0.05) ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
  }

  function drawBarChart(el, items, opts) {
    if (!el) return;
    var W = Math.max(260, el.clientWidth || 340);
    var H = W < 420 ? 172 : (W < 760 ? 210 : 250);
    var m = { l: 34, r: 14, t: 22, b: 28 };
    var pw = W - m.l - m.r, ph = H - m.t - m.b;
    var max = niceMax(Math.max.apply(null, items.map(function (i) { return i.value; })) * 1.06);
    var slot = pw / items.length;
    var barW = Math.min(W < 420 ? 22 : (W < 760 ? 40 : 62), slot * 0.5);
    var svg = ["<svg width=\"" + W + "\" height=\"" + H + "\" viewBox=\"0 0 " + W + " " + H + "\" role=\"img\">"];
    // 그리드 + y축 눈금
    var DIV = 5;
    for (var g = 0; g <= DIV; g++) {
      var val = max * g / DIV, y = m.t + ph * (1 - g / DIV);
      svg.push("<line class=\"gridline\" x1=\"" + m.l + "\" y1=\"" + y.toFixed(1) + "\" x2=\"" + (W - m.r) + "\" y2=\"" + y.toFixed(1) + "\"/>");
      svg.push("<text class=\"axis\" x=\"" + (m.l - 6) + "\" y=\"" + (y + 3).toFixed(1) + "\" text-anchor=\"end\">" +
        axisNum(val) + "</text>");
    }
    // 평균선
    if (opts.avg != null) {
      var ay = m.t + ph * (1 - opts.avg / max);
      svg.push("<line x1=\"" + m.l + "\" y1=\"" + ay.toFixed(1) + "\" x2=\"" + (W - m.r) + "\" y2=\"" + ay.toFixed(1) +
        "\" stroke=\"#E9A23B\" stroke-width=\"1.4\" stroke-dasharray=\"4 3\" opacity=\".9\"/>");
    }
    var placedLabels = [];
    items.forEach(function (it, i) {
      var cx = m.l + slot * i + slot / 2;
      var h = it.value <= 0 ? 0 : Math.max(2, ph * (it.value / max));
      var y = m.t + ph - h;
      var color = it.value <= 0 ? "#E3EAE7" : (it.color || opts.color);
      svg.push("<rect class=\"bar\" data-i=\"" + i + "\" x=\"" + (cx - barW / 2).toFixed(1) + "\" y=\"" + y.toFixed(1) +
        "\" width=\"" + barW.toFixed(1) + "\" height=\"" + h.toFixed(1) + "\" rx=\"4\" fill=\"" + color + "\"" +
        (it.hl ? " stroke=\"#0F352E\" stroke-width=\"1.5\"" : "") + "\"/>");
      if (it.value > 0) {
        var lbl = opts.decimals ? (Math.round(it.value * 10) / 10) : Math.round(it.value);
        var lblText = String(lbl);
        // 좁은 화면에서 이웃 막대 숫자가 겹치지 않도록 필요한 만큼만 위로 한 줄씩 엇갈려 놓는다
        var lblW = lblText.length * 5.6 + 3;
        var dy = 0;
        var rows = [0, -11, -22];
        for (var r = 0; r < rows.length; r++) {
          var free = true;
          for (var p = 0; p < placedLabels.length; p++) {
            var o = placedLabels[p];
            if (o.dy === rows[r] && Math.abs(o.cx - cx) < (o.w + lblW) / 2 + 1) { free = false; break; }
          }
          if (free) { dy = rows[r]; break; }
          dy = rows[r];
        }
        placedLabels.push({ cx: cx, w: lblW, dy: dy });
        svg.push("<text class=\"barlabel\" x=\"" + cx.toFixed(1) + "\" y=\"" + (y - 5 + dy).toFixed(1) + "\" text-anchor=\"middle\">" + lblText + "</text>");
      }
      svg.push("<text class=\"ticklabel\" x=\"" + cx.toFixed(1) + "\" y=\"" + (H - 9) + "\" text-anchor=\"middle\">" + esc(it.label) + "</text>");
      // 터치/호버 영역
      svg.push("<rect class=\"hit\" data-i=\"" + i + "\" tabindex=\"0\" x=\"" + (m.l + slot * i).toFixed(1) + "\" y=\"" + m.t +
        "\" width=\"" + slot.toFixed(1) + "\" height=\"" + ph + "\" rx=\"4\"/>");
    });
    svg.push("</svg>");
    el.innerHTML = svg.join("");

    Array.prototype.forEach.call(el.querySelectorAll(".hit"), function (hit) {
      var i = +hit.getAttribute("data-i");
      var it = items[i];
      function on(e) { showTip(e, it.tip); highlight(el, i, true); }
      function off() { hideTip(); highlight(el, i, false); }
      hit.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") on(e); });
      hit.addEventListener("pointerdown", function (e) {
        on(e);
        clearTimeout(pinTimer);
        pinTimer = setTimeout(off, 4000);
      });
      hit.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") off(); });
      hit.addEventListener("focus", on);
      hit.addEventListener("blur", off);
    });
  }
  var pinTimer;
  function setUnit(chartId, text) {
    var card = document.getElementById(chartId);
    if (!card) return;
    var head = card.parentNode.querySelector(".unit");
    if (head) head.textContent = text;
  }
  function highlight(el, i, on) {
    var bar = el.querySelector('.bar[data-i="' + i + '"]');
    if (bar) bar.classList.toggle("is-on", on);
  }

  function renderCharts() {
    var rows = D.monthly.map(function (m) { return m; });
    var avgOf = function (items) {
      var vals = items.map(function (i) { return i.value; }).filter(function (v) { return v > 0; });
      return vals.length ? vals.reduce(function (a, b) { return a + b; }, 0) / vals.length : null;
    };
    var swimItems = rows.map(function (m) {
      return {
        label: m.label, value: m.swim.km,
        tip: "<b>" + m.label + "</b><br>수영 " + m.swim.n + "회 · " + km(m.swim.km) + " km" +
          (m.swim.n ? "<br>1회당 평균 " + km(m.swim.km / m.swim.n) + " km" : "") + (m.tag ? "<br>" + esc(m.tag) : "")
      };
    });
    var runItems = rows.map(function (m) {
      return {
        label: m.label, value: m.run.km,
        tip: "<b>" + m.label + "</b><br>러닝 " + m.run.n + "회 · " + km(m.run.km) + " km" +
          (m.run.n ? "<br>1회당 평균 " + km(m.run.km / m.run.n) + " km" : "")
      };
    });
    var walkItems = rows.map(function (m) {
      return {
        label: m.label, value: m.walk.km + m.hike.km,
        tip: "<b>" + m.label + "</b><br>걷기 " + m.walk.n + "회 · " + km(m.walk.km) + " km<br>하이킹 " + m.hike.n +
          "회 · " + km(m.hike.km) + " km"
      };
    });
    var stItems = rows.map(function (m) {
      return { label: m.label, value: m.strength, color: m.strength ? "#B4503A" : "#E3EAE7", tip: "<b>" + m.label + "</b><br>근력 " + m.strength + "회" };
    });

    var avgSwim = avgOf(swimItems), avgRun = avgOf(runItems), avgWalk = avgOf(walkItems), avgSt = avgOf(stItems);
    drawBarChart(document.getElementById("chartSwim"), swimItems, { color: "#1D5FA8", decimals: true, avg: avgSwim });
    drawBarChart(document.getElementById("chartRun"), runItems, { color: "#E9A23B", decimals: true, avg: avgRun });
    drawBarChart(document.getElementById("chartWalk"), walkItems, { color: "#2E8B74", decimals: true, avg: avgWalk });
    drawBarChart(document.getElementById("chartStrength"), stItems, { color: "#B4503A", decimals: false, avg: avgSt });

    setUnit("chartSwim", "km · 회 · 평균 " + (avgSwim == null ? "—" : km(avgSwim)) + " km");
    setUnit("chartRun", "km · 회 · 평균 " + (avgRun == null ? "—" : km(avgRun)) + " km");
    setUnit("chartWalk", "km · 회 · 평균 " + (avgWalk == null ? "—" : km(avgWalk)) + " km");
    setUnit("chartStrength", "회 · 평균 " + (avgSt == null ? "—" : Math.round(avgSt)) + "회");

    // 월별 표
    var tbl = document.getElementById("monthlyTable");
    var head = "<thead><tr><th>월</th><th>수영</th><th>러닝</th><th>걷기·하이킹</th><th>근력</th><th>합계 거리</th></tr></thead>";
    var body = rows.map(function (m) {
      var wk = m.walk.km + m.hike.km;
      return "<tr><td><b>" + m.label + "</b></td>" +
        "<td class=\"num\">" + m.swim.n + "회 · " + km(m.swim.km) + " km</td>" +
        "<td class=\"num\">" + (m.run.n ? m.run.n + "회 · " + km(m.run.km) + " km" : "—") + "</td>" +
        "<td class=\"num\">" + (m.walk.n || m.hike.n ? (m.walk.n + m.hike.n) + "회 · " + km(wk) + " km" : "—") + "</td>" +
        "<td class=\"num\">" + (m.strength ? m.strength + "회" : "—") + "</td>" +
        "<td class=\"num\"><b>" + km(m.swim.km + m.run.km + wk) + " km</b></td></tr>";
    }).join("");
    tbl.innerHTML = head + "<tbody>" + body + "</tbody>";
  }

  /* ---------------- ③ 개인 최고 ---------------- */
  function renderPR() {
    document.getElementById("prAsOf").textContent = D.pr.swimAsOf;
    document.getElementById("prSwimNote").textContent = "출처: 가민 커넥트 개인 기록 · 최장 수영은 2026-10-25.";
    document.getElementById("prRunNote").textContent = D.pr.runAsOf;
    document.getElementById("prSwim").innerHTML = D.pr.swim.map(function (p) {
      return "<div class=\"prrow\"><span class=\"dist\">" + esc(p.dist) + "</span>" +
        "<span class=\"time\">" + esc(p.time) + (p.pace && p.pace !== "—" ? "<small>" + esc(p.pace) + "</small>" : "") + "</span>" +
        "<span class=\"date\"><b>기록일</b>" + esc(p.date.replace(/-/g, ".")) + "</span></div>";
    }).join("");
    document.getElementById("prRun").innerHTML = D.pr.run.map(function (p) {
      return "<div class=\"prrow\"><span class=\"dist\">" + esc(p.dist) + "</span>" +
        "<span class=\"time\">" + esc(p.time) + (p.pace && p.pace !== "—" ? "<small>" + esc(p.pace) + "</small>" : "") + "</span>" +
        "<span class=\"date\"><b>기록일</b>" + esc(p.date.replace(/-/g, ".")) + "</span></div>";
    }).join("");
  }

  /* ---------------- ④ 기록 목록 ---------------- */
  function renderMonthChips() {
    var box = document.getElementById("monthChips");
    if (!box) return;
    var cur = curMonth();
    box.innerHTML = monthKeys().map(function (k) {
      var t = monthTotals(k);
      var n = t.swim.n + t.run.n + t.walk.n + t.hike.n + t.multi.n + t.strength;
      return "<button class=\"mchip" + (k === cur ? " is-active" : "") + "\" type=\"button\" data-month=\"" + k +
        "\" aria-pressed=\"" + (k === cur ? "true" : "false") + "\"><b>" + monthLabel(k) + "</b><small>" + n + "건</small></button>";
    }).join("");
    Array.prototype.forEach.call(box.querySelectorAll(".mchip"), function (b) {
      b.addEventListener("click", function () {
        state.month = b.getAttribute("data-month");
        state.selDay = null;
        save();
        renderRecordsSection();
      });
    });
  }

  function renderMonthSum() {
    var m = curMonth();
    var t = monthTotals(m);
    var parts = [
      ["합계", km(distOf(t)) + " km", true],
      ["수영", km(t.swim.km) + " km", false],
      ["러닝", km(t.run.km) + " km", false],
      ["걷기", km(t.walk.km + t.hike.km) + " km", false],
      ["근력", t.strength + "회", false],
      ["시간", fmtDur(t.seconds), false],
      ["칼로리", int(t.kcal) + " kcal", false]
    ];
    document.getElementById("monthSum").innerHTML = parts.map(function (p) {
      return "<span class=\"msum" + (p[2] ? " main" : "") + "\"><em>" + p[0] + "</em><b>" + p[1] + "</b></span>";
    }).join("");
  }

  function recCard(r) {
    var s = SPORTS[r.sport] || { name: r.sport, icon: "•" };
    var distCell = "";
    if (r.sport === "swim" && r.distanceM) distCell = numCell("거리", int(r.distanceM), "m");
    else if (KM_SPORTS[r.sport] && r.distanceKm) distCell = numCell("거리", km(r.distanceKm), "km");
    else if (r.sport === "strength") distCell = numCell("세트 수", r.sets ? r.sets : "—", "");

    var paceCell = "";
    if (r.pace) {
      paceCell = numCell("평균 페이스", r.pace.replace(" /100m", "").replace(" /km", ""), r.pace.indexOf("/100m") > -1 ? "/100m" : "/km");
    } else if (r.sport === "multi" && r.multiSpeed) {
      paceCell = numCell("평균 속도", r.multiSpeed, "km/h");
    }

    var cells = distCell +
      numCell("시간", fmtDur(r.seconds), "") +
      paceCell +
      (r.hrAvg ? numCell("심박 평균/최대", r.hrAvg + (r.hrMax ? "/" + r.hrMax : ""), "bpm")
        : (r.hrMax ? numCell("최대 심박", r.hrMax, "bpm") : ""));

    var memo = state.memos[r.id] || "";
    var ph = r.sport === "swim" ? "예: 물 22도, 팔 힘 좋았음"
      : r.sport === "run" ? "예: 무릎 괜찮음, 마지막 1km 힘들었음"
      : r.sport === "walk" || r.sport === "hike" ? "예: 날씨 좋음, 다리 가벼움"
      : "예: 하체 위주, 다음날 뻐근함";
    return "<article class=\"rec" + (r.manual ? " manual" : "") + "\" data-id=\"" + esc(r.id) +
      "\" data-date=\"" + esc(r.date) + "\" data-sport=\"" + esc(r.sport) + "\">" +
      "<div class=\"rec-head\">" +
        "<div class=\"rec-date\"><div class=\"d\">" + esc(mmdd(r.date)) + "</div><div class=\"w\">" + dowOf(r.date) + "</div></div>" +
        "<div style=\"flex:1;min-width:0\">" +
          "<div class=\"rec-title\"><span class=\"icon " + esc(r.sport) + "\">" + s.icon + "</span>" + esc(r.place || s.name) +
            (r.manual ? "<span class=\"badge amber\">직접 입력</span>" : "") +
            (r.time ? "<span class=\"badge teal\">" + esc(r.time) + "</span>" : "") + "</div>" +
          "<div class=\"rec-sub\">" + (r.kcal ? int(r.kcal) + " kcal" : "") + (r.manual ? (r.kcal ? " · " : "") + "내가 추가한 기록" : "") + "</div>" +
        "</div>" +
      "</div>" +
      "<div class=\"rec-body\">" +
        "<div class=\"nums\">" + cells + "</div>" +
        (r.extra ? "<p class=\"extra\">" + esc(r.extra) + "</p>" : "") +
        (r.fact ? "<p class=\"fact\">" + esc(r.fact) + "</p>" : "") +
        (r.photos && r.photos.length ? "<div class=\"rec-photos\">" + r.photos.map(function (p) {
          return "<figure class=\"rec-photo\"><a href=\"" + esc(p.url) + "\" target=\"_blank\" rel=\"noopener\" title=\"사진 크게 보기\"><img src=\"" + esc(p.url) + "\" alt=\"" + esc(p.caption || "운동 사진") + "\" loading=\"lazy\"></a>" +
            (p.caption ? "<figcaption>" + esc(p.caption) + "</figcaption>" : "") + "</figure>";
        }).join("") + "</div>" : "") +
        (r.videos && r.videos.length ? "<div class=\"rec-videos\">" + r.videos.map(function (v) {
          return "<figure class=\"rec-video\"><video controls playsinline preload=\"metadata\" src=\"" + esc(v.url) + "\"></video>" +
            (v.caption ? "<figcaption>" + esc(v.caption) + "</figcaption>" : "") + "</figure>";
        }).join("") + "</div>" : "") +
        (r.coach ? "<div class=\"coach\"><div class=\"ch\">🧑‍🏫 코치가 전하는 말</div><p>" + esc(r.coach) + "</p></div>" : "") +
        "<label class=\"lbl\" for=\"memo-" + esc(r.id) + "\">컨디션 메모" +
          "<span class=\"note-saved\" id=\"saved-" + esc(r.id) + "\">저장됨</span></label>" +
        "<textarea id=\"memo-" + esc(r.id) + "\" data-memo=\"" + esc(r.id) + "\" rows=\"2\" " +
          "placeholder=\"" + ph + "\">" + esc(memo) + "</textarea>" +
        (r.manual ? "<button class=\"del\" type=\"button\" data-del=\"" + esc(r.id) + "\">이 기록 삭제</button>" : "") +
      "</div>" +
    "</article>";
  }
  function numCell(k, v, unit) {
    return "<div class=\"numcell\"><div class=\"k\">" + k + "</div><div class=\"v\">" + v + (unit ? "<small>" + unit + "</small>" : "") + "</div></div>";
  }

  function renderRecords() {
    var m = curMonth();
    var inMonth = allRecords().filter(function (r) { return r.date.slice(0, 7) === m; });
    var counts = { all: inMonth.length, swim: 0, run: 0, walk: 0, hike: 0, strength: 0, multi: 0 };
    inMonth.forEach(function (r) { if (counts[r.sport] != null) counts[r.sport]++; });
    document.getElementById("cAll").textContent = counts.all;
    document.getElementById("cSwim").textContent = counts.swim;
    document.getElementById("cRun").textContent = counts.run;
    document.getElementById("cWalk").textContent = counts.walk;
    document.getElementById("cHike").textContent = counts.hike;
    document.getElementById("cStrength").textContent = counts.strength;
    document.getElementById("cMulti").textContent = counts.multi;

    var title = document.getElementById("recTitle");
    if (title) title.textContent = monthLabel(m) + " 날짜별 기록";

    var list = state.filter === "all" ? inMonth : inMonth.filter(function (r) { return r.sport === state.filter; });
    var box = document.getElementById("recordList");
    if (!list.length) {
      var others = monthKeys().filter(function (k) {
        return allRecords().some(function (r) { return r.date.slice(0, 7) === k && r.sport === state.filter; });
      }).map(monthLabel);
      var msg = state.filter === "all"
        ? monthLabel(m) + "에는 가민에 올라온 기록이 없습니다."
        : monthLabel(m) + "에는 " + (SPORTS[state.filter] ? SPORTS[state.filter].name : "") + " 기록이 없습니다." +
          (others.length ? " 기록이 있는 달: " + others.join(" · ") + " — 위에서 달을 골라 보세요." : "");
      box.innerHTML = "<div class=\"card empty\">" + esc(msg) + "</div>";
    } else {
      box.innerHTML = list.map(recCard).join("");
    }
    bindMemos(box);
    renderEmptyDays(inMonth, m);
  }

  var saveTimers = {};
  function bindMemos(box) {
    Array.prototype.forEach.call(box.querySelectorAll("textarea[data-memo]"), function (ta) {
      var id = ta.getAttribute("data-memo");
      ta.addEventListener("input", function () {
        var v = ta.value;
        if (v && v.trim()) state.memos[id] = v; else delete state.memos[id];
        clearTimeout(saveTimers[id]);
        saveTimers[id] = setTimeout(function () {
          save();
          var flag = document.getElementById("saved-" + id);
          if (flag) { flag.classList.add("on"); setTimeout(function () { flag.classList.remove("on"); }, 1200); }
        }, 350);
      });
      ta.addEventListener("blur", function () {
        clearTimeout(saveTimers[id]);
        save();
        var flag = document.getElementById("saved-" + id);
        if (flag) { flag.classList.add("on"); setTimeout(function () { flag.classList.remove("on"); }, 1200); }
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll("button[data-del]"), function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-del");
        if (!confirm("이 직접 입력 기록을 지울까요?")) return;
        state.manual = state.manual.filter(function (m) { return m.id !== id; });
        delete state.memos[id];
        save(); renderAll(); toast("기록을 지웠습니다");
      });
    });
  }

  function renderEmptyDays(inMonth, m) {
    var box = document.getElementById("emptyDays");
    var has = {};
    inMonth.forEach(function (r) { has[r.date] = true; });
    var p = m.split("-");
    var y = +p[0], mo = +p[1];
    var last = new Date(y, mo, 0).getDate();
    var today = todayKST();
    if (m === prefixOf(today)) last = Math.min(last, today.getDate());
    var empty = [];
    for (var d = 1; d <= last; d++) {
      var ds = m + "-" + pad(d);
      if (!has[ds]) empty.push(ds);
    }
    var title = document.getElementById("emptyTitle");
    if (!empty.length) {
      if (title) title.textContent = monthLabel(m) + " 기록이 없는 날";
      box.innerHTML = "<div class=\"card empty\">" + monthLabel(m) + " 1~" + last + "일 모든 날에 기록이 있습니다.</div>";
      return;
    }
    if (title) title.textContent = monthLabel(m) + " 기록이 없는 날 (" + empty.length + "일)";
    box.innerHTML = empty.map(function (ds) {
      var id = "day-" + ds;
      return "<article class=\"rec\" data-date=\"" + esc(ds) + "\" data-sport=\"-\">" +
        "<div class=\"rec-head\">" +
          "<div class=\"rec-date\"><div class=\"d\">" + esc(mmdd(ds)) + "</div><div class=\"w\">" + dowOf(ds) + "</div></div>" +
          "<div style=\"flex:1;min-width:0\"><div class=\"rec-sub\" style=\"margin-top:.35rem\">운동 기록 없음 · 그날 몸 상태나 이유를 한 줄</div></div>" +
        "</div>" +
        "<div class=\"rec-body\">" +
          "<textarea data-memo=\"" + id + "\" rows=\"2\" placeholder=\"예: 장거리 이동, 회복일 / 예: 파도 심해 입수 안 함\">" + esc(state.memos[id] || "") + "</textarea>" +
        "</div></article>";
    }).join("");
    bindMemos(box);
  }

  function renderRecordsSection() {
    renderMonthChips();
    renderCalendars();
    renderMonthSum();
    renderRecords();
  }

  /* ---------------- 필터 ---------------- */
  function syncFilterChips() {
    Array.prototype.forEach.call(document.querySelectorAll("#filters .chip"), function (c) {
      var on = c.getAttribute("data-sport") === state.filter;
      c.classList.toggle("is-active", on);
      c.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function bindFilters() {
    Array.prototype.forEach.call(document.querySelectorAll("#filters .chip"), function (chip) {
      chip.addEventListener("click", function () {
        state.filter = chip.getAttribute("data-sport");
        syncFilterChips();
        save(); renderRecords();
      });
    });
    syncFilterChips();
  }

  /* ---------------- 새 운동 추가 ---------------- */
  function bindAddForm() {
    var form = document.getElementById("addForm");
    var fSport = document.getElementById("fSport");
    var hint = document.getElementById("fDistHint");
    document.getElementById("fDate").value = todayStr();
    function syncHint() {
      var v = fSport.value;
      hint.textContent = v === "swim" ? "(m)" : v === "strength" ? "(해당 없음)" : "(km)";
      document.getElementById("fDist").disabled = v === "strength";
    }
    fSport.addEventListener("change", syncHint);
    syncHint();

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var date = document.getElementById("fDate").value;
      var sport = fSport.value;
      var dist = parseFloat(document.getElementById("fDist").value);
      var mins = parseFloat(document.getElementById("fMin").value);
      if (!date) { toast("날짜를 넣어 주세요"); return; }
      if (!(dist > 0) && !(mins > 0)) { toast("거리나 시간 중 하나는 넣어 주세요"); return; }
      var rec = {
        id: "m-" + Date.now(),
        date: date, time: "", sport: sport,
        seconds: mins > 0 ? Math.round(mins * 60) : null,
        hrAvg: parseInt(document.getElementById("fHr").value, 10) || null,
        kcal: parseInt(document.getElementById("fKcal").value, 10) || null
      };
      if (sport === "swim" && dist > 0) rec.distanceM = dist;
      if (KM_SPORTS[sport] && dist > 0) rec.distanceKm = dist;
      var meters = sport === "swim" ? rec.distanceM : (rec.distanceKm || 0) * 1000;
      if (rec.seconds && meters) {
        if (sport === "swim") {
          var per = rec.seconds / meters * 100;
          rec.pace = Math.floor(per / 60) + ":" + pad(Math.round(per % 60)) + " /100m";
        } else {
          rec.pace = fmtDur(rec.seconds / (meters / 1000)) + " /km";
        }
      }
      var note = document.getElementById("fNote").value;
      state.manual.push(rec);
      if (note && note.trim()) state.memos[rec.id] = note;
      state.month = date.slice(0, 7);
      save();
      form.reset();
      document.getElementById("fDate").value = todayStr();
      syncHint();
      renderAll();
      toast("기록을 추가했습니다");
    });
  }

  /* ---------------- 백업 / 복원 ---------------- */
  function backup() {
    var data = {
      app: "workout-log", version: 1, owner: D.meta.owner,
      savedAt: new Date().toISOString(),
      memos: state.memos, manual: state.manual, big: state.big, filter: state.filter, month: state.month
    };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "운동로그-백업-" + todayStr() + ".json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast("백업 파일을 내려받았습니다");
  }
  function restoreFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var d = JSON.parse(reader.result);
        if (!d || (!d.memos && !d.manual)) throw new Error("형식");
        if (!confirm("이 기기에 저장된 메모와 직접 추가한 기록을 백업 파일 내용으로 바꿉니다. 계속할까요?")) return;
        state.memos = d.memos || {};
        state.manual = Array.isArray(d.manual) ? d.manual : [];
        if (typeof d.big === "boolean") state.big = d.big;
        save(); applyBig(); renderAll();
        toast("백업을 불러왔습니다");
      } catch (e) { toast("이 파일은 운동 로그 백업이 아닙니다"); }
    };
    reader.readAsText(file);
  }
  function bindStorage() {
    document.getElementById("btnBackup").addEventListener("click", backup);
    document.getElementById("btnBackup2").addEventListener("click", backup);
    var inp = document.getElementById("fileRestore");
    document.getElementById("btnRestore").addEventListener("click", function () { inp.click(); });
    document.getElementById("btnRestore2").addEventListener("click", function () { inp.click(); });
    inp.addEventListener("change", function () { if (inp.files && inp.files[0]) { restoreFile(inp.files[0]); inp.value = ""; } });
    document.getElementById("btnClear").addEventListener("click", function () {
      if (!confirm("이 기기에 저장한 메모·직접 추가한 기록·큰 글씨 설정을 모두 지웁니다. 되돌릴 수 없습니다. 계속할까요?")) return;
      state.memos = {}; state.manual = []; state.big = false;
      save(); applyBig(); renderAll();
      toast("내 입력을 모두 지웠습니다");
    });
  }

  /* ---------------- 앱 설치(PWA) ----------------
     크롬·삼성 인터넷은 beforeinstallprompt 이벤트를 주므로 그것을 잡아 두었다가,
     버튼을 누르면 브라우저 설치 창을 바로 띄웁니다. 피클 앱 안 브라우저처럼
     설치 창을 지원하지 않는 곳에서는 주소 오른쪽 위 ⋮ 메뉴로 설치하는 방법을 안내합니다. */
  var deferredInstallPrompt = null;

  function isStandalone() {
    try {
      if (window.matchMedia && (window.matchMedia("(display-mode: standalone)").matches ||
          window.matchMedia("(display-mode: minimal-ui)").matches)) return true;
    } catch (e) { /* matchMedia 없는 구형 브라우저 */ }
    return window.navigator.standalone === true;   // iOS 홈 화면 앱
  }
  function setInstallState() {
    var btn = document.getElementById("btnInstall");
    if (!btn) return;
    btn.hidden = isStandalone();   // 이미 앱으로 열려 있으면 버튼을 감춥니다
  }
  function installGuide() {
    var addr = location.origin + location.pathname;
    alert("크롬 또는 삼성 인터넷에서 이 주소를 연 뒤,\n" +
      "오른쪽 위 ⋮ → '홈 화면에 추가' → '설치'(또는 바로가기 만들기)를 눌러 주세요!\n\n" + addr);
  }
  function bindInstall() {
    var btn = document.getElementById("btnInstall");
    if (!btn) return;
    btn.addEventListener("click", function () {
      if (isStandalone()) { toast("이미 앱으로 열려 있습니다"); return; }
      if (!deferredInstallPrompt) { installGuide(); return; }
      var ev = deferredInstallPrompt;
      deferredInstallPrompt = null;   // prompt()는 한 번만 부를 수 있어 다음 이벤트를 기다립니다
      try { ev.prompt(); } catch (e) { installGuide(); return; }
      if (ev.userChoice && typeof ev.userChoice.then === "function") {
        ev.userChoice.then(function (choice) {
          if (choice && choice.outcome === "accepted") toast("앱을 설치하는 중입니다…");
          setInstallState();
        })["catch"](function () {});
      }
    });
    setInstallState();
  }
  // 설치 창을 띄울 수 있는 상태가 되면(크롬 기준 페이지가 설치 조건을 갖추면) 이벤트가 옵니다.
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();            // 크롬 기본 미니 배너 대신 우리 버튼으로 띄웁니다
    deferredInstallPrompt = e;
    setInstallState();
  });
  window.addEventListener("appinstalled", function () {
    deferredInstallPrompt = null;
    setInstallState();
    toast("앱이 설치되었습니다. 바탕화면 아이콘으로 열 수 있습니다.");
  });

  /* ---------------- 큰 글씨 · 탭 ---------------- */
  function applyBig() {
    document.documentElement.classList.toggle("big", state.big);
    var btn = document.getElementById("btnBig");
    btn.setAttribute("aria-pressed", state.big ? "true" : "false");
    btn.textContent = state.big ? "가− 보통 글씨" : "가+ 큰 글씨";
  }
  function bindBig() {
    document.getElementById("btnBig").addEventListener("click", function () {
      state.big = !state.big; applyBig(); save();
      renderCharts(); // 글씨 크기가 바뀌면 차트 폭이 달라집니다
    });
  }
  function bindTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll("#tabs .tab"));
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        var el = document.getElementById(tab.getAttribute("data-target"));
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
    var secs = tabs.map(function (t) { return document.getElementById(t.getAttribute("data-target")); }).filter(Boolean);
    if (!("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        tabs.forEach(function (t) {
          t.classList.toggle("is-active", t.getAttribute("data-target") === en.target.id);
        });
      });
    }, { rootMargin: "-25% 0px -65% 0px", threshold: 0 });
    secs.forEach(function (s) { io.observe(s); });
  }

  /* ---------------- ⑤ 우리딸과 함께 ----------------
     수임님 기록은 퍼센트·횟수·한줄만 보여줍니다.
     몸무게 숫자(lb/kg)는 화면·데이터 어디에도 넣지 않습니다. */
  function shortWeek(w) {
    if (!w) return "";
    var p = String(w).split("~");
    return p.length === 2 ? mmdd(p[0].trim()) + " ~ " + mmdd(p[1].trim()) : String(w);
  }
  function numt(n) { return (n == null || n === "" || isNaN(n)) ? "—" : String(Math.round(Number(n) * 100) / 100); }
  function smc(k, v, unit, barPct, tone, sub) {
    var bar = "";
    if (barPct != null && !isNaN(barPct)) {
      var p = Math.max(0, Math.min(100, Number(barPct) || 0));
      bar = '<span class="smbar ' + (tone || "") + '"><i style="width:' + p + '%"></i></span>';
    }
    return '<div class="smc"><span class="k">' + esc(k) + '</span>' +
      '<span class="v">' + v + (unit ? '<small>' + unit + '</small>' : '') + '</span>' +
      bar + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</div>';
  }
  function smline(k, text, tone) {
    if (!text) return "";
    return '<p class="smline ' + (tone || "") + '"><span class="k">' + esc(k) + '</span>' + esc(text) + '</p>';
  }
  function smPraise(k, text) {
    if (!text) return "";
    return '<p class="praise"><span class="k">' + esc(k) + '</span>' + esc(text) + '</p>';
  }
  function suimCard(w) {
    var h = [];
    var wk = shortWeek(w.week);
    h.push('<article class="suimw">');
    h.push('<header class="suimw-head"><span class="suimw-wk">' + esc(wk) + '</span>' +
      '<span class="suimw-tag">' + esc(w.week ? String(w.week).slice(0, 4) : "") + ' · 주간</span></header>');

    // 수임
    h.push('<div class="suim-block">');
    h.push('<h4 class="suim-who"><span class="who suim">수임</span>이번 주 기록</h4>');
    h.push('<div class="smgrid">');
    h.push(smc("목표 진행률", numt(w.goalPct), "%", w.goalPct, "suim"));
    h.push(smc("지난주 대비 평균 체중 변화", numt(w.weightChangePct), "%", null, "suim"));
    h.push(smc("단백질 달성률 평균", numt(w.proteinPct), "%", w.proteinPct, "suim"));
    h.push(smc("운동 횟수", numt(w.workoutCount), "회", null, "suim"));
    h.push(smc("잘한 날 수", numt(w.goodDays), "일", null, "suim"));
    h.push('</div>');
    h.push(smline("수임 한줄", w.suimLine, "suim"));
    h.push(smPraise("아빠 칭찬", w.dadPraise));
    h.push('</div>');

    // 아빠
    var min = Number(w.dadMinutes);
    var minSub = (w.dadMinutes == null || isNaN(min)) ? "" :
      (min >= 60 ? Math.floor(min / 60) + "시간 " + (Math.round(min) % 60) + "분" : "");
    var daySub = (w.dadActiveDays != null && w.dadWeekDays != null) ?
      "운동한 날 " + w.dadActiveDays + "/" + w.dadWeekDays + "일" : "";
    h.push('<div class="suim-block">');
    h.push('<h4 class="suim-who"><span class="who dad">아빠</span>같은 주 기록</h4>');
    h.push('<div class="smgrid">');
    h.push(smc("아빠 운동 횟수", numt(w.dadWorkoutCount), "회", null, "dad"));
    h.push(smc("아빠 운동 달성률", numt(w.dadAchievePct), "%", w.dadAchievePct, "dad", daySub));
    h.push(smc("아빠 총 운동시간", numt(w.dadMinutes), "분", null, "dad", minSub));
    h.push('</div>');
    h.push(smline("아빠 한줄", w.dadLine, "dad"));
    h.push(smPraise("수임 칭찬", w.suimPraise));
    h.push('</div>');
    if (w.updated) h.push('<p class="smmeta">' + esc(String(w.updated).replace(/-/g, ".")) + ' 반영</p>');
    h.push('</article>');
    return h.join("");
  }
  function renderSuim() {
    var box = document.getElementById("suimList");
    if (!box) return;
    var rows = (D.suimWeekly || []).slice().sort(function (a, b) {
      return (a.week || "") < (b.week || "") ? 1 : -1;
    });
    if (!rows.length) {
      box.innerHTML = '<div class="card empty">아직 시트에 올라온 주간 기록이 없습니다.</div>';
      return;
    }
    box.innerHTML = rows.map(suimCard).join("");
  }

  /* ---------------- 시작 ---------------- */
  function renderAll() {
    renderHeader();
    renderRaces();
    renderMonthTotal();
    renderWindows();
    renderYearSummary();
    renderInbody();
    renderCharts();
    renderPR();
    renderPaceBars();
    renderRecordsSection();
    renderSuim();
    updateStorageLine();
  }

  load();
  applyBig();
  renderAll();
  bindFilters();
  bindAddForm();
  bindStorage();
  bindBig();
  bindTabs();
  bindInstall();

  window.addEventListener("resize", function () {
    clearTimeout(window.__rt);
    window.__rt = setTimeout(function () { renderCharts(); }, 250);
  });
  window.addEventListener("scroll", hideTip, { passive: true });
  document.addEventListener("pointerdown", function (e) {
    if (!e.target || !e.target.classList || !e.target.classList.contains("hit")) hideTip();
  }, true);
})();
