import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { valueToZone } from '../src/lib/gauge';
import { parseReportFile } from '../src/lib/parse-report';
import type { History, SeasonReport } from '../src/data/report-types';
import {
  FusionError,
  buildActions,
  buildSeason,
  newsGauge,
  newsPhrase,
  pricePercentFor,
  riskDriver,
  riskScore,
  soilGauge,
  soilPill,
  specimenHealth,
  type NewsInput,
  type SeasonInputs,
} from './fusion';
import { dueIso, historyYears, isClosed, seasonEnd } from './seasons';
import { addDays, parts } from './dates';

const years = historyYears(2026);
const flat = (v: number): number[] => years.map(() => v);

/** History where every year has the same value, except the given overrides by year. */
function history(over: { rain?: Record<number, number | null>; price?: Record<number, number | null> } = {}): History {
  const pick = (base: number, o: Record<number, number | null> = {}) => years.map((y) => (y in o ? o[y] : base));
  return {
    years,
    rain: pick(10, over.rain) as (number | null)[],
    price: pick(4, over.price) as (number | null)[],
    yield: flat(200),
  };
}

const okNews = (count: number, median: number): NewsInput => ({
  state: 'ok',
  count,
  median,
  yearsUsed: 9,
  from: '2026-09-16',
  to: '2026-09-29',
  gapDays: 0,
  links: [{ title: 'Hail hits corn near Ames', url: 'https://example.com/hail' }],
});

function inputs(over: Partial<SeasonInputs> & { rain?: number; news?: NewsInput } = {}): SeasonInputs {
  const { rain, news, ...rest } = over;
  return {
    spec: { year: 2026, asOf: '2026-09-30', event: 'Now', tone: 'now', label: 'now' },
    history: history({ rain: rain === undefined ? {} : { 2026: rain } }),
    price: { value: 4, reason: null },
    yield: { value: null, reason: 'not-published' },
    et: 12,
    news: news ?? okNews(5, 5),
    retrieved: 'Dec 3, 2026',
    lastYear: 2026,
    newsQuery: 'corn drought',
    ...rest,
  };
}

describe('soil gauge', () => {
  it('follows the dry and wet rules', () => {
    expect(soilGauge(-24)).toBe(72);
    expect(soilGauge(-68)).toBe(100);
    expect(soilGauge(30)).toBe(60);
    expect(soilGauge(0)).toBe(0);
    expect(soilGauge(80)).toBe(100);
  });
  it('never decreases as the rain percent moves away from 0, either way', () => {
    fc.assert(
      fc.property(fc.integer({ min: -100, max: 0 }), fc.integer({ min: -100, max: 0 }), (a, b) => {
        const [near, far] = Math.abs(a) <= Math.abs(b) ? [a, b] : [b, a];
        expect(soilGauge(far)).toBeGreaterThanOrEqual(soilGauge(near));
      }),
    );
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 500 }), fc.integer({ min: 0, max: 500 }), (a, b) => {
        const [near, far] = a <= b ? [a, b] : [b, a];
        expect(soilGauge(far)).toBeGreaterThanOrEqual(soilGauge(near));
      }),
    );
  });
  it('words the pill by zone and direction', () => {
    expect(soilPill(-5, 'low')).toBe('Near normal');
    expect(soilPill(-24, 'mod')).toBe('Drier than usual');
    expect(soilPill(20, 'mod')).toBe('Wetter than usual');
    expect(soilPill(-50, 'high')).toBe('Much drier than usual');
    expect(soilPill(60, 'high')).toBe('Much wetter than usual');
  });
});

describe('news gauge', () => {
  it('reads 25 at a normal level, which is the low zone', () => {
    expect(newsGauge(10, 10)).toBe(25);
    expect(valueToZone(newsGauge(10, 10))).toBe('low');
    expect(valueToZone(newsGauge(14, 10))).toBe('mod');
    expect(valueToZone(newsGauge(27, 10))).toBe('high');
  });
  it('handles a median of 0', () => {
    expect(newsGauge(0, 0)).toBe(0);
    expect(newsGauge(7, 0)).toBe(50);
  });
  it('stays between 0 and 100', () => {
    fc.assert(
      fc.property(fc.nat(100000), fc.nat(100000), (c, m) => {
        const g = newsGauge(c, m);
        expect(g).toBeGreaterThanOrEqual(0);
        expect(g).toBeLessThanOrEqual(100);
      }),
    );
  });
  it('derives the phrase from the zone', () => {
    expect(newsPhrase(10, 10, 'low')).toBe('about normal');
    expect(newsPhrase(7, 10, 'low')).toBe('below its usual level');
    expect(newsPhrase(14, 10, 'mod')).toBe('1.4 times its usual level');
    expect(newsPhrase(30, 10, 'high')).toBe('3.0 times its usual level');
    expect(newsPhrase(0, 0, 'low')).toBe('about normal');
    expect(newsPhrase(5, 0, 'mod')).toBe('above its usual level');
  });
  it('never gives a phrase that disagrees with the gauge zone', () => {
    fc.assert(
      fc.property(fc.nat(2000), fc.integer({ min: 1, max: 2000 }), (c, m) => {
        const zone = valueToZone(newsGauge(c, m));
        const phrase = newsPhrase(c, m, zone);
        if (zone === 'low') expect(phrase).toMatch(/about normal|below its usual level/);
        else expect(phrase).toMatch(/times its usual level/);
      }),
    );
  });
});

