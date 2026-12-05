"use strict";

const CASH_DENOMINATIONS = [10000, 5000, 1000, 500, 100, 50, 10, 5, 1];
// レジの表示：売上総額・点数・現金（売上現金）・QR・クレカ・レジ金（準備金を含む）
const POS_FIELDS = ["total", "items", "cash", "qr", "card", "drawer"];
// 合算で、使わない集計もある項目（未入力は0として足す）。ほかの項目は、すべての集計で入力があるときだけ足す
const OPTIONAL_POS_FIELDS = ["qr", "card"];
// 集計（タブ）ごとのデータ。以前の版の1つだけのデータ（STORAGE_KEY）は「集計1」として引き継ぐ
const TALLY_STORE_KEY = "event-cash-ticket-tallies-v1";
const STORAGE_KEY = "event-cash-ticket-counter-v1";
const MAX_TALLIES = 20;
const MAX_TALLY_NAME_LENGTH = 20;
const HANDLED_PRESETS_KEY = "event-cash-ticket-preset-handled-v1";
const LEGACY_PRESET_MEMORY_KEY = "event-cash-ticket-preset-v1";
const MAX_HANDLED_PRESETS = 20;
const PRESET_FORMAT = "1";
const MAX_PRESET_TICKETS = 30;
const MAX_TICKET_NAME_LENGTH = 40;
const MAX_AMOUNT = 100000000;
// 入力ずれの候補：可能性の高い順に並べ、まず上位を見せる。「残りN件も表示」で上限まで並べる
const SUGGESTION_PREVIEW = 5;
const MAX_LISTED_SUGGESTIONS = 100;
// 1つの金種でこれより多く数え違えることは考えない
const MAX_MISCOUNT_PIECES = 1000;
// 2つの金種にまたがる数え間違いは、それぞれバラで9枚まで、または10枚の束単位（100枚まで）のもの
const PAIR_LOOSE_LIMIT = 9;
const PAIR_BUNDLE_LIMIT = 100;
// 可能性の高さの目安（小さいほど起こりやすい）。
// 金種（券種）を1つ間違えるごとに MISTAKE_COST、10枚の束・50枚の棒金をまるごと数え違えるのは BUNDLE_COST
const MISTAKE_COST = 2.5;
const BUNDLE_COST = 2;
const SEARCH_NODE_LIMIT = 250000;
const HOLD_DELAY_MS = 450;
const HOLD_INTERVAL_MS = 90;
const TOAST_MS = 3200;

const cashRows = document.getElementById("cash-rows");
const ticketRows = document.getElementById("ticket-rows");
const floatInput = document.getElementById("float-amount");
const cashTotalLabel = document.getElementById("cash-total-label");
const cashTotalElement = document.getElementById("cash-total");
const cashBreakdown = document.getElementById("cash-breakdown");
const cashGrossElement = document.getElementById("cash-gross");
const floatTotalElement = document.getElementById("float-total");
const ticketTotalElement = document.getElementById("ticket-total");
const posInputs = Object.fromEntries(POS_FIELDS.map((key) => [key, document.getElementById(`pos-${key}`)]));
const posFieldElements = Object.fromEntries(POS_FIELDS.map((key) => [key, posInputs[key].closest(".pos-field")]));
const posGrid = document.getElementById("pos-grid");
const posEmpty = document.getElementById("pos-empty");
const posSummary = document.getElementById("pos-summary");
const posSumLine = document.getElementById("pos-sum-line");
const posFloatLine = document.getElementById("pos-float-line");
const registerCheck = {
  card: document.getElementById("register-check"),
  icon: document.getElementById("register-icon"),
  message: document.getElementById("register-message"),
  figures: document.getElementById("register-figures"),
};
const registerExpectedLabel = document.getElementById("register-expected-label");
const registerExpectedElement = document.getElementById("register-expected");
const registerCountedElement = document.getElementById("register-counted");
const registerDiffElement = document.getElementById("register-diff");
const salesCheck = {
  card: document.getElementById("sales-check"),
  icon: document.getElementById("sales-icon"),
  message: document.getElementById("sales-message"),
  figures: document.getElementById("sales-figures"),
};
const salesBreakdownElement = document.getElementById("sales-breakdown");
const salesTotalElement = document.getElementById("sales-total");
const salesTicketsElement = document.getElementById("sales-tickets");
const salesDiffElement = document.getElementById("sales-diff");
const itemsRow = document.getElementById("items-row");
const itemsValueElement = document.getElementById("items-value");
const suggestionsCard = document.getElementById("suggestions-card");
const suggestionsLead = document.getElementById("suggestions-lead");
const ticketSuggestions = document.getElementById("ticket-suggestions");
const suggestionsList = document.getElementById("suggestions-list");
const cashSuggestions = document.getElementById("cash-suggestions");
const cashSuggestionsList = document.getElementById("cash-suggestions-list");
const suggestionsEmpty = document.getElementById("suggestions-empty");
const suggestionsCount = document.getElementById("suggestions-count");
const ticketSuggestionsMore = document.getElementById("ticket-suggestions-more");
const ticketSuggestionsNote = document.getElementById("ticket-suggestions-note");
const cashSuggestionsMore = document.getElementById("cash-suggestions-more");
const cashSuggestionsNote = document.getElementById("cash-suggestions-note");
const addTicketButton = document.getElementById("add-ticket-button");
const removeTicketSheet = document.getElementById("remove-ticket-sheet");
const removeTicketTitle = document.getElementById("remove-ticket-title");
const removeTicketPreview = document.getElementById("remove-ticket-preview");
const removeTicketConfirmButton = document.getElementById("remove-ticket-confirm-button");
const removeTicketCancelButton = document.getElementById("remove-ticket-cancel-button");
const resetButton = document.getElementById("reset-button");
const resetSheet = document.getElementById("reset-sheet");
const resetCountsButton = document.getElementById("reset-counts-button");
const resetAllButton = document.getElementById("reset-all-button");
const resetCancelButton = document.getElementById("reset-cancel-button");
const shareOpenButton = document.getElementById("share-open-button");
const importOpenButton = document.getElementById("import-open-button");
const shareSheet = document.getElementById("share-sheet");
const sharePreview = document.getElementById("share-preview");
const shareUrlElement = document.getElementById("share-url");
const shareStatus = document.getElementById("share-status");
const shareNativeButton = document.getElementById("share-native-button");
const shareCopyButton = document.getElementById("share-copy-button");
const shareCloseButton = document.getElementById("share-close-button");
const importSheet = document.getElementById("import-sheet");
const importForm = document.getElementById("import-form");
const importField = document.getElementById("import-url");
const importError = document.getElementById("import-error");
const importCancelButton = document.getElementById("import-cancel-button");
const presetSheet = document.getElementById("preset-sheet");
const presetPreview = document.getElementById("preset-preview");
const presetNewButton = document.getElementById("preset-new-button");
const presetApplyButton = document.getElementById("preset-apply-button");
const presetKeepButton = document.getElementById("preset-keep-button");
const resetSheetDesc = document.getElementById("reset-sheet-desc");
const tallyTabs = document.getElementById("tally-tabs");
const tallyPanel = document.getElementById("tally-panel");
const tallyAddButton = document.getElementById("tally-add-button");
const menuButton = document.getElementById("menu-button");
const addTallySheet = document.getElementById("add-tally-sheet");
const addTallyForm = document.getElementById("add-tally-form");
const addTallyTitle = document.getElementById("add-tally-title");
const addTallyDesc = document.getElementById("add-tally-desc");
const addTallyName = document.getElementById("add-tally-name");
const addTallyError = document.getElementById("add-tally-error");
const addCopyOption = document.getElementById("add-copy-option");
const addCopyCheck = document.getElementById("add-copy-check");
const addCopyLabel = document.getElementById("add-copy-label");
const addCreateButton = document.getElementById("add-create-button");
const addCancelButton = document.getElementById("add-cancel-button");
const renameError = document.getElementById("rename-error");
const menuSheet = document.getElementById("menu-sheet");
const menuCurrent = document.getElementById("menu-current");
const renameOpenButton = document.getElementById("rename-open-button");
const deleteTallyOpenButton = document.getElementById("delete-tally-open-button");
const deleteTallyNote = document.getElementById("delete-tally-note");
const menuCloseButton = document.getElementById("menu-close-button");
const renameSheet = document.getElementById("rename-sheet");
const renameForm = document.getElementById("rename-form");
const renameInput = document.getElementById("rename-input");
const renameCancelButton = document.getElementById("rename-cancel-button");
const deleteTallySheet = document.getElementById("delete-tally-sheet");
const deleteTallyTitle = document.getElementById("delete-tally-title");
const deleteTallyConfirmButton = document.getElementById("delete-tally-confirm-button");
const deleteTallyCancelButton = document.getElementById("delete-tally-cancel-button");
const toast = document.getElementById("toast");
const updateBanner = document.getElementById("update-banner");
const updateButton = document.getElementById("update-button");
const combinedSection = document.getElementById("combined-section");
const combinedEditButton = document.getElementById("combined-edit-button");
const combinedLead = document.getElementById("combined-lead");
const combinedFigures = document.getElementById("combined-figures");
const cashSection = document.getElementById("cash-section");
const posSection = document.getElementById("pos-section");
const ticketCombinedNote = document.getElementById("ticket-combined-note");
const suggestionsStep = document.getElementById("suggestions-step");
const resetCountsNote = document.getElementById("reset-counts-note");
const resetAllNote = document.getElementById("reset-all-note");
const addKind = document.getElementById("add-kind");
const addMembers = document.getElementById("add-members");
const addMemberOptions = document.getElementById("add-member-options");
const addCopyNote = document.getElementById("add-copy-note");
const membersSheet = document.getElementById("members-sheet");
const membersForm = document.getElementById("members-form");
const membersOptions = document.getElementById("members-options");
const membersError = document.getElementById("members-error");
const membersSaveButton = document.getElementById("members-save-button");
const membersCancelButton = document.getElementById("members-cancel-button");
const deleteTallyDesc = document.getElementById("delete-tally-desc");

let tickets = [];
let nextTicketId = 1;
const formatYen = (value) => `${value < 0 ? "−" : ""}${Math.abs(Math.round(value)).toLocaleString("ja-JP")}円`;
const formatDenomination = (denomination) => `${denomination.toLocaleString("ja-JP")}円`;
const denominationName = (denomination) => `${formatDenomination(denomination)}${denomination >= 1000 ? "札" : "玉"}`;

function safeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
}

function newTicket(name = "", price = 0, count = 0) {
  return { id: `ticket-${nextTicketId++}`, name, price: safeNumber(price), count: safeNumber(count) };
}

// − [枚数] ＋ のステッパー。ボタンは data-target の入力欄を1ずつ増減する
function stepperHtml(targetId, label, inputHtml) {
  return `
    <div class="stepper">
      <button class="step-button" type="button" data-step="-1" data-target="${targetId}" aria-label="${label}を1枚減らす">−</button>
      <div class="count-wrap">${inputHtml}</div>
      <button class="step-button is-plus" type="button" data-step="1" data-target="${targetId}" aria-label="${label}を1枚増やす">＋</button>
    </div>`;
}

function createCashRows() {
  cashRows.innerHTML = CASH_DENOMINATIONS.map((denomination) => {
    const id = `cash-${denomination}`;
    const yen = formatDenomination(denomination);
    return `
    <div class="cash-row">
      <div class="cash-label">
        <label class="denomination" for="${id}">${yen}</label>
        <output id="cash-subtotal-${denomination}" class="subtotal is-zero" for="${id}">0円</output>
      </div>
      ${stepperHtml(id, yen, `<input id="${id}" data-cash="${denomination}" type="number" inputmode="numeric" min="0" step="1" placeholder="0" aria-label="${yen}の枚数">`)}
    </div>`;
  }).join("");
}

function renderTickets() {
  ticketRows.innerHTML = tickets.map((ticket, index) => {
    const countId = `${ticket.id}-count`;
    const priceId = `${ticket.id}-price`;
    return `
    <article class="ticket-row" data-ticket-row="${ticket.id}">
      <div class="ticket-title">
        <input id="${ticket.id}-name" class="ticket-name-input" data-ticket-id="${ticket.id}" data-kind="name" type="text" value="${escapeHtml(ticket.name)}" placeholder="券名（例：一般券）" aria-label="券種${index + 1}の券名">
        <output id="ticket-subtotal-${ticket.id}" class="ticket-subtotal">${formatYen(ticket.price * ticket.count)}</output>
        <button class="remove-ticket-button" data-remove-ticket="${ticket.id}" type="button" aria-label="${escapeHtml(ticket.name || `券種${index + 1}`)}を削除">×</button>
      </div>
      <div class="ticket-fields">
        <div class="ticket-field">
          <label class="field-label" for="${priceId}">単価</label>
          <div class="field-wrap yen"><input id="${priceId}" data-ticket-id="${ticket.id}" data-kind="price" type="number" inputmode="numeric" min="0" step="1" value="${ticket.price || ""}" placeholder="0" aria-label="券種${index + 1}の単価"></div>
        </div>
        <span class="times" aria-hidden="true">×</span>
        <div class="ticket-field">
          <label class="field-label" for="${countId}">販売枚数</label>
          ${stepperHtml(countId, `券種${index + 1}の販売枚数`, `<input id="${countId}" data-ticket-id="${ticket.id}" data-kind="count" type="number" inputmode="numeric" min="0" step="1" value="${ticket.count || ""}" placeholder="0" aria-label="券種${index + 1}の販売枚数">`)}
        </div>
      </div>
    </article>`;
  }).join("");
}

function getCashState() {
  const cash = {};
  CASH_DENOMINATIONS.forEach((denomination) => { cash[denomination] = safeNumber(document.getElementById(`cash-${denomination}`).value); });
  return cash;
}

const getFloatAmount = () => safeNumber(floatInput.value);

// レジの表示は「未入力」と「0」を区別する（未入力の欄は照合に使わない）
const readOptionalNumber = (input) => (input.value === "" ? null : safeNumber(input.value));

/* レジの表示の項目の並びと表示・非表示（すべての集計で共通。この端末に保存） */

const POS_LAYOUT_KEY = "event-cash-ticket-pos-layout-v1";
const POS_LABELS = {
  total: "売上総額",
  items: "点数",
  cash: "現金（売上現金）",
  qr: "QRコード決済",
  card: "クレジットカード",
  drawer: "レジ金（準備金を含む）",
};

function readPosLayout() {
  const fallback = { order: [...POS_FIELDS], hidden: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(POS_LAYOUT_KEY));
    if (!saved || !Array.isArray(saved.order)) return fallback;
    // 知らない項目は除き、足りない項目は最後に足す
    const order = saved.order.filter((key, index) => POS_FIELDS.includes(key) && saved.order.indexOf(key) === index);
    POS_FIELDS.forEach((key) => { if (!order.includes(key)) order.push(key); });
    const hidden = Array.isArray(saved.hidden) ? saved.hidden.filter((key) => POS_FIELDS.includes(key)) : [];
    return { order, hidden };
  } catch (_) {
    return fallback;
  }
}

let posLayout = readPosLayout();

function savePosLayout() {
  try { localStorage.setItem(POS_LAYOUT_KEY, JSON.stringify(posLayout)); } catch (_) { /* 保存不可でも表示は変える */ }
}

const isPosHidden = (key) => posLayout.hidden.includes(key);

function applyPosLayout() {
  posLayout.order.forEach((key) => posGrid.append(posFieldElements[key]));
  POS_FIELDS.forEach((key) => { posFieldElements[key].hidden = isPosHidden(key); });
  const allHidden = posLayout.hidden.length >= POS_FIELDS.length;
  posGrid.hidden = allHidden;
  posEmpty.hidden = !allHidden;
}

// 保存用：入れた数字をそのまま（非表示の項目も残す）
function getPosValues() {
  return Object.fromEntries(POS_FIELDS.map((key) => [key, readOptionalNumber(posInputs[key])]));
}

// 照合用：非表示の項目は「未入力」として扱う
function getPosState() {
  return Object.fromEntries(POS_FIELDS.map((key) => [key, isPosHidden(key) ? null : readOptionalNumber(posInputs[key])]));
}

function clearPosInputs() {
  POS_FIELDS.forEach((key) => { posInputs[key].value = ""; });
}

/* ---- 集計（タブ）の保存と読み込み ----
   store = { version: 1, activeId, tallies: [{ id, name, data: { cash, float, tickets, pos }, members? }] }
   members があるのは合算の集計（足し合わせる集計の id。ふつうの集計だけ）。
   画面に出ているのは activeId の集計だけで、入力のたびにその集計の data を書き換えて保存する。 */

let store = null;

const activeTally = () => store.tallies.find((tally) => tally.id === store.activeId) || store.tallies[0];
const newTallyId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const cleanTallyName = (name, fallback) => String(name ?? "").trim().slice(0, MAX_TALLY_NAME_LENGTH) || fallback;

function nextTallyName() {
  const names = new Set(store.tallies.map((tally) => tally.name));
  let number = 1;
  while (names.has(`集計${number}`)) number += 1;
  return `集計${number}`;
}

function persistStore() {
  try { localStorage.setItem(TALLY_STORE_KEY, JSON.stringify(store)); } catch (_) { /* 保存不可でも計算は継続 */ }
}

function readFormData(cash = getCashState()) {
  return {
    cash,
    float: getFloatAmount(),
    tickets: tickets.map(({ name, price, count }) => ({ name, price, count })),
    pos: getPosValues(),
  };
}

function saveState(cash = getCashState()) {
  activeTally().data = readFormData(cash);
  persistStore();
}

function loadTallyIntoForm(data) {
  const state = data && typeof data === "object" ? data : {};
  CASH_DENOMINATIONS.forEach((denomination) => {
    document.getElementById(`cash-${denomination}`).value = safeNumber(state.cash?.[denomination]) || "";
  });
  floatInput.value = safeNumber(state.float) || "";
  POS_FIELDS.forEach((key) => {
    const value = state.pos?.[key];
    posInputs[key].value = value === null || value === undefined || value === "" ? "" : String(safeNumber(value));
  });
  if (Array.isArray(state.tickets)) {
    tickets = state.tickets.map((ticket) => newTicket(String(ticket?.name || ""), ticket?.price, ticket?.count));
  } else if (state.tickets && typeof state.tickets === "object") {
    // ごく初期の版の形式（A当日券・B当日券）
    tickets = Object.values(state.tickets).map((ticket, index) => newTicket(index === 0 ? "A当日券" : index === 1 ? "B当日券" : "", ticket?.price, ticket?.count));
  } else {
    tickets = [];
  }
  if (tickets.length === 0) tickets = [newTicket()];
  renderTickets();
}

