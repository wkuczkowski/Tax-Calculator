import { describe, it, expect } from "vitest";
import { loadCalculator } from "./helpers/loadCalculator.js";

/* ----------------------------------------------------------------------
   Tryb wielu lat (2026 + 2027) – kwoty liczone ręcznie (bez migawek).

   Stałe 2027 (rejestr decyzji, sekcje 11 i 13): minimalne wynagrodzenie
   4950 → mały ZUS 1485,00, minimalna zdrowotna 445,50; przeciętne
   wynagrodzenie 10 033 → pełny ZUS 6019,80; limit odliczenia zdrowotnej
   (liniowy) 15 100; dochód z IP BOX w podstawie daniny (4%). Prognozy:
   FP 1% + FS 1,45%, wypadkowa 1,67% od IV, IV kw. 2026 ≈ 9780.
   ---------------------------------------------------------------------- */

function withCalc(options, fn) {
  const calc = loadCalculator(options);
  try {
    return fn(calc);
  } finally {
    calc.close();
  }
}

describe("Stałe 2027 i harmonogram ZUS 2027", () => {
  it("pełny ZUS 2027 z chorobową: 1175,06 + 481,58 + 147,49 + 100,53 + FP/FS 147,49 = 2052,15 / mies.", () => {
    withCalc({ year: 2027 }, (calc) => {
      const { taxMath, taxYears } = calc.window;
      expect(taxYears.active()).toEqual({ year: 2027 });
      const s = taxMath.buildSocialSchedule({});
      const jan = s.months[0];
      expect([jan.base, jan.pension, jan.disability, jan.sickness, jan.accident, jan.fpfs, jan.total]).toEqual([
        6019.8, 1175.06, 481.58, 147.49, 100.53, 147.49, 2052.15,
      ]);
      // 12 × 1904,66 = 22 855,92; 12 × 147,49 = 1769,88
      expect(s.totals.social).toBe(22855.92);
      expect(s.totals.fpfs).toBe(1769.88);
      expect(s.totals.total).toBe(24625.8);
    });
  });

  it("mały ZUS 2027 (1485,00): 289,87 + 118,80 + 36,38 + 24,80 = 469,85 bez FP/FS; start 1.01.2027 → 12 × 469,85", () => {
    withCalc({ year: 2027 }, (calc) => {
      const s = calc.window.taxMath.buildSocialSchedule({
        startDate: "2027-01-01",
        path: "pref",
      });
      const jan = s.months[0];
      expect([jan.base, jan.pension, jan.disability, jan.sickness, jan.accident, jan.fpfs, jan.total]).toEqual([
        1485, 289.87, 118.8, 36.38, 24.8, 0, 469.85,
      ]);
      expect(s.totals.total).toBe(5638.2);
    });
  });

  it("starty sprzed 2027 przechodzą na 2027: ulga od 15.03.2026 → cały 2027 mały ZUS; mały ZUS od 10.03.2025 → I–III mały, IV–XII pełny", () => {
    withCalc({ year: 2027 }, (calc) => {
      const { taxMath } = calc.window;
      const ulga = taxMath.buildSocialSchedule({ startDate: "2026-03-15", path: "ulga" });
      expect(ulga.ulgaEnd).toEqual({ y: 2026, m: 9 });
      expect(ulga.prefEnd).toEqual({ y: 2028, m: 9 });
      expect(ulga.months.every((m) => m.regime === "pref")).toBe(true);
      expect(ulga.totals.total).toBe(5638.2);
      expect(ulga.startsBeforeYear).toBe(true);
      const pref = taxMath.buildSocialSchedule({ startDate: "2025-03-10", path: "pref" });
      expect(pref.prefEnd).toEqual({ y: 2027, m: 3 });
      expect(pref.months.map((m) => m.regime).join(",")).toBe(
        "pref,pref,pref,full,full,full,full,full,full,full,full,full",
      );
      // 3 × 469,85 + 9 × 2052,15 = 1409,55 + 18 469,35 = 19 878,90
      expect(pref.totals.total).toBe(19878.9);
    });
  });

  it("składka zdrowotna 2027: minimum 445,50 / mies., 5346,00 / rok; ryczałt 528,12 / 880,20 / 1584,36; limit liniowy 15 100", () => {
    withCalc({ year: 2027 }, (calc) => {
      const { taxMath, TAX_CONSTANTS } = calc.window;
      expect(taxMath.getMinHealthMonthly()).toBe(445.5);
      expect(taxMath.getMinHealthAnnual()).toBe(5346);
      expect(taxMath.getMinHealthThresholdLinearAnnual()).toBe(109102.04);
      expect([50000, 100000, 400000].map((r) => taxMath.getRyczaltHealthMonthlyForRevenue(r))).toEqual([
        528.12, 880.2, 1584.36,
      ]);
      expect(TAX_CONSTANTS.LINEAR_HEALTH_DEDUCTION_LIMIT).toBe(15100);
      expect(TAX_CONSTANTS.PIT_SCALE_BANDS).toEqual([
        { from: 0, rate: 0.12 },
        { from: 120000, rate: 0.32 },
      ]);
    });
  });

  it("metadane: każda stała każdego roku ma status, źródło; prognozy mają termin (finalBy)", () => {
    withCalc({}, (calc) => {
      const { TAX_CONSTANTS_BY_YEAR, TAX_CONSTANTS_META_BY_YEAR } = calc.window;
      const problems = [];
      Object.keys(TAX_CONSTANTS_BY_YEAR).forEach((year) => {
        const meta = TAX_CONSTANTS_META_BY_YEAR[year];
        Object.keys(TAX_CONSTANTS_BY_YEAR[year]).forEach((key) => {
          const m = meta[key];
          if (!m || !["final", "forecast"].includes(m.status) || !m.source) {
            problems.push(`${year}.${key}`);
          } else if (m.status !== "final" && !m.finalBy) {
            problems.push(`${year}.${key} (finalBy)`);
          }
        });
      });
      expect(problems).toEqual([]);
      const forecast2027 = Object.keys(TAX_CONSTANTS_META_BY_YEAR[2027])
        .filter((key) => TAX_CONSTANTS_META_BY_YEAR[2027][key].status !== "final")
        .sort();
      expect(forecast2027).toEqual([
        "AVG_SALARY_Q4_PREV",
        "ZUS_RATE_ACCIDENT",
        "ZUS_RATE_FP",
        "ZUS_RATE_FS",
      ]);
      expect(Object.values(TAX_CONSTANTS_META_BY_YEAR[2026]).every((m) => m.status === "final")).toBe(true);
    });
  });
});