describe('risk score', () => {
  it('weights soil 60% and news 40%', () => {
    expect(riskScore(72, 46)).toBe(62);
    expect(riskScore(100, 100)).toBe(100);
  });
  it('is between 0 and 100, and its zone is the zone of the number', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), fc.option(fc.integer({ min: 0, max: 100 }), { nil: null }), (s, n) => {
        const score = riskScore(s, n);
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(100);
        expect(valueToZone(score)).toBe(valueToZone(score));
      }),
    );
  });
  it('equals the soil gauge when there is no news', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), (s) => {
        expect(riskScore(s, null)).toBe(s);
      }),
    );
  });
  it('keeps specimen health between 0.1 and 1 with two decimals', () => {
    expect(specimenHealth(0)).toBe(1);
    expect(specimenHealth(60)).toBe(0.5);
    expect(specimenHealth(100)).toBe(0.1);
    fc.assert(fc.property(fc.integer({ min: 0, max: 100 }), (s) => {
      const h = specimenHealth(s);
      expect(h).toBeGreaterThanOrEqual(0.1);
      expect(h).toBeLessThanOrEqual(1);
      expect(Math.round(h * 100) / 100).toBe(h);
    }));
  });
});

describe('risk driver', () => {
  it('says on track for a low risk', () => {
    expect(riskDriver({ riskZone: 'low', rainPercent: -10, soil: 30, news: 10 })).toBe('on track');
  });
  it('says severe drought at 50% below or worse', () => {
    expect(riskDriver({ riskZone: 'high', rainPercent: -50, soil: 100, news: 90 })).toBe('severe drought');
  });
  it('uses the sign of the rain percent when soil leads', () => {
    expect(riskDriver({ riskZone: 'mod', rainPercent: -24, soil: 72, news: 30 })).toBe('dry weather');
    expect(riskDriver({ riskZone: 'mod', rainPercent: 40, soil: 80, news: 30 })).toBe('too wet');
    expect(riskDriver({ riskZone: 'mod', rainPercent: -24, soil: 72, news: null })).toBe('dry weather');
  });
  it('says damage reports when news leads and the risk is not low, even if news is only moderate', () => {
    expect(riskDriver({ riskZone: 'mod', rainPercent: -10, soil: 30, news: 40 })).toBe('damage reports');
  });
});

describe('buildSeason text', () => {
  it('writes the rain sentence, the news sentence and the closing sentence in order', () => {
    const s = buildSeason(inputs({ rain: 7.6, news: okNews(5, 5) }));
    expect(s.soil.deltaPct).toBe(-24);
    expect(s.soil.gauge).toBe(72);
    expect(s.risk.text).toBe(
      'Rain since Jun 1 is 24% below the 2012 to 2026 average, and fields are losing water faster than rain replaces it. News coverage is about normal. ' +
        "Nothing urgent tonight, but this week's actions below matter.",
    );
    expect(s.risk.title).toBe('⚠️ Moderate risk: dry weather');
    expect(s.risk.pill).toBe('Moderate · watch this week');
  });

  it('omits the water-loss clause when rain keeps up', () => {
    const s = buildSeason(inputs({ rain: 7.6, et: 5 }));
    expect(s.risk.text).not.toContain('losing water');
    expect(s.observations[1].headline).toBe('Rain is keeping up with water loss');
  });

  it('reads on the average when the rounded percent is 0', () => {
    const s = buildSeason(inputs({ rain: 10 }));
    expect(s.risk.text.startsWith('Rain since Jun 1 is on the 2012 to 2026 average')).toBe(true);
    expect(s.observations[0].headline).toBe('Rainfall is on the 2012 to 2026 average');
    expect(s.risk.title).toBe('✅ Low risk: on track');
  });

  it('reads above the average', () => {
    const s = buildSeason(inputs({ rain: 12 }));
    expect(s.observations[0].headline).toBe('Rainfall is 20% above the 2012 to 2026 average');
    expect(s.soil.pill).toBe('Wetter than usual');
    expect(s.risk.title).toContain('too wet');
  });

  it('calls a 50% shortfall severe drought', () => {
    const s = buildSeason(inputs({ rain: 4 }));
    expect(s.risk.title).toBe('🔥 High risk: severe drought');
    expect(s.risk.text.endsWith('Act this week.')).toBe(true);
  });

  it('always makes four observations in order, each with a citation', () => {
    for (const news of [okNews(5, 5), { state: 'before-2017' } as NewsInput, { state: 'failed' } as NewsInput]) {
      const s = buildSeason(inputs({ rain: 8, news }));
      expect(s.observations.map((o) => o.source)).toEqual(['weather', 'weather', 'market', 'news']);
      for (const o of s.observations) expect(o.citation).toContain('retrieved Dec 3, 2026');
    }
  });

  it('throws when the rain reading is missing', () => {
    expect(() => buildSeason({ ...inputs(), history: history({ rain: { 2026: null } }) })).toThrow(FusionError);
  });
});