function readStore() {
  try {
    const saved = JSON.parse(localStorage.getItem(TALLY_STORE_KEY));
    if (saved && Array.isArray(saved.tallies)) {
      const tallies = saved.tallies
        .filter((tally) => tally && typeof tally.id === "string")
        .slice(0, MAX_TALLIES)
        .map((tally, index) => ({
          id: tally.id,
          name: cleanTallyName(tally.name, `集計${index + 1}`),
          data: tally.data && typeof tally.data === "object" ? tally.data : {},
          ...(Array.isArray(tally.members) ? { members: tally.members } : {}),
        }));
      if (tallies.length > 0) {
        cleanMembers(tallies);
        const activeId = tallies.some((tally) => tally.id === saved.activeId) ? saved.activeId : tallies[0].id;
        return { version: 1, activeId, tallies };
      }
    }
  } catch (_) { /* 読めなければ作り直す */ }
  // 以前の版（集計が1つだけ）のデータは「集計1」として引き継ぐ
  let legacy = null;
  try { legacy = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (_) { legacy = null; }
  const first = { id: newTallyId(), name: "集計1", data: legacy && typeof legacy === "object" ? legacy : {} };
  return { version: 1, activeId: first.id, tallies: [first] };
}

function greatestCommonDivisor(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

// 1つの金種（券種）を count 枚数え違える「起こりにくさ」（小さいほど起こりやすい）。
// 1枚ずつのずれは、枚数が多いほど起こりにくい。10枚ずつの束（硬貨は50枚の棒金も）を
// まるごと数え違えることもあるので、束の数でも考えて、起こりやすいほうを使う
function countCost(count, rolls = false) {
  let cost = count - 1;
  if (count % 10 === 0) cost = Math.min(cost, BUNDLE_COST + count / 10 - 1);
  if (rolls && count % 50 === 0) cost = Math.min(cost, BUNDLE_COST + count / 50 - 1);
  return cost;
}

// 束や棒金で説明できるずれの補足（例：10枚の束2個分）
function bundleNote(count, rolls = false) {
  const cost = countCost(count, rolls);
  if (rolls && count % 50 === 0 && cost === BUNDLE_COST + count / 50 - 1) return `棒金（50枚）${count / 50}本分`;
  if (count % 10 === 0 && cost === BUNDLE_COST + count / 10 - 1) return `10枚の束${count / 10}個分`;
  return "";
}

// 候補：parts（金種・券種ごとのずれ）から、起こりにくさ（score）・枚数・間違えた種類の数をまとめる
function makeCandidate(parts, extra = {}) {
  return {
    parts,
    pieces: parts.reduce((sum, part) => sum + part.count, 0),
    mistakes: parts.length,
    score: parts.reduce((sum, part) => sum + MISTAKE_COST + part.cost, 0),
    ...extra,
  };
}

// 可能性の高い順：起こりにくさが小さい → 間違えた種類が少ない → ずれた枚数が少ない
const byLikelihood = (a, b) => a.score - b.score || a.mistakes - b.mistakes || a.pieces - b.pieces;

// 差額 target を券の単価の組み合わせで表す候補（入力の過不足）をすべて探し、
// rank の順で上位（MAX_LISTED_SUGGESTIONS 件）だけを残す。found は見つかった候補の数。
// limitToEntered が true（券を多く入力した側）のときは、入力済みの枚数を超える候補を出さない。
// 組み合わせが多すぎるときは途中で打ち切る（complete: false）
function findDifferenceSolutions(target, sourceTickets, limitToEntered, rank) {
  const usable = sourceTickets
    .filter((ticket) => ticket.price > 0 && (!limitToEntered || ticket.count > 0))
    .map((ticket) => ({ ...ticket, cap: limitToEntered ? ticket.count : Infinity }))
    .sort((a, b) => b.price - a.price);
  const none = { list: [], found: 0, complete: true };
  if (usable.length === 0) return none;
  const allGcd = usable.reduce((value, ticket) => greatestCommonDivisor(value, ticket.price), 0);
  if (target % allGcd !== 0) return none;

  const suffixGcd = new Array(usable.length);
  for (let index = usable.length - 1; index >= 0; index -= 1) {
    suffixGcd[index] = index === usable.length - 1 ? usable[index].price : greatestCommonDivisor(usable[index].price, suffixGcd[index + 1]);
  }

  // 候補が多いときも重くならないように、上位だけを持つ（ときどき並べ替えて、下位を捨てる）
  let best = [];
  let worst = null;
  let found = 0;
  const trim = () => {
    best.sort(rank);
    if (best.length > MAX_LISTED_SUGGESTIONS) best = best.slice(0, MAX_LISTED_SUGGESTIONS);
    worst = best.length === MAX_LISTED_SUGGESTIONS ? best[best.length - 1] : null;
  };
  const step = (count) => (count > 0 ? MISTAKE_COST + countCost(count) : 0);
  const counts = new Array(usable.length).fill(0);
  let visitedNodes = 0;
  function search(index, remaining, score, pieces, mistakes) {
    if (visitedNodes++ >= SEARCH_NODE_LIMIT) return;
    if (index === usable.length - 1) {
      if (remaining % usable[index].price !== 0) return;
      const lastCount = remaining / usable[index].price;
      if (lastCount > usable[index].cap) return;
      found += 1;
      const total = pieces + lastCount;
      const key = { kind: "entry", score: score + step(lastCount), pieces: total, mistakes: mistakes + (lastCount > 0 ? 1 : 0), net: total };
      if (worst && rank(key, worst) >= 0) return;
      counts[index] = lastCount;
      key.counts = counts.slice();
      counts[index] = 0;
      best.push(key);
      if (best.length >= MAX_LISTED_SUGGESTIONS * 2) trim();
      return;
    }
    const maxCount = Math.min(Math.floor(remaining / usable[index].price), usable[index].cap);
    for (let count = 0; count <= maxCount; count += 1) {
      const nextRemaining = remaining - count * usable[index].price;
      if (nextRemaining % suffixGcd[index + 1] !== 0) continue;
      counts[index] = count;
      search(index + 1, nextRemaining, score + step(count), pieces + count, mistakes + (count > 0 ? 1 : 0));
      if (visitedNodes >= SEARCH_NODE_LIMIT) break;
    }
    counts[index] = 0;
  }
  search(0, target, 0, 0, 0);
  trim();
  const list = best.map(({ counts: chosen, ...key }) => ({
    ...key,
    parts: usable.map((ticket, index) => ({ ticket, count: chosen[index], cost: countCost(chosen[index]) })).filter((part) => part.count > 0),
  }));
  return { list, found, complete: visitedNodes < SEARCH_NODE_LIMIT };
}

// 券種の取り違え：単価の違う券を count 枚、別の券種として入力した（合計の枚数は変わらない）。
// underEntered（当日券が売上より少ない）なら、高い券を安い券として入力している
function findTicketMixups(target, sourceTickets, underEntered) {
  const priced = sourceTickets.filter((ticket) => ticket.price > 0);
  const result = [];
  priced.forEach((actual) => {
    priced.forEach((entered) => {
      const gap = underEntered ? actual.price - entered.price : entered.price - actual.price;
      if (actual === entered || gap <= 0 || target % gap !== 0) return;
      const count = target / gap;
      // 入力した枚数より多くは取り違えられない
      if (count > entered.count) return;
      result.push(makeCandidate([{ ticket: entered, count, cost: countCost(count) }], { kind: "mixup", actual, entered, net: 0 }));
    });
  });
  return result;
}

const isCoin = (denomination) => denomination <= 500;
const cashPart = (denomination, count) => ({ denomination, count, cost: countCost(count, isCoin(denomination)) });
const pairCountOk = (count) => count <= PAIR_LOOSE_LIMIT || (count % 10 === 0 && count <= PAIR_BUNDLE_LIMIT);

// 現金の数え間違いの候補（可能性の高い順）。
// - 1つの金種で説明できるものはすべて（1,000枚まで）
// - 2つの金種にまたがるもの（どちらも同じ向きのずれ）は、それぞれバラで9枚まで、または10枚の束単位のもの
// 多く数えた（現金が多い）ときは、入力した枚数より多く数え違えることはないので出さない
function findCashCandidates(difference, cash) {
  const target = Math.abs(difference);
  const possible = (denomination, count) => count >= 1 && count <= MAX_MISCOUNT_PIECES && (difference < 0 || count <= cash[denomination]);
  const candidates = [];
  CASH_DENOMINATIONS.forEach((denomination, index) => {
    if (target % denomination === 0 && possible(denomination, target / denomination)) {
      candidates.push(makeCandidate([cashPart(denomination, target / denomination)]));
    }
    CASH_DENOMINATIONS.slice(index + 1).forEach((smaller) => {
      for (let count = 1; count <= PAIR_BUNDLE_LIMIT && count * denomination < target; count += 1) {
        if (!pairCountOk(count)) continue;
        const rest = target - count * denomination;
        if (rest % smaller !== 0) continue;
        const restCount = rest / smaller;
        if (!pairCountOk(restCount) || !possible(denomination, count) || !possible(smaller, restCount)) continue;
        candidates.push(makeCandidate([cashPart(denomination, count), cashPart(smaller, restCount)]));
      }
    });
  });
  return candidates.sort(byLikelihood);
}

const ticketNameHtml = (ticket) => escapeHtml(ticket.name.trim() || "名称未入力の券");

function ticketCandidateHtml(candidate, direction, matches) {
  if (candidate.kind === "mixup") {
    return `<li>${ticketNameHtml(candidate.actual)}${candidate.pieces.toLocaleString("ja-JP")}枚を、${ticketNameHtml(candidate.entered)}として入力している可能性<span class="suggestion-meta">合計の枚数は変わりません${matches ? "・点数とも合います" : ""}</span></li>`;
  }
  const details = candidate.parts.map(({ ticket, count }) => `${ticketNameHtml(ticket)}を${count.toLocaleString("ja-JP")}枚`).join("、");
  return `<li>${details}${direction}入力している可能性<span class="suggestion-meta">合計 ${candidate.pieces.toLocaleString("ja-JP")}枚・${candidate.mistakes}券種${matches ? "・点数の差とも合います" : ""}</span></li>`;
}

function cashCandidateHtml(candidate, direction) {
  const [first, second] = candidate.parts;
  const name = (part) => denominationName(part.denomination);
  const count = (part) => part.count.toLocaleString("ja-JP");
  const notes = candidate.parts
    .map((part) => ({ part, note: bundleNote(part.count, isCoin(part.denomination)) }))
    .filter(({ note }) => note)
    .map(({ part, note }) => (second ? `${name(part)}${count(part)}枚は${note}` : note));
  const title = second
    ? `${name(first)}${count(first)}枚と${name(second)}${count(second)}枚を${direction}数えている可能性`
    : `${name(first)}を${count(first)}枚${direction}数えている可能性`;
  const recount = second ? `${name(first)}と${name(second)}の枚数を数え直してください` : `${name(first)}の枚数を数え直してください`;
  return `<li>${title}<span class="suggestion-meta">${notes.length ? `${notes.join("、")}。` : ""}${recount}</span></li>`;
}

const suggestionGroups = {
  ticket: { list: suggestionsList, more: ticketSuggestionsMore, note: ticketSuggestionsNote },
  cash: { list: cashSuggestionsList, more: cashSuggestionsMore, note: cashSuggestionsNote },
};
const suggestionsExpanded = { ticket: false, cash: false };

// 候補は可能性の高い順に、まず上位だけ見せる。「残りN件も表示」で上限まで並べる。
// found：見つかった候補の数（上位だけを受け取ったときは、それより多い）
function renderSuggestionGroup(key, candidates, renderItem, { found = candidates.length, complete = true } = {}) {
  const { list, more, note } = suggestionGroups[key];
  const expanded = suggestionsExpanded[key];
  const listed = candidates.slice(0, MAX_LISTED_SUGGESTIONS);
  list.innerHTML = (expanded ? listed : listed.slice(0, SUGGESTION_PREVIEW)).map(renderItem).join("");
  const rest = listed.length - SUGGESTION_PREVIEW;
  more.hidden = rest <= 0;
  more.textContent = expanded ? `上位${SUGGESTION_PREVIEW}件だけ表示` : `残り${rest.toLocaleString("ja-JP")}件も表示`;
  more.setAttribute("aria-expanded", String(expanded && rest > 0));
  const notes = [];
  if (found > listed.length) notes.push(`全${found.toLocaleString("ja-JP")}件のうち、可能性の高い${listed.length}件までを表示しています。`);
  if (!complete) notes.push("組み合わせが多いため、すべては探しきれていません。");
  note.textContent = notes.join("");
  note.hidden = notes.length === 0 || (!expanded && rest > 0);
}

Object.entries(suggestionGroups).forEach(([key, { more }]) => {
  more.addEventListener("click", () => {
    suggestionsExpanded[key] = !suggestionsExpanded[key];
    calculate({ shouldSave: false });
    // 閉じたときは、ボタンが画面から外れないようにする
    if (!suggestionsExpanded[key]) more.scrollIntoView({ block: "nearest" });
  });
});

// 入力ずれの候補。
// - registerDiff: 手元の現金 − レジ金（レジの表示）。レジの表示が未入力なら null
// - salesDiff:    売上合計（売上現金＋QR＋クレカ）− 当日券売上合計。当日券が未設定なら null
// レジと比べられるときは、差額を「現金の過不足（registerDiff）」と
// 「当日券とレジの売上の差（salesDiff − registerDiff）」に分けて、それぞれの原因を探す。
// - floatGap:     （レジ金 − レジの現金）− 釣り銭準備金。レジ側の準備金と入力した準備金の違い
// - ticketList:   照合に使う当日券（合算では、合算に入力した券と各集計で入力した券をまとめたもの）
// - combined:     合算のとき { members, floatWho }。現金の数え間違いはそれぞれの集計の画面で探すので、
//                 ここでは当日券の入力ずれだけを探し、現金がずれている集計を知らせる
function showSuggestions({ registerDiff, salesDiff, cash, itemsDiff, floatGap = 0, registerFloat = null, ticketList = tickets, combined = null }) {
  const registerKnown = registerDiff !== null;
  const cashBase = registerKnown ? registerDiff : (salesDiff ?? 0);
  // 当日券と売上が合っているときは、当日券側の候補は出さない（レジの打ち間違いの可能性が高い）
  const rawTicketBase = !salesDiff ? 0 : registerKnown ? salesDiff - registerDiff : salesDiff;
  // 当日券との差がちょうど準備金の入力の違いと同じなら、原因は準備金の入力なので券の候補は出さない
  const explainedByFloat = floatGap !== 0 && rawTicketBase === floatGap;
  const ticketBase = explainedByFloat ? 0 : rawTicketBase;
  const offMembers = combined ? combined.members.filter((member) => member.figures.registerDiff) : [];
  const floatWho = combined ? combined.floatWho : "";
  const visible = cashBase !== 0 || (salesDiff ?? 0) !== 0 || offMembers.length > 0;
  suggestionsCard.hidden = !visible;
  if (!visible) {
    // すべて合ったら、次にずれたときはまた上位だけから見せる
    suggestionsExpanded.ticket = false;
    suggestionsExpanded.cash = false;
    return { cashCount: 0, ticketCount: 0, explained: false };
  }

  const underEntered = ticketBase > 0;
  // レジの点数の差と合う候補を先に並べる（入力の過不足は枚数がずれ、取り違えは枚数が変わらない）
  const matchesItems = (candidate) => itemsDiff !== null && itemsDiff === (underEntered ? candidate.net : -candidate.net);
  const rankTickets = (a, b) => Number(matchesItems(b)) - Number(matchesItems(a)) || byLikelihood(a, b);
  const entry = ticketBase ? findDifferenceSolutions(Math.abs(ticketBase), ticketList, !underEntered, rankTickets) : { list: [], found: 0, complete: true };
  const mixups = ticketBase ? findTicketMixups(Math.abs(ticketBase), ticketList, underEntered) : [];
  const ticketCandidates = [...entry.list, ...mixups].sort(rankTickets);
  const ticketFound = entry.found + mixups.length;
  const cashCandidates = cashBase && !combined ? findCashCandidates(cashBase, cash) : [];
  const ticketDirection = underEntered ? "少なく" : "多く";
  const cashDirection = cashBase > 0 ? "多く" : "少なく";
  const total = ticketFound + cashCandidates.length;
  // 合算で、売上との差が現金のずれだけで説明できるとき（現金の候補は、それぞれの集計の画面にある）
  const cashElsewhere = Boolean(combined) && ticketBase === 0 && offMembers.length > 0;
  const floatLead = () => `当日券との差${formatYen(Math.abs(floatGap))}は、${floatWho}釣り銭準備金の入力（${formatYen(registerFloat - floatGap)}）がレジ（${formatYen(registerFloat)}）と違うためです。準備金を確認してください。`;

  let lead;
  if (combined) {
    lead = combinedSuggestionsLead({ salesDiff, ticketBase, registerKnown, explainedByFloat, floatLead, members: combined.members, offMembers });
  } else if (explainedByFloat) {
    lead = `${registerDiff ? `現金の過不足が${formatYen(Math.abs(registerDiff))}あります。` : ""}${floatLead()}`;
  } else if (!registerKnown) {
    lead = `${formatYen(Math.abs(salesDiff))}の差額について、考えられる原因の候補です。`;
  } else if (salesDiff === null) {
    lead = `レジの表示と手元の現金が${formatYen(Math.abs(registerDiff))}ずれています。考えられる原因の候補です。`;
  } else if (registerDiff === 0) {
    lead = "レジと手元の現金は合っています。当日券の枚数か、レジの打ち間違いを確認してください。";
  } else if (salesDiff === 0) {
    lead = `当日券と売上は合っていますが、レジの表示と手元の現金が${formatYen(Math.abs(registerDiff))}ずれています。レジの打ち間違いか、現金の数え間違いを確認してください。`;
  } else if (ticketBase === 0) {
    lead = `当日券とレジの売上は合っています。差額${formatYen(Math.abs(registerDiff))}は現金の過不足です。`;
  } else {
    lead = `現金の過不足が${formatYen(Math.abs(registerDiff))}、当日券とレジの売上の差が${formatYen(Math.abs(ticketBase))}あります。`;
  }
  if (floatGap !== 0 && ticketBase !== 0) lead += `${floatWho}釣り銭準備金がレジの表示と合っていない点も確認してください。`;
  if (ticketBase !== 0 && itemsDiff === 0) lead += mixups.length ? "点数は合っているので、単価の違う券と取り違えて入力した可能性が高いです。" : "点数は合っているので、単価の違う券の打ち間違いも考えられます。";
  if (offMembers.length) lead += `現金の数え間違いの候補は、${quoteNames(offMembers.map((member) => member.tally))}の画面で確認できます。`;
  suggestionsLead.textContent = lead;
  suggestionsCount.textContent = total ? `全${total.toLocaleString("ja-JP")}件${entry.complete ? "" : "以上"}` : explainedByFloat || cashElsewhere ? "" : "候補なし";

  ticketSuggestions.hidden = ticketCandidates.length === 0;
  renderSuggestionGroup("ticket", ticketCandidates, (candidate) => ticketCandidateHtml(candidate, ticketDirection, matchesItems(candidate)), { found: ticketFound, complete: entry.complete });
  cashSuggestions.hidden = cashCandidates.length === 0;
  renderSuggestionGroup("cash", cashCandidates, (candidate) => cashCandidateHtml(candidate, cashDirection));

  suggestionsEmpty.hidden = total > 0 || explainedByFloat || cashElsewhere;
  if (!suggestionsEmpty.hidden) {
    if (combined) {
      suggestionsEmpty.textContent = "この差額に合う当日券の入力ずれは見つかりませんでした。単価と枚数、それぞれの集計の釣り銭準備金・レジの表示を確認してください。";
    } else {
      suggestionsEmpty.textContent = ticketList.some((ticket) => ticket.price > 0)
        ? "この差額に合う候補は見つかりませんでした。単価・現金の枚数・釣り銭準備金・レジの表示を確認してください。"
        : "この差額に合う現金の数え間違いは見つかりませんでした。券種の単価を入力すると、当日券の入力ずれも探せます。";
    }
  }
  return { cashCount: cashCandidates.length, ticketCount: ticketCandidates.length, explained: explainedByFloat || cashElsewhere };
}

// 合算の候補の説明：まず当日券とレジの売上の関係、次に現金がずれている集計
function combinedSuggestionsLead({ salesDiff, ticketBase, registerKnown, explainedByFloat, floatLead, members, offMembers }) {
  let lead = "";
  if (explainedByFloat) {
    lead = floatLead();
  } else if (salesDiff === null) {
    lead = "";
  } else if (ticketBase === 0) {
    lead = salesDiff === 0 ? "当日券と売上は合っています。" : `当日券とレジの売上は合っています。売上との差${formatYen(Math.abs(salesDiff))}は、現金の過不足によるものです。`;
  } else if (registerKnown) {
    lead = `当日券とレジの売上の差が${formatYen(Math.abs(ticketBase))}あります。`;
  } else {
    const unknown = members.filter((member) => member.figures.registerDiff === null);
    lead = `${formatYen(Math.abs(salesDiff))}の差額について、当日券の入力ずれの候補です。`;
    if (unknown.length) lead += `${quoteNames(unknown.map((member) => member.tally))}のレジ金が未入力なので、現金の過不足が含まれているかもしれません。`;
  }
  if (offMembers.length) {
    lead += `${offMembers.map(({ tally, figures }) => `「${tally.name}」は手元の現金がレジより${formatYen(Math.abs(figures.registerDiff))}${figures.registerDiff > 0 ? "多く" : "少なく"}`).join("、")}なっています。`;
  }
  return lead;
}

// レジの表示どうしの食い違い（入力ミスの可能性）を知らせる
function renderPosSummary(pos, floatAmount) {
  let sumText = "";
  let sumOk = false;
  if (pos.total !== null && pos.cash !== null) {
    const sum = pos.cash + (pos.qr ?? 0) + (pos.card ?? 0);
    sumOk = sum === pos.total;
    sumText = sumOk
      ? `✓ 内訳（現金＋QR＋クレカ）の合計${formatYen(sum)}が売上総額と一致しています`
      : `内訳（現金＋QR＋クレカ）の合計${formatYen(sum)}が、売上総額と${formatYen(Math.abs(sum - pos.total))}ずれています。入力を確認してください。`;
  }
  let floatText = "";
  if (pos.drawer !== null && pos.cash !== null && pos.drawer - pos.cash !== floatAmount) {
    floatText = `レジ金から現金を引いた額（${formatYen(pos.drawer - pos.cash)}）が、釣り銭準備金（${formatYen(floatAmount)}）と合いません。準備金の入力や、レジの入金・出金を確認してください。`;
  }
  posSumLine.textContent = sumText;
  posSumLine.className = sumOk ? "is-ok" : "is-warning";
  posSumLine.hidden = !sumText;
  posFloatLine.textContent = floatText;
  posFloatLine.hidden = !floatText;
  posSummary.hidden = !sumText && !floatText;
}

function setCheckState(check, state, text) {
  check.card.classList.remove("is-pending", "is-match", "is-combination", "is-no-combination");
  check.card.classList.add(`is-${state}`);
  check.icon.textContent = state === "match" ? "✓" : state === "pending" ? "–" : "⚠";
  check.message.textContent = text;
  check.figures.hidden = state === "pending";
}

/* ---- 合算（受付1・受付2 のように別々に数えた集計を足して、当日券とまとめて照合する） ----
   現金・釣り銭準備金・レジの表示は、合算する集計に保存してある数字を足して使う。
   当日券は合算の集計に入力する（各集計に入力した枚数があれば、それも足す）。
   合算に入っている集計では「レジと手元の現金」だけを照合し、当日券との照合は合算で行う。 */

const isCombined = (tally) => Boolean(tally) && Array.isArray(tally.members);
const normalTallies = () => store.tallies.filter((tally) => !isCombined(tally));
const memberTallies = (tally) => (isCombined(tally) ? tally.members.map((id) => store.tallies.find((item) => item.id === id)).filter(Boolean) : []);
const combinedParents = (tally) => store.tallies.filter((item) => isCombined(item) && item.members.includes(tally.id));
const quoteNames = (list) => list.map((tally) => `「${tally.name}」`).join("");

// 合算に入れられるのは、ふつうの集計だけ（なくなった集計・合算・重複は外す）
function cleanMembers(tallies) {
  const normalIds = new Set(tallies.filter((tally) => !isCombined(tally)).map((tally) => tally.id));
  tallies.forEach((tally) => {
    if (isCombined(tally)) tally.members = [...new Set(tally.members)].filter((id) => typeof id === "string" && normalIds.has(id));
  });
}

// 照合に使う数字：画面の入力から
const formSource = () => ({ cash: getCashState(), float: getFloatAmount(), tickets, pos: getPosState() });

// 照合に使う数字：保存してある集計のデータから（レジの表示で非表示の項目は未入力として扱う）
function tallySource(data) {
  const state = data && typeof data === "object" ? data : {};
  return {
    cash: Object.fromEntries(CASH_DENOMINATIONS.map((denomination) => [denomination, safeNumber(state.cash?.[denomination])])),
    float: safeNumber(state.float),
    tickets: Array.isArray(state.tickets)
      ? state.tickets.map((ticket) => ({ name: String(ticket?.name || ""), price: safeNumber(ticket?.price), count: safeNumber(ticket?.count) }))
      : [],
    pos: Object.fromEntries(POS_FIELDS.map((key) => {
      const value = state.pos?.[key];
      return [key, isPosHidden(key) || value === null || value === undefined || value === "" ? null : safeNumber(value)];
    })),
  };
}

// 現金・当日券・レジの表示から、照合の数字を出す
function computeFigures({ cash, float: floatAmount, tickets: list, pos }) {
  const cashTotal = CASH_DENOMINATIONS.reduce((sum, denomination) => sum + denomination * cash[denomination], 0);
  let ticketTotal = 0;
  let ticketCount = 0;
  list.forEach((ticket) => {
    ticketTotal += ticket.price * ticket.count;
    ticketCount += ticket.count;
  });
  // レジ金（未入力なら 準備金＋レジの現金）と比べる
  const expectedDrawer = pos.drawer !== null ? pos.drawer : pos.cash !== null ? floatAmount + pos.cash : null;
  const registerFloat = pos.drawer !== null && pos.cash !== null ? pos.drawer - pos.cash : null;
  return {
    cashTotal,
    floatAmount,
    salesCash: cashTotal - floatAmount,
    ticketTotal,
    ticketCount,
    expectedDrawer,
    registerDiff: expectedDrawer === null ? null : cashTotal - expectedDrawer,
    registerFloat,
    floatGap: registerFloat === null ? 0 : registerFloat - floatAmount,
  };
}

// 同じ券名・単価の券はまとめる
function mergeTickets(list) {
  const merged = [];
  list.forEach((ticket) => {
    const same = merged.find((item) => item.name.trim() === ticket.name.trim() && item.price === ticket.price);
    if (same) same.count += ticket.count;
    else merged.push({ name: ticket.name, price: ticket.price, count: ticket.count });
  });
  return merged;
}

// 合算の数字：合算する集計の数字を足す。当日券は、合算に入力した券（画面の券）に各集計の券を足す
function combinedSource(tally) {
  const members = memberTallies(tally).map((member) => {
    const source = tallySource(member.data);
    return { tally: member, source, figures: computeFigures(source) };
  });
  const sources = members.map((member) => member.source);
  const pos = Object.fromEntries(POS_FIELDS.map((key) => {
    const values = sources.map((source) => source.pos[key]);
    if (values.every((value) => value === null)) return [key, null];
    if (OPTIONAL_POS_FIELDS.includes(key)) return [key, values.reduce((sum, value) => sum + (value ?? 0), 0)];
    return [key, values.some((value) => value === null) ? null : values.reduce((sum, value) => sum + value, 0)];
  }));
  const memberTickets = sources.flatMap((source) => source.tickets.filter((ticket) => ticket.count > 0));
  return {
    cash: Object.fromEntries(CASH_DENOMINATIONS.map((denomination) => [denomination, sources.reduce((sum, source) => sum + source.cash[denomination], 0)])),
    float: sources.reduce((sum, source) => sum + source.float, 0),
    tickets: mergeTickets([...tickets, ...memberTickets]),
    pos,
    members,
    memberTickets,
  };
}

// 合算の内訳：足した数字と、集計ごとの数字（未入力の欄も分かるように）
function renderCombinedCard({ members, float: floatTotal, pos }) {
  combinedLead.textContent = members.length
    ? `${members.map((member) => `「${member.tally.name}」`).join("と")}の現金とレジの表示を足して、当日券とまとめて照合します。現金とレジの表示はそれぞれの集計で入力し、当日券はこの下に入力してください。`
    : "合算する集計がありません。「選び直す」で選んでください。";
  const itemsText = (value) => `${value.toLocaleString("ja-JP")}点`;
  const rows = members.length === 0 ? [] : [
    { label: "手元の現金", values: members.map((member) => member.figures.cashTotal), total: members.reduce((sum, member) => sum + member.figures.cashTotal, 0), format: formatYen },
    { label: "釣り銭準備金", values: members.map((member) => member.source.float), total: floatTotal, format: formatYen },
    ...posLayout.order.filter((key) => !isPosHidden(key)).map((key) => ({
      label: POS_LABELS[key],
      values: members.map((member) => member.source.pos[key]),
      total: pos[key],
      format: key === "items" ? itemsText : formatYen,
    })),
  ];
  combinedFigures.innerHTML = rows.map(({ label, values, total, format }) => {
    const missing = total === null;
    const totalText = !missing ? format(total) : values.every((value) => value === null) ? "未入力" : "未入力あり";
    const parts = members.map((member, index) => `${escapeHtml(member.tally.name)} ${values[index] === null ? "未入力" : format(values[index])}`).join(" ／ ");
    return `
    <div class="combined-row">
      <dt>${escapeHtml(label)}</dt>
      <dd class="combined-total${missing ? " is-missing" : ""}">${totalText}</dd>
      <dd class="combined-parts">${parts}</dd>
    </div>`;
  }).join("");
}

// 合算の集計では、現金集計とレジの表示の代わりに合算の内訳を出す。当日券集計の上には、合算のお知らせを出す
function renderTallyMode(combinedMode, source, parents) {
  combinedSection.hidden = !combinedMode;
  cashSection.hidden = combinedMode;
  posSection.hidden = combinedMode;
  suggestionsStep.textContent = combinedMode ? "03" : "04";
  let note = "";
  if (combinedMode) {
    renderCombinedCard(source);
    const contributed = source.members.filter((member) => member.source.tickets.some((ticket) => ticket.count > 0));
    if (contributed.length) {
      const count = source.memberTickets.reduce((sum, ticket) => sum + ticket.count, 0);
      const amount = source.memberTickets.reduce((sum, ticket) => sum + ticket.price * ticket.count, 0);
      note = `${quoteNames(contributed.map((member) => member.tally))}に入力した当日券（${count.toLocaleString("ja-JP")}枚・${formatYen(amount)}）も足しています。`;
    }
  } else if (parents.length) {
    note = `当日券は${quoteNames(parents)}にまとめて入力します。ここに入れた枚数も、合算に足されます。`;
  }
  ticketCombinedNote.textContent = note;
  ticketCombinedNote.hidden = !note;
}

// 合算の「レジと手元の現金」：集計ごとに照合した結果をまとめて知らせる（ずれが打ち消し合っても見落とさない）
function renderCombinedRegister(members) {
  const off = members.filter((member) => member.figures.registerDiff);
  const unknown = members.filter((member) => member.figures.registerDiff === null);
  if (members.length === 0) {
    setCheckState(registerCheck, "pending", "合算する集計を選ぶと照合します");
  } else if (off.length) {
    const explainable = off.every((member) => findCashCandidates(member.figures.registerDiff, member.source.cash).length > 0);
    const text = off.map(({ tally, figures }) => `「${tally.name}」の現金がレジより${formatYen(Math.abs(figures.registerDiff))}${figures.registerDiff > 0 ? "多い" : "少ない"}`).join("、");
    setCheckState(registerCheck, explainable ? "combination" : "no-combination", unknown.length ? `${text}（${quoteNames(unknown.map((member) => member.tally))}は未入力）` : text);
  } else if (unknown.length) {
    setCheckState(registerCheck, "pending", `${quoteNames(unknown.map((member) => member.tally))}のレジ金を入力すると照合します`);
  } else {
    setCheckState(registerCheck, "match", `${quoteNames(members.map((member) => member.tally))}とも、レジと手元の現金が一致しています`);
  }
  registerCheck.figures.hidden = true;
}

function calculate({ shouldSave = true } = {}) {
  const active = activeTally();
  const combinedMode = isCombined(active);
  const source = combinedMode ? combinedSource(active) : formSource();
  const members = combinedMode ? source.members : [];
  // 合算に入っている集計では、当日券との照合は合算の集計で行う
  const parents = combinedMode ? [] : combinedParents(active);
  const deferred = parents.length > 0;
  const { cash, pos } = source;
  const figures = computeFigures(source);
  const { cashTotal, floatAmount, salesCash, ticketTotal, ticketCount } = figures;
  renderTallyMode(combinedMode, source, parents);

  if (!combinedMode) {
    CASH_DENOMINATIONS.forEach((denomination) => {
      const subtotal = denomination * cash[denomination];
      const subtotalElement = document.getElementById(`cash-subtotal-${denomination}`);
      subtotalElement.textContent = formatYen(subtotal);
      subtotalElement.classList.toggle("is-zero", subtotal === 0);
    });
  }

  cashTotalLabel.textContent = floatAmount > 0 ? "売上現金" : "現金合計";
  cashTotalElement.textContent = formatYen(salesCash);
  cashBreakdown.hidden = floatAmount === 0;
  cashGrossElement.textContent = formatYen(cashTotal);
  floatTotalElement.textContent = formatYen(floatAmount);

  // 画面の券種の小計。合計は、合算なら各集計に入力した券も含める
  tickets.forEach((ticket) => {
    document.getElementById(`ticket-subtotal-${ticket.id}`).textContent = formatYen(ticket.price * ticket.count);
  });
  ticketTotalElement.textContent = formatYen(ticketTotal);

  if (combinedMode) posSummary.hidden = true;
  else renderPosSummary(pos, floatAmount);

  // レジと手元の現金：レジ金（未入力なら 準備金＋レジの現金）と、数えた現金
  let { registerDiff, floatGap, registerFloat } = figures;
  let floatWho = "";
  if (combinedMode) {
    // 合算では、集計ごとに照合した差を足す（どれかのレジの表示が未入力なら比べない）
    registerDiff = members.length > 0 && members.every((member) => member.figures.registerDiff !== null)
      ? members.reduce((sum, member) => sum + member.figures.registerDiff, 0)
      : null;
    const floatMembers = members.filter((member) => member.figures.floatGap !== 0);
    floatGap = floatMembers.reduce((sum, member) => sum + member.figures.floatGap, 0);
    registerFloat = floatMembers.length ? floatMembers.reduce((sum, member) => sum + member.figures.registerFloat, 0) : null;
    floatWho = floatMembers.length ? `${quoteNames(floatMembers.map((member) => member.tally))}の` : "";
  } else {
    registerExpectedLabel.textContent = pos.drawer !== null ? "レジ金（レジの表示）" : "準備金＋現金（レジの表示）";
    registerExpectedElement.textContent = figures.expectedDrawer === null ? "未入力" : formatYen(figures.expectedDrawer);
    registerCountedElement.textContent = formatYen(cashTotal);
    registerDiffElement.textContent = registerDiff === null ? "—" : formatYen(Math.abs(registerDiff));
  }

  // 売上と当日券：売上現金（数えた額）＋QR＋クレカ と、当日券売上合計
  const ticketList = source.tickets;
  const ticketsReady = ticketList.some((ticket) => ticket.price > 0);
  const salesTotal = salesCash + (pos.qr ?? 0) + (pos.card ?? 0);
  const salesDiff = ticketsReady && !deferred && (!combinedMode || members.length > 0) ? salesTotal - ticketTotal : null;
  const breakdown = [`売上現金 ${formatYen(salesCash)}`];
  if (pos.qr !== null) breakdown.push(`QR ${formatYen(pos.qr)}`);
  if (pos.card !== null) breakdown.push(`クレカ ${formatYen(pos.card)}`);
  salesBreakdownElement.textContent = breakdown.join(" ＋ ");
  salesTotalElement.textContent = formatYen(salesTotal);
  salesTicketsElement.textContent = formatYen(ticketTotal);
  salesDiffElement.textContent = salesDiff === null ? "—" : formatYen(Math.abs(salesDiff));
  const itemsDiff = pos.items === null || deferred ? null : pos.items - ticketCount;
  itemsRow.hidden = itemsDiff === null;
  if (itemsDiff !== null) {
    itemsValueElement.textContent = `${pos.items.toLocaleString("ja-JP")}点 ／ ${ticketCount.toLocaleString("ja-JP")}枚${itemsDiff === 0 ? "（一致）" : `（${Math.abs(itemsDiff).toLocaleString("ja-JP")}枚ずれ）`}`;
  }

  const found = showSuggestions({ registerDiff, salesDiff, cash, itemsDiff, floatGap, registerFloat, ticketList, combined: combinedMode ? { members, floatWho } : null });

  if (combinedMode) {
    renderCombinedRegister(members);
  } else if (registerDiff === null) {
    setCheckState(registerCheck, "pending", "レジ金を入力すると照合します");
  } else if (registerDiff === 0) {
    setCheckState(registerCheck, "match", "レジと手元の現金が一致しています");
  } else {
    setCheckState(registerCheck, found.cashCount > 0 ? "combination" : "no-combination",
      `手元の現金がレジより${formatYen(Math.abs(registerDiff))}${registerDiff > 0 ? "多い" : "少ない"}`);
  }

  if (deferred) {
    setCheckState(salesCheck, "pending", `当日券との照合は${quoteNames(parents)}で行います`);
  } else if (salesDiff === null) {
    setCheckState(salesCheck, "pending", combinedMode && members.length === 0 ? "合算する集計を選ぶと照合します" : "当日券の単価を入力すると照合します");
  } else if (salesDiff === 0) {
    setCheckState(salesCheck, "match", "売上と当日券が一致しています");
  } else {
    setCheckState(salesCheck, found.cashCount + found.ticketCount > 0 || found.explained ? "combination" : "no-combination",
      `売上が当日券より${formatYen(Math.abs(salesDiff))}${salesDiff > 0 ? "多い" : "少ない"}`);
  }

  // 合算の集計に保存するのは当日券だけ（現金とレジの欄は空のまま）
  if (shouldSave) saveState(combinedMode ? undefined : cash);
}

function normalizeNumberInput(input) {
  if (input.value !== "" && safeNumber(input.value) !== Number(input.value)) input.value = safeNumber(input.value);
}

createCashRows();
store = readStore();
try {
  // 新しい形式で保存できたときだけ、以前の版のデータを消す
  localStorage.setItem(TALLY_STORE_KEY, JSON.stringify(store));
  localStorage.removeItem(STORAGE_KEY);
} catch (_) { /* 保存不可でも計算は継続 */ }
loadTallyIntoForm(activeTally().data);
applyPosLayout();
calculate({ shouldSave: false });

document.addEventListener("input", (event) => {
  const input = event.target;
  // シート（名前の入力など）の欄は集計の入力ではないので、計算し直さない
  if (!(input instanceof HTMLInputElement) || input.closest(".sheet-scrim")) return;
  if (input.type === "number") normalizeNumberInput(input);
  if (input.dataset.ticketId) {
    const ticket = tickets.find((item) => item.id === input.dataset.ticketId);
    if (ticket) ticket[input.dataset.kind] = input.dataset.kind === "name" ? input.value : safeNumber(input.value);
  }
  calculate();
});

document.addEventListener("focusin", (event) => {
  if (event.target instanceof HTMLInputElement && event.target.type === "number") event.target.select();
});

/* ---- ＋／− ボタン（タップで1枚、長押しで連続） ---- */

function applyStep(button) {
  const input = document.getElementById(button.dataset.target);
  if (!input) return false;
  const current = safeNumber(input.value);
  const next = Math.max(0, current + Number(button.dataset.step));
  if (next === current) return false;
  input.value = next === 0 ? "" : String(next);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}

const stepButtonFrom = (target) => (target instanceof Element ? target.closest("[data-step]") : null);
let holdTimer = 0;
let repeatTimer = 0;
let suppressNextClick = false;

function stopHold() {
  window.clearTimeout(holdTimer);
  window.clearInterval(repeatTimer);
  holdTimer = 0;
  repeatTimer = 0;
}

document.addEventListener("pointerdown", (event) => {
  const button = stepButtonFrom(event.target);
  if (!button || (event.pointerType === "mouse" && event.button !== 0)) return;
  stopHold();
  suppressNextClick = false;
  holdTimer = window.setTimeout(() => {
    suppressNextClick = true;
    if (!applyStep(button)) return;
    repeatTimer = window.setInterval(() => { if (!applyStep(button)) stopHold(); }, HOLD_INTERVAL_MS);
  }, HOLD_DELAY_MS);
});
["pointerup", "pointercancel"].forEach((type) => document.addEventListener(type, stopHold));
document.addEventListener("pointerout", (event) => { if (stepButtonFrom(event.target)) stopHold(); });
document.addEventListener("contextmenu", (event) => { if (stepButtonFrom(event.target)) event.preventDefault(); });

// タップ（スクロールではなく指を離したとき）で1枚増減する。長押しで連続した直後のクリックは無視する
document.addEventListener("click", (event) => {
  const button = stepButtonFrom(event.target);
  if (!button) return;
  if (suppressNextClick) {
    suppressNextClick = false;
    return;
  }
  applyStep(button);
});

addTicketButton.addEventListener("click", () => {
  const ticket = newTicket();
  tickets.push(ticket);
  renderTickets();
  calculate();
  document.querySelector(`[data-ticket-id="${ticket.id}"][data-kind="name"]`).focus();
});

/* ---- 券種の削除（入力がある行は確認してから） ---- */

let pendingRemoveTicketId = null;
const ticketHasInput = (ticket) => Boolean(ticket.name.trim()) || ticket.price > 0 || ticket.count > 0;
const ticketLabel = (ticket) => ticket.name.trim() || `券種${tickets.indexOf(ticket) + 1}`;

function removeTicket(id) {
  tickets = tickets.filter((ticket) => ticket.id !== id);
  if (tickets.length === 0) tickets.push(newTicket());
  renderTickets();
  calculate();
}

ticketRows.addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-ticket]");
  if (!button) return;
  const ticket = tickets.find((item) => item.id === button.dataset.removeTicket);
  if (!ticket) return;
  // 何も入力していない行は、確認せずにそのまま消す
  if (!ticketHasInput(ticket)) {
    removeTicket(ticket.id);
    return;
  }
  pendingRemoveTicketId = ticket.id;
  removeTicketTitle.textContent = `「${ticketLabel(ticket)}」を削除しますか？`;
  removeTicketPreview.innerHTML = [
    ["単価", formatYen(ticket.price), ""],
    ["販売枚数", `${ticket.count.toLocaleString("ja-JP")}枚`, ""],
    ["小計", formatYen(ticket.price * ticket.count), "is-total"],
  ].map(([label, value, className]) => `<li class="${className}"><span>${label}</span><span>${value}</span></li>`).join("");
  openSheet(removeTicketSheet, {
    focus: removeTicketCancelButton,
    onDismiss: () => { pendingRemoveTicketId = null; },
  });
});

