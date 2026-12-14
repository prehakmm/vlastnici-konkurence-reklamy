(function () {
  const K = window.Konkurence;
  const PALETTE = ["#d66727", "#98491c", "#263aa9", "#4f5fbe", "#c46a3a", "#8d867f"];
  const FORMAT_LABELS = { image: "Obrázek", video: "Video", carousel: "Karusel" };

  const state = {
    dates: [],
    snapshots: {},
    rules: { themes: [], claims: [] },
    date: null,
    advertiser: "",
    filters: { q: "", theme: "", format: "", cta: "", from: "", to: "" },
    sort: { key: "days", dir: "desc" },
    analysisDates: [],
    analyses: {}
  };
  const charts = {};

  const KPI = [
    {
      key: "active",
      prev: "prevActive",
      label: "Aktivní reklamy",
      hint: "Počet active_ads_cz z Meta Ad Library pro Česko. Když údaj chybí, počítají se zachycené karty."
    },
    {
      key: "creatives",
      prev: "prevCreatives",
      label: "Odlišné kreativy",
      hint: "Unikátní kombinace formátu, primárního textu, nadpisu a popisu u zachycených karet."
    },
    {
      key: "variants",
      prev: "prevVariants",
      label: "Varianty celkem",
      hint: "Součet variants_count u zachycených karet. Chybějící počet se počítá jako 1."
    },
    {
      key: "fresh",
      prev: "prevFresh",
      label: "Nové od minula",
      hint: "Karty, jejichž library_id v předchozím snímku nebylo."
    },
    {
      key: "ended",
      prev: "prevEnded",
      label: "Ukončené od minula",
      hint: "Karty z předchozího snímku, které v tomto snímku chybí."
    }
  ];

  function $(id) {
    return document.getElementById(id);
  }

  function snapshot() {
    return state.snapshots[state.date];
  }

  function previousSnapshot() {
    const index = state.dates.indexOf(state.date);
    return index > 0 ? state.snapshots[state.dates[index - 1]] : null;
  }

  function formatLabel(format) {
    if (format == null || String(format).trim() === "") return "Neuvedeno";
    const key = String(format).toLowerCase();
    return FORMAT_LABELS[key] || String(format);
  }

  function kpiValue(metrics, key) {
    const value = metrics[key];
    if (value == null) return "—";
    return K.formatNumber(value);
  }

  function deltaHtml(current, previous) {
    const delta = K.percentDelta(current, previous);
    return '<p class="delta delta-' + delta.type + '">' + K.escapeHtml(delta.text) + "</p>";
  }

  function kpiGrid(metrics) {
    return (
      '<div class="kpi-grid">' +
      KPI.map((item) => {
        return (
          '<article class="kpi">' +
          '<p class="kpi-label" title="' +
          K.escapeHtml(item.hint) +
          '">' +
          K.escapeHtml(item.label) +
          "</p>" +
          '<p class="kpi-value">' +
          kpiValue(metrics, item.key) +
          "</p>" +
          deltaHtml(metrics[item.key], metrics[item.prev]) +
          "</article>"
        );
      }).join("") +
      "</div>"
    );
  }

  function captureNote(metrics) {
    if (!metrics.captured || metrics.active === metrics.captured) {
      if (metrics.activeAll != null) {
        return (
          '<p class="fine">Ve všech zemích Ad Library uvádí ' +
          K.formatNumber(metrics.activeAll) +
          " aktivních reklam. Změna u karet se počítá proti předchozímu snímku.</p>"
        );
      }
      return '<p class="fine">Změna se počítá proti předchozímu snímku. U prvního měření ji neuvádíme.</p>';
    }
    const all =
      metrics.activeAll != null
        ? " Ve všech zemích je to " + K.formatNumber(metrics.activeAll) + "."
        : "";
    return (
      '<p class="fine">Počet v Ad Library pro ČR: ' +
      K.formatNumber(metrics.active) +
      "." +
      all +
      " Zachycených karet v souboru: " +
      K.formatNumber(metrics.captured) +
      ". Odlišné kreativy, varianty, novinky a úbytky vycházejí ze zachycených karet. Změna se počítá proti předchozímu snímku.</p>"
    );
  }

  function endedList(metrics) {
    if (!metrics.ended) return "";
    const items = metrics.endedAds
      .map((ad) => {
        const href = ad.library_id != null ? K.adLibraryUrl(ad.library_id) : "";
        const link = href
          ? ' <a href="' + K.escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">Ad Library</a>'
          : "";
        const started = ad.start_date ? " · start " + K.escapeHtml(K.formatDate(ad.start_date)) : "";
        return "<li>" + K.escapeHtml(K.snippet(ad)) + started + link + "</li>";
      })
      .join("");
    return (
      "<details class=\"ended\"><summary>Ukončené karty (" +
      K.formatNumber(metrics.ended) +
      ")</summary><ul>" +
      items +
      "</ul></details>"
    );
  }

  function renderKpis() {
    const current = snapshot();
    const previous = previousSnapshot();
    const advertisers = K.advertisersForView(current, previous);
    $("kpi-root").innerHTML = advertisers
      .map((advertiser) => {
        const metrics = K.advertiserMetrics(advertiser, state.dates, state.snapshots, state.date);
        const name = advertiser.name || "Inzerent";
        const page = advertiser.page_id
          ? '<a href="' +
            K.escapeHtml(K.pageLibraryUrl(advertiser.page_id)) +
            '" target="_blank" rel="noopener noreferrer">Otevřít stránku v Ad Library</a>'
          : "";
        const idLine = advertiser.page_id
          ? '<p class="meta-line">Stránka ' + K.escapeHtml(String(advertiser.page_id)) + " · " + page + "</p>"
          : "";
        if (K.isBazos(advertiser)) {
          const quiet = metrics.active === 0;
          const keyword =
            metrics.keyword == null
              ? "—"
              : K.formatNumber(metrics.keyword);
          const keywordNote =
            metrics.keyword == null
              ? "Údaj o hledání v tomto snímku chybí."
              : "Počet výsledků hledání klíčového slova „bazos“ v Ad Library pro ČR. Není to počet reklam této stránky.";
          return (
            '<article class="competitor bazos">' +
            "<header class=\"competitor-head\">" +
            "<div><p class=\"kicker\">" +
            (quiet ? "Stránka v tomto snímku neinzeruje" : "Stránka má aktivní reklamy") +
            "</p><h3>" +
            K.escapeHtml(name) +
            "</h3>" +
            idLine +
            "</div>" +
            '<p class="status-pill">' +
            (quiet ? "0 aktivních reklam" : K.formatNumber(metrics.active) + " aktivních reklam") +
            "</p></header>" +
            '<div class="bazos-hero">' +
            "<div><p class=\"kpi-label\">Aktivní reklamy stránky</p><p class=\"hero-num\">" +
            kpiValue(metrics, "active") +
            "</p>" +
            deltaHtml(metrics.active, metrics.prevActive) +
            "<p class=\"fine\">Panel zůstává vidět i při nule, aby bylo poznat, až se reklamy objeví.</p></div>" +
            "<div><p class=\"kpi-label\">Hledání „bazos“ v ČR</p><p class=\"hero-num\">" +
            keyword +
            '</p><p class="fine">' +
            K.escapeHtml(keywordNote) +
            "</p></div></div>" +
            kpiGrid(metrics) +
            endedList(metrics) +
            "</article>"
          );
        }
        return (
          '<article class="competitor">' +
          "<header class=\"competitor-head\"><div><p class=\"kicker\">Konkurent</p><h3>" +
          K.escapeHtml(name) +
          "</h3>" +
          idLine +
          "</div></header>" +
          kpiGrid(metrics) +
          captureNote(metrics) +
          endedList(metrics) +
          "</article>"
        );
      })
      .join("");
  }

  function selectedAds() {
    return K.collectAds(snapshot(), state.advertiser);
  }

  function freshIds() {
    const map = new Map();
    const current = snapshot();
    const previous = previousSnapshot();
    for (const advertiser of K.advertisersForView(current, previous)) {
      const metrics = K.advertiserMetrics(advertiser, state.dates, state.snapshots, state.date);
      const ids = new Set(metrics.freshAds.map(K.idOf).filter(Boolean));
      map.set(String(advertiser.page_id), ids);
    }
    return map;
  }

  function destroyChart(id) {
    if (charts[id]) {
      charts[id].destroy();
      delete charts[id];
    }
  }

  function mountChart(id, config) {
    const canvas = $(id);
    if (!canvas || typeof Chart === "undefined") return false;
    destroyChart(id);
    canvas.parentElement.hidden = false;
    charts[id] = new Chart(canvas, config);
    return true;
  }

  function hideChart(id) {
    destroyChart(id);
    const canvas = $(id);
    if (canvas) canvas.parentElement.hidden = true;
  }

  function chartReady() {
    const missing = typeof Chart === "undefined";
    $("chart-warning").hidden = !missing;
    return !missing;
  }

  function wrapLabel(label) {
    const text = String(label || "");
    if (text.length <= 26) return text;
    const slash = text.split(" / ");
    if (slash.length === 2) return slash;
    const paren = text.indexOf(" (");
    if (paren > 8) return [text.slice(0, paren), text.slice(paren + 1)];
    return text;
  }

  function themeSeries(ads) {
    const themes = K.themesForDisplay(state.rules.themes);
    const counts = new Map(themes.map((theme) => [theme.id, 0]));
    for (const item of ads) {
      const id = K.classifyTheme(item.ad, state.rules.themes);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    return themes.map((theme, index) => ({
      theme,
      count: counts.get(theme.id) || 0,
      color: K.safeColor(theme.color, PALETTE[index % PALETTE.length])
    }));
  }

  function renderDistribution(ads) {
    const empty = $("themes-empty");
    if (!ads.length || !chartReady()) {
      hideChart("chart-themes");
      empty.hidden = false;
      empty.textContent = ads.length
        ? "Grafy se nepodařilo načíst."
        : "V tomto výběru nejsou žádné zachycené reklamy.";
      return;
    }
    empty.hidden = true;
    const series = themeSeries(ads);
    mountChart("chart-themes", {
      type: "bar",
      data: {
        labels: series.map((item) => wrapLabel(item.theme.label)),
        datasets: [
          {
            data: series.map((item) => item.count),
            backgroundColor: series.map((item) => item.color),
            borderRadius: 6,
            maxBarThickness: 28
          }
        ]
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title(items) {
                return series[items[0].dataIndex].theme.label;
              },
              label(context) {
                const n = context.raw;
                return n + " " + K.plural(n, "reklama", "reklamy", "reklam");
              }
            }
          }
        },
        scales: {
          x: { beginAtZero: true, ticks: { precision: 0 } },
          y: { ticks: { autoSkip: false } }
        }
      }
    });
  }

  function renderTrend() {
    const empty = $("trend-empty");
    const note = $("trend-note");
    if (!chartReady()) {
      hideChart("chart-trend");
      empty.hidden = false;
      empty.textContent = "Grafy se nepodařilo načíst.";
      return;
    }
    const themes = K.themesForDisplay(state.rules.themes);
    const labels = state.dates.map((date) => K.formatDate(date));
    const datasets = themes.map((theme, index) => {
      const color = K.safeColor(theme.color, PALETTE[index % PALETTE.length]);
      return {
        label: theme.label,
        data: state.dates.map((date) => {
          const rows = K.collectAds(state.snapshots[date], state.advertiser);
          return rows.filter((item) => K.classifyTheme(item.ad, state.rules.themes) === theme.id).length;
        }),
        borderColor: color,
        backgroundColor: color,
        tension: 0.25,
        pointRadius: 4,
        pointHoverRadius: 6,
        borderWidth: 2
      };
    });
    const any = datasets.some((dataset) => dataset.data.some((value) => value > 0));
    if (!any) {
      hideChart("chart-trend");
      empty.hidden = false;
      empty.textContent = "V tomto výběru nejsou žádné zachycené reklamy.";
      note.textContent = "";
      return;
    }
    empty.hidden = true;
    note.textContent =
      state.dates.length < 2
        ? "Zatím je uložený jen jeden snímek, proto je v grafu jeden bod na téma. Další čtvrteční soubor z něj udělá trend."
        : "Každý bod je počet zachycených reklam daného tématu v jednom snímku.";
    mountChart("chart-trend", {
      type: "line",
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "bottom",
            labels: { boxWidth: 12, padding: 10, font: { size: 11 } }
          }
        },
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0 } }
        }
      }
    });
  }

  function renderHistogram(ads) {
    const empty = $("hist-empty");
    const note = $("hist-note");
    const plain = ads.map((item) => item.ad);
    const histogram = K.weekHistogram(plain);
    if (!histogram.buckets.length || !chartReady()) {
      hideChart("chart-hist");
      empty.hidden = false;
      empty.textContent = plain.length
        ? "U reklam v tomto výběru chybí datum startu."
        : "V tomto výběru nejsou žádné zachycené reklamy.";
      note.textContent = "";
      return;
    }
    empty.hidden = true;
    note.textContent =
      "Sloupec je týden (od pondělí), ve kterém reklama podle Ad Library začala běžet." +
      (histogram.missing ? " Bez data startu: " + K.formatNumber(histogram.missing) + "." : "");
    mountChart("chart-hist", {
      type: "bar",
      data: {
        labels: histogram.buckets.map((bucket) => K.formatDayMonth(bucket.week)),
        datasets: [
          {
            label: "Nově spuštěné karty",
            data: histogram.buckets.map((bucket) => bucket.count),
            backgroundColor: "#263aa9",
            hoverBackgroundColor: "#d66727",
            borderRadius: 5,
            maxBarThickness: 36
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title(items) {
                const bucket = histogram.buckets[items[0].dataIndex];
                return "Týden od " + K.formatDate(bucket.week);
              },
              label(context) {
                const n = context.raw;
                return n + " " + K.plural(n, "karta", "karty", "karet");
              }
            }
          }
        },
        scales: {
          x: { ticks: { maxRotation: 0, autoSkip: true, autoSkipPadding: 8 } },
          y: { beginAtZero: true, ticks: { precision: 0 } }
        }
      }
    });
  }

  function rankList(items, emptyText) {
    if (!items.length) return '<p class="fine">' + K.escapeHtml(emptyText) + "</p>";
    const max = items[0].count || 1;
    return (
      "<ol class=\"ranks\">" +
      items
        .map((item) => {
          const width = Math.max(4, Math.round((item.count / max) * 100));
          return (
            '<li class="rank"><span class="rank-word">' +
            K.escapeHtml(item.label) +
            '</span><span class="rank-n">' +
            K.formatNumber(item.count) +
            '</span><span class="rank-bar" aria-hidden="true"><span style="width:' +
            width +
            '%"></span></span></li>'
          );
        })
        .join("") +
      "</ol>"
    );
  }

  function textsFor(ads, skipListings) {
    const texts = [];
    for (const item of ads) {
      if (skipListings && K.classifyTheme(item.ad, state.rules.themes) === "konkretni") continue;
      texts.push(item.ad.primary_text, ...K.headlinesOf(item.ad), item.ad.link_description);
    }
    return texts;
  }

  function renderWords(ads) {
    const blocks = [
      { title: "Ve všech textech", skip: false },
      { title: "Bez konkrétních inzerátů", skip: true }
    ];
    $("words-root").innerHTML = blocks
      .map((block) => {
        const stats = K.languageStats(textsFor(ads, block.skip));
        return (
          '<section class="word-block"><h3>' +
          K.escapeHtml(block.title) +
          "</h3><div class=\"rank-grid\"><div><h4>Slova</h4>" +
          rankList(stats.words, "Žádné slovo se tu neopakuje aspoň dvakrát.") +
          "</div><div><h4>Spojení</h4>" +
          rankList(stats.phrases, "Žádné spojení se tu neopakuje aspoň dvakrát.") +
          "</div></div></section>"
        );
      })
      .join("");
  }

  function renderClaims(ads) {
    const claims = state.rules.claims || [];
    if (!claims.length) {
      $("claims-root").innerHTML = '<p class="fine">V data/claims.json nejsou žádné claimy.</p>';
      return;
    }
    const ranked = claims
      .map((claim) => ({
        claim,
        count: ads.filter((item) => K.claimMatches(item.ad, claim)).length
      }))
      .sort((a, b) => b.count - a.count);
    const total = ads.length;
    $("claims-root").innerHTML = ranked
      .map((item) => {
        const share = total ? Math.round((item.count / total) * 100) : 0;
        const zero = item.count === 0;
        return (
          '<article class="claim' +
          (zero ? " is-zero" : "") +
          '"><p class="claim-label"><q>' +
          K.escapeHtml(item.claim.label) +
          '</q></p><p class="claim-count">' +
          K.formatNumber(item.count) +
          "</p><p class=\"fine\">" +
          (zero
            ? "V tomto výběru se neobjevuje."
            : K.formatNumber(item.count) + " z " + K.formatNumber(total) + " · " + K.formatNumber(share) + " %") +
          "</p></article>"
        );
      })
      .join("");
  }

  function renderAnalytics() {
    const ads = selectedAds();
    renderDistribution(ads);
    renderTrend();
    renderHistogram(ads);
    renderWords(ads);
    renderClaims(ads);
  }

  function fillSelect(select, options, current) {
    const keep = options.some((option) => option.value === current) ? current : "";
    select.innerHTML = options
      .map((option) => '<option value="' + K.escapeHtml(option.value) + '">' + K.escapeHtml(option.label) + "</option>")
      .join("");
    select.value = keep;
    return keep;
  }

  function renderFilterOptions() {
    const ads = selectedAds();
    const themes = [{ value: "", label: "Všechna témata" }].concat(
      K.themesForDisplay(state.rules.themes).map((theme) => ({ value: theme.id, label: theme.label }))
    );
    state.filters.theme = fillSelect($("theme"), themes, state.filters.theme);

    const formats = new Map();
    const ctas = new Map();
    let hasEmptyCta = false;
    for (const item of ads) {
      const format = item.ad.format == null ? "" : String(item.ad.format).toLowerCase();
      if (format) formats.set(format, formatLabel(item.ad.format));
      const key = K.ctaKey(item.ad.cta);
      if (!key) hasEmptyCta = true;
      else if (!ctas.has(key)) ctas.set(key, String(item.ad.cta).trim());
    }
    const formatOptions = [{ value: "", label: "Všechny formáty" }].concat(
      [...formats.entries()].map(([value, label]) => ({ value, label }))
    );
    state.filters.format = fillSelect($("format"), formatOptions, state.filters.format);

    const ctaOptions = [{ value: "", label: "Všechny výzvy" }].concat(
      [...ctas.entries()].map(([value, label]) => ({ value, label }))
    );
    if (hasEmptyCta) ctaOptions.push({ value: "__none__", label: "Bez výzvy k akci" });
    state.filters.cta = fillSelect($("cta"), ctaOptions, state.filters.cta);

    const advertisers = K.advertisersForView(snapshot(), previousSnapshot());
    const advertiserOptions = [{ value: "", label: "Všichni inzerenti" }].concat(
      advertisers.map((item) => ({ value: String(item.page_id), label: item.name || String(item.page_id) }))
    );
    state.advertiser = fillSelect($("advertiser"), advertiserOptions, state.advertiser);
  }

  function rowMatches(item) {
    const ad = item.ad;
    const filters = state.filters;
    if (filters.theme && K.classifyTheme(ad, state.rules.themes) !== filters.theme) return false;
    if (filters.format && String(ad.format || "").toLowerCase() !== filters.format) return false;
    const cta = K.ctaKey(ad.cta);
    if (filters.cta === "__none__" && cta) return false;
    if (filters.cta && filters.cta !== "__none__" && cta !== filters.cta) return false;
    if ((filters.from || filters.to) && !ad.start_date) return false;
    if (filters.from && String(ad.start_date) < filters.from) return false;
    if (filters.to && String(ad.start_date) > filters.to) return false;
    const terms = K.normalize(filters.q).split(" ").filter(Boolean);
    if (!terms.length) return true;
    const blob = K.normalize(
      [
        ad.library_id,
        ad.primary_text,
        ...K.headlinesOf(ad),
        ad.link_description,
        ad.cta,
        ad.destination,
        ad.format,
        ad.property && ad.property.type,
        ad.property && ad.property.price,
        ad.property && ad.property.location,
        item.advertiser && item.advertiser.name
      ]
        .filter((part) => part != null)
        .join("\n")
    );
    return terms.every((term) => blob.includes(term));
  }

  function sortValue(item, key) {
    const ad = item.ad;
    const end = K.collectedAt(snapshot(), state.date);
    if (key === "advertiser") return (item.advertiser && item.advertiser.name) || "";
    if (key === "start") return ad.start_date || null;
    if (key === "days") return K.daysBetween(ad.start_date, end);
    if (key === "format") return formatLabel(ad.format);
    if (key === "theme") return K.themeById(state.rules.themes, K.classifyTheme(ad, state.rules.themes)).label;
    if (key === "variants") {
      return typeof ad.variants_count === "number" ? ad.variants_count : null;
    }
    if (key === "cta") return ad.cta == null || String(ad.cta).trim() === "" ? null : String(ad.cta);
    return "";
  }

  function compareRows(a, b) {
    const dir = state.sort.dir === "asc" ? 1 : -1;
    const av = sortValue(a, state.sort.key);
    const bv = sortValue(b, state.sort.key);
    const byId = String((a.ad && a.ad.library_id) || "").localeCompare(String((b.ad && b.ad.library_id) || ""), "cs");
    if (av == null && bv == null) return byId;
    if (av == null) return 1;
    if (bv == null) return -1;
    const primary =
      typeof av === "number" && typeof bv === "number"
        ? (av - bv) * dir
        : String(av).localeCompare(String(bv), "cs", { numeric: true }) * dir;
    return primary || byId;
  }

  function textBlock(label, value, query) {
    const empty = value == null || String(value).trim() === "";
    const body = empty ? '<span class="muted">—</span>' : '<span class="copy-body">' + K.highlight(value, query) + "</span>";
    return '<p><span class="copy-label">' + K.escapeHtml(label) + "</span>" + body + "</p>";
  }

  function renderTable() {
    const query = state.filters.q;
    const fresh = freshIds();
    const end = K.collectedAt(snapshot(), state.date);
    const rows = selectedAds().filter(rowMatches).sort(compareRows);
    const total = selectedAds().length;
    $("table-count").textContent = "Zobrazeno " + K.formatNumber(rows.length) + " z " + K.formatNumber(total);
    const head = $("ads-head");
    const columns = [
      ["advertiser", "Inzerent"],
      ["start", "Start"],
      ["days", "Běží"],
      ["format", "Formát"],
      ["theme", "Téma"],
      ["variants", "Varianty"],
      ["cta", "Výzva"],
      ["copy", "Text reklamy"],
      ["link", "Ad Library"]
    ];
    head.innerHTML =
      "<tr>" +
      columns
        .map(([key, label]) => {
          if (key === "copy" || key === "link") {
            return '<th scope="col">' + K.escapeHtml(label) + "</th>";
          }
          const active = state.sort.key === key;
          const arrow = active ? (state.sort.dir === "asc" ? " ▲" : " ▼") : "";
          const aria = active ? (state.sort.dir === "asc" ? "ascending" : "descending") : "none";
          return (
            '<th scope="col" aria-sort="' +
            aria +
            '"><button type="button" data-sort="' +
            key +
            '">' +
            K.escapeHtml(label + arrow) +
            "</button></th>"
          );
        })
        .join("") +
      "</tr>";

    if (!rows.length) {
      $("ads-body").innerHTML =
        '<tr><td class="empty-row" colspan="9">Tomuto filtru neodpovídá žádná reklama.</td></tr>';
      return;
    }

    $("ads-body").innerHTML = rows
      .map((item) => {
        const ad = item.ad;
        const theme = K.themeById(state.rules.themes, K.classifyTheme(ad, state.rules.themes));
        const color = K.safeColor(theme.color, "#8d867f");
        const isNew = fresh.get(String(item.advertiser.page_id))?.has(K.idOf(ad));
        const headlines = K.headlinesOf(ad).join("\n");
        const property = ad.property && (ad.property.type || ad.property.price || ad.property.location)
          ? '<p class="extra"><span class="copy-label">Inzerát</span>' +
            K.escapeHtml(
              [ad.property.type, ad.property.price, ad.property.location].filter((part) => part && String(part).trim()).join(" · ")
            ) +
            "</p>"
          : "";
        const destination =
          ad.destination && String(ad.destination).trim()
            ? '<p class="extra"><span class="copy-label">Cíl</span>' +
              (K.extractUrl(ad.destination)
                ? '<a href="' +
                  K.escapeHtml(K.extractUrl(ad.destination)) +
                  '" target="_blank" rel="noopener noreferrer">' +
                  K.highlight(String(ad.destination), query) +
                  "</a>"
                : K.highlight(String(ad.destination), query)) +
              "</p>"
            : "";
        const carousel =
          typeof ad.carousel_cards === "number"
            ? '<span class="tag">Karusel: ' +
              K.formatNumber(ad.carousel_cards) +
              " " +
              K.plural(ad.carousel_cards, "snímek", "snímky", "snímků") +
              "</span>"
            : "";
        const reach = ad.low_impression_count ? '<span class="tag">Nízký dosah</span>' : "";
        const impressions = ad.impressions ? '<span class="tag">Dosah ' + K.escapeHtml(String(ad.impressions)) + "</span>" : "";
        const href = ad.library_id != null ? K.adLibraryUrl(ad.library_id) : "";
        const link = href
          ? '<a href="' +
            K.escapeHtml(href) +
            '" target="_blank" rel="noopener noreferrer">Otevřít</a><span class="id">' +
            K.escapeHtml(String(ad.library_id)) +
            "</span>"
          : '<span class="muted">—</span>';
        const variants = typeof ad.variants_count === "number" ? K.formatNumber(ad.variants_count) : "—";
        return (
          "<tr>" +
          "<td><div class=\"who\"><span>" +
          K.escapeHtml(item.advertiser.name || "") +
          "</span>" +
          (isNew ? '<span class="badge-new">Nová</span>' : "") +
          "</div></td>" +
          "<td>" +
          (ad.start_date ? K.escapeHtml(K.formatDate(ad.start_date)) : '<span class="muted">—</span>') +
          "</td>" +
          "<td>" +
          K.escapeHtml(K.daysLabel(K.daysBetween(ad.start_date, end))) +
          "</td>" +
          "<td>" +
          K.escapeHtml(formatLabel(ad.format)) +
          '<div class="tags">' +
          carousel +
          reach +
          impressions +
          "</div></td>" +
          '<td><span class="theme-pill"><span class="dot" style="background:' +
          color +
          '"></span>' +
          K.escapeHtml(theme.label) +
          "</span></td>" +
          "<td>" +
          variants +
          "</td>" +
          "<td>" +
          (ad.cta && String(ad.cta).trim() ? K.escapeHtml(String(ad.cta)) : '<span class="muted">—</span>') +
          "</td>" +
          '<td class="copy">' +
          textBlock("Primární text", ad.primary_text, query) +
          textBlock("Nadpis", headlines, query) +
          textBlock("Popis", ad.link_description, query) +
          property +
          destination +
          "</td>" +
          "<td>" +
          link +
          "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function formatStatDays(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) return "—";
    const rounded = Math.round(value * 10) / 10;
    return K.formatNumber(rounded, {
      maximumFractionDigits: 1,
      minimumFractionDigits: Number.isInteger(rounded) ? 0 : 1
    });
  }

  function longevityNow() {
    return K.longevityRecords(state.dates, state.snapshots, state.date, state.advertiser);
  }

  function renderLongevity() {
    const records = longevityNow().filter((record) => record.days != null);
    const active = records.filter((record) => record.active);
    const stopped = records.filter((record) => !record.active);
    const status = $("longevity-status");
    const cards = $("long-cards");
    if (!records.length) {
      status.textContent = "V tomto výběru není žádná karta s datem startu.";
      cards.innerHTML = "";
      hideChart("chart-long");
      hideChart("chart-buckets");
      $("long-chart-empty").hidden = false;
      $("long-chart-empty").textContent = "Není co vykreslit.";
      $("bucket-empty").hidden = false;
      $("bucket-empty").textContent = "Není co zařadit do košů.";
      $("bucket-root").innerHTML = "";
      $("theme-longevity").innerHTML = '<p class="fine">Žádné téma.</p>';
      return;
    }
    const stoppedNote = stopped.length
      ? " Ukončené (" + K.formatNumber(stopped.length) + ") jsou v žebříčku označené a do košů ani průměrů se nepočítají."
      : " Ukončená karta se tu objeví, až v dalším snímku chybí.";
    status.textContent =
      "V žebříčku je " +
      K.formatNumber(active.length) +
      " " +
      K.plural(active.length, "běžící karta", "běžící karty", "běžících karet") +
      "." +
      stoppedNote;
    const names = new Set(records.map((record) => record.advertiser && record.advertiser.name).filter(Boolean));
    cards.innerHTML = records
      .slice(0, 10)
      .map((record, index) => {
        const ad = record.ad;
        const theme = K.themeById(state.rules.themes, K.classifyTheme(ad, state.rules.themes));
        const color = K.safeColor(theme.color, "#8d867f");
        const headlines = K.headlinesOf(ad);
        const headline = headlines.length ? headlines.join("\n") : "";
        const primary = ad.primary_text == null || String(ad.primary_text).trim() === "" ? "" : String(ad.primary_text);
        const href = ad.library_id != null ? K.adLibraryUrl(ad.library_id) : "";
        const variantCount = typeof ad.variants_count === "number" ? ad.variants_count : null;
        const variants =
          variantCount == null
            ? "počet variant neuveden"
            : K.formatNumber(variantCount) + " " + K.plural(variantCount, "varianta", "varianty", "variant");
        const who = names.size > 1 ? K.escapeHtml(record.advertiser.name || "") + " · " : "";
        return (
          '<article class="long-card' +
          (record.active ? "" : " is-stopped") +
          '"><div class="long-top"><div><p class="long-rank">' +
          K.formatNumber(index + 1) +
          '. místo</p><p class="long-days">' +
          K.escapeHtml(K.daysLabel(record.days)) +
          '</p></div><span class="' +
          (record.active ? "badge-live" : "badge-stopped") +
          '">' +
          (record.active ? "Běží" : "Ukončená") +
          "</span></div><p class=\"long-meta\">" +
          who +
          "Start " +
          (ad.start_date ? K.escapeHtml(K.formatDate(ad.start_date)) : "—") +
          " · " +
          K.escapeHtml(formatLabel(ad.format)) +
          " · " +
          variants +
          (record.active ? "" : " · naposledy " + K.escapeHtml(K.formatDate(record.lastSeen))) +
          '</p><p class="long-meta"><span class="theme-pill"><span class="dot" style="background:' +
          color +
          '"></span>' +
          K.escapeHtml(theme.label) +
          "</span></p>" +
          '<p class="long-headline">' +
          (headline ? '<span class="copy-body">' + K.escapeHtml(headline) + "</span>" : '<span class="muted">Bez nadpisu</span>') +
          "</p>" +
          (primary
            ? '<p class="copy-body">' + K.escapeHtml(primary) + "</p>"
            : '<p class="muted">Primární text ve snímku chybí.</p>') +
          (href
            ? '<p class="long-meta"><a href="' +
              K.escapeHtml(href) +
              '" target="_blank" rel="noopener noreferrer">Otevřít v Ad Library</a></p>'
            : "") +
          "</article>"
        );
      })
      .join("");

    const top = records.slice(0, 18);
    const longEmpty = $("long-chart-empty");
    if (!chartReady()) {
      hideChart("chart-long");
      hideChart("chart-buckets");
      longEmpty.hidden = false;
      longEmpty.textContent = "Graf se nepodařilo načíst. Žebříček nad ním zůstává.";
    } else {
      longEmpty.hidden = true;
      mountChart("chart-long", {
        type: "bar",
        data: {
          labels: top.map((record) => {
            const headline = K.headlinesOf(record.ad)[0] || String(record.ad.primary_text || "").split("\n")[0] || "Bez textu";
            const cut = headline.length > 34 ? headline.slice(0, 33) + "…" : headline;
            return (record.active ? "" : "Ukončená · ") + record.days + " · " + cut;
          }),
          datasets: [
            {
              data: top.map((record) => record.days),
              backgroundColor: top.map((record, index) => {
                const theme = K.themeById(state.rules.themes, K.classifyTheme(record.ad, state.rules.themes));
                return K.safeColor(theme.color, PALETTE[index % PALETTE.length]);
              }),
              borderRadius: 6,
              maxBarThickness: 18
            }
          ]
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title(items) {
                  const record = top[items[0].dataIndex];
                  return K.headlinesOf(record.ad)[0] || "Bez nadpisu";
                },
                label(context) {
                  const record = top[context.dataIndex];
                  const theme = K.themeById(state.rules.themes, K.classifyTheme(record.ad, state.rules.themes));
                  return (
                    K.daysLabel(record.days) +
                    " · " +
                    theme.label +
                    " · " +
                    (record.active ? "běží" : "ukončená")
                  );
                }
              }
            }
          },
          scales: {
            x: { beginAtZero: true, title: { display: true, text: "Dny běhu" }, ticks: { precision: 0 } },
            y: { ticks: { autoSkip: false, font: { size: 11 } } }
          }
        }
      });
    }

    const themes = K.themesForDisplay(state.rules.themes).filter((theme) =>
      active.some((record) => K.classifyTheme(record.ad, state.rules.themes) === theme.id)
    );
    const bucketEmpty = $("bucket-empty");
    if (!active.length) {
      hideChart("chart-buckets");
      bucketEmpty.hidden = false;
      bucketEmpty.textContent = "V tomto snímku neběží žádná karta. Koše jsou prázdné.";
      $("bucket-root").innerHTML = "";
    } else if (chartReady()) {
      bucketEmpty.hidden = true;
      mountChart("chart-buckets", {
        type: "bar",
        data: {
          labels: K.LONGEVITY_BUCKETS.map((bucket) => bucket.label),
          datasets: themes.map((theme, index) => ({
            label: theme.label,
            data: K.LONGEVITY_BUCKETS.map(
              (bucket) =>
                active.filter(
                  (record) =>
                    K.longevityBucketId(record.days) === bucket.id &&
                    K.classifyTheme(record.ad, state.rules.themes) === theme.id
                ).length
            ),
            backgroundColor: K.safeColor(theme.color, PALETTE[index % PALETTE.length]),
            borderRadius: 4,
            maxBarThickness: 22
          }))
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } }
          },
          scales: {
            x: { stacked: true, beginAtZero: true, ticks: { precision: 0 } },
            y: { stacked: true, ticks: { autoSkip: false } }
          }
        }
      });
    }
    $("bucket-root").innerHTML =
      '<ul class="bucket-list">' +
      K.LONGEVITY_BUCKETS.map((bucket) => {
        const rows = active.filter((record) => K.longevityBucketId(record.days) === bucket.id);
        const parts = themes
          .map((theme) => {
            const count = rows.filter((record) => K.classifyTheme(record.ad, state.rules.themes) === theme.id).length;
            return count ? theme.label + " " + K.formatNumber(count) : "";
          })
          .filter(Boolean)
          .join(", ");
        return (
          "<li><strong>" +
          K.escapeHtml(bucket.label) +
          "</strong>: " +
          K.formatNumber(rows.length) +
          (parts ? " (" + K.escapeHtml(parts) + ")" : "") +
          "</li>"
        );
      }).join("") +
      "</ul>";

    const themeRows = themes
      .map((theme) => {
        const values = active
          .filter((record) => K.classifyTheme(record.ad, state.rules.themes) === theme.id)
          .map((record) => record.days);
        return { theme, values, median: K.median(values), mean: K.mean(values), max: values.length ? Math.max(...values) : null };
      })
      .sort((a, b) => (b.median || 0) - (a.median || 0));
    $("theme-longevity").innerHTML = themeRows.length
      ? '<table class="mini-table"><thead><tr><th scope="col">Téma</th><th scope="col">Karet</th><th scope="col">Průměr</th><th scope="col">Medián</th><th scope="col">Nejdéle</th></tr></thead><tbody>' +
        themeRows
          .map((row) => {
            const color = K.safeColor(row.theme.color, "#8d867f");
            return (
              "<tr><td><span class=\"theme-pill\"><span class=\"dot\" style=\"background:" +
              color +
              '"></span>' +
              K.escapeHtml(row.theme.label) +
              "</span></td><td>" +
              K.formatNumber(row.values.length) +
              "</td><td>" +
              formatStatDays(row.mean) +
              "</td><td>" +
              formatStatDays(row.median) +
              "</td><td>" +
              formatStatDays(row.max) +
              "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table>"
      : '<p class="fine">Žádné běžící karty.</p>';
  }

  function renderAnalysis() {
    const root = $("analysis-root");
    const analysis = state.analyses[state.date];
    if (!analysis) {
      root.innerHTML =
        '<p class="fine">K snímku z ' +
        K.escapeHtml(K.formatDate(state.date)) +
        " analýza zatím není. Přidá se jako data/analysis/" +
        K.escapeHtml(state.date) +
        ".json a datum do pole analyses v data/index.json.</p>";
      return;
    }
    const cards = (analysis.cards || [])
      .map(
        (card) =>
          '<article class="analysis-card"><p class="analysis-kicker">' +
          K.escapeHtml(card.label || "") +
          '</p><p class="analysis-value">' +
          K.escapeHtml(card.value || "") +
          "</p><p>" +
          K.escapeHtml(card.note || "") +
          "</p></article>"
      )
      .join("");
    const sections = (analysis.sections || [])
      .map((section, index) => {
        const cites = (section.citations || [])
          .map((cite) => {
            const href = cite.library_id != null ? K.adLibraryUrl(cite.library_id) : "";
            const link = href
              ? '<a href="' + K.escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">Otevřít v Ad Library</a>'
              : "";
            return (
              '<blockquote class="cite"><p>' +
              K.escapeHtml(cite.quote || "") +
              "</p><footer>" +
              K.escapeHtml(cite.meta || "") +
              (cite.meta && link ? " · " : "") +
              link +
              (cite.library_id != null ? '<span class="id">' + K.escapeHtml(String(cite.library_id)) + "</span>" : "") +
              "</footer></blockquote>"
            );
          })
          .join("");
        const body = (section.paragraphs || []).map((text) => "<p>" + K.escapeHtml(text) + "</p>").join("");
        return (
          '<details class="fold"' +
          (index === 0 ? " open" : "") +
          "><summary><span class=\"fold-title\">" +
          K.escapeHtml(section.title || "") +
          '</span><span class="fold-sum">' +
          K.escapeHtml(section.summary || "") +
          '</span></summary><div class="fold-body">' +
          body +
          cites +
          "</div></details>"
        );
      })
      .join("");
    const ideas = (analysis.ideas || [])
      .map((idea) => "<li>" + K.escapeHtml(idea) + "</li>")
      .join("");
    const ideasBlock = ideas
      ? '<details class="fold" open><summary><span class="fold-title">Návrhy nadpisů pro Vlastníky</span><span class="fold-sum">Jen zdarma, bez provize a napřímo. Žádné další sliby.</span></summary><div class="fold-body"><ol class="idea-list">' +
        ideas +
        "</ol></div></details>"
      : "";
    const changes = analysis.changes;
    let changesBlock = "";
    const previous = state.analysisDates.filter((date) => date < state.date && state.analyses[date]).pop();
    if (changes && (typeof changes === "string" || changes.summary || (changes.points && changes.points.length))) {
      const summary = typeof changes === "string" ? changes : changes.summary || "";
      const points = typeof changes === "string" ? [] : changes.points || [];
      changesBlock =
        '<details class="fold" open><summary><span class="fold-title">Co se změnilo</span></summary><div class="fold-body">' +
        (summary ? "<p>" + K.escapeHtml(summary) + "</p>" : "") +
        (points.length ? "<ul class=\"idea-list\">" + points.map((point) => "<li>" + K.escapeHtml(point) + "</li>").join("") + "</ul>" : "") +
        "</div></details>";
    } else if (previous) {
      changesBlock =
        '<p class="fine">Předchozí analýza je z ' +
        K.escapeHtml(K.formatDate(previous)) +
        ". Tento soubor neuvádí, co se proti ní změnilo.</p>";
    }
    root.innerHTML =
      (analysis.lead ? '<p class="analysis-lead">' + K.escapeHtml(analysis.lead) + "</p>" : "") +
      (cards ? '<div class="analysis-cards">' + cards + "</div>" : "") +
      changesBlock +
      sections +
      ideasBlock;
  }

  function renderMeta() {
    const current = snapshot();
    const when = K.formatDate(K.collectedAt(current, state.date));
    $("view-date").textContent = "Snímek ze dne " + when + " · uložených snímků: " + K.formatNumber(state.dates.length);
    const names = ((current && current.advertisers) || [])
      .map((item) => (item.name || "Inzerent") + (item.page_id ? " (" + item.page_id + ")" : ""))
      .join(", ");
    $("footer-dynamic").textContent = "Data ze dne " + when + ". Stránky ve snímku: " + (names || "žádné") + ".";
  }

  function render() {
    renderMeta();
    renderKpis();
    renderLongevity();
    renderAnalysis();
    renderFilterOptions();
    renderAnalytics();
    renderTable();
  }

  function bind() {
    $("snapshot").addEventListener("change", (event) => {
      state.date = event.target.value;
      state.sort = { key: "days", dir: "desc" };
      render();
    });
    $("filters").addEventListener("submit", (event) => event.preventDefault());
    $("advertiser").addEventListener("change", () => {
      state.advertiser = $("advertiser").value;
      renderFilterOptions();
      renderLongevity();
      renderAnalytics();
      renderTable();
    });
    const onFilter = (event) => {
      const target = event.target;
      if (target.id === "q") state.filters.q = target.value;
      else if (target.id === "theme") state.filters.theme = target.value;
      else if (target.id === "format") state.filters.format = target.value;
      else if (target.id === "cta") state.filters.cta = target.value;
      else if (target.id === "from") state.filters.from = target.value;
      else if (target.id === "to") state.filters.to = target.value;
      else return;
      renderTable();
    };
    $("filters").addEventListener("input", onFilter);
    $("filters").addEventListener("change", onFilter);
    $("reset").addEventListener("click", () => {
      state.filters = { q: "", theme: "", format: "", cta: "", from: "", to: "" };
      state.advertiser = "";
      $("q").value = "";
      $("from").value = "";
      $("to").value = "";
      render();
    });
    $("ads").addEventListener("click", (event) => {
      const button = event.target.closest("[data-sort]");
      if (!button) return;
      const key = button.getAttribute("data-sort");
      if (state.sort.key === key) state.sort.dir = state.sort.dir === "asc" ? "desc" : "asc";
      else state.sort = { key, dir: key === "advertiser" || key === "format" || key === "theme" || key === "cta" ? "asc" : "desc" };
      renderTable();
    });
  }

  async function loadJson(path) {
    const response = await fetch(path, { cache: "no-cache" });
    if (!response.ok) throw new Error(path + " (" + response.status + ")");
    return response.json();
  }

  function fail(message) {
    const status = $("status");
    status.hidden = false;
    status.textContent = message;
    $("app").hidden = true;
  }

  async function init() {
    if (location.protocol === "file:") {
      fail("Dashboard nejde otevřít jako soubor z disku. Spusťte ho přes místní server nebo GitHub Pages, jinak prohlížeč nenačte data.");
      return;
    }
    if (typeof Chart !== "undefined") {
      Chart.defaults.font.family = 'Figtree, "Segoe UI", sans-serif';
      Chart.defaults.color = "#5c564f";
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      Chart.defaults.animation = reduce ? false : { duration: 400 };
    }
    try {
      const index = await loadJson("data/index.json");
      state.rules = await loadJson("data/claims.json");
      state.dates = K.indexDates(index).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));
      if (!state.dates.length) {
        fail("V data/index.json není žádné datum snímku.");
        return;
      }
      await Promise.all(
        state.dates.map(async (date) => {
          state.snapshots[date] = await loadJson("data/snapshots/" + date + ".json");
        })
      );
      state.analysisDates = K.indexAnalyses(index).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));
      state.analyses = {};
      await Promise.all(
        state.analysisDates.map(async (date) => {
          try {
            const response = await fetch("data/analysis/" + date + ".json", { cache: "no-cache" });
            state.analyses[date] = response.ok ? await response.json() : null;
          } catch (error) {
            state.analyses[date] = null;
          }
        })
      );
      state.date = state.dates[state.dates.length - 1];
      $("snapshot").innerHTML = [...state.dates]
        .reverse()
        .map((date) => '<option value="' + date + '">' + K.escapeHtml(K.formatDate(date)) + "</option>")
        .join("");
      $("snapshot").value = state.date;
      $("status").hidden = true;
      $("app").hidden = false;
      bind();
      render();
    } catch (error) {
      fail("Nepodařilo se načíst data (" + (error && error.message ? error.message : "neznámá chyba") + "). Zkontrolujte data/index.json a soubory ve data/snapshots/.");
    }
  }

  init();
})();