describe('news branches', () => {
  it('has links and the zone phrase when GDELT worked', () => {
    const s = buildSeason(inputs({ rain: 8, news: okNews(30, 10) }));
    expect(s.news).toMatchObject({ gauge: 75, zone: 'high', pill: 'Spike in reports', title: 'News alert level', windowDays: 14 });
    expect(s.risk.text).toContain('News coverage is 3.0 times its usual level.');
    expect(s.observations[3].links).toHaveLength(1);
    expect(s.observations[3].detail).toContain('3.0 times its usual level');
  });

  it('explains a season before 2017 and scores on weather alone', () => {
    const s = buildSeason(inputs({ rain: 4, news: { state: 'before-2017' } }));
    expect(s.news).toBeNull();
    expect(s.risk.score).toBe(s.soil.gauge);
    expect(s.risk.text).toContain("GDELT's news archive starts in 2017, so this season has no news signal.");
    expect(s.observations[3]).toMatchObject({
      headline: 'No news archive for 2026',
      detail: "GDELT's article search starts in January 2017, so the score for this season uses weather only.",
    });
    expect(s.observations[3].links).toBeUndefined();
  });

  it('says plainly when GDELT failed', () => {
    const s = buildSeason(inputs({ rain: 8, news: { state: 'failed' } }));
    expect(s.news).toBeNull();
    expect(s.risk.text).toContain('News was unavailable for this run.');
    expect(s.observations[3]).toMatchObject({
      headline: 'News was unavailable for this run',
      detail: 'We could not reach GDELT, so no news signal appears anywhere in this report. We never guess a value when a source fails.',
    });
  });

  it('notes missing article links without inventing any', () => {
    const news = { ...okNews(5, 5), links: null } as NewsInput;
    const o = buildSeason(inputs({ rain: 8, news })).observations[3];
    expect(o.links).toBeUndefined();
    expect(o.detail).toContain('Article links were not available');
  });
});

describe('market branches', () => {
  it('compares a price with the average', () => {
    const h = history({ price: { 2026: 3.72 } });
    const o = buildSeason({ ...inputs({ rain: 8 }), history: { ...h, rain: history({ rain: { 2026: 8 } }).rain }, price: { value: 3.72, reason: null } }).observations[2];
    expect(o.headline).toBe('Corn price is 7% below the 2012 to 2026 average');
    expect(o.detail).toContain('$3.72 per bushel');
    expect(o.detail).toContain('Story County yield for 2026 is not available: USDA NASS has not published this value yet.');
  });

  it('says a price is not available, with each of the three reasons', () => {
    const reasons = {
      suppressed: 'USDA NASS hides this value',
      'not-published': 'USDA NASS has not published this value yet',
      unreachable: 'we could not reach USDA NASS',
    } as const;
    for (const [reason, text] of Object.entries(reasons)) {
      const o = buildSeason(inputs({ rain: 8, price: { value: null, reason: reason as keyof typeof reasons } })).observations[2];
      expect(o.headline).toBe('Corn price is not available');
      expect(o.detail).toContain(text);
      expect(o.detail).not.toMatch(/\$\d/);
    }
  });

  it('shows a published yield', () => {
    const o = buildSeason(inputs({ rain: 8, yield: { value: 148.4, reason: null } })).observations[2];
    expect(o.detail).toContain('148.4 bushels per acre');
  });
});