removeTicketConfirmButton.addEventListener("click", () => {
  const ticket = tickets.find((item) => item.id === pendingRemoveTicketId);
  pendingRemoveTicketId = null;
  closeSheet({ dismissed: false, restoreFocus: false });
  if (!ticket) return;
  const label = ticketLabel(ticket);
  removeTicket(ticket.id);
  showToast(`「${label}」を削除しました`);
  addTicketButton.focus({ preventScroll: true });
});

removeTicketCancelButton.addEventListener("click", () => closeSheet());

/* ---- シート（リセット・共有・読み込み）の開閉 ---- */

let activeSheet = null;
let activeSheetOptions = {};
let sheetReturnFocus = null;

// options.returnFocus: 閉じたあとにフォーカスを戻す先（メニューから開いたシートはメニューボタンへ）
function openSheet(sheet, options = {}) {
  if (activeSheet) closeSheet({ restoreFocus: false });
  const focused = document.activeElement;
  sheetReturnFocus = options.returnFocus || (focused instanceof HTMLElement && focused !== document.body ? focused : null);
  // 出ているお知らせがシートのボタンに重ならないように消す
  window.clearTimeout(toastTimer);
  toast.hidden = true;
  activeSheet = sheet;
  activeSheetOptions = options;
  sheet.hidden = false;
  const target = options.focus || sheet.querySelector("button:not([hidden])");
  if (target) target.focus({ preventScroll: true });
}