describe("Wyniki 2027 – obowiązujące przepisy (liczone ręcznie)", () => {
  it("przychód 100 000, pełny ZUS: skala = PIT 5444,90 + zdrowotna 6783,68 + ZUS 24 625,80 = 36 854,38", () => {
    // podstawa: 100 000 − FP/FS 1769,88 − społeczne 22 855,92 = 75 374,20;
    // PIT 12% × 75 374,20 − 3600 = 5444,90; zdrowotna 9% × 75 374,20 = 6783,68
    withCalc({ year: 2027 }, (calc) => {
      calc.setRevenue(100000);
      calc.calculate();
      const d = calc.readVariantData("taxScale");
      expect([d.taxes, d.health, d.social, d.total]).toEqual([5444.9, 6783.68, 24625.8, 36854.38]);
    });
  });

  it("liniowy 600 000 (ZUS wył.): limit odliczenia 15 100 → (600 000 − 15 100) × 19% = 111 131 + zdrowotna 29 400", () => {
    withCalc({ year: 2027 }, (calc) => {
      calc.setZusEnabled(false);
      calc.setRevenue(600000);
      calc.calculate();
      const d = calc.readVariantData("taxLinear");
      expect([d.taxes, d.health, d.total]).toEqual([111131, 29400, 140531]);
      const status = calc.document.querySelector('.results-row[data-variant="taxLinear"] .row-status');
      // limit ostateczny (M.P. 2026 poz. 1163) – bez oznaczenia „prognoza”
      expect(status.hidden).toBe(true);
    });
  });

  it("oznaczenia prognoz: przy wierszu tylko wartości różnicujące warianty, prognozy ZUS raz (karta ZUS, baner, eksport); 2026 bez oznaczeń", () => {
    const y2027 = withCalc({ year: 2027 }, (calc) => {
      calc.setRevenue(200000);
      calc.setCosts(20000);
      calc.toggleRyczaltRate("ryczalt12");
      calc.calculate();
      const row = calc.document.querySelector('.results-row[data-variant="ryczalt12"] .row-status');
      const scaleRow = calc.document.querySelector('.results-row[data-variant="taxScale"] .row-status');
      const zusNote = calc.document.getElementById("zusForecastNote");
      const text = calc.readBreakdown();
      return {
        badge: row.hidden ? "" : row.querySelector(".row-status-btn").textContent,
        // ryczałt: przeciętne wynagrodzenie z IV kw.; prognozy ZUS nie przy wierszu
        rowLists: row.textContent.includes("Przeciętne wynagrodzenie w IV kw.") && !row.textContent.includes("Podstawa pełnego ZUS"),
        scaleBadge: !scaleRow.hidden,
        zusNote: !zusNote.hidden && !zusNote.textContent.includes("podstawa pełnego ZUS") && zusNote.textContent.includes("Fundusz Pracy"),
        header: text.startsWith("KALKULATOR PODATKOWY 2027"),
        section: text.includes("=== WARTOŚCI PROGNOZOWANE ==="),
        zusDependents: text.includes("zależne wyniki: wszystkie warianty (składki ZUS)"),
        marker: text.includes("[prognoza: "),
        bannerHidden: calc.document.getElementById("yearBanner").hidden,
        notice: calc.document.getElementById("yearNotice").textContent,
      };
    });
    expect(y2027).toEqual({
      badge: "prognoza",
      rowLists: true,
      scaleBadge: false,
      zusNote: true,
      header: true,
      section: true,
      zusDependents: true,
      marker: true,
      bannerHidden: false,
      // zakres z metadanych: od I 2027 (GUS, ustawa budżetowa) do III 2027 (wypadkowa)
      notice:
        "Rok 2027: obowiązujące przepisy z kwotami na 2027 r. Część kwot to prognozy (oznaczone „prognoza”) — staną się ostateczne między I 2027 a III 2027.",
    });
    const y2026 = withCalc({ year: 2026 }, (calc) => {
      calc.setRevenue(200000);
      calc.setCosts(20000);
      calc.toggleRyczaltRate("ryczalt12");
      calc.calculate();
      const text = calc.readBreakdown();
      return {
        badges: calc.document.querySelectorAll(".row-status:not([hidden])").length,
        section: text.includes("WARTOŚCI PROGNOZOWANE"),
        bannerHidden: calc.document.getElementById("yearBanner").hidden,
        yearCardHidden: calc.document.getElementById("yearCard").hidden,
      };
    });
    expect(y2026).toEqual({ badges: 0, section: false, bannerHidden: true, yearCardHidden: true });
  });

  it("okno „Założenia” 2027: tabela stałych ze statusem, źródłem i terminem", () => {
    withCalc({ year: 2027 }, (calc) => {
      calc.document.getElementById("infoFab").click();
      const row = calc.document.querySelector('.const-table tr[data-key="ZUS_FULL_BASE"]');
      expect(row.dataset.status).toBe("final");
      expect(row.querySelector(".const-value").textContent.replace(/\s/g, "")).toBe("6019,80zł");
      expect(row.querySelector(".const-source").textContent.includes("1098")).toBe(true);
      const avg = calc.document.querySelector('.const-table tr[data-key="AVG_SALARY_Q4_PREV"]');
      expect(avg.dataset.status).toBe("forecast");
      expect(avg.querySelector(".const-final-by").textContent.includes("GUS")).toBe(true);
      expect(!!calc.document.getElementById("info-forecast")).toBe(true);
      expect(!!calc.document.getElementById("info-changes")).toBe(true);
      expect(!!calc.document.getElementById("info-zus-params")).toBe(true);
    });
  });
});

