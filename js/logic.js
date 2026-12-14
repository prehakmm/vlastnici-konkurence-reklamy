/* Čisté funkce dashboardu. Bez DOM, aby šly pustit i v Node. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.Konkurence = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const SURFACE_STOP = new Set(["být", "byť"]);

  const STOP = new Set(
    [
      "aby", "ale", "ani", "ano", "asi", "az", "bude", "budou", "bych", "bychom", "byste",
      "byl", "byla", "byli", "bylo", "byly", "cca", "co", "diky", "do", "ho", "jak", "jako",
      "jde", "jej", "jeho", "jeji", "jejich", "jemu", "jen", "jeste", "jiz", "jsem", "jsi",
      "jsme", "jste", "jsou", "kam", "kde", "kdo", "kdy", "kdyz", "ktera", "ktere", "ktereho",
      "kteri", "kterou", "ktery", "kterym", "kterymi", "kterych", "maji", "mate", "mezi",
      "mne", "mohou", "muj", "muze", "musi", "my", "na", "nad", "nam", "nami", "nas", "ne",
      "nebo", "neni", "nejsou", "nejste", "nez", "nic", "od", "pak", "po", "pod", "podle",
      "pouze", "pred", "pres", "pri", "pro", "proc", "proto", "protoze", "se", "si", "sve",
      "sveho", "svem", "svou", "svuj", "svych", "svym", "ta", "tak", "take", "takze", "tam",
      "tato", "tech", "techto", "tedy", "ten", "tento", "teto", "tim", "timto", "toho",
      "tohoto", "tom", "tomto", "tomu", "tomuto", "tu", "tuto", "tyto", "uz", "vam", "vami",
      "vas", "vase", "vasi", "vasich", "ve", "velmi", "vice", "vsak", "vse", "vsechno",
      "vsechny", "vsichni", "za", "ze", "zde"
    ]
  );

  function stripDiacritics(value) {
    return String(value == null ? "" : value)
      .normalize("NFD")
      .replace(/\p{M}/gu, "");
  }

  function normalize(value) {
    return stripDiacritics(value)
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));
  }

  function plural(n, one, few, many) {
    const x = Math.abs(Math.trunc(Number(n)));
    if (x === 1) return one;
    if (x >= 2 && x <= 4) return few;
    return many;
  }

  function formatNumber(value, options) {
    return new Intl.NumberFormat("cs-CZ", options || {}).format(value);
  }

  function formatDate(iso) {
    if (!iso) return "—";
    const date = new Date(String(iso) + "T00:00:00Z");
    if (Number.isNaN(date.getTime())) return String(iso);
    return new Intl.DateTimeFormat("cs-CZ", {
      day: "numeric",
      month: "numeric",
      year: "numeric",
      timeZone: "UTC"
    }).format(date);
  }

  function formatDayMonth(iso) {
    const date = new Date(String(iso) + "T00:00:00Z");
    if (Number.isNaN(date.getTime())) return String(iso);
    return date.getUTCDate() + ". " + (date.getUTCMonth() + 1) + ".";
  }

  function indexDates(index) {
    const list = Array.isArray(index) ? index : (index && (index.snapshots || index.dates)) || [];
    const dates = [];
    const seen = new Set();
    for (const item of list) {
      const date = typeof item === "string" ? item : item && item.date;
      if (!date || seen.has(date)) continue;
      seen.add(date);
      dates.push(String(date));
    }
    return dates.sort();
  }

  function headlinesOf(ad) {
    if (!ad) return [];
    if (Array.isArray(ad.headlines)) {
      return ad.headlines.map((item) => String(item == null ? "" : item)).filter((item) => item.trim());
    }
    if (ad.headlines == null || String(ad.headlines).trim() === "") return [];
    return [String(ad.headlines)];
  }

  function textOrEmpty(value) {
    return value == null ? "" : String(value);
  }

  function copyParts(ad) {
    return [textOrEmpty(ad && ad.primary_text), ...headlinesOf(ad), textOrEmpty(ad && ad.link_description)];
  }

  function copyText(ad) {
    return copyParts(ad).join("\n");
  }

  function themeText(ad) {
    const property = ad && ad.property;
    const propertyText = property
      ? [property.type, property.price, property.location].map(textOrEmpty).join("\n")
      : "";
    return copyText(ad) + "\n" + propertyText;
  }

  function hasProperty(ad) {
    const property = ad && ad.property;
    if (!property || typeof property !== "object") return false;
    return ["type", "price", "location"].some((key) => String(property[key] || "").trim());
  }

  function themesForMatch(themes) {
    return [...(themes || [])].sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  }

  function themesForDisplay(themes) {
    return [...(themes || [])].sort((a, b) => (a.order ?? a.priority ?? 0) - (b.order ?? b.priority ?? 0));
  }

  function classifyTheme(ad, themes) {
    const haystack = normalize(themeText(ad));
    for (const theme of themesForMatch(themes)) {
      if (theme.fallback) continue;
      if (theme.match_property && hasProperty(ad)) return theme.id;
      for (const keyword of theme.keywords || []) {
        const needle = normalize(keyword);
        if (needle && haystack.includes(needle)) return theme.id;
      }
    }
    const fallback = (themes || []).find((theme) => theme.fallback) || (themes || []).find((theme) => theme.id === "ostatni");
    return fallback ? fallback.id : "ostatni";
  }

  function themeById(themes, id) {
    return (themes || []).find((theme) => theme.id === id) || { id: id, label: id || "Ostatní", color: "#8d867f" };
  }

  function claimMatches(ad, claim) {
    const haystack = normalize(copyText(ad));
    return (claim.patterns || []).some((pattern) => {
      const needle = normalize(pattern);
      return needle && haystack.includes(needle);
    });
  }

  function creativeKey(ad) {
    const headlines = headlinesOf(ad)
      .map((item) => item.replace(/\s+/g, " ").trim().toLowerCase())
      .filter(Boolean)
      .join(" | ");
    const parts = [ad && ad.primary_text, headlines, ad && ad.link_description].map((item) =>
      String(item == null ? "" : item)
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase()
    );
    if (!parts.some(Boolean)) return "empty:" + String(ad && ad.library_id != null ? ad.library_id : "");
    return [String((ad && ad.format) || "").toLowerCase(), ...parts].join(" || ");
  }

  function distinctCreativeCount(ads) {
    return new Set((ads || []).map(creativeKey)).size;
  }

  function sumVariants(ads) {
    return (ads || []).reduce((sum, ad) => {
      const count = ad && ad.variants_count;
      if (typeof count === "number" && Number.isFinite(count)) return sum + count;
      return sum + 1;
    }, 0);
  }

  function activeCount(advertiser) {
    if (!advertiser) return 0;
    if (typeof advertiser.active_ads_cz === "number") return advertiser.active_ads_cz;
    return Array.isArray(advertiser.ads) ? advertiser.ads.length : 0;
  }

  function keywordCount(advertiser) {
    if (!advertiser) return null;
    if (typeof advertiser.keyword_bazos_cz_results === "number") return advertiser.keyword_bazos_cz_results;
    if (typeof advertiser.keyword_search_count === "number") return advertiser.keyword_search_count;
    return null;
  }

  function isBazos(advertiser) {
    if (!advertiser) return false;
    if (String(advertiser.page_id) === "505466119635749") return true;
    return typeof advertiser.keyword_bazos_cz_results === "number";
  }

  function findAdvertiser(snapshot, pageId) {
    const id = String(pageId);
    return ((snapshot && snapshot.advertisers) || []).find((item) => String(item.page_id) === id) || null;
  }

  function idOf(ad) {
    if (!ad || ad.library_id == null) return null;
    const id = String(ad.library_id).trim();
    return id ? "id:" + id : null;
  }

  function flowBetween(currentAds, previousAds) {
    const current = currentAds || [];
    const previous = previousAds || [];
    const previousIds = new Set(previous.map(idOf).filter(Boolean));
    const currentIds = new Set(current.map(idOf).filter(Boolean));
    return {
      fresh: current.filter((ad) => {
        const id = idOf(ad);
        return !id || !previousIds.has(id);
      }),
      ended: previous.filter((ad) => {
        const id = idOf(ad);
        return !id || !currentIds.has(id);
      })
    };
  }

  function adsOf(snapshot, pageId) {
    const advertiser = findAdvertiser(snapshot, pageId);
    return advertiser && Array.isArray(advertiser.ads) ? advertiser.ads : [];
  }

  function percentDelta(current, previous) {
    if (previous == null || current == null) return { type: "first", text: "první měření" };
    if (previous === 0 && current === 0) return { type: "flat", text: "0 %" };
    if (previous === 0) return { type: "up", text: "▲ z nuly" };
    const pct = ((current - previous) / Math.abs(previous)) * 100;
    if (!Number.isFinite(pct) || Math.abs(pct) < 0.05) return { type: "flat", text: "0 %" };
    const rounded = Math.round(pct * 10) / 10;
    const abs = formatNumber(Math.abs(rounded), { maximumFractionDigits: 1 });
    if (rounded > 0) return { type: "up", text: "▲ " + abs + " %" };
    return { type: "down", text: "▼ " + abs + " %" };
  }

  function advertiserMetrics(advertiser, dates, snapshots, date) {
    const pageId = advertiser.page_id;
    const index = dates.indexOf(date);
    const hasPrevious = index > 0;
    const currentAds = Array.isArray(advertiser.ads) ? advertiser.ads : [];
    const previousSnapshot = hasPrevious ? snapshots[dates[index - 1]] : null;
    const previousAdvertiser = previousSnapshot ? findAdvertiser(previousSnapshot, pageId) : null;
    const previousAds = previousAdvertiser && Array.isArray(previousAdvertiser.ads) ? previousAdvertiser.ads : [];

    const active = activeCount(advertiser);
    const prevActive = hasPrevious ? (previousAdvertiser ? activeCount(previousAdvertiser) : 0) : null;
    const creatives = distinctCreativeCount(currentAds);
    const prevCreatives = hasPrevious ? distinctCreativeCount(previousAds) : null;
    const variants = currentAds.length
      ? sumVariants(currentAds)
      : typeof advertiser.sum_variants === "number"
        ? advertiser.sum_variants
        : 0;
    const prevVariants = hasPrevious
      ? previousAds.length
        ? sumVariants(previousAds)
        : previousAdvertiser && typeof previousAdvertiser.sum_variants === "number"
          ? previousAdvertiser.sum_variants
          : 0
      : null;

    let fresh = null;
    let ended = null;
    let freshAds = [];
    let endedAds = [];
    let prevFresh = null;
    let prevEnded = null;
    if (hasPrevious) {
      const flow = flowBetween(currentAds, previousAds);
      fresh = flow.fresh.length;
      ended = flow.ended.length;
      freshAds = flow.fresh;
      endedAds = flow.ended;
      if (index > 1) {
        const older = findAdvertiser(snapshots[dates[index - 2]], pageId);
        const olderAds = older && Array.isArray(older.ads) ? older.ads : [];
        const previousFlow = flowBetween(previousAds, olderAds);
        prevFresh = previousFlow.fresh.length;
        prevEnded = previousFlow.ended.length;
      }
    }

    return {
      active,
      prevActive,
      creatives,
      prevCreatives,
      variants,
      prevVariants,
      fresh,
      prevFresh,
      ended,
      prevEnded,
      freshAds,
      endedAds,
      captured: currentAds.length,
      activeAll: typeof advertiser.active_ads_all === "number" ? advertiser.active_ads_all : null,
      keyword: keywordCount(advertiser)
    };
  }

  function advertisersForView(current, previous) {
    const currentList = (current && current.advertisers) || [];
    const seen = new Set(currentList.map((item) => String(item.page_id || item.name)));
    const extra = [];
    for (const item of (previous && previous.advertisers) || []) {
      const key = String(item.page_id || item.name);
      if (seen.has(key)) continue;
      extra.push({
        name: item.name,
        page_id: item.page_id,
        active_ads_cz: 0,
        active_ads_all: 0,
        ads: [],
        sum_variants: 0,
        keyword_bazos_cz_results: item.keyword_bazos_cz_results
      });
    }
    return currentList.concat(extra);
  }

  function collectAds(snapshot, pageId) {
    const out = [];
    for (const advertiser of (snapshot && snapshot.advertisers) || []) {
      if (pageId && String(advertiser.page_id) !== String(pageId)) continue;
      for (const ad of advertiser.ads || []) out.push({ ad, advertiser });
    }
    return out;
  }

  function daysBetween(start, end) {
    if (!start || !end) return null;
    const from = Date.parse(String(start) + "T00:00:00Z");
    const to = Date.parse(String(end) + "T00:00:00Z");
    if (Number.isNaN(from) || Number.isNaN(to)) return null;
    return Math.round((to - from) / 86400000);
  }

  function daysLabel(days) {
    if (days == null || days < 0) return "—";
    return formatNumber(days) + " " + plural(days, "den", "dny", "dní");
  }

  function addDays(iso, days) {
    const date = new Date(String(iso) + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function weekStart(iso) {
    const date = new Date(String(iso) + "T00:00:00Z");
    if (Number.isNaN(date.getTime())) return null;
    const diff = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - diff);
    return date.toISOString().slice(0, 10);
  }

  function weekHistogram(ads) {
    const counts = new Map();
    let missing = 0;
    for (const ad of ads || []) {
      const start = ad && ad.start_date ? weekStart(ad.start_date) : null;
      if (!start) {
        missing += 1;
        continue;
      }
      counts.set(start, (counts.get(start) || 0) + 1);
    }
    const keys = [...counts.keys()].sort();
    if (!keys.length) return { buckets: [], missing };
    const buckets = [];
    let cursor = keys[0];
    const last = keys[keys.length - 1];
    let guard = 0;
    while (cursor <= last && guard < 520) {
      buckets.push({ week: cursor, count: counts.get(cursor) || 0 });
      cursor = addDays(cursor, 7);
      guard += 1;
    }
    return { buckets, missing };
  }

  function keepToken(surface) {
    const lower = String(surface).toLowerCase();
    if (SURFACE_STOP.has(lower)) return false;
    const key = normalize(lower).replace(/\s+/g, "");
    if (/^1[,.]5$/.test(key)) return true;
    if (/^\d/.test(key)) return false;
    if (key.length < 3) return false;
    if (STOP.has(key)) return false;
    return true;
  }

  function tokensOf(text) {
    const raw = String(text == null ? "" : text)
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/www\.\S+/gi, " ");
    const found = raw.match(/[\p{L}\p{N}]+(?:[,.]\p{N}+)?/gu) || [];
    return found.filter(keepToken);
  }

  function bump(map, key, surface) {
    let entry = map.get(key);
    if (!entry) {
      entry = { key, total: 0, surfaces: new Map() };
      map.set(key, entry);
    }
    entry.total += 1;
    entry.surfaces.set(surface, (entry.surfaces.get(surface) || 0) + 1);
  }

  function bestSurface(entry) {
    let best = entry.key;
    let count = -1;
    for (const [surface, times] of entry.surfaces) {
      if (times > count) {
        count = times;
        best = surface;
      }
    }
    return String(best).toLocaleLowerCase("cs");
  }

  function containsPhrase(longer, shorter) {
    const left = longer.split(" ");
    const right = shorter.split(" ");
    if (right.length >= left.length) return false;
    for (let index = 0; index <= left.length - right.length; index += 1) {
      let same = true;
      for (let offset = 0; offset < right.length; offset += 1) {
        if (left[index + offset] !== right[offset]) {
          same = false;
          break;
        }
      }
      if (same) return true;
    }
    return false;
  }

  function languageStats(texts) {
    const words = new Map();
    const phrases = new Map();
    for (const text of texts || []) {
      const tokens = tokensOf(text);
      tokens.forEach((surface) => {
        const key = normalize(surface).replace(/\s+/g, "");
        bump(words, key, surface);
      });
      [2, 3].forEach((size) => {
        for (let index = 0; index <= tokens.length - size; index += 1) {
          const slice = tokens.slice(index, index + size);
          const key = slice.map((token) => normalize(token).replace(/\s+/g, "")).join(" ");
          bump(phrases, key, slice.join(" "));
        }
      });
    }

    const topWords = [...words.values()]
      .filter((entry) => entry.total >= 2)
      .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key, "cs"))
      .slice(0, 12)
      .map((entry) => ({ label: bestSurface(entry), count: entry.total }));

    const phraseEntries = [...phrases.values()].filter((entry) => entry.total >= 2);
    const kept = [];
    const ranked = phraseEntries.sort((a, b) => b.total - a.total || a.key.localeCompare(b.key, "cs"));
    for (const entry of ranked) {
      const shadowed = ranked.some(
        (other) => other !== entry && other.total === entry.total && containsPhrase(other.key, entry.key)
      );
      if (shadowed) continue;
      kept.push({ label: bestSurface(entry), count: entry.total });
      if (kept.length >= 8) break;
    }
    return { words: topWords, phrases: kept };
  }

  function mapNorm(raw) {
    let norm = "";
    const at = [];
    let index = 0;
    for (const char of raw) {
      const base = stripDiacritics(char).toLowerCase();
      for (let offset = 0; offset < base.length; offset += 1) {
        norm += base[offset];
        at.push(index);
      }
      index += char.length;
    }
    at.push(index);
    return { norm, at };
  }

  function highlight(raw, query) {
    const text = raw == null ? "" : String(raw);
    const terms = normalize(query)
      .split(" ")
      .filter((term) => term.length >= 2 || /\d/.test(term));
    if (!text || !terms.length) return escapeHtml(text);
    const mapped = mapNorm(text);
    const ranges = [];
    for (const term of terms) {
      let from = 0;
      while (from <= mapped.norm.length - term.length) {
        const found = mapped.norm.indexOf(term, from);
        if (found < 0) break;
        ranges.push([mapped.at[found], mapped.at[found + term.length]]);
        from = found + term.length;
      }
    }
    if (!ranges.length) return escapeHtml(text);
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const range of ranges) {
      const last = merged[merged.length - 1];
      if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
      else merged.push([range[0], range[1]]);
    }
    let html = "";
    let cursor = 0;
    for (const [start, end] of merged) {
      if (start < cursor) continue;
      html += escapeHtml(text.slice(cursor, start));
      html += "<mark>" + escapeHtml(text.slice(start, end)) + "</mark>";
      cursor = end;
    }
    html += escapeHtml(text.slice(cursor));
    return html;
  }

  function safeColor(color, fallback) {
    return /^#[0-9a-fA-F]{6}$/.test(String(color || "")) ? String(color) : fallback;
  }

  function pageLibraryUrl(pageId) {
    const url = new URL("https://www.facebook.com/ads/library/");
    url.searchParams.set("active_status", "active");
    url.searchParams.set("ad_type", "all");
    url.searchParams.set("country", "CZ");
    url.searchParams.set("view_all_page_id", String(pageId));
    url.searchParams.set("search_type", "page");
    url.searchParams.set("media_type", "all");
    return url.toString();
  }

  function adLibraryUrl(libraryId) {
    return "https://www.facebook.com/ads/library/?id=" + encodeURIComponent(String(libraryId));
  }

  function ctaKey(cta) {
    if (cta == null || String(cta).trim() === "") return "";
    return String(cta).trim().toLowerCase();
  }

  function extractUrl(destination) {
    if (destination == null) return null;
    const match = String(destination).match(/https?:\/\/[^\s)]+/i);
    return match ? match[0] : null;
  }

  function snippet(ad, limit) {
    const text = copyText(ad).replace(/\s+/g, " ").trim();
    const max = limit || 160;
    if (!text) return "Bez textu";
    return text.length > max ? text.slice(0, max - 1) + "…" : text;
  }

  function collectedAt(snapshot, date) {
    return (snapshot && snapshot.collected_at) || date;
  }

  const LONGEVITY_BUCKETS = [
    { id: "d0", label: "0–7 dní", min: 0, max: 7 },
    { id: "d8", label: "8–30 dní", min: 8, max: 30 },
    { id: "d31", label: "31–90 dní", min: 31, max: 90 },
    { id: "d90", label: "90+ dní", min: 91, max: Infinity }
  ];

  function longevityBucketId(days) {
    if (typeof days !== "number" || !Number.isFinite(days) || days < 0) return null;
    const bucket = LONGEVITY_BUCKETS.find((item) => days >= item.min && days <= item.max);
    return bucket ? bucket.id : null;
  }

  function mean(values) {
    const nums = (values || []).filter((value) => typeof value === "number" && Number.isFinite(value));
    if (!nums.length) return null;
    return nums.reduce((sum, value) => sum + value, 0) / nums.length;
  }

  function median(values) {
    const nums = (values || []).filter((value) => typeof value === "number" && Number.isFinite(value)).sort((a, b) => a - b);
    if (!nums.length) return null;
    const mid = Math.floor(nums.length / 2);
    if (nums.length % 2) return nums[mid];
    return (nums[mid - 1] + nums[mid]) / 2;
  }

  function indexAnalyses(index) {
    const list = (index && index.analyses) || [];
    const dates = [];
    const seen = new Set();
    for (const item of list) {
      const date = typeof item === "string" ? item : item && item.date;
      if (!date || seen.has(date)) continue;
      seen.add(date);
      dates.push(String(date));
    }
    return dates.sort();
  }

  function longevityRecords(dates, snapshots, selectedDate, pageId) {
    const index = (dates || []).indexOf(selectedDate);
    if (index < 0) return [];
    const lastById = new Map();
    const anonymous = [];
    for (let cursor = 0; cursor <= index; cursor += 1) {
      const date = dates[cursor];
      collectAds(snapshots[date], pageId).forEach((item) => {
        const id = idOf(item.ad);
        if (!id) {
          if (date === selectedDate) anonymous.push({ item, date });
          return;
        }
        lastById.set(id, { item, date });
      });
    }
    const selectedEnd = collectedAt(snapshots[selectedDate], selectedDate);
    const records = [];
    const push = (entry) => {
      const active = entry.date === selectedDate;
      const end = active ? selectedEnd : collectedAt(snapshots[entry.date], entry.date);
      records.push({
        ad: entry.item.ad,
        advertiser: entry.item.advertiser,
        days: daysBetween(entry.item.ad && entry.item.ad.start_date, end),
        active,
        lastSeen: entry.date
      });
    };
    for (const entry of lastById.values()) push(entry);
    anonymous.forEach(push);
    records.sort((a, b) => {
      const left = a.days == null ? -1 : a.days;
      const right = b.days == null ? -1 : b.days;
      if (right !== left) return right - left;
      return String((a.ad && a.ad.library_id) || "").localeCompare(String((b.ad && b.ad.library_id) || ""), "cs");
    });
    return records;
  }

  return {
    normalize,
    escapeHtml,
    plural,
    formatNumber,
    formatDate,
    formatDayMonth,
    indexDates,
    headlinesOf,
    copyText,
    copyParts,
    classifyTheme,
    themesForDisplay,
    themeById,
    claimMatches,
    creativeKey,
    distinctCreativeCount,
    sumVariants,
    activeCount,
    keywordCount,
    isBazos,
    findAdvertiser,
    idOf,
    flowBetween,
    percentDelta,
    advertiserMetrics,
    advertisersForView,
    collectAds,
    daysBetween,
    daysLabel,
    weekHistogram,
    languageStats,
    highlight,
    safeColor,
    pageLibraryUrl,
    adLibraryUrl,
    ctaKey,
    extractUrl,
    snippet,
    collectedAt,
    adsOf,
    LONGEVITY_BUCKETS,
    longevityBucketId,
    mean,
    median,
    indexAnalyses,
    longevityRecords
  };
});