// dismissed: キャンセル・背景タップ・Esc で閉じたとき true
function closeSheet({ dismissed = true, restoreFocus = true } = {}) {
  if (!activeSheet) return;
  const { onDismiss } = activeSheetOptions;
  activeSheet.hidden = true;
  activeSheet = null;
  activeSheetOptions = {};
  if (dismissed && onDismiss) onDismiss();
  if (restoreFocus && sheetReturnFocus && document.contains(sheetReturnFocus)) sheetReturnFocus.focus({ preventScroll: true });
  sheetReturnFocus = null;
}

document.querySelectorAll(".sheet-scrim").forEach((scrim) => {
  scrim.addEventListener("click", (event) => {
    if (event.target === scrim) closeSheet();
  });
});

document.addEventListener("keydown", (event) => {
  if (!activeSheet) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeSheet();
    return;
  }
  if (event.key !== "Tab") return;
  const focusable = [...activeSheet.querySelectorAll("button, textarea, input")].filter((element) => !element.hidden && !element.disabled);
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

let toastTimer = 0;
function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, TOAST_MS);
}

/* ---- リセット（集計だけ／すべて） ---- */

function clearCashCounts() {
  document.querySelectorAll("[data-cash]").forEach((input) => { input.value = ""; });
}

function resetCounts() {
  clearCashCounts();
  clearPosInputs();
  tickets.forEach((ticket) => { ticket.count = 0; });
  renderTickets();
  calculate();
}

function resetAll() {
  clearCashCounts();
  clearPosInputs();
  floatInput.value = "";
  tickets = [newTicket()];
  renderTickets();
  // この集計だけを空にして保存する（ほかの集計は残る）。
  // 読み込み済みの共有設定の記録（中身の分からない短い識別子だけ）は残す。
  // 消すと、共有URL付きで起動するホーム画面のアプリで、リセット後に共有設定が戻ってきてしまう
  calculate();
}

function finishReset(reset) {
  closeSheet({ dismissed: false, restoreFocus: false });
  reset();
  window.scrollTo({ top: 0, behavior: "smooth" });
  resetButton.focus({ preventScroll: true });
}

resetButton.addEventListener("click", () => {
  const tally = activeTally();
  if (isCombined(tally)) {
    resetSheetDesc.textContent = `「${tally.name}」の消す範囲を選んでください。合算している集計の現金やレジの金額は消えません。元には戻せません。`;
    resetCountsNote.textContent = "当日券の枚数を消し、券種・単価は残します";
    resetAllNote.textContent = "券種も含めて、この合算の当日券の入力をすべて消します";
  } else {
    resetSheetDesc.textContent = `「${tally.name}」の消す範囲を選んでください。ほかの集計は消えません。元には戻せません。`;
    resetCountsNote.textContent = "枚数とレジの金額を消し、券種・単価・釣り銭準備金は残します";
    resetAllNote.textContent = "券種や準備金も含めて、入力をすべて消します";
  }
  openSheet(resetSheet, { focus: resetCountsButton });
});
resetCountsButton.addEventListener("click", () => finishReset(resetCounts));
resetAllButton.addEventListener("click", () => finishReset(resetAll));
resetCancelButton.addEventListener("click", () => closeSheet());

/* ---- 設定の共有URL ----
   券種・単価・釣り銭準備金だけを URL の # 以降に入れる（# 以降はサーバーに送られない）。
   形式: #v=1&f=<準備金>&t=<単価>-<券名>&t=... */

function normalizeSettings({ tickets: list, float }) {
  return {
    tickets: list
      .map(({ name, price }) => ({ name: String(name).trim().slice(0, MAX_TICKET_NAME_LENGTH), price: Math.min(safeNumber(price), MAX_AMOUNT) }))
      .filter(({ name, price }) => name || price > 0)
      .slice(0, MAX_PRESET_TICKETS),
    float: Math.min(safeNumber(float), MAX_AMOUNT),
  };
}

const currentSettings = () => normalizeSettings({ tickets, float: getFloatAmount() });
const hasSettings = (settings) => settings.tickets.length > 0 || settings.float > 0;

function encodePreset(settings) {
  const params = new URLSearchParams();
  params.set("v", PRESET_FORMAT);
  if (settings.float > 0) params.set("f", String(settings.float));
  settings.tickets.forEach(({ name, price }) => params.append("t", `${price}-${name}`));
  return params.toString();
}

function decodePreset(raw) {
  const params = new URLSearchParams(raw);
  if (params.get("v") !== PRESET_FORMAT) return null;
  const entries = params.getAll("t").map((entry) => {
    const match = /^(\d{1,9})-([\s\S]*)$/.exec(entry);
    return match ? { name: match[2], price: Number(match[1]) } : null;
  });
  if (entries.some((entry) => entry === null)) return null;
  const settings = normalizeSettings({ tickets: entries, float: params.get("f") || 0 });
  return hasSettings(settings) ? settings : null;
}

function buildPresetUrl(settings) {
  const url = new URL(window.location.pathname, window.location.origin);
  // LINE で開いたときにアプリ内ブラウザではなく Safari などで開くための指定
  url.searchParams.set("openExternalBrowser", "1");
  url.hash = encodePreset(settings);
  return url.href;
}

function hasAnyInput() {
  const cash = getCashState();
  return getFloatAmount() > 0
    || CASH_DENOMINATIONS.some((denomination) => cash[denomination] > 0)
    || tickets.some((ticket) => ticket.name.trim() || ticket.price > 0 || ticket.count > 0)
    || POS_FIELDS.some((key) => posInputs[key].value !== "");
}

const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isLineInAppBrowser = () => /\bLine\//i.test(window.navigator.userAgent);
// 共有URLが開き直しのたびに付いてくる場面（ホーム画面のアプリ、URLを残す LINE の中のブラウザ）
const presetUrlMayPersist = () => isStandalone() || isLineInAppBrowser();

// 読み込み済みの共有設定は、中身の分からない短い識別子（FNV-1a）だけを記録する
function presetFingerprint(key) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function handledPresets() {
  try {
    const list = JSON.parse(localStorage.getItem(HANDLED_PRESETS_KEY));
    return Array.isArray(list) ? list.filter((item) => typeof item === "string") : [];
  } catch (_) {
    return [];
  }
}

function markPresetHandled(key) {
  const fingerprint = presetFingerprint(key);
  const list = handledPresets().filter((item) => item !== fingerprint);
  list.push(fingerprint);
  try { localStorage.setItem(HANDLED_PRESETS_KEY, JSON.stringify(list.slice(-MAX_HANDLED_PRESETS))); } catch (_) { /* 何もしない */ }
}

const wasPresetHandled = (key) => handledPresets().includes(presetFingerprint(key));

// 読み込んだら、アドレスバーを元のアプリのURLに戻す。
// こうしておくと「ホーム画面に追加」で共有設定に縛られないアイコンになり、再読み込みでも読み込み直さない。
// LINE の中のブラウザでは「Safariで開く」で設定を引き継げるように残す
function clearPresetFromAddressBar() {
  if (isLineInAppBrowser()) return;
  try { window.history.replaceState(window.history.state, "", window.location.pathname); } catch (_) { /* 何もしない */ }
}

function renderPresetPreview(list, settings) {
  const rows = settings.tickets.length
    ? settings.tickets.map(({ name, price }) => `<li><span>${escapeHtml(name || "名称未入力の券")}</span><span>${formatYen(price)}</span></li>`)
    : ["<li><span>券種</span><span>なし</span></li>"];
  rows.push(`<li class="is-float"><span>釣り銭準備金</span><span>${settings.float > 0 ? formatYen(settings.float) : "なし"}</span></li>`);
  list.innerHTML = rows.join("");
}

function appliedMessage(settings) {
  const parts = [`券種${settings.tickets.length}件`];
  if (settings.float > 0) parts.push(`準備金${formatYen(settings.float)}`);
  return `共有された設定を読み込みました（${parts.join("・")}）`;
}

function applyPreset(settings) {
  clearCashCounts();
  clearPosInputs();
  floatInput.value = settings.float > 0 ? String(settings.float) : "";
  tickets = settings.tickets.length ? settings.tickets.map(({ name, price }) => newTicket(name, price, 0)) : [newTicket()];
  renderTickets();
  calculate();
}

let pendingPreset = null;

function openPresetConfirm(settings) {
  pendingPreset = settings;
  renderPresetPreview(presetPreview, settings);
  presetNewButton.hidden = store.tallies.length >= MAX_TALLIES;
  openSheet(presetSheet, {
    focus: presetNewButton.hidden ? presetApplyButton : presetNewButton,
    onDismiss: () => {
      markPresetHandled(encodePreset(settings));
      pendingPreset = null;
    },
  });
}