describe("Zmiany na 2027 r. (Dz.U. 2026 poz. 1585) i ostrzeżenia ryczałtu", () => {
  const norm = (text) => text.replace(/[\u00a0\u202f]/g, " ");
  const notes = (calc, id) =>
    norm(calc.document.querySelector(`.results-row[data-variant="${id}"]`).textContent);

  it("danina 4% z dochodem IP BOX: liniowy + IP BOX 50%, dochód 2 000 000 (ZUS wył.) → danina 39 396", () => {
    /* IP BOX 1 000 000 (5% = 50 000); liniowy: 1 000 000 − 15 100 = 984 900 × 19% = 187 131;
       danina: (984 900 + 1 000 000 − 1 000 000) × 4% = 39 396; zdrowotna 4,9% × 2 000 000 = 98 000 */
    withCalc({ year: 2027 }, (calc) => {
      calc.setZusEnabled(false);
      calc.setRevenue(2000000);
      calc.setIpBox(50);
      calc.calculate();
      const d = calc.readVariantData("taxLinearIpBox");
      expect([d.taxes, d.health, d.total]).toEqual([276527, 98000, 374527]);
      expect(notes(calc, "taxLinearIpBox").includes("Od 2027 r. podstawa daniny obejmuje")).toBe(true);
    });
  });

  it("2026: ten sam przypadek bez daniny (podstawa 985 900 < 1 000 000): 50 000 + 985 900 × 19% = 237 321", () => {
    withCalc({ year: 2026 }, (calc) => {
      calc.setZusEnabled(false);
      calc.setRevenue(2000000);
      calc.setIpBox(50);
      calc.calculate();
      expect(calc.readVariantData("taxLinearIpBox").taxes).toBe(237321);
    });
  });

  it("IP BOX 100%, przychód 1 500 000, pełny ZUS: 4% × (1 475 374,20 − 1 000 000) = 19 014,97; liniowy 189 702,82", () => {
    withCalc({ year: 2027 }, (calc) => {
      calc.setRevenue(1500000);
      calc.setIpBox(100);
      calc.calculate();
      const d = calc.readVariantData("taxLinearIpBox");
      expect([d.taxes, d.health, d.total]).toEqual([92783.68, 72293.34, 189702.82]);
      expect(calc.readVariantData("taxScaleIpBox").total).toBe(250193.16);
    });
  });

  it("skala + IP BOX: linia daniny pokazuje sumę podstawy", () => {
    withCalc({ year: 2027 }, (calc) => {
      calc.setZusEnabled(false);
      calc.setRevenue(2000000);
      calc.setCosts(200000);
      calc.setIpBox(50);
      calc.calculate();
      const text = norm(calc.readBreakdown());
      expect(
        text.includes("+ dochód kwalifikowany IP BOX 900 000,00 zł (art. 30h ust. 2 pkt 4) = 1 800 000,00 zł"),
      ).toBe(true);
      expect(/projekt/i.test(text)).toBe(false);
    });
  });

  it("zawetowane zmiany nie działają: skala 120 000 / 32%, ryczałt 12% bez nadwyżki 17%", () => {
    /* T(200 000) = 10 800 + 32% × 80 000 = 36 400. Ryczałt od 1 500 000: zdrowotna
       1584,36 × 12 = 19 012,32, 50% = 9506,16; (1 500 000 − 9506,16) × 12% = 178 859,26 */
    withCalc({ year: 2027 }, (calc) => {
      calc.setZusEnabled(false);
      calc.setRevenue(200000);
      calc.calculate();
      expect(calc.readVariantData("taxScale").taxes).toBe(36400);
      calc.setRevenue(1500000);
      calc.toggleRyczaltRate("ryczalt12");
      calc.calculate();
      const d = calc.readVariantData("ryczalt12");
      expect([d.taxes, d.health, d.total]).toEqual([178859.26, 19012.32, 197871.58]);
      calc.document.getElementById("infoFab").click();
      const changes = norm(calc.document.getElementById("info-changes").textContent);
      expect(changes.includes("Prezydent odmówił podpisania")).toBe(true);
      expect(calc.document.getElementById("reformToggle")).toBe(null);
    });
  });

  it("podmiot powiązany: ostrzeżenie przy 8,5% / 12,5% tylko w 2027 r.", () => {
    const shown = (year, rate) =>
      withCalc({ year }, (calc) => {
        calc.setRevenue(200000);
        calc.toggleRyczaltRate(rate);
        calc.calculate();
        return [
          notes(calc, rate).includes("Przychody od podmiotu powiązanego: od 2027 r. 15% zamiast 12,5%"),
          norm(calc.readBreakdown()).includes("UWAGA: Przychody od podmiotu powiązanego"),
        ];
      });
    expect(shown(2027, "ryczalt8_5_12_5")).toEqual([true, true]);
    expect(shown(2027, "ryczalt12")).toEqual([false, false]);
    expect(shown(2026, "ryczalt8_5_12_5")).toEqual([false, false]);
  });

  it("etat i mały ryczałt: ostrzeżenie do 50% minimalnego wynagrodzenia × miesiące (2026: 2403, 2027: 2475)", () => {
    const text = (year, revenue, employment) =>
      withCalc({ year }, (calc) => {
        calc.setEmployment(employment);
        calc.setRevenue(revenue);
        calc.toggleRyczaltRate("ryczalt8_5");
        calc.calculate();
        return notes(calc, "ryczalt8_5");
      });
    const has = (value) => value.includes("Składka zdrowotna może się nie należeć");
    expect(text(2026, 28836, true).includes("do 2403,00 zł")).toBe(true);
    expect(text(2027, 29700, true).includes("do 2475,00 zł")).toBe(true);
    expect([
      has(text(2026, 28836.01, true)),
      has(text(2027, 29700.01, true)),
      has(text(2027, 24000, false)),
    ]).toEqual([false, false, false]);
  });

  it("etat i mały ryczałt: ostrzeżenie na karcie najlepszego wyniku także, gdy wygrywa skala", () => {
    const savings = (rate) =>
      withCalc({ year: 2026 }, (calc) => {
        calc.setEmployment(true);
        calc.setRevenue(24000);
        if (rate) calc.toggleRyczaltRate(rate);
        calc.calculate();
        return [
          calc.document.getElementById("bestCardTitle").textContent,
          norm(calc.document.getElementById("bestCardSavings").textContent).includes("Ryczałt może wyjść taniej."),
        ];
      });
    expect(savings("ryczalt8_5")).toEqual(["Skala podatkowa", true]);
    expect(savings(null)).toEqual(["Skala podatkowa", false]);
  });

  it("limit 2 mln €: ostrzeżenie przy przychodzie ponad 8 517 200 (2026) / 8 754 000 (2027); nie dla nowej działalności", () => {
    const run = (year, revenue, start) =>
      withCalc({ year }, (calc) => {
        if (start) calc.setStartDate(start);
        calc.setRevenue(revenue);
        calc.toggleRyczaltRate("ryczalt3");
        calc.calculate();
        const best = norm(calc.document.getElementById("bestCardSavings").textContent);
        const match = /nie przekroczył ([\d ]+,\d{2}) zł/.exec(notes(calc, "ryczalt3"));
        return [match && match[1], best.includes("Sprawdź prawo do ryczałtu")];
      });
    expect(run(2026, 8517200)).toEqual([null, false]);
    expect(run(2026, 8517200.01)).toEqual(["8 517 200,00", true]);
    expect(run(2027, 8754000)).toEqual([null, false]);
    expect(run(2027, 9000000)).toEqual(["8 754 000,00", true]);
    expect(run(2027, 9000000, "2027-03-01")).toEqual([null, false]);
  });
});