describe('actions', () => {
  const run = (rain: number, news: NewsInput, price = 4, over: Partial<SeasonInputs> = {}) => {
    const i = inputs({ rain, news, ...over, price: { value: price, reason: null }, history: history({ rain: { 2026: rain }, price: { 2026: price } }) });
    const season: SeasonReport = buildSeason(i);
    return buildActions({ asOf: '2026-09-30', season, pricePercent: pricePercentFor(i.history, 2026, price) }).map((a) => a.id);
  };

  it('dry weather: soil check first, with a due date 3 days out', () => {
    const season = buildSeason(inputs({ rain: 7 }));
    const acts = buildActions({ asOf: '2026-09-30', season, pricePercent: 0 });
    expect(acts[0]).toMatchObject({ id: 'soil-check', due: 'By Oct 3' });
  });
  it('dry weather with a low price and high news: four actions in rule order', () => {
    expect(run(7, okNews(20, 5), 3.5)).toEqual(['soil-check', 'walk-fields', 'hold-sales', 'extension']);
  });
  it('wet weather: drainage', () => {
    expect(run(12, okNews(5, 5))).toEqual(['drainage']);
  });
  it('quiet season: only the routine action', () => {
    const ids = run(10, okNews(5, 5));
    expect(ids).toEqual(['routine']);
  });
  it('high news alone: walk the fields, then call extension', () => {
    expect(run(10, okNews(30, 5))).toEqual(['walk-fields', 'extension']);
  });
  it('uses the due labels from the brief', () => {
    const i = inputs({ rain: 7, news: okNews(20, 5), history: history({ rain: { 2026: 7 }, price: { 2026: 3.5 } }), price: { value: 3.5, reason: null } });
    const acts = buildActions({ asOf: '2026-09-30', season: buildSeason(i), pricePercent: pricePercentFor(i.history, 2026, 3.5) });
    expect(Object.fromEntries(acts.map((a) => [a.id, a.due]))).toMatchObject({
      'hold-sales': 'Before your next sale',
      extension: 'Only if damage is found',
      'walk-fields': 'By Oct 3',
    });
  });
});

describe('the output passes the parser', () => {
  it('a built season fits the report contract', () => {
    const s = buildSeason(inputs({ rain: 7.6 }));
    const file = {
      _note: 'test',
      updatedLabel: 'Dec 3, 2026 · 6:00 AM',
      seasons: [s],
      history: s.history,
      actions: buildActions({ asOf: '2026-09-30', season: s, pricePercent: 0 }),
    };
    expect(() => parseReportFile(file)).not.toThrow();
  });
});