// fromLink: URL を開いたとき true、貼り付けて読み込んだとき false
function offerPreset(settings, { fromLink }) {
  const key = encodePreset(settings);
  // 起動のたびに同じ共有URLが付いてくる場面では、一度扱った設定で読み込みも確認も繰り返さない
  // （リセット後に共有設定が戻ってくる、といったことが起きないようにする）
  if (fromLink && presetUrlMayPersist() && wasPresetHandled(key)) return;
  if (key === encodePreset(currentSettings())) {
    markPresetHandled(key);
    if (!fromLink) showToast("すでにこの設定になっています");
    return;
  }
  if (!hasAnyInput()) {
    applyPreset(settings);
    markPresetHandled(key);
    showToast(appliedMessage(settings));
    return;
  }
  openPresetConfirm(settings);
}

function handlePresetFromLocation() {
  const raw = window.location.hash.slice(1);
  if (!raw) return;
  clearPresetFromAddressBar();
  const settings = decodePreset(raw);
  if (settings) {
    offerPreset(settings, { fromLink: true });
  } else if (/(^|&)(v|t|f)=/.test(raw)) {
    showToast("共有リンクの設定を読み取れませんでした");
  }
}

presetApplyButton.addEventListener("click", () => {
  const settings = pendingPreset;
  if (!settings) return;
  pendingPreset = null;
  closeSheet({ dismissed: false, restoreFocus: false });
  applyPreset(settings);
  markPresetHandled(encodePreset(settings));
  showToast(appliedMessage(settings));
  window.scrollTo({ top: 0, behavior: "smooth" });
});
// 今の集計は残したまま、共有された設定で新しい集計を作る（名前をつけてから作る）
presetNewButton.addEventListener("click", () => {
  const settings = pendingPreset;
  if (!settings) return;
  pendingPreset = null;
  closeSheet({ dismissed: false, restoreFocus: false });
  openAddTally({ presetSettings: settings });
});
presetKeepButton.addEventListener("click", () => closeSheet());

shareOpenButton.addEventListener("click", () => {
  const settings = currentSettings();
  if (!hasSettings(settings)) {
    showToast("共有できる設定がありません。券種・単価か釣り銭準備金を入力してください。");
    return;
  }
  renderPresetPreview(sharePreview, settings);
  shareUrlElement.textContent = buildPresetUrl(settings);
  shareStatus.textContent = "";
  shareNativeButton.hidden = typeof navigator.share !== "function";
  openSheet(shareSheet, { focus: shareNativeButton.hidden ? shareCopyButton : shareNativeButton, returnFocus: menuButton });
});

shareNativeButton.addEventListener("click", async () => {
  try {
    await navigator.share({
      title: "現金・当日券 集計の設定",
      text: "券種・単価・釣り銭準備金の設定です。開くと読み込まれます。",
      url: shareUrlElement.textContent,
    });
  } catch (error) {
    if (error && error.name === "AbortError") return;
    shareStatus.textContent = "共有できませんでした。「URLをコピー」から送ってください。";
  }
});

shareCopyButton.addEventListener("click", async () => {
  const url = shareUrlElement.textContent;
  const done = "URLをコピーしました。LINEなどに貼り付けて送ってください。";
  try {
    await navigator.clipboard.writeText(url);
    shareStatus.textContent = done;
  } catch (_) {
    const range = document.createRange();
    range.selectNodeContents(shareUrlElement);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    let copied = false;
    try { copied = document.execCommand("copy"); } catch (_) { copied = false; }
    shareStatus.textContent = copied ? done : "コピーできませんでした。URLを長押ししてコピーしてください。";
  }
});

shareCloseButton.addEventListener("click", () => closeSheet());

function extractPresetRaw(text) {
  const value = text.trim();
  const hashIndex = value.indexOf("#");
  if (hashIndex >= 0) return value.slice(hashIndex + 1);
  return /^v=/.test(value) ? value : "";
}

importField.placeholder = `${window.location.origin}${window.location.pathname}#v=1&…`;

importOpenButton.addEventListener("click", () => {
  importField.value = "";
  importError.hidden = true;
  openSheet(importSheet, { focus: importField, returnFocus: menuButton });
});

importForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const raw = extractPresetRaw(importField.value);
  const settings = raw ? decodePreset(raw) : null;
  if (!settings) {
    importError.textContent = importField.value.trim()
      ? "共有URLとして読み取れませんでした。受け取ったURLを最後までコピーして貼り付けてください。"
      : "共有URLを貼り付けてください。";
    importError.hidden = false;
    importField.focus();
    return;
  }
  closeSheet({ dismissed: false });
  offerPreset(settings, { fromLink: false });
});

importCancelButton.addEventListener("click", () => closeSheet());

/* ---- 集計（タブ）の切り替え・追加・名前・削除 ---- */

// 横にスクロールできるとき、続きがある側の端をふわっと消す
function updateTabFades() {
  const max = tallyTabs.scrollWidth - tallyTabs.clientWidth;
  tallyTabs.classList.toggle("fade-left", tallyTabs.scrollLeft > 2);
  tallyTabs.classList.toggle("fade-right", tallyTabs.scrollLeft < max - 2);
}

// reveal: 選んでいるタブが見えるように、タブの列を横にずらす（並べ替えのあとはずらさない）
function renderTallyTabs({ reveal = true } = {}) {
  tallyTabs.innerHTML = store.tallies.map((tally) => {
    const selected = tally.id === store.activeId;
    const badge = isCombined(tally) ? '<span class="tab-badge">合算</span>' : "";
    return `<button class="tally-tab${isCombined(tally) ? " is-combined" : ""}" type="button" role="tab" id="tab-${tally.id}" data-tally-id="${tally.id}" aria-selected="${selected}" aria-controls="tally-panel" tabindex="${selected ? 0 : -1}">${badge}${escapeHtml(tally.name)}</button>`;
  }).join("");
  tallyPanel.setAttribute("aria-labelledby", `tab-${store.activeId}`);
  tallyAddButton.disabled = store.tallies.length >= MAX_TALLIES;
  const tab = document.getElementById(`tab-${store.activeId}`);
  if (reveal && tab) {
    const left = tab.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < tallyTabs.scrollLeft) tallyTabs.scrollLeft = left - 8;
    else if (right > tallyTabs.scrollLeft + tallyTabs.clientWidth) tallyTabs.scrollLeft = right - tallyTabs.clientWidth + 8;
  }
  updateTabFades();
}

function moveTally(fromIndex, toIndex) {
  if (fromIndex === toIndex || toIndex < 0 || toIndex >= store.tallies.length) return false;
  const [moved] = store.tallies.splice(fromIndex, 1);
  store.tallies.splice(toIndex, 0, moved);
  persistStore();
  renderTallyTabs({ reveal: false });
  return true;
}

function showTally(id) {
  store.activeId = id;
  loadTallyIntoForm(activeTally().data);
  calculate({ shouldSave: false });
  persistStore();
  renderTallyTabs();
}

function switchTally(id, { focusTab = false } = {}) {
  if (!store.tallies.some((tally) => tally.id === id)) return;
  if (id !== store.activeId) {
    saveState();
    showTally(id);
  }
  if (focusTab) document.getElementById(`tab-${id}`)?.focus();
}

// name をつけて作る。settings があれば、その券種・単価・準備金で作る（枚数とレジの金額は空）。
// members があれば、その集計を足し合わせる合算の集計にする
function createTally({ name, settings = null, members = null } = {}) {
  if (store.tallies.length >= MAX_TALLIES) {
    showToast(`集計は${MAX_TALLIES}個まで作れます`);
    return null;
  }
  saveState();
  const tally = {
    id: newTallyId(),
    name: cleanTallyName(name, nextTallyName()),
    data: settings ? { float: settings.float, tickets: settings.tickets.map(({ name, price }) => ({ name, price, count: 0 })) } : {},
  };
  if (members) tally.members = [...members];
  store.tallies.push(tally);
  showTally(tally.id);
  saveState();
  window.scrollTo({ top: 0, behavior: "smooth" });
  return tally;
}

tallyTabs.addEventListener("click", (event) => {
  // 長押しで並べ替えたあとに続けて届くクリックでは、切り替えない
  if (suppressTabClick) {
    suppressTabClick = false;
    return;
  }
  const tab = event.target.closest("[data-tally-id]");
  if (tab) switchTally(tab.dataset.tallyId);
});

/* ---- タブの並べ替え：長押しして持ち上げ、左右に動かして離す ----
   指・ペンは長押しで、マウスは押したまま少し動かすと始まる。
   長押しの前に指が動いたときは、タブの列や画面のスクロールとして扱う。 */

const LONG_PRESS_MS = 420;
const DRAG_SLOP = 8;
const AUTO_SCROLL_EDGE = 32;
let pressState = null;
let dragState = null;
let suppressTabClick = false;

function cancelPress() {
  if (pressState) window.clearTimeout(pressState.timer);
  pressState = null;
}

function startDrag() {
  if (!pressState) return;
  const { tab, pointerId, x } = pressState;
  pressState = null;
  const tabs = [...tallyTabs.querySelectorAll(".tally-tab")];
  const fromIndex = tabs.indexOf(tab);
  if (fromIndex < 0) return;
  const gap = parseFloat(getComputedStyle(tallyTabs).columnGap) || 0;
  dragState = {
    tab,
    pointerId,
    tabs,
    fromIndex,
    toIndex: fromIndex,
    startX: x,
    lastX: x,
    startScroll: tallyTabs.scrollLeft,
    contentWidth: tallyTabs.scrollWidth,
    shift: tab.offsetWidth + gap,
    centers: tabs.map((item) => item.offsetLeft + item.offsetWidth / 2),
    frame: 0,
  };
  try { tab.setPointerCapture(pointerId); } catch (_) { /* すでに離れている */ }
  tallyTabs.classList.add("is-dragging");
  tab.classList.add("is-lifted");
  if (navigator.vibrate) navigator.vibrate(8);
  updateDrag();
  dragState.frame = window.requestAnimationFrame(autoScrollStep);
}

function updateDrag() {
  const drag = dragState;
  if (!drag) return;
  const minDx = -drag.tab.offsetLeft;
  const maxDx = drag.contentWidth - drag.tab.offsetLeft - drag.tab.offsetWidth;
  const dx = Math.min(maxDx, Math.max(minDx, drag.lastX - drag.startX + tallyTabs.scrollLeft - drag.startScroll));
  drag.tab.style.transform = `translateX(${dx}px) scale(1.06)`;
  // 持ち上げたタブの中心より左にあるタブの数が、離したときの位置
  const center = drag.centers[drag.fromIndex] + dx;
  drag.toIndex = drag.centers.filter((value, index) => index !== drag.fromIndex && value < center).length;
  drag.tabs.forEach((item, index) => {
    if (index === drag.fromIndex) return;
    let offset = 0;
    if (drag.fromIndex < drag.toIndex && index > drag.fromIndex && index <= drag.toIndex) offset = -drag.shift;
    if (drag.fromIndex > drag.toIndex && index >= drag.toIndex && index < drag.fromIndex) offset = drag.shift;
    item.style.transform = offset ? `translateX(${offset}px)` : "";
  });
}

// 端まで持っていくと、タブの列を自動でスクロールする
function autoScrollStep() {
  const drag = dragState;
  if (!drag) return;
  const rect = tallyTabs.getBoundingClientRect();
  let delta = 0;
  if (drag.lastX < rect.left + AUTO_SCROLL_EDGE) delta = -Math.ceil((rect.left + AUTO_SCROLL_EDGE - drag.lastX) / 4);
  else if (drag.lastX > rect.right - AUTO_SCROLL_EDGE) delta = Math.ceil((drag.lastX - rect.right + AUTO_SCROLL_EDGE) / 4);
  if (delta) {
    const before = tallyTabs.scrollLeft;
    tallyTabs.scrollLeft += delta;
    if (tallyTabs.scrollLeft !== before) updateDrag();
  }
  drag.frame = window.requestAnimationFrame(autoScrollStep);
}

function endDrag(commit) {
  const drag = dragState;
  if (!drag) return;
  window.cancelAnimationFrame(drag.frame);
  dragState = null;
  tallyTabs.classList.remove("is-dragging");
  suppressTabClick = true;
  const id = drag.tab.dataset.tallyId;
  const releasedLeft = drag.tab.getBoundingClientRect().left;
  if (commit && moveTally(drag.fromIndex, drag.toIndex)) {
    // 離した位置から新しい場所へ、すっと収まるように動かす
    const moved = document.getElementById(`tab-${id}`);
    if (moved) {
      moved.style.transition = "none";
      moved.style.transform = `translateX(${releasedLeft - moved.getBoundingClientRect().left}px)`;
      moved.getBoundingClientRect();
      moved.style.transition = "";
      moved.style.transform = "";
    }
  } else {
    drag.tabs.forEach((item) => { item.style.transform = ""; });
    drag.tab.classList.remove("is-lifted");
  }
  updateTabFades();
}

tallyTabs.addEventListener("pointerdown", (event) => {
  const tab = event.target instanceof Element ? event.target.closest(".tally-tab") : null;
  if (!tab || dragState || (event.pointerType === "mouse" && event.button !== 0)) return;
  suppressTabClick = false;
  cancelPress();
  pressState = { tab, pointerId: event.pointerId, x: event.clientX, y: event.clientY, pointerType: event.pointerType, timer: 0 };
  if (event.pointerType !== "mouse") pressState.timer = window.setTimeout(startDrag, LONG_PRESS_MS);
});

window.addEventListener("pointermove", (event) => {
  if (dragState) {
    if (event.pointerId !== dragState.pointerId) return;
    dragState.lastX = event.clientX;
    updateDrag();
    return;
  }
  if (!pressState || event.pointerId !== pressState.pointerId) return;
  if (Math.hypot(event.clientX - pressState.x, event.clientY - pressState.y) <= DRAG_SLOP) return;
  if (pressState.pointerType === "mouse") {
    startDrag();
    if (dragState) {
      dragState.lastX = event.clientX;
      updateDrag();
    }
  } else {
    cancelPress();
  }
});

window.addEventListener("pointerup", (event) => {
  if (dragState && event.pointerId === dragState.pointerId) endDrag(true);
  else cancelPress();
});

window.addEventListener("pointercancel", (event) => {
  if (dragState && event.pointerId === dragState.pointerId) endDrag(false);
  else cancelPress();
});

// 並べ替え中は、タブの列や画面がスクロールしないようにする（iPhone で必要）
tallyTabs.addEventListener("touchmove", (event) => {
  if (dragState) event.preventDefault();
}, { passive: false });
tallyTabs.addEventListener("contextmenu", (event) => {
  if (event.target instanceof Element && event.target.closest(".tally-tab")) event.preventDefault();
});
tallyTabs.addEventListener("scroll", updateTabFades, { passive: true });
window.addEventListener("resize", updateTabFades);

// ← → Home End でタブを移動する。Alt（option）＋ ← → で選んでいるタブの順番を入れ替える
tallyTabs.addEventListener("keydown", (event) => {
  if (event.altKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
    event.preventDefault();
    const index = store.tallies.findIndex((tally) => tally.id === store.activeId);
    if (moveTally(index, index + (event.key === "ArrowLeft" ? -1 : 1))) document.getElementById(`tab-${store.activeId}`)?.focus();
    return;
  }
  const moves = { ArrowLeft: -1, ArrowRight: 1 };
  if (!(event.key in moves) && event.key !== "Home" && event.key !== "End") return;
  event.preventDefault();
  const count = store.tallies.length;
  const index = store.tallies.findIndex((tally) => tally.id === store.activeId);
  const next = event.key === "Home" ? 0 : event.key === "End" ? count - 1 : (index + moves[event.key] + count) % count;
  switchTally(store.tallies[next].id, { focusTab: true });
});

/* 集計の追加：名前をつけてから作る（同じ名前・空の名前では作らない） */

// 名前に問題があれば、その説明を返す（exceptId は名前を変える集計自身）
function tallyNameProblem(name, exceptId = null) {
  if (!name) return "名前を入力してください。";
  if (store.tallies.some((tally) => tally.id !== exceptId && tally.name === name)) return `「${name}」はすでにあります。別の名前にしてください。`;
  return "";
}

// presetSettings があるときは、共有された設定で作る（コピーの選択と、合算は出さない）
let pendingAddPreset = null;
// 合算の名前を、選んだ集計から自動でつけているあいだ true（自分で名前を打ったら false）
let addNameAuto = false;

const checkedValues = (container) => [...container.querySelectorAll('input[type="checkbox"]:checked')].map((input) => input.value);
const addIsCombined = () => !addKind.hidden && addKind.querySelector("input:checked")?.value === "combined";

// 合算する集計を選ぶチェックボックス（ふつうの集計だけ。見分けやすいように手元の現金も添える）
function memberOptionsHtml(selectedIds) {
  const list = normalTallies();
  if (list.length === 0) return '<p class="member-options-empty">合算できる集計がありません。「＋」でふつうの集計を作ってください。</p>';
  return list.map((tally) => `
    <label class="check-option">
      <input type="checkbox" value="${escapeHtml(tally.id)}"${selectedIds.includes(tally.id) ? " checked" : ""}>
      <span>
        <span>${escapeHtml(tally.name)}</span>
        <small>手元の現金 ${formatYen(computeFigures(tallySource(tally.data)).cashTotal)}</small>
      </span>
    </label>`).join("");
}

// 合算に入れる券種：選んだ集計の券種・単価（同じものは1つに）
function memberSettings(ids) {
  const list = [];
  ids.forEach((id) => {
    const tally = store.tallies.find((item) => item.id === id);
    tallySource(tally?.data).tickets.forEach((ticket) => {
      if (!list.some((item) => item.name.trim() === ticket.name.trim() && item.price === ticket.price)) list.push(ticket);
    });
  });
  return normalizeSettings({ tickets: list, float: 0 });
}

// 合算の名前の候補：「受付1+受付2」（長いとき・すでにあるときは「合算」「合算2」…）
function suggestCombinedName(ids) {
  const names = ids.map((id) => store.tallies.find((tally) => tally.id === id)?.name).filter(Boolean);
  const joined = names.join("+");
  if (names.length >= 2 && joined.length <= MAX_TALLY_NAME_LENGTH && !tallyNameProblem(joined)) return joined;
  if (!tallyNameProblem("合算")) return "合算";
  let number = 2;
  while (tallyNameProblem(`合算${number}`)) number += 1;
  return `合算${number}`;
}