describe("Przełącznik roku, adres (?rok=) i rok domyślny", () => {
  it("taxYears.getDefaultYear: bieżący rok, od 1 listopada następny (jeśli ma stałe), inaczej najnowszy ≤", () => {
    withCalc({}, (calc) => {
      const { taxYears } = calc.window;
      expect(taxYears.list()).toEqual([2026, 2027]);
      expect(taxYears.getDefaultYear("2026-10-31")).toBe(2026);
      expect(taxYears.getDefaultYear("2026-11-01")).toBe(2027);
      expect(taxYears.getDefaultYear({ y: 2027, m: 6 })).toBe(2027);
      expect(taxYears.getDefaultYear("2027-11-15")).toBe(2027);
      expect(taxYears.getDefaultYear("2029-01-10")).toBe(2027);
      expect(taxYears.getDefaultYear("2025-05-05")).toBe(2026);
    });
  });

  it("bez ?rok= rok wynika z daty (strona), błędny ?rok= jest usuwany z adresu", () => {
    const years = ["2026-10-31", "2026-11-01"].map((today) =>
      withCalc({ year: null, today }, (calc) => [calc.window.taxYears.active().year, calc.window.location.search]),
    );
    expect(years).toEqual([
      [2026, ""],
      [2027, ""],
    ]);
    withCalc({ url: "http://localhost/?rok=2030" }, (calc) => {
      expect(calc.window.taxYears.active().year >= 2026).toBe(true);
      expect(calc.window.location.search).toBe("");
    });
  });

  it("przełączenie roku: adres ?rok=, przeliczenie, teksty; powrót do 2026 daje te same wyniki", () => {
    withCalc({ year: 2026 }, (calc) => {
      calc.setRevenue(100000);
      calc.calculate();
      const before = calc.readVariantData("taxScale");
      calc.setYear(2027);
      const in2027 = {
        search: calc.window.location.search,
        total: calc.readVariantData("taxScale").total,
        title: calc.document.title,
        brand: calc.document.getElementById("brandSub").textContent,
        max: calc.document.getElementById("zusStartDate").max,
      };
      calc.setYear(2026);
      const after = calc.readVariantData("taxScale");
      expect(in2027).toEqual({
        search: "?rok=2027",
        total: 36854.38,
        title: "Kalkulator podatkowy 2027",
        brand: "Stan prawny na 25.12.2026",
        max: "2027-12-31",
      });
      expect(calc.window.location.search).toBe("?rok=2026");
      expect(calc.window.taxYears.active()).toEqual({ year: 2026 });
      expect(calc.document.getElementById("yearCard").hidden).toBe(true);
      expect(after).toEqual(before);
    });
  });

  it("data rozpoczęcia z 2027 r. jest błędem w roku 2026, poprawna w 2027", () => {
    withCalc({ year: 2026 }, (calc) => {
      calc.setRevenue(100000);
      calc.setStartDate("2027-03-01");
      calc.calculate();
      const invalid2026 = calc.document.getElementById("bestCard").dataset.state;
      calc.setYear(2027);
      const state2027 = calc.document.getElementById("bestCard").dataset.state;
      expect([invalid2026, state2027]).toEqual(["invalid", "ranked"]);
      expect(calc.readOutputs().healthMonths).toBe("10");
    });
  });
});