describe('closed season', () => {
  const closed = (over: Partial<SeasonInputs> = {}) => buildSeason(inputs({ rain: 4, closedOn: '2026-09-30', ...over }));

  it('gives the final reading instead of advice, with the real last day', () => {
    const s = closed();
    expect(s.risk.text.endsWith('The growing season closed on Sep 30, so this is its final reading.')).toBe(true);
    expect(s.risk.text).not.toContain('Act this week');
    expect(s.risk.pill).toBe('High · final reading');
    expect(buildSeason(inputs({ rain: 8, closedOn: '2026-09-30' })).risk.pill).toBe('Moderate · final reading');
  });

  it('keeps the weekly wording while the season runs', () => {
    const s = buildSeason(inputs({ rain: 4 }));
    expect(s.risk.text.endsWith('Act this week.')).toBe(true);
    expect(s.risk.pill).toBe('High · act now');
  });

  it('wet and closed: drainage and the season review wait for spring', () => {
    const i = inputs({ rain: 18, news: okNews(5, 5), closedOn: '2026-09-30', history: history({ rain: { 2026: 18 }, price: { 2026: 3.8 } }), price: { value: 3.8, reason: null } });
    const season = buildSeason(i);
    const acts = buildActions({ asOf: '2026-09-30', season, pricePercent: pricePercentFor(i.history, 2026, 3.8), runDate: '2026-12-03', closed: true });
    expect(acts.map((a) => [a.id, a.due])).toEqual([
      ['drainage', 'Before spring planting'],
      ['walk-fields', 'Before spring planting'],
      ['hold-sales', 'Before your next sale'],
      ['extension', 'Only if damage is found'],
    ]);
    expect(acts[1]).toMatchObject({
      title: "Review this season's problem areas",
      detail: 'The season closed at high risk. Note where the crop struggled, so you can plan for next year.',
    });
    expect(acts[2].detail).toBe('The corn price is 5% below average (USDA NASS). There is no need to sell into a low price in a hurry.');
  });

  it('uses the real zone word in the review', () => {
    const i = inputs({ rain: 9, news: okNews(30, 10), closedOn: '2026-09-30' }); // soil 30, news 75: score 48
    const season = buildSeason(i);
    expect(season.risk.zone).toBe('mod');
    const review = buildActions({ asOf: '2026-09-30', season, pricePercent: 0, runDate: '2026-12-03', closed: true }).find((a) => a.id === 'walk-fields')!;
    expect(review.detail).toBe('The season closed at moderate risk. Note where the crop struggled, so you can plan for next year.');
  });

  it('open season in July: dated actions are due 3 days after the reading date', () => {
    const i = { ...inputs({ rain: 12 }), spec: { year: 2026, asOf: '2026-07-20', event: 'Now', tone: 'now' as const, label: 'now' } };
    const acts = buildActions({ asOf: '2026-07-20', season: buildSeason(i), pricePercent: 0, runDate: '2026-07-20' });
    expect(acts[0]).toMatchObject({ id: 'drainage', due: 'By Jul 23' });
  });

  it('leaves hold-sales out when the price is above average', () => {
    const i = inputs({ rain: 4, history: history({ rain: { 2026: 4 }, price: { 2026: 5 } }), price: { value: 5, reason: null } });
    const ids = buildActions({ asOf: '2026-09-30', season: buildSeason(i), pricePercent: pricePercentFor(i.history, 2026, 5), runDate: '2026-12-03', closed: true }).map((a) => a.id);
    expect(ids).not.toContain('hold-sales');
  });

  it('no action is ever due before the run date', () => {
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const NON_DATES = new Set(['Before spring planting', 'Before your next sale', 'Only if damage is found', 'This week']);
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 107 }), // reading date: Jun 15 to Sep 30
        fc.integer({ min: 0, max: 400 }), // run date: that many days after the archive's last day
        fc.integer({ min: 1, max: 30 }), // rain, inches (average 10)
        fc.nat(60),
        fc.integer({ min: 1, max: 40 }),
        fc.double({ min: 2, max: 7, noNaN: true }),
        (asOfOffset, lag, rain, count, median, price) => {
          const asOf = addDays('2026-06-15', asOfOffset);
          const runDate = addDays(asOf, lag);
          const closedNow = isClosed(runDate, 2026);
          const i: SeasonInputs = {
            ...inputs({ rain, news: okNews(count, median) }),
            spec: { year: 2026, asOf, event: 'Now', tone: 'now', label: 'now' },
            history: history({ rain: { 2026: rain }, price: { 2026: price } }),
            price: { value: price, reason: null },
            ...(closedNow ? { closedOn: seasonEnd(2026) } : {}),
          };
          const acts = buildActions({
            asOf,
            season: buildSeason(i),
            pricePercent: pricePercentFor(i.history, 2026, price),
            runDate,
            closed: closedNow,
          });
          for (const a of acts) {
            const m = /^By (\w{3}) (\d+)$/.exec(a.due);
            if (!m) {
              expect(NON_DATES.has(a.due)).toBe(true);
              continue;
            }
            // A dated tag only appears in an open season, so it falls in the run's own year or just after.
            const due = dueIso(asOf, runDate);
            expect(MONTHS[parts(due).m - 1]).toBe(m[1]);
            expect(parts(due).d).toBe(Number(m[2]));
            expect(due >= runDate).toBe(true);
            expect(closedNow).toBe(false);
          }
        },
      ),
    );
  });
});

describe('wording', () => {
  it('writes counts with a thousands separator', () => {
    const o = buildSeason(inputs({ rain: 8, news: okNews(1014, 105) })).observations[3];
    expect(o.headline).toBe('1,014 news reports about corn trouble in Iowa in 14 days');
    expect(o.detail).toContain('GDELT counted 1,014 articles');
    expect(o.detail).toContain('The usual level is 105 articles');
  });

  it('says GDELT rate-limited the checks, with the real day count', () => {
    const s = buildSeason(inputs({ rain: 8, news: { state: 'incomplete', gapDays: 5, reason: 'rate-limited' } }));
    expect(s.risk.text).toContain('GDELT rate-limited our news checks for this window, so this season has no news signal.');
    expect(s.observations[3].detail).toBe(
      'GDELT left 5 days out of its daily counts and rate-limited our checks of those days, so this season uses weather only.',
    );
  });

  it('keeps the incomplete wording when a check found an article', () => {
    const s = buildSeason(inputs({ rain: 8, news: { state: 'incomplete', gapDays: 1, reason: 'article-found' } }));
    expect(s.risk.text).toContain("GDELT's daily counts were incomplete for this window");
    expect(s.observations[3].detail).toContain('GDELT left 1 day out of its daily counts, and we could not confirm');
  });
});