function validateAddForm() {
  const name = cleanTallyName(addTallyName.value, "");
  let problem = name ? tallyNameProblem(name) : "";
  if (!problem && addIsCombined() && checkedValues(addMemberOptions).length < 2) problem = "合算する集計を2つ以上選んでください。";
  addTallyError.textContent = problem;
  addTallyError.hidden = !problem;
  addCreateButton.disabled = !name || Boolean(problem);
}

// 種類（ふつう／合算）や選んだ集計に合わせて、説明・コピーの選択・名前の候補を変える
function updateAddForm() {
  const combined = addIsCombined();
  const members = combined ? checkedValues(addMemberOptions) : [];
  addMembers.hidden = !combined;
  if (pendingAddPreset) {
    addTallyDesc.textContent = "名前をつけて、共有された券種・単価・釣り銭準備金の集計を作ります。今の集計はそのまま残ります。";
  } else if (combined) {
    addTallyDesc.textContent = "別々に数えた集計の現金とレジの表示を足して、当日券とまとめて照合する集計を作ります。当日券は、この合算の集計に入力します。";
  } else {
    addTallyDesc.textContent = "名前をつけて新しい集計を作り、そちらに切り替えます。今の集計はそのまま残ります。";
  }
  // コピーの選択：ふつうの集計は今の集計の設定、合算は選んだ集計の券種・単価
  const canCopy = !pendingAddPreset && hasSettings(combined ? memberSettings(members) : currentSettings());
  if (canCopy && addCopyOption.hidden) addCopyCheck.checked = true;
  addCopyOption.hidden = !canCopy;
  addCopyLabel.textContent = combined ? "選んだ集計の券種・単価を入れる" : `「${activeTally().name}」の設定をコピーする`;
  addCopyNote.textContent = combined
    ? "当日券は、この合算にまとめて入力します（枚数は入れません）"
    : "券種・単価・釣り銭準備金をコピーします（枚数とレジの金額はコピーしません）";
  addTallyName.placeholder = combined ? "例：受付1+2、全体" : "例：受付、2日目、レジA";
  if (combined && (addNameAuto || !addTallyName.value.trim())) {
    addTallyName.value = suggestCombinedName(members);
    addNameAuto = true;
  } else if (!combined && addNameAuto) {
    addTallyName.value = "";
    addNameAuto = false;
  }
  validateAddForm();
}

function openAddTally({ presetSettings = null } = {}) {
  if (store.tallies.length >= MAX_TALLIES) {
    showToast(`集計は${MAX_TALLIES}個まで作れます`);
    return;
  }
  pendingAddPreset = presetSettings;
  addTallyTitle.textContent = presetSettings ? "共有された設定で集計を作る" : "集計を追加";
  // 合算は、ふつうの集計が2つ以上あるときに作れる（はじめは、ふつうの集計をすべて選んでおく）
  const canCombine = !presetSettings && normalTallies().length >= 2;
  addKind.hidden = !canCombine;
  addKind.querySelectorAll("input").forEach((input) => { input.checked = input.value === "normal"; });
  addMemberOptions.innerHTML = canCombine ? memberOptionsHtml(normalTallies().map((tally) => tally.id)) : "";
  addCopyOption.hidden = true;
  addCopyCheck.checked = false;
  addTallyName.value = "";
  addNameAuto = false;
  updateAddForm();
  openSheet(addTallySheet, {
    focus: addTallyName,
    onDismiss: () => {
      // 共有URLから開いて作らずに閉じたときも、同じリンクで何度も聞き直さない
      if (pendingAddPreset) markPresetHandled(encodePreset(pendingAddPreset));
      pendingAddPreset = null;
    },
  });
}

addTallyName.addEventListener("input", () => {
  addNameAuto = false;
  validateAddForm();
});
addKind.addEventListener("change", updateAddForm);
addMemberOptions.addEventListener("change", updateAddForm);

addTallyForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = cleanTallyName(addTallyName.value, "");
  const combined = addIsCombined();
  const members = combined ? checkedValues(addMemberOptions) : null;
  const problem = tallyNameProblem(name) || (combined && members.length < 2 ? "合算する集計を2つ以上選んでください。" : "");
  if (problem) {
    addTallyError.textContent = problem;
    addTallyError.hidden = false;
    addTallyName.focus();
    return;
  }
  const presetSettings = pendingAddPreset;
  // コピーする設定は、新しい集計に切り替える前に読み取る
  const copy = !addCopyOption.hidden && addCopyCheck.checked;
  const settings = presetSettings || (copy ? (combined ? memberSettings(members) : currentSettings()) : null);
  pendingAddPreset = null;
  closeSheet({ dismissed: false, restoreFocus: false });
  const tally = createTally({ name, settings, members });
  if (!tally) return;
  if (presetSettings) {
    markPresetHandled(encodePreset(presetSettings));
    showToast(`「${tally.name}」に共有された設定を読み込みました`);
  } else if (combined) {
    showToast(`「${tally.name}」を作りました（${quoteNames(memberTallies(tally))}を合算）`);
  } else {
    showToast(settings ? `「${tally.name}」を作りました（券種・単価・準備金をコピー）` : `「${tally.name}」を作りました`);
  }
});

tallyAddButton.addEventListener("click", () => openAddTally());
addCancelButton.addEventListener("click", () => closeSheet());

menuButton.addEventListener("click", () => {
  menuCurrent.textContent = `表示中：${activeTally().name}${isCombined(activeTally()) ? "（合算）" : ""}`;
  const onlyOne = store.tallies.length <= 1;
  deleteTallyOpenButton.disabled = onlyOne;
  deleteTallyNote.hidden = !onlyOne;
  openSheet(menuSheet, { focus: renameOpenButton });
});

menuCloseButton.addEventListener("click", () => closeSheet());

renameOpenButton.addEventListener("click", () => {
  renameInput.value = activeTally().name;
  renameError.hidden = true;
  openSheet(renameSheet, { focus: renameInput, returnFocus: menuButton });
  renameInput.select();
});

renameForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const tally = activeTally();
  const name = cleanTallyName(renameInput.value, "");
  const problem = tallyNameProblem(name, tally.id);
  if (problem) {
    renameError.textContent = problem;
    renameError.hidden = false;
    renameInput.focus();
    return;
  }
  tally.name = name;
  persistStore();
  renderTallyTabs();
  closeSheet({ dismissed: false });
  showToast(`名前を「${tally.name}」にしました`);
});

renameCancelButton.addEventListener("click", () => closeSheet());

deleteTallyOpenButton.addEventListener("click", () => {
  if (store.tallies.length <= 1) return;
  const tally = activeTally();
  const members = memberTallies(tally);
  const parents = combinedParents(tally);
  deleteTallyTitle.textContent = `「${tally.name}」を削除しますか？`;
  deleteTallyDesc.textContent = isCombined(tally)
    ? `この合算に入力した当日券の枚数・券種が消えます。元には戻せません。${members.length ? `合算していた${quoteNames(members)}はそのまま残ります。` : ""}`
    : `この集計の枚数・券種・レジの金額がすべて消えます。元には戻せません。ほかの集計は残ります。${parents.length ? `${quoteNames(parents)}の合算からも外れます。` : ""}`;
  openSheet(deleteTallySheet, { focus: deleteTallyCancelButton, returnFocus: menuButton });
});

deleteTallyConfirmButton.addEventListener("click", () => {
  if (store.tallies.length <= 1) return;
  const index = store.tallies.findIndex((tally) => tally.id === store.activeId);
  const [removed] = store.tallies.splice(index, 1);
  // 合算からも外す
  store.tallies.forEach((tally) => {
    if (isCombined(tally)) tally.members = tally.members.filter((id) => id !== removed.id);
  });
  closeSheet({ dismissed: false });
  showTally(store.tallies[Math.max(0, index - 1)].id);
  showToast(`「${removed.name}」を削除しました`);
});

deleteTallyCancelButton.addEventListener("click", () => closeSheet());

/* 合算する集計を選び直す（合算の内訳の「選び直す」） */
combinedEditButton.addEventListener("click", () => {
  const tally = activeTally();
  if (!isCombined(tally)) return;
  membersOptions.innerHTML = memberOptionsHtml(tally.members);
  membersError.hidden = true;
  membersSaveButton.disabled = normalTallies().length === 0;
  openSheet(membersSheet, { focus: membersOptions.querySelector("input") || membersCancelButton });
});

membersOptions.addEventListener("change", () => { membersError.hidden = true; });

membersForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const tally = activeTally();
  if (!isCombined(tally)) return;
  const selected = checkedValues(membersOptions);
  // ふつうの集計が1つしかないときは、1つでもよい
  const need = Math.max(1, Math.min(2, normalTallies().length));
  if (selected.length < need) {
    membersError.textContent = need >= 2 ? "2つ以上選んでください。" : "1つ以上選んでください。";
    membersError.hidden = false;
    return;
  }
  tally.members = selected;
  persistStore();
  closeSheet({ dismissed: false });
  calculate({ shouldSave: false });
  showToast(`${quoteNames(memberTallies(tally))}を合算しています`);
});

membersCancelButton.addEventListener("click", () => closeSheet());

renderTallyTabs();

// 以前の版が共有設定の中身をそのまま記録していたキーを消す
try { localStorage.removeItem(LEGACY_PRESET_MEMORY_KEY); } catch (_) { /* 何もしない */ }

window.addEventListener("hashchange", handlePresetFromLocation);
handlePresetFromLocation();

/* ---- スイッチの操作（iPhone のように、押すとつまみがガラスのレンズになり、左右に滑らせても切り替わる） ----
   タップは今までどおり click で切り替える。滑らせたときは離した向きで決め、そのあとに届く click は無視する */

let switchPress = null;

document.addEventListener("pointerdown", (event) => {
  const element = event.target instanceof Element ? event.target.closest(".switch") : null;
  if (!element || (event.pointerType === "mouse" && event.button !== 0)) return;
  switchPress = { element, pointerId: event.pointerId, startX: event.clientX, initial: element.getAttribute("aria-checked") === "true", slid: null };
  element.classList.add("is-pressed");
  try { element.setPointerCapture(event.pointerId); } catch (_) { /* すでに離れている */ }
});

document.addEventListener("pointermove", (event) => {
  if (!switchPress || event.pointerId !== switchPress.pointerId) return;
  const dx = event.clientX - switchPress.startX;
  if (Math.abs(dx) < 6) return;
  switchPress.slid = dx > 0;
  switchPress.element.dataset.preview = switchPress.slid ? "on" : "off";
});

function endSwitchPress(event, cancelled) {
  if (!switchPress || event.pointerId !== switchPress.pointerId) return;
  const { element, initial, slid } = switchPress;
  switchPress = null;
  element.classList.remove("is-pressed");
  delete element.dataset.preview;
  if (slid === null) return;
  if (!cancelled && slid !== initial) element.click();
  // 滑らせたあとに届く本来の click では切り替えない（届かなかったときのため、少しで解除する）
  element.dataset.suppressClick = "1";
  window.setTimeout(() => { delete element.dataset.suppressClick; }, 500);
}

document.addEventListener("pointerup", (event) => endSwitchPress(event, false));
document.addEventListener("pointercancel", (event) => endSwitchPress(event, true));
document.addEventListener("click", (event) => {
  const element = event.target instanceof Element ? event.target.closest(".switch") : null;
  if (!element || !element.dataset.suppressClick) return;
  delete element.dataset.suppressClick;
  event.stopImmediatePropagation();
  event.preventDefault();
}, true);

/* ---- レジの表示の設定（表示・非表示と、≡ のドラッグで並べ替え） ---- */

const posSettingsButton = document.getElementById("pos-settings-button");
const posSettingsSheet = document.getElementById("pos-settings-sheet");
const posSettingsList = document.getElementById("pos-settings-list");
const posSettingsClose = document.getElementById("pos-settings-close");
const posSettingsReset = document.getElementById("pos-settings-reset");

function renderPosSettings() {
  posSettingsList.innerHTML = posLayout.order.map((key) => {
    const shown = !isPosHidden(key);
    return `
      <li class="reorder-item${shown ? "" : " is-off"}" data-pos-key="${key}">
        <button class="reorder-handle" type="button" data-pos-handle="${key}" aria-label="${POS_LABELS[key]}の順番を変える（上下キーで移動）">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 8h14M5 12h14M5 16h14"/></svg>
        </button>
        <span class="reorder-label" id="pos-setting-${key}">${POS_LABELS[key]}</span>
        <button class="switch" type="button" role="switch" aria-checked="${shown}" aria-labelledby="pos-setting-${key}" data-pos-toggle="${key}"></button>
      </li>`;
  }).join("");
}

// 並びや表示を変えたら、すぐ保存して画面と照合に反映する
function commitPosLayout() {
  savePosLayout();
  applyPosLayout();
  calculate();
}

function movePosItem(fromIndex, toIndex) {
  if (fromIndex === toIndex || toIndex < 0 || toIndex >= posLayout.order.length) return false;
  const [moved] = posLayout.order.splice(fromIndex, 1);
  posLayout.order.splice(toIndex, 0, moved);
  commitPosLayout();
  renderPosSettings();
  return true;
}

posSettingsButton.addEventListener("click", () => {
  renderPosSettings();
  openSheet(posSettingsSheet, { focus: posSettingsClose });
});

posSettingsClose.addEventListener("click", () => closeSheet());

posSettingsReset.addEventListener("click", () => {
  posLayout = { order: [...POS_FIELDS], hidden: [] };
  commitPosLayout();
  renderPosSettings();
});

posSettingsList.addEventListener("click", (event) => {
  const toggle = event.target instanceof Element ? event.target.closest("[data-pos-toggle]") : null;
  if (!toggle) return;
  const key = toggle.dataset.posToggle;
  posLayout.hidden = isPosHidden(key) ? posLayout.hidden.filter((item) => item !== key) : [...posLayout.hidden, key];
  commitPosLayout();
  toggle.setAttribute("aria-checked", String(!isPosHidden(key)));
  toggle.closest(".reorder-item").classList.toggle("is-off", isPosHidden(key));
});

// ≡ を押したまま上下に動かして離すと並べ替わる（≡ は押した瞬間から動かせる）
let posDrag = null;

posSettingsList.addEventListener("pointerdown", (event) => {
  const handle = event.target instanceof Element ? event.target.closest("[data-pos-handle]") : null;
  if (!handle || (event.pointerType === "mouse" && event.button !== 0)) return;
  event.preventDefault();
  const items = [...posSettingsList.querySelectorAll(".reorder-item")];
  const item = handle.closest(".reorder-item");
  const fromIndex = items.indexOf(item);
  posDrag = {
    pointerId: event.pointerId,
    item,
    items,
    fromIndex,
    toIndex: fromIndex,
    startY: event.clientY,
    shift: item.offsetHeight,
    centers: items.map((element) => element.offsetTop + element.offsetHeight / 2),
  };
  try { handle.setPointerCapture(event.pointerId); } catch (_) { /* すでに離れている */ }
  posSettingsList.classList.add("is-dragging");
  item.classList.add("is-lifted");
});

posSettingsList.addEventListener("pointermove", (event) => {
  const drag = posDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const minDy = -drag.item.offsetTop;
  const maxDy = posSettingsList.scrollHeight - drag.item.offsetTop - drag.item.offsetHeight;
  const dy = Math.min(maxDy, Math.max(minDy, event.clientY - drag.startY));
  drag.item.style.transform = `translateY(${dy}px)`;
  const center = drag.centers[drag.fromIndex] + dy;
  drag.toIndex = drag.centers.filter((value, index) => index !== drag.fromIndex && value < center).length;
  drag.items.forEach((element, index) => {
    if (index === drag.fromIndex) return;
    let offset = 0;
    if (drag.fromIndex < drag.toIndex && index > drag.fromIndex && index <= drag.toIndex) offset = -drag.shift;
    if (drag.fromIndex > drag.toIndex && index >= drag.toIndex && index < drag.fromIndex) offset = drag.shift;
    element.style.transform = offset ? `translateY(${offset}px)` : "";
  });
});

function finishPosDrag(event, commit) {
  const drag = posDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  posDrag = null;
  posSettingsList.classList.remove("is-dragging");
  drag.items.forEach((element) => { element.style.transform = ""; });
  drag.item.classList.remove("is-lifted");
  const key = drag.item.dataset.posKey;
  if (commit && movePosItem(drag.fromIndex, drag.toIndex)) {
    posSettingsList.querySelector(`[data-pos-handle="${key}"]`)?.focus({ preventScroll: true });
  }
}

posSettingsList.addEventListener("pointerup", (event) => finishPosDrag(event, true));
posSettingsList.addEventListener("pointercancel", (event) => finishPosDrag(event, false));

// キーボードでは、≡ を選んで ↑ ↓ で動かす
posSettingsList.addEventListener("keydown", (event) => {
  const handle = event.target instanceof Element ? event.target.closest("[data-pos-handle]") : null;
  if (!handle || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
  event.preventDefault();
  const key = handle.dataset.posHandle;
  const index = posLayout.order.indexOf(key);
  if (movePosItem(index, index + (event.key === "ArrowUp" ? -1 : 1))) {
    posSettingsList.querySelector(`[data-pos-handle="${key}"]`)?.focus();
  }
});

/* ---- チケット番号を並べる（メニューの道具。番号は小さい順に並べて、この端末に保存） ---- */

const NUMBERS_KEY = "event-cash-ticket-numbers-v1";
const MAX_NUMBERS = 1000;
const MAX_NUMBER_LENGTH = 30;
// 一覧とコピーで、10個ごとに区切る（数えやすいように）
const NUMBERS_GROUP_SIZE = 10;
const numbersOpenButton = document.getElementById("numbers-open-button");
const numbersSheet = document.getElementById("numbers-sheet");
const numbersForm = document.getElementById("numbers-form");
const numbersInput = document.getElementById("numbers-input");
const numbersMessage = document.getElementById("numbers-message");
const numbersTotal = document.getElementById("numbers-total");
const numbersRange = document.getElementById("numbers-range");
const numbersAlert = document.getElementById("numbers-alert");
const numbersAlertText = document.getElementById("numbers-alert-text");
const numbersAlertClose = document.getElementById("numbers-alert-close");
const numbersCopyButton = document.getElementById("numbers-copy-button");
const numbersList = document.getElementById("numbers-list");
const numbersEmpty = document.getElementById("numbers-empty");
const numbersClearButton = document.getElementById("numbers-clear-button");
const numbersCloseButton = document.getElementById("numbers-close-button");
const numbersScroll = document.getElementById("numbers-scroll");
const numbersKeypad = document.getElementById("numbers-keypad");
const numbersAddButton = document.getElementById("numbers-add-button");
const numbersKeyboardButton = document.getElementById("numbers-keyboard-button");
const numbersKeyboardLabel = document.getElementById("numbers-keyboard-label");
const defaultNumbersMessage = numbersMessage.textContent;
// 数字の部分を数として比べる（00155 < 00576 < 01125。先頭の0はそのまま残す）
const numberCollator = new Intl.Collator("ja", { numeric: true });
const NUMBER_SEPARATORS = /[\s,、，;；]+/;

const sortTicketNumbers = (list) => [...list].sort((a, b) => numberCollator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0));