describe("Poprawki z recenzji trybu wielu lat (F2–F11)", () => {
  it("adres: tylko ?rok=RRRR; dawny &projekt=1 jest usuwany (adres kanoniczny)", () => {
    const search = (url) =>
      withCalc({ url }, (calc) => [calc.window.taxYears.active(), calc.window.location.search]);
    expect(search("http://localhost/?rok=2027.0")[1]).toBe("");
    expect(search("http://localhost/?rok=0x7EB")[1]).toBe("");
    expect(search("http://localhost/?rok=2026&projekt=1")).toEqual([
      { year: 2026 },
      "?rok=2026",
    ]);
    expect(search("http://localhost/?rok=2027&projekt=1")).toEqual([{ year: 2027 }, "?rok=2027"]);
  });

  it("podpowiedź przy przełączniku roku: w 2027 „Rozliczasz rok 2026? Przełącz na 2026.” przełącza rok", () => {
    withCalc({ year: 2027, today: "2026-11-02" }, (calc) => {
      const hint = calc.document.querySelector(".year-hint--card");
      expect(hint.hidden).toBe(false);
      expect(hint.textContent.trim()).toBe("Rozliczasz rok 2026? Przełącz na 2026.");
      hint.querySelector("button").click();
      expect(calc.window.taxYears.active().year).toBe(2026);
      expect(calc.document.querySelector(".year-hint--top").hidden).toBe(true);
      // kropka „prognozy” przy roku ma tekst dla czytników ekranu
      const opt = calc.document.querySelector(".year-opt.has-forecast .sr-only");
      expect(opt.textContent).toBe(" (część wartości to prognozy)");
    });
  });
});