function readTicketNumbers() {
  try {
    const list = JSON.parse(localStorage.getItem(NUMBERS_KEY));
    return Array.isArray(list) ? sortTicketNumbers([...new Set(list.filter((item) => typeof item === "string" && item))].slice(0, MAX_NUMBERS)) : [];
  } catch (_) {
    return [];
  }
}

let ticketNumbers = readTicketNumbers();

function saveTicketNumbers() {
  try {
    if (ticketNumbers.length) localStorage.setItem(NUMBERS_KEY, JSON.stringify(ticketNumbers));
    else localStorage.removeItem(NUMBERS_KEY);
  } catch (_) { /* 保存不可でも並べ替えは続ける */ }
}

function setNumbersMessage(text, tone = "") {
  numbersMessage.textContent = text;
  numbersMessage.className = `numbers-message${tone ? ` is-${tone}` : ""}`;
  if (!numbersSheet.hidden) keepNumbersKeypadInView();
}

// highlight に入っている番号（いま追加したもの）を色付けして、見える位置までスクロールする
const numbersTotalText = () => `合計${ticketNumbers.length.toLocaleString("ja-JP")}枚`;

// highlight：いま追加した番号（緑）。duplicates：重複して入れようとした番号（赤）。
// 色を付けた番号が見える位置までスクロールし、少ししたら色を戻す（重複の赤は長めに残す）
function renderTicketNumbers(highlight = [], duplicates = []) {
  const count = ticketNumbers.length;
  numbersTotal.innerHTML = `${count.toLocaleString("ja-JP")}<small>枚</small>`;
  numbersRange.textContent = count ? `${ticketNumbers[0]} 〜 ${ticketNumbers[count - 1]}` : "まだ番号がありません";
  numbersEmpty.hidden = count > 0;
  numbersClearButton.disabled = count === 0;
  numbersCopyButton.disabled = count === 0;
  numbersList.innerHTML = ticketNumbers.map((value, index) => {
    const state = duplicates.includes(value) ? " is-duplicate" : highlight.includes(value) ? " is-new" : "";
    // 10個目・20個目…のあとを少しあけて、コピーしたときの区切りと同じに見せる
    const groupEnd = (index + 1) % NUMBERS_GROUP_SIZE === 0 && index < count - 1 ? " is-group-end" : "";
    return `
    <li class="numbers-item${state}${groupEnd}">
      <span class="numbers-index">${index + 1}</span>
      <span class="numbers-value">${escapeHtml(value)}</span>
      <button class="numbers-remove" type="button" data-remove-number="${index}" aria-label="${escapeHtml(value)}を消す">×</button>
    </li>`;
  }).join("");
  const marked = numbersList.querySelector(".is-duplicate") || numbersList.querySelector(".is-new");
  if (marked) {
    marked.scrollIntoView({ block: "nearest" });
    window.setTimeout(() => numbersList.querySelectorAll(".is-new").forEach((element) => element.classList.remove("is-new")), 1600);
    window.setTimeout(() => numbersList.querySelectorAll(".is-duplicate").forEach((element) => element.classList.remove("is-duplicate")), 4000);
  }
}

function hideNumbersAlert() {
  numbersAlert.hidden = true;
  numbersAlertText.textContent = "";
}

// 重複を、一覧の何番目にあるかと一緒に警告する（閉じるか、次に重複なく追加するまで残す）
function showNumbersAlert(duplicates) {
  const unique = [...new Set(duplicates)];
  const place = (value) => `${value}（${ticketNumbers.indexOf(value) + 1}番目）`;
  numbersAlertText.textContent = unique.length === 1
    ? `${place(unique[0])}はすでに入っています。追加していません。`
    : `重複が${unique.length}件：${unique.slice(0, 3).map(place).join("、")}${unique.length > 3 ? " など" : ""}はすでに入っています。追加していません。`;
  numbersAlert.hidden = false;
  numbersAlert.classList.remove("is-shake");
  numbersAlert.getBoundingClientRect();
  numbersAlert.classList.add("is-shake");
  if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
  keepNumbersKeypadInView();
}

// とても低い画面で警告や長いお知らせが入りきらないときは、シートを下までスクロールして
// テンキーと入力欄が見える位置のままにする（収まれば、ブラウザが自動で上に戻す）
function keepNumbersKeypadInView() {
  const overflow = numbersForm.scrollHeight - numbersForm.clientHeight;
  if (overflow > 0) numbersForm.scrollTop = overflow;
}

numbersAlertClose.addEventListener("click", () => {
  hideNumbersAlert();
  numbersForm.focus({ preventScroll: true });
});

// 改行・スペース・カンマで区切って、まとめて追加する。全角の数字は半角にそろえる
function addTicketNumbers(text) {
  const tokens = text.normalize("NFKC").split(NUMBER_SEPARATORS).map((token) => token.trim()).filter(Boolean);
  if (tokens.length === 0) {
    setNumbersMessage("番号を入力してください。", "warning");
    return { accepted: [], invalid: [] };
  }
  const added = [];
  const duplicates = [];
  const invalid = [];
  tokens.forEach((token) => {
    if (token.length > MAX_NUMBER_LENGTH || !/^[0-9A-Za-z-]+$/.test(token)) invalid.push(token);
    else if (ticketNumbers.includes(token) || added.includes(token)) duplicates.push(token);
    else added.push(token);
  });
  const accepted = added.slice(0, Math.max(0, MAX_NUMBERS - ticketNumbers.length));
  ticketNumbers = sortTicketNumbers([...ticketNumbers, ...accepted]);
  saveTicketNumbers();
  renderTicketNumbers(accepted, duplicates);
  // 重複は目立つ警告で知らせる。重複なく追加できたら、前の警告は消す
  if (duplicates.length) showNumbersAlert(duplicates);
  else if (accepted.length) hideNumbersAlert();
  const listText = (items) => `${items.slice(0, 3).join("、")}${items.length > 3 ? " など" : ""}`;
  const notes = [];
  if (invalid.length) notes.push(`${listText(invalid)} は番号として使えません`);
  if (added.length > accepted.length) notes.push(`入れられるのは${MAX_NUMBERS.toLocaleString("ja-JP")}件までです`);
  if (accepted.length === 0) {
    setNumbersMessage(notes.length ? `${notes.join("。")}。` : `追加した番号はありません（${numbersTotalText()}）`, notes.length || duplicates.length ? "warning" : "");
  } else {
    const head = `${accepted.length === 1 ? `${accepted[0]} を追加しました` : `${accepted.length}件を追加しました`}（${numbersTotalText()}）`;
    setNumbersMessage(notes.length ? `${head}。${notes.join("。")}。` : head, notes.length || duplicates.length ? "warning" : "ok");
  }
  return { accepted, invalid };
}

// 「追加」：テンキーの右下のキー、または Enter キー。
// フォーカスは動かさない（端末のキーボードで打っているときは、そのまま次の番号を打てる）
numbersForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const { accepted, invalid } = addTicketNumbers(numbersInput.value);
  // 使えない文字だけだったときは、直せるように入力を残す
  if (accepted.length > 0 || invalid.length === 0) numbersInput.value = "";
});

// テンキーで打つ。番号の長さの上限を超えるときは打たない
function typeTicketNumber(text) {
  if (numbersInput.value.length + text.length > MAX_NUMBER_LENGTH) {
    setNumbersMessage(`番号は${MAX_NUMBER_LENGTH}文字までです。`, "warning");
    return;
  }
  numbersInput.value += text;
}

const backspaceTicketNumber = () => { numbersInput.value = Array.from(numbersInput.value).slice(0, -1).join(""); };

// 「貼り付け」：コピーした番号（改行・スペース・カンマ区切り）をまとめて追加する。
// 読み取れない環境では、入力欄を長押しして貼り付ける方法を案内する
async function pasteTicketNumbers() {
  let text;
  try {
    text = await navigator.clipboard.readText();
  } catch (_) {
    setNumbersMessage("ここでは「貼り付け」キーが使えません。入力欄を長押しして「ペースト」を選んでください。", "warning");
    return;
  }
  if (!text || !text.trim()) {
    setNumbersMessage("コピーした番号がありません。番号をコピーしてから押してください。", "warning");
    return;
  }
  addTicketNumbers(text);
}

// マウスで押してもフォーカスを動かさない（入力欄にいれば、そのまま打ち続けて Enter で追加できる）
numbersKeypad.addEventListener("mousedown", (event) => {
  if (event.target instanceof Element && event.target.closest("button")) event.preventDefault();
});

numbersKeypad.addEventListener("click", (event) => {
  const key = event.target instanceof Element ? event.target.closest("[data-num-key]") : null;
  if (!key) return;
  const name = key.dataset.numKey;
  if (name === "back") backspaceTicketNumber();
  else if (name === "clear") numbersInput.value = "";
  else if (name === "paste") pasteTicketNumbers();
  else typeTicketNumber(name);
});

// パソコンのキーボード：入力欄の外にいるときも、数字・英字・Backspace・Enter で打てるようにする
numbersForm.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target === numbersInput) return;
  // ボタンの上の Enter・スペースは、そのボタンを押す
  if (target && target.closest("button") && (event.key === "Enter" || event.key === " ")) return;
  if (event.key.length === 1 && /^[0-9A-Za-z-]$/.test(event.key)) {
    event.preventDefault();
    typeTicketNumber(event.key);
  } else if (event.key === "Backspace") {
    event.preventDefault();
    backspaceTicketNumber();
  } else if (event.key === "Enter") {
    event.preventDefault();
    numbersAddButton.click();
  }
});

// 「ABC」：英字の入った番号のときだけ、端末のキーボードを出す。キーボードを閉じるとテンキーに戻る
function setNumbersKeyboard(on) {
  numbersInput.setAttribute("inputmode", on ? "text" : "none");
  numbersKeyboardButton.setAttribute("aria-pressed", String(on));
  numbersKeyboardButton.setAttribute("aria-label", on ? "テンキーに戻す" : "英字も入れる（端末のキーボードで入力）");
  numbersKeyboardLabel.textContent = on ? "123" : "ABC";
}

const numbersKeyboardOpen = () => numbersInput.getAttribute("inputmode") === "text" && document.activeElement === numbersInput;
let numbersKeyboardWasOpen = false;
// タップした時点で入力欄からフォーカスが外れるので、押す前の状態を覚えておく
numbersKeyboardButton.addEventListener("pointerdown", () => { numbersKeyboardWasOpen = numbersKeyboardOpen(); });
numbersKeyboardButton.addEventListener("click", () => {
  const wasOpen = numbersKeyboardWasOpen || numbersKeyboardOpen();
  numbersKeyboardWasOpen = false;
  if (wasOpen) {
    setNumbersKeyboard(false);
    numbersForm.focus({ preventScroll: true });
    return;
  }
  setNumbersKeyboard(true);
  numbersInput.focus();
});
numbersInput.addEventListener("blur", () => setNumbersKeyboard(false));

// 複数の番号を貼り付けたときは、区切りを残したまままとめて追加する
numbersInput.addEventListener("paste", (event) => {
  const text = event.clipboardData ? event.clipboardData.getData("text") : "";
  if (!NUMBER_SEPARATORS.test(text.trim())) return;
  event.preventDefault();
  addTicketNumbers(text);
});

numbersList.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-remove-number]") : null;
  const value = button ? ticketNumbers[Number(button.dataset.removeNumber)] : undefined;
  if (value === undefined) return;
  ticketNumbers = ticketNumbers.filter((item) => item !== value);
  saveTicketNumbers();
  renderTicketNumbers();
  setNumbersMessage(`${value} を消しました（${numbersTotalText()}）`);
});

// 小さい順に1行ずつ並べ、10個ごとに空行をはさむ（「貼り付け」で戻すときは、空行は区切りとして読み飛ばす）
function ticketNumbersText() {
  const groups = [];
  for (let start = 0; start < ticketNumbers.length; start += NUMBERS_GROUP_SIZE) {
    groups.push(ticketNumbers.slice(start, start + NUMBERS_GROUP_SIZE).join("\n"));
  }
  return groups.join("\n\n");
}

numbersCopyButton.addEventListener("click", async () => {
  if (ticketNumbers.length === 0) return;
  flashButton(numbersCopyButton, (await copyText(ticketNumbersText())) ? "コピーしました" : "コピーできません");
});

let numbersClearTimer = 0;

function disarmNumbersClear() {
  window.clearTimeout(numbersClearTimer);
  numbersClearButton.classList.remove("is-armed");
  numbersClearButton.textContent = "すべて消す";
}

numbersClearButton.addEventListener("click", () => {
  if (!numbersClearButton.classList.contains("is-armed")) {
    numbersClearButton.classList.add("is-armed");
    numbersClearButton.textContent = "もう一度で消去";
    numbersClearTimer = window.setTimeout(disarmNumbersClear, 3000);
    return;
  }
  disarmNumbersClear();
  ticketNumbers = [];
  saveTicketNumbers();
  renderTicketNumbers();
  hideNumbersAlert();
  setNumbersMessage("すべて消しました");
});

numbersOpenButton.addEventListener("click", () => {
  disarmNumbersClear();
  hideNumbersAlert();
  setNumbersKeyboard(false);
  setNumbersMessage(defaultNumbersMessage);
  renderTicketNumbers();
  // 指で使う端末では、画面のキーボードを出さない（テンキーで打つ）。マウスの端末では入力欄から打てるようにする
  const finePointer = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  openSheet(numbersSheet, { focus: finePointer ? numbersInput : numbersForm, returnFocus: menuButton });
  numbersScroll.scrollTop = 0;
});

// iPhone の Safari で、キーを押している間の見た目（:active）を出すため
document.addEventListener("touchstart", () => {}, { passive: true });

numbersCloseButton.addEventListener("click", () => closeSheet());

renderTicketNumbers();

/* ---- 電卓（画面に浮かぶボタンから開く。結果のコピーと計算のログ付き） ---- */

const CALC_LOG_KEY = "event-cash-ticket-calc-log-v1";
const CALC_UI_KEY = "event-cash-ticket-calc-ui-v1";
const MAX_CALC_LOG = 50;
const MAX_CALC_DIGITS = 15;
const FAB_SIZE = 56;
const FAB_EDGE = 12;
const FAB_IDLE_MS = 3000;
const CALC_OPS = { "+": "＋", "-": "−", "*": "×", "/": "÷" };

const calcFab = document.getElementById("calc-fab");
const calcPanel = document.getElementById("calc-panel");
const calcExpressionElement = document.getElementById("calc-expression");
const calcResultElement = document.getElementById("calc-result");
const calcCopyButton = document.getElementById("calc-copy");
const calcClearKey = document.getElementById("calc-clear-key");
const calcKeysView = document.getElementById("calc-keys-view");
const calcLogView = document.getElementById("calc-log-view");
const calcViewKeysButton = document.getElementById("calc-view-keys");
const calcViewLogButton = document.getElementById("calc-view-log");
const calcLogCount = document.getElementById("calc-log-count");
const calcLogList = document.getElementById("calc-log-list");
const calcLogEmpty = document.getElementById("calc-log-empty");
const calcLogClearButton = document.getElementById("calc-log-clear");
const calcCloseButton = document.getElementById("calc-close");
const calcOpenButton = document.getElementById("calc-open-button");
const calcFabToggle = document.getElementById("calc-fab-toggle");
const safeProbe = document.getElementById("safe-probe");

// tokens: 確定した数と演算子 [数, 演算子, 数, 演算子 …]
// input: 入力中の数（文字列）。演算子を押した直後は null
// done: 「=」で計算した直後（数字を押すと新しい計算になる）
const calc = { tokens: [], input: "0", done: false, error: false, lastExpression: "" };
let calcLog = [];

// 0.1 + 0.2 のような小数の誤差を丸める
const roundCalc = (value) => (Number.isFinite(value) ? Number(value.toFixed(10)) : NaN);
const plainNumber = (value) => (Number.isFinite(value) ? String(value) : "");

// × ÷ を先に計算する（2 + 3 × 4 = 14）
function evaluateCalc(list) {
  if (list.length === 0) return 0;
  const terms = [list[0]];
  for (let index = 1; index < list.length; index += 2) {
    const op = list[index];
    const value = list[index + 1];
    if (op === "*") {
      terms[terms.length - 1] *= value;
    } else if (op === "/") {
      if (value === 0) return NaN;
      terms[terms.length - 1] /= value;
    } else {
      terms.push(op, value);
    }
  }
  let result = terms[0];
  for (let index = 1; index < terms.length; index += 2) {
    result = terms[index] === "+" ? result + terms[index + 1] : result - terms[index + 1];
  }
  return roundCalc(result);
}

function formatCalcNumber(value) {
  if (!Number.isFinite(value)) return "エラー";
  if (Math.abs(value) >= 1e15) return value.toExponential(6);
  return value.toLocaleString("ja-JP", { maximumFractionDigits: 10 }).replace("-", "−");
}

// 入力中の数は、末尾の「.」や小数の0も打ったとおりに見せる
function formatCalcInput(text) {
  const negative = text.startsWith("-");
  const [integer, fraction] = text.replace("-", "").split(".");
  const formatted = Number(integer || "0").toLocaleString("ja-JP");
  return `${negative ? "−" : ""}${formatted}${fraction !== undefined ? `.${fraction}` : ""}`;
}

const calcTokensText = (list) => list.map((item, index) => (index % 2 ? CALC_OPS[item] : formatCalcNumber(item))).join(" ");

function currentCalcValue() {
  if (calc.error) return NaN;
  if (calc.input !== null) return Number(calc.input);
  return evaluateCalc(calc.tokens.slice(0, -1));
}

function renderCalc() {
  calcExpressionElement.textContent = calc.error || calc.done ? calc.lastExpression : calcTokensText(calc.tokens);
  let text;
  if (calc.error) text = "エラー";
  else if (calc.done) text = formatCalcNumber(Number(calc.input));
  else if (calc.input !== null) text = formatCalcInput(calc.input);
  else text = formatCalcNumber(currentCalcValue());
  calcResultElement.textContent = text;
  calcResultElement.dataset.size = text.length > 13 ? "s" : text.length > 9 ? "m" : "l";
  calcClearKey.textContent = calc.input !== null && calc.input !== "0" && !calc.done && !calc.error ? "C" : "AC";
  const pendingOp = calc.input === null ? calc.tokens[calc.tokens.length - 1] : null;
  calcPanel.querySelectorAll('[data-calc="op"]').forEach((key) => key.classList.toggle("is-pending", key.dataset.op === pendingOp));
}

function resetCalc() {
  calc.tokens = [];
  calc.input = "0";
  calc.done = false;
  calc.error = false;
  calc.lastExpression = "";
}

function calcDigit(digit) {
  if (calc.error || calc.done) resetCalc();
  if (calc.input === null || calc.input === "0") {
    calc.input = digit === "00" ? "0" : digit;
  } else if (calc.input.replace(/[-.]/g, "").length + digit.length <= MAX_CALC_DIGITS) {
    calc.input += digit;
  }
}

function calcDot() {
  if (calc.error || calc.done) resetCalc();
  if (calc.input === null) calc.input = "0.";
  else if (!calc.input.includes(".")) calc.input += ".";
}

function calcOperator(op) {
  if (calc.error) return;
  if (calc.done) {
    // 計算結果に続けて計算する
    calc.tokens = [];
    calc.done = false;
  }
  if (calc.input === null) {
    // 演算子を押し直したときは入れ替える
    if (calc.tokens.length > 0) calc.tokens[calc.tokens.length - 1] = op;
    return;
  }
  calc.tokens.push(Number(calc.input), op);
  calc.input = null;
}

function calcEquals() {
  if (calc.error || calc.done) return;
  const list = calc.input === null ? calc.tokens.slice(0, -1) : [...calc.tokens, Number(calc.input)];
  if (list.length < 3) return;
  const expression = calcTokensText(list);
  const result = evaluateCalc(list);
  calc.tokens = [];
  calc.lastExpression = `${expression} =`;
  if (!Number.isFinite(result)) {
    calc.error = true;
    calc.input = "0";
    return;
  }
  calc.input = String(result);
  calc.done = true;
  addCalcLog(expression, result);
}

// ＋ − の後の % は「前の数の何%」（3,000 − 10% = 2,700）。それ以外は 100 で割る
function calcPercent() {
  if (calc.error || calc.input === null) return;
  const value = Number(calc.input);
  const lastOp = calc.tokens[calc.tokens.length - 1];
  const base = calc.tokens.length >= 2 && (lastOp === "+" || lastOp === "-") ? evaluateCalc(calc.tokens.slice(0, -1)) : null;
  calc.input = String(roundCalc(base === null ? value / 100 : (base * value) / 100));
  calc.done = false;
}

function calcBack() {
  if (calc.error) {
    resetCalc();
    return;
  }
  if (calc.done) {
    // 結果は残して、式の表示だけ消す
    calc.done = false;
    calc.lastExpression = "";
    return;
  }
  if (calc.input === null) {
    // 押したばかりの演算子を取り消して、前の数の入力に戻る
    calc.tokens.pop();
    calc.input = String(calc.tokens.pop());
    return;
  }
  const next = calc.input.slice(0, -1);
  calc.input = next === "" || next === "-" ? "0" : next;
}

// C：入力中の数だけ消す。AC：すべて消す
function calcClear() {
  if (calc.input !== null && calc.input !== "0" && !calc.done && !calc.error) calc.input = "0";
  else resetCalc();
}

function pressCalc(action, value) {
  if (action === "digit") calcDigit(value);
  else if (action === "dot") calcDot();
  else if (action === "op") calcOperator(value);
  else if (action === "equals") calcEquals();
  else if (action === "percent") calcPercent();
  else if (action === "back") calcBack();
  else if (action === "clear") calcClear();
  renderCalc();
}

calcPanel.addEventListener("click", (event) => {
  const key = event.target instanceof Element ? event.target.closest("[data-calc]") : null;
  if (key) pressCalc(key.dataset.calc, key.dataset.digit ?? key.dataset.op);
});

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px;";
    document.body.append(area);
    area.select();
    let copied = false;
    try { copied = document.execCommand("copy"); } catch (_) { copied = false; }
    area.remove();
    return copied;
  }
}

// ボタンの文字を少しのあいだ「コピーしました」などに変える
function flashButton(button, text) {
  if (!button.dataset.label) button.dataset.label = button.textContent;
  button.textContent = text;
  button.classList.add("is-done");
  window.clearTimeout(Number(button.dataset.timer));
  button.dataset.timer = String(window.setTimeout(() => {
    button.textContent = button.dataset.label;
    button.classList.remove("is-done");
  }, 1400));
}

// 入力欄にそのまま貼れるように、桁区切りのない数字をコピーする
calcCopyButton.addEventListener("click", async () => {
  const text = plainNumber(currentCalcValue());
  if (!text) return;
  flashButton(calcCopyButton, (await copyText(text)) ? "コピーしました" : "コピーできません");
});

/* 計算のログ（この端末にだけ保存。新しいものが上） */

function readCalcLog() {
  try {
    const list = JSON.parse(localStorage.getItem(CALC_LOG_KEY));
    return Array.isArray(list) ? list.filter((item) => item && typeof item.e === "string" && Number.isFinite(item.r)).slice(-MAX_CALC_LOG) : [];
  } catch (_) {
    return [];
  }
}

function saveCalcLog() {
  try {
    if (calcLog.length) localStorage.setItem(CALC_LOG_KEY, JSON.stringify(calcLog));
    else localStorage.removeItem(CALC_LOG_KEY);
  } catch (_) { /* 保存不可でも計算は継続 */ }
}

function addCalcLog(expression, result) {
  calcLog.push({ e: expression, r: result, t: Date.now() });
  calcLog = calcLog.slice(-MAX_CALC_LOG);
  saveCalcLog();
  renderCalcLog();
}

const formatLogTime = (time) => new Date(time).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

function renderCalcLog() {
  calcLogCount.textContent = calcLog.length ? String(calcLog.length) : "";
  calcLogEmpty.hidden = calcLog.length > 0;
  calcLogClearButton.hidden = calcLog.length === 0;
  calcLogList.innerHTML = calcLog.map((item, index) => ({ item, index })).reverse().map(({ item, index }) => {
    const result = escapeHtml(formatCalcNumber(item.r));
    return `
      <li class="calc-log-item">
        <button class="calc-log-use" type="button" data-log-use="${index}" aria-label="${escapeHtml(item.e)} ＝ ${result}。この結果を電卓で使う">
          <span class="calc-log-expr">${escapeHtml(item.e)} =</span>
          <span class="calc-log-result">${result}</span>
          <span class="calc-log-time">${escapeHtml(formatLogTime(item.t))}</span>
        </button>
        <button class="calc-log-copy" type="button" data-log-copy="${index}" aria-label="${result}をコピー">コピー</button>
      </li>`;
  }).join("");
}

function showCalcView(view) {
  const showLog = view === "log";
  calcKeysView.hidden = showLog;
  calcLogView.hidden = !showLog;
  calcViewKeysButton.classList.toggle("is-active", !showLog);
  calcViewLogButton.classList.toggle("is-active", showLog);
  calcViewKeysButton.setAttribute("aria-selected", String(!showLog));
  calcViewLogButton.setAttribute("aria-selected", String(showLog));
  if (!showLog) disarmCalcLogClear();
}

calcViewKeysButton.addEventListener("click", () => showCalcView("keys"));
calcViewLogButton.addEventListener("click", () => showCalcView("log"));

// ログをタップするとその結果を電卓に呼び出し、「コピー」で結果をコピーする
calcLogList.addEventListener("click", async (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const copyButton = target?.closest("[data-log-copy]");
  if (copyButton) {
    const item = calcLog[Number(copyButton.dataset.logCopy)];
    if (item) flashButton(copyButton, (await copyText(plainNumber(item.r))) ? "コピー済み" : "失敗");
    return;
  }
  const useButton = target?.closest("[data-log-use]");
  const item = useButton ? calcLog[Number(useButton.dataset.logUse)] : null;
  if (!item) return;
  resetCalc();
  calc.input = String(item.r);
  calc.done = true;
  calc.lastExpression = `${item.e} =`;
  showCalcView("keys");
  renderCalc();
});

// 消すときは2回押す（1回目で確認の表示に変わる）
let calcClearArmTimer = 0;

function disarmCalcLogClear() {
  window.clearTimeout(calcClearArmTimer);
  calcLogClearButton.classList.remove("is-armed");
  calcLogClearButton.textContent = "ログをすべて消す";
}

calcLogClearButton.addEventListener("click", () => {
  if (!calcLogClearButton.classList.contains("is-armed")) {
    calcLogClearButton.classList.add("is-armed");
    calcLogClearButton.textContent = "もう一度押すと、ログをすべて消します";
    calcClearArmTimer = window.setTimeout(disarmCalcLogClear, 3000);
    return;
  }
  disarmCalcLogClear();
  calcLog = [];
  saveCalcLog();
  renderCalcLog();
});

/* 電卓の開閉と、画面に浮かぶボタン（AssistiveTouch のように動かせる） */

function readCalcUi() {
  // 最初は左下寄り（右側には＋／−ボタンが並ぶので、押し間違えにくい左に置く）
  const fallback = { showFab: true, side: "left", topRatio: 0.7 };
  try {
    const saved = JSON.parse(localStorage.getItem(CALC_UI_KEY));
    if (!saved || typeof saved !== "object") return fallback;
    return {
      showFab: saved.showFab !== false,
      side: saved.side === "left" ? "left" : "right",
      topRatio: Number.isFinite(saved.topRatio) ? Math.min(1, Math.max(0, saved.topRatio)) : fallback.topRatio,
    };
  } catch (_) {
    return fallback;
  }
}

let calcUi = readCalcUi();

function saveCalcUi() {
  try { localStorage.setItem(CALC_UI_KEY, JSON.stringify(calcUi)); } catch (_) { /* 何もしない */ }
}

function safeInsets() {
  const style = getComputedStyle(safeProbe);
  return {
    top: parseFloat(style.paddingTop) || 0,
    right: parseFloat(style.paddingRight) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
    left: parseFloat(style.paddingLeft) || 0,
  };
}

// ボタンを置ける縦の範囲（上のメニューバーの下から、画面の下まで）
function fabBounds() {
  const inset = safeInsets();
  const bar = document.querySelector(".tally-bar-inner");
  const barBottom = bar ? bar.getBoundingClientRect().bottom : inset.top + 56;
  const minTop = Math.max(inset.top, barBottom) + 10;
  const maxTop = Math.max(minTop, window.innerHeight - inset.bottom - FAB_SIZE - 16);
  return { inset, minTop, maxTop };
}

function placeFab(animate = false) {
  if (calcFab.hidden) return;
  const { inset, minTop, maxTop } = fabBounds();
  const x = calcUi.side === "left" ? inset.left + FAB_EDGE : window.innerWidth - inset.right - FAB_EDGE - FAB_SIZE;
  const y = minTop + calcUi.topRatio * (maxTop - minTop);
  if (!animate) calcFab.style.transition = "none";
  calcFab.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  if (!animate) {
    calcFab.getBoundingClientRect();
    calcFab.style.transition = "";
  }
}

// しばらく触らないと、ボタンを少し薄くする
let fabIdleTimer = 0;
function scheduleFabIdle() {
  calcFab.classList.remove("is-idle");
  window.clearTimeout(fabIdleTimer);
  fabIdleTimer = window.setTimeout(() => calcFab.classList.add("is-idle"), FAB_IDLE_MS);
}

function updateFabVisibility() {
  calcFab.hidden = !calcUi.showFab || !calcPanel.hidden;
  calcFabToggle.setAttribute("aria-checked", String(calcUi.showFab));
  if (!calcFab.hidden) {
    placeFab();
    scheduleFabIdle();
  }
}

let calcReturnFocus = null;

function openCalc() {
  if (activeSheet) closeSheet({ restoreFocus: false });
  calcReturnFocus = calcUi.showFab ? calcFab : menuButton;
  calcPanel.hidden = false;
  updateFabVisibility();
  showCalcView("keys");
  renderCalc();
  calcPanel.focus({ preventScroll: true });
}

function closeCalc({ restoreFocus = true } = {}) {
  calcPanel.hidden = true;
  disarmCalcLogClear();
  updateFabVisibility();
  if (restoreFocus && calcReturnFocus && !calcReturnFocus.hidden) calcReturnFocus.focus({ preventScroll: true });
}

calcCloseButton.addEventListener("click", closeCalc);
calcOpenButton.addEventListener("click", openCalc);
calcFabToggle.addEventListener("click", () => {
  calcUi.showFab = !calcUi.showFab;
  saveCalcUi();
  updateFabVisibility();
});

// ボタンはドラッグで好きな位置へ動かせ、離すと近いほうの左右の端に寄る。タップで電卓を開く
let fabDrag = null;
let fabSuppressClick = false;

calcFab.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  scheduleFabIdle();
  const rect = calcFab.getBoundingClientRect();
  fabDrag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, moved: false };
  fabSuppressClick = false;
  try { calcFab.setPointerCapture(event.pointerId); } catch (_) { /* すでに離れている */ }
});

calcFab.addEventListener("pointermove", (event) => {
  if (!fabDrag || event.pointerId !== fabDrag.pointerId) return;
  if (!fabDrag.moved && Math.hypot(event.clientX - fabDrag.startX, event.clientY - fabDrag.startY) < 6) return;
  fabDrag.moved = true;
  calcFab.classList.add("is-dragging");
  const x = Math.min(window.innerWidth - FAB_SIZE - 4, Math.max(4, event.clientX - fabDrag.offsetX));
  const y = Math.min(window.innerHeight - FAB_SIZE - 4, Math.max(4, event.clientY - fabDrag.offsetY));
  calcFab.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
});

function finishFabDrag(event) {
  if (!fabDrag || event.pointerId !== fabDrag.pointerId) return;
  const { moved } = fabDrag;
  fabDrag = null;
  calcFab.classList.remove("is-dragging");
  if (!moved) return;
  fabSuppressClick = true;
  const rect = calcFab.getBoundingClientRect();
  const { minTop, maxTop } = fabBounds();
  calcUi.side = rect.left + FAB_SIZE / 2 < window.innerWidth / 2 ? "left" : "right";
  calcUi.topRatio = maxTop > minTop ? Math.min(1, Math.max(0, (rect.top - minTop) / (maxTop - minTop))) : 0;
  saveCalcUi();
  placeFab(true);
  scheduleFabIdle();
}

calcFab.addEventListener("pointerup", finishFabDrag);
calcFab.addEventListener("pointercancel", (event) => {
  finishFabDrag(event);
  placeFab(true);
});
calcFab.addEventListener("click", () => {
  if (fabSuppressClick) {
    fabSuppressClick = false;
    return;
  }
  openCalc();
});
calcFab.addEventListener("contextmenu", (event) => event.preventDefault());
window.addEventListener("resize", () => placeFab());

// キーボード：数字・＋−×÷（* /）・Enter（=）・Backspace・Delete（AC）・%・Esc（閉じる）
document.addEventListener("keydown", (event) => {
  if (calcPanel.hidden || activeSheet || event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target;
  const typingInPage = target instanceof Element && Boolean(target.closest("input, textarea, select")) && !calcPanel.contains(target);
  // Esc は、画面の入力欄に文字を入れている途中でも電卓を閉じる（入力中の欄からはフォーカスを動かさない）
  if (event.key === "Escape") {
    event.preventDefault();
    closeCalc({ restoreFocus: !typingInPage });
    return;
  }
  if (typingInPage) return;
  const { key } = event;
  let action = null;
  let value;
  if (/^[0-9]$/.test(key)) {
    action = "digit";
    value = key;
  } else if (key === ".") {
    action = "dot";
  } else if (key in CALC_OPS) {
    action = "op";
    value = key;
  } else if (key === "Enter" || key === "=") {
    action = "equals";
  } else if (key === "Backspace") {
    action = "back";
  } else if (key === "Delete" || key === "c" || key === "C") {
    action = "clear";
  } else if (key === "%") {
    action = "percent";
  }
  if (!action) return;
  event.preventDefault();
  pressCalc(action, value);
});

calcLog = readCalcLog();
renderCalcLog();
renderCalc();
updateFabVisibility();

/* ---- オフライン対応と更新のお知らせ ---- */

function setupServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  let waitingWorker = null;
  let updateRequested = false;
  let reloading = false;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading || (!hadController && !updateRequested)) return;
    reloading = true;
    window.location.reload();
  });

  function showUpdate(worker) {
    waitingWorker = worker;
    updateBanner.hidden = false;
    document.body.classList.add("has-update-banner");
  }

  updateButton.addEventListener("click", () => {
    if (!waitingWorker) return;
    updateRequested = true;
    updateButton.disabled = true;
    updateButton.textContent = "更新中…";
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
    // 切り替えの通知が届かない場合に備えて、少し待ってから再読み込みする
    window.setTimeout(() => window.location.reload(), 4000);
  });

  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./sw.js");
      if (registration.waiting && navigator.serviceWorker.controller) showUpdate(registration.waiting);
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) showUpdate(worker);
        });
      });
      // ホーム画面から開き直したときにも新しいバージョンを確認する
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") registration.update().catch(() => { /* 圏外など */ });
      });
    } catch (_) { /* 未対応・失敗時も通常どおり動作 */ }
  });
}

setupServiceWorker();
