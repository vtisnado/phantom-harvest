// Fusion rules: how weather, market and news readings become gauges, a risk score, text and actions.
// Every function is pure and states its rule in a comment. No guessed values: a missing input
// gives a missing output or a plain-words message, never a default number.
import type { Action, History, NewsGauge, Observation, SeasonReport, Zone } from '../src/data/report-types';
import { clamp, valueToZone } from '../src/lib/gauge';
import { averageExcluding, percentVsAverage } from '../src/lib/scope';
import { monthName, parts, shortDate, type Iso } from './dates';
import { NEWS_WINDOW_DAYS, type ArticleLink } from './gdelt';
import { NASS_REASON_TEXT, type NassReading } from './nass';
import { HISTORY_START, dueDate, priceMonth, rainWindow, type SeasonSpec } from './seasons';

/** Thrown when a season cannot be scored at all (for example, no rain reading). The run then writes nothing. */
export class FusionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FusionError';
  }
}

/** The scale of the news gauge: a normal week (ratio 1) reads 25, which is the low zone. */
export const NEWS_SCALE = 25;

const round = (n: number): number => Math.round(n) + 0; // + 0 turns -0 into 0
const clamp100 = (n: number): number => clamp(round(n), 0, 100);

// ---------------------------------------------------------------- gauges

/**
 * Soil gauge. Dry: round(-percent * 3). Wet: round(percent * 2). Both clamped to 0 to 100.
 * A season on the average (percent 0) reads 0. Drier or wetter always reads higher.
 */
export function soilGauge(percent: number): number {
  return percent < 0 ? clamp100(-percent * 3) : clamp100(percent * 2);
}

/** Soil pill, by zone and by direction (the sign of the rain percent). */
export function soilPill(percent: number, zone: Zone): string {
  if (zone === 'low') return 'Near normal';
  const dry = percent < 0;
  if (zone === 'mod') return dry ? 'Drier than usual' : 'Wetter than usual';
  return dry ? 'Much drier than usual' : 'Much wetter than usual';
}

/**
 * News gauge: round(count / median * 25), clamped to 0 to 100.
 * Median 0 with count 0 reads 0. Median 0 with count above 0 reads 50.
 */
export function newsGauge(count: number, median: number): number {
  if (median === 0) return count === 0 ? 0 : 50;
  return clamp100((count / median) * NEWS_SCALE);
}

export function newsPill(zone: Zone): string {
  return zone === 'low' ? 'Normal coverage' : zone === 'mod' ? 'More reports than usual' : 'Spike in reports';
}

/**
 * Risk score: round(0.6 * soil + 0.4 * news). With no news signal it is the soil gauge alone.
 * Market never moves the score.
 */
export function riskScore(soil: number, news: number | null): number {
  return news === null ? soil : clamp100(0.6 * soil + 0.4 * news);
}

/** Specimen health: 1.1 - score / 100, kept between 0.1 and 1, two decimals. */
export function specimenHealth(score: number): number {
  return Math.round(clamp(1.1 - score / 100, 0.1, 1) * 100) / 100;
}

// ---------------------------------------------------------------- risk words

const RISK_EMOJI: Record<Zone, string> = { low: '✅', mod: '⚠️', high: '🔥' };
const RISK_WORD: Record<Zone, string> = { low: 'Low risk', mod: 'Moderate risk', high: 'High risk' };
const RISK_PILL: Record<Zone, string> = {
  low: 'Low · business as usual',
  mod: 'Moderate · watch this week',
  high: 'High · act now',
};
/** Zone words used when the season has closed. */
const ZONE_WORD: Record<Zone, string> = { low: 'Low', mod: 'Moderate', high: 'High' };
const ZONE_WORD_LOWER: Record<Zone, string> = { low: 'low', mod: 'moderate', high: 'high' };

const RISK_CLOSING: Record<Zone, string> = {
  low: 'Keep your normal routine.',
  mod: "Nothing urgent tonight, but this week's actions below matter.",
  high: 'Act this week.',
};

export type Driver = 'on track' | 'severe drought' | 'dry weather' | 'too wet' | 'damage reports';

/**
 * What drives the risk, in this order:
 * 1. a low score reads "on track";
 * 2. rain 50% or more below average reads "severe drought";
 * 3. soil leads (soil gauge at least the news gauge, or no news): "dry weather" or "too wet" by the sign of the rain percent;
 * 4. news leads and the risk is not low: "damage reports", even if the news gauge is only moderate.
 */
export function riskDriver(args: { riskZone: Zone; rainPercent: number; soil: number; news: number | null }): Driver {
  const { riskZone, rainPercent, soil, news } = args;
  if (riskZone === 'low') return 'on track';
  if (rainPercent <= -50) return 'severe drought';
  if (news === null || soil >= news) return rainPercent < 0 ? 'dry weather' : 'too wet';
  return 'damage reports';
}

export const riskTitle = (zone: Zone, driver: Driver): string => `${RISK_EMOJI[zone]} ${RISK_WORD[zone]}: ${driver}`;

// ---------------------------------------------------------------- news inputs and wording

export type NewsInput =
  | {
      state: 'ok';
      count: number;
      median: number;
      yearsUsed: number;
      from: Iso;
      to: Iso;
      /** Days in this window that had no matching articles (GDELT left them out, each one was checked). */
      gapDays: number;
      links: ArticleLink[] | null;
      /** Set for a reading saved by an earlier run: the day GDELT returned it. */
      retrievedOn?: Iso;
      /** The day the links were returned, when that differs. */
      linksRetrievedOn?: Iso | null;
    }
  /** The season's own window had left-out days that could not be confirmed as zero. */
  | { state: 'incomplete'; gapDays: number; reason: 'article-found' | 'rate-limited' }
  | { state: 'before-2017' }
  | { state: 'no-baseline' }
  /** GDELT failed for this season on this run. `othersHaveNews`: other seasons still show saved news. */
  | { state: 'failed'; othersHaveNews?: boolean };

/** The news block, or null when there is no signal. */
export function newsBlock(news: NewsInput): NewsGauge | null {
  if (news.state !== 'ok') return null;
  const gauge = newsGauge(news.count, news.median);
  const zone = valueToZone(gauge);
  return { gauge, title: 'News alert level', count: news.count, windowDays: NEWS_WINDOW_DAYS, zone, pill: newsPill(zone) };
}

/**
 * The news phrase comes from the news zone, so the sentence and the pill never disagree.
 * Low zone and ratio under 0.75: "below its usual level". Low otherwise: "about normal".
 * Moderate or high: "{ratio} times its usual level". Median 0: count 0 is "about normal", more is "above its usual level".
 */
export function newsPhrase(count: number, median: number, zone: Zone): string {
  if (median === 0) return count === 0 ? 'about normal' : 'above its usual level';
  const ratio = count / median;
  if (zone === 'low') return ratio < 0.75 ? 'below its usual level' : 'about normal';
  return `${ratio.toFixed(1)} times its usual level`;
}

function newsSentence(news: NewsInput, block: NewsGauge | null): string {
  if (news.state === 'ok' && block) return `News coverage is ${newsPhrase(news.count, news.median, block.zone)}`;
  if (news.state === 'before-2017') return "GDELT's news archive starts in 2017, so this season has no news signal";
  if (news.state === 'no-baseline') return 'GDELT has no fully covered years to compare with, so this season has no news signal';
  if (news.state === 'incomplete') {
    return news.reason === 'rate-limited'
      ? 'GDELT rate-limited our news checks for this window, so this season has no news signal'
      : "GDELT's daily counts were incomplete for this window, so this season has no news signal";
  }
  return 'News was unavailable for this run';
}

// ---------------------------------------------------------------- season inputs

export interface SeasonInputs {
  spec: SeasonSpec;
  /** This season's own history, same dates every year. */
  history: History;
  /** NASS readings for this season's price month and for its year's yield. */
  price: NassReading;
  yield: NassReading;
  /** Evapotranspiration over the rain window, inch. */
  et: number | null;
  news: NewsInput;
  /** Run date, for the citations: "Dec 3, 2026". */
  retrieved: string;
  /** Last season year, for the "2012 to 2026 average" wording. */
  lastYear: number;
  /** The GDELT query, quoted in the news citation. */
  newsQuery: string;
  /** Set when the run date is after this season's last day: the season's last day. */
  closedOn?: Iso;
}

const usd = (n: number): string => `$${n.toFixed(2)}`;
/** Counts always carry a thousands separator: 1,014. */
export const countText = (n: number): string => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
const inch = (n: number): string => n.toFixed(1);

/** "24% below", "7% above", or "on" when the rounded percent is 0. */
function direction(percent: number): string {
  if (percent === 0) return 'on';
  return `${Math.abs(percent)}% ${percent < 0 ? 'below' : 'above'}`;
}

export function asOfLabel(asOf: Iso): string {
  const p = parts(asOf);
  return `${shortDate(asOf)}, ${p.y}`;
}

const average = (values: Array<number | null>, year: number, years: number[]) => averageExcluding(values, years.indexOf(year));

// ---------------------------------------------------------------- observations

function rainObservation(i: SeasonInputs, rain: number, rainAvg: number | null, percent: number | null): Observation {
  const [from, to] = rainWindow(i.spec.asOf, i.spec.year);
  const span = `${HISTORY_START} to ${i.lastYear}`;
  const window = `${shortDate(from)} to ${shortDate(to)}`;
  const citation = `Open-Meteo Historical Weather · daily precipitation_sum · retrieved ${i.retrieved}`;
  if (percent === null || rainAvg === null) {
    return {
      source: 'weather',
      headline: `Rain from ${window} was ${inch(rain)} inches`,
      detail: `There is no other season to compare with, so no average is shown.`,
      citation,
    };
  }
  const headline =
    percent === 0
      ? `Rainfall is on the ${span} average`
      : `Rainfall is ${Math.abs(percent)}% ${percent < 0 ? 'below' : 'above'} the ${span} average`;
  return {
    source: 'weather',
    headline,
    detail: `Rain from ${window} totaled ${inch(rain)} inches, versus ${inch(rainAvg)} inches on average over the other seasons from ${span}.`,
    citation,
  };
}

function waterObservation(i: SeasonInputs, rain: number): Observation {
  const [from, to] = rainWindow(i.spec.asOf, i.spec.year);
  const window = `${shortDate(from)} to ${shortDate(to)}`;
  const citation = `Open-Meteo Historical Weather · daily et0_fao_evapotranspiration and precipitation_sum · retrieved ${i.retrieved}`;
  if (i.et === null) {
    return {
      source: 'weather',
      headline: 'Water loss is not available',
      detail: `Open-Meteo has no complete evapotranspiration reading for ${window}. We do not guess a value.`,
      citation,
    };
  }
  return i.et > rain
    ? {
        source: 'weather',
        headline: 'Fields are losing water faster than rain replaces it',
        detail: `From ${window}, about ${inch(i.et)} inches could evaporate or be used by plants (evapotranspiration), while ${inch(rain)} inches of rain fell.`,
        citation,
      }
    : {
        source: 'weather',
        headline: 'Rain is keeping up with water loss',
        detail: `From ${window}, ${inch(rain)} inches of rain fell and about ${inch(i.et)} inches could evaporate or be used by plants (evapotranspiration).`,
        citation,
      };
}

function marketObservation(i: SeasonInputs, pricePercent: number | null, priceAvg: number | null): Observation {
  const { year, asOf } = i.spec;
  const month = monthName(priceMonth(asOf));
  const span = `${HISTORY_START} to ${i.lastYear}`;
  const citation = `USDA NASS QuickStats · Iowa corn PRICE RECEIVED, $ / BU, monthly; Story County corn grain YIELD, BU / ACRE, annual · retrieved ${i.retrieved}`;
  const yieldText =
    i.yield.value !== null
      ? `Story County yield for ${year}: ${i.yield.value} bushels per acre.`
      : `Story County yield for ${year} is not available: ${NASS_REASON_TEXT[i.yield.reason ?? 'not-published']}.`;
  if (i.price.value === null) {
    const why = NASS_REASON_TEXT[i.price.reason ?? 'not-published'];
    return {
      source: 'market',
      headline: 'Corn price is not available',
      detail: `The ${month} ${year} corn price for Iowa is not available: ${why}. We do not guess a value. ${yieldText}`,
      citation,
    };
  }
  const headline =
    pricePercent === null
      ? `Corn price is ${usd(i.price.value)} per bushel`
      : pricePercent === 0
        ? `Corn price is on the ${span} average`
        : `Corn price is ${Math.abs(pricePercent)}% ${pricePercent < 0 ? 'below' : 'above'} the ${span} average`;
  const compare =
    priceAvg === null
      ? 'There is no other season to compare with, so no average is shown.'
      : `The average of the other seasons' ${month} prices is ${usd(priceAvg)}.`;
  return {
    source: 'market',
    headline,
    detail: `The Iowa price received in ${month} ${year} was ${usd(i.price.value)} per bushel. ${compare} ${yieldText}`,
    citation,
  };
}

function newsObservation(i: SeasonInputs, block: NewsGauge | null): Observation {
  const { year } = i.spec;
  const news = i.news;
  if (news.state === 'before-2017') {
    return {
      source: 'news',
      headline: `No news archive for ${year}`,
      detail: "GDELT's article search starts in January 2017, so the score for this season uses weather only.",
      citation: `GDELT news index · DOC 2.0 article search, which starts in January 2017 · retrieved ${i.retrieved}`,
    };
  }
  if (news.state === 'failed') {
    return {
      source: 'news',
      headline: 'News was unavailable for this run',
      detail: news.othersHaveNews
        ? 'We could not get this season\'s news from GDELT on this run, so this season has no news signal. Other seasons show news saved from earlier GDELT runs. We never guess a value when a source fails.'
        : 'We could not reach GDELT, so no news signal appears anywhere in this report. We never guess a value when a source fails.',
      citation: `GDELT news index · DOC 2.0 · request failed · retrieved ${i.retrieved}`,
    };
  }
  if (news.state === 'incomplete') {
    return {
      source: 'news',
      headline: 'News could not be confirmed for this window',
      detail:
        news.reason === 'rate-limited'
          ? `GDELT left ${countText(news.gapDays)} ${news.gapDays === 1 ? 'day' : 'days'} out of its daily counts and rate-limited our checks of ${news.gapDays === 1 ? 'that day' : 'those days'}, so this season uses weather only.`
          : `GDELT left ${countText(news.gapDays)} ${news.gapDays === 1 ? 'day' : 'days'} out of its daily counts, and we could not confirm that nothing was published on ${news.gapDays === 1 ? 'that day' : 'those days'}, so this season uses weather only.`,
      citation: `GDELT news index · DOC 2.0 timelinevolraw and artlist · retrieved ${i.retrieved}`,
    };
  }
  if (news.state === 'no-baseline' || !block) {
    return {
      source: 'news',
      headline: 'News has no usual level to compare with',
      detail: 'GDELT has no fully covered years to compare with, so this season uses weather only.',
      citation: `GDELT news index · DOC 2.0 timelinevolraw · retrieved ${i.retrieved}`,
    };
  }
  const phrase = newsPhrase(news.count, news.median, block.zone);
  const links = news.links && news.links.length > 0 ? news.links : undefined;
  const linkNote = news.links === null ? ' Article links were not available for this run.' : links ? '' : ' GDELT returned no article links for these dates.';
  return {
    source: 'news',
    headline: `${countText(news.count)} ${news.count === 1 ? 'news report' : 'news reports'} about corn trouble in Iowa in ${NEWS_WINDOW_DAYS} days`,
    detail:
      `GDELT counted ${countText(news.count)} articles from ${shortDate(news.from)} to ${shortDate(news.to)}. That is ${phrase}. ` +
      (news.gapDays > 0 ? `${countText(news.gapDays)} ${news.gapDays === 1 ? 'day' : 'days'} in this window had no matching articles. ` : '') +
      `The usual level is ${countText(news.median)} articles, the median of the same days in ${news.yearsUsed} other ${news.yearsUsed === 1 ? 'year' : 'years'} since 2017.${linkNote}`,
    citation:
      `GDELT news index · DOC 2.0 timelinevolraw and artlist, ${shortDate(news.from)} to ${shortDate(news.to)} · query: ${i.newsQuery} · ` +
      `retrieved ${news.retrievedOn ? asOfLabel(news.retrievedOn) : i.retrieved}` +
      (news.linksRetrievedOn && news.linksRetrievedOn !== news.retrievedOn ? ` · article links retrieved ${asOfLabel(news.linksRetrievedOn)}` : ''),
    ...(links ? { links } : {}),
  };
}

// ---------------------------------------------------------------- the season

/** Everything the report shows for one season. Throws FusionError when the rain reading is missing. */
export function buildSeason(i: SeasonInputs): SeasonReport {
  const { spec, history } = i;
  const idx = history.years.indexOf(spec.year);
  const rain = idx >= 0 ? history.rain[idx] : null;
  if (rain === null) throw new FusionError(`No rain reading for ${spec.year}: the weather archive does not cover it.`);
  const rainAvg = average(history.rain, spec.year, history.years);
  const rainPercent = percentVsAverage(rain, rainAvg);
  if (rainPercent === null) {
    throw new FusionError(`No average rain to compare ${spec.year} with. At least one other season with rain is needed.`);
  }
  const priceAvg = average(history.price, spec.year, history.years);
  const pricePercent = percentVsAverage(i.price.value, priceAvg);

  const soil = soilGauge(rainPercent);
  const soilZone = valueToZone(soil);
  const block = newsBlock(i.news);
  const score = riskScore(soil, block?.gauge ?? null);
  const zone = valueToZone(score);
  const driver = riskDriver({ riskZone: zone, rainPercent, soil, news: block?.gauge ?? null });
  const span = `${HISTORY_START} to ${i.lastYear}`;

  const rainSentence = `Rain since Jun 1 is ${direction(rainPercent)} the ${span} average`;
  const water = i.et !== null && i.et > rain ? ', and fields are losing water faster than rain replaces it' : '';
  // A closed season gives its final reading instead of advice for this week.
  const closing = i.closedOn ? `The growing season closed on ${shortDate(i.closedOn)}, so this is its final reading.` : RISK_CLOSING[zone];
  const pill = i.closedOn ? `${ZONE_WORD[zone]} · final reading` : RISK_PILL[zone];
  const text = `${rainSentence}${water}. ${newsSentence(i.news, block)}. ${closing}`;

  return {
    year: spec.year,
    asOf: asOfLabel(spec.asOf),
    event: spec.event,
    tone: spec.tone,
    label: spec.label,
    risk: { score, zone, title: riskTitle(zone, driver), text, pill },
    soil: { gauge: soil, deltaPct: rainPercent, zone: soilZone, pill: soilPill(rainPercent, soilZone) },
    news: block,
    observations: [
      rainObservation(i, rain, rainAvg, rainPercent),
      waterObservation(i, rain),
      marketObservation(i, pricePercent, priceAvg),
      newsObservation(i, block),
    ],
    specimenHealth: specimenHealth(score),
    history,
  };
}

// ---------------------------------------------------------------- actions

/** Due tag for actions that wait for the next season. */
export const NEXT_SEASON_DUE = 'Before spring planting';

/**
 * Actions for the current season. Rules in this order, at most 4:
 * soil-check: soil is not low and rain is below average.
 * drainage: soil is not low and rain is above average.
 * walk-fields: the news gauge is not low, or the risk is high.
 * hold-sales: the risk is not low and the price is below average.
 * extension: walk-fields fired.
 * routine: only when none of the above fired.
 * While the season runs, dated actions are due 3 days after the reading date (never before the run date).
 * Once the season has closed, field actions wait for spring and walk-fields becomes a review of the season.
 */
export function buildActions(args: {
  asOf: Iso;
  season: SeasonReport;
  pricePercent: number | null;
  /** Run date in Chicago. Defaults to the reading date. */
  runDate?: Iso;
  /** True when the run date is after the season's last day. */
  closed?: boolean;
}): Action[] {
  const { season, pricePercent, closed = false } = args;
  const due = closed ? NEXT_SEASON_DUE : `By ${dueDate(args.asOf, args.runDate ?? args.asOf)}`;
  const rainPercent = season.soil.deltaPct;
  const out: Action[] = [];

  if (season.soil.zone !== 'low' && rainPercent < 0) {
    out.push(
      closed
        ? {
            id: 'soil-check',
            title: 'Check soil moisture before planting',
            detail: `Rain was ${Math.abs(rainPercent)}% below average this season (Open-Meteo). Check moisture at 6 inch depth before you plant.`,
            due,
          }
        : {
            id: 'soil-check',
            title: 'Check soil moisture at 6 inch depth',
            detail: `Rain is ${Math.abs(rainPercent)}% below average (Open-Meteo). If it is dry below the surface, irrigating now protects more yield than waiting for rain.`,
            due,
          },
    );
  }
  if (season.soil.zone !== 'low' && rainPercent > 0) {
    out.push({
      id: 'drainage',
      title: 'Check field drainage',
      detail: `Rain ${closed ? 'was' : 'is'} ${rainPercent}% above average (Open-Meteo). Look for standing water and make sure ditches and tile outlets run clear.`,
      due,
    });
  }
  const newsHigh = season.news !== null && season.news.zone !== 'low';
  const walk = newsHigh || season.risk.zone === 'high';
  if (walk) {
    out.push(
      closed
        ? {
            id: 'walk-fields',
            title: "Review this season's problem areas",
            detail: `The season closed at ${ZONE_WORD_LOWER[season.risk.zone]} risk. Note where the crop struggled, so you can plan for next year.`,
            due,
          }
        : {
            id: 'walk-fields',
            title: 'Walk your fields for damage',
            detail: newsHigh
              ? 'News reports about corn trouble are above their usual level (GDELT). Check leaves and stalks, starting near field edges.'
              : 'The risk is high. Check leaves and stalks, starting near field edges.',
            due,
          },
    );
  }
  if (season.risk.zone !== 'low' && pricePercent !== null && pricePercent < 0) {
    out.push({
      id: 'hold-sales',
      title: 'Hold selling decisions for now',
      detail: `The corn price is ${Math.abs(pricePercent)}% below average (USDA NASS). There is no need to sell into a low price in a hurry.`,
      due: 'Before your next sale',
    });
  }
  if (walk) {
    out.push({
      id: 'extension',
      title: 'Call your local extension office',
      detail: 'If you find damage, they can confirm the cause and recommend treatment.',
      due: 'Only if damage is found',
    });
  }
  if (out.length === 0) {
    return [
      {
        id: 'routine',
        title: 'Keep your normal routine',
        detail: 'Nothing in the weather or news data calls for a change this week.',
        due: 'This week',
      },
    ];
  }
  return out.slice(0, 4);
}

/** The price percent used by actions, from the season's own history. */
export function pricePercentFor(history: History, year: number, price: number | null): number | null {
  return percentVsAverage(price, average(history.price, year, history.years));
}

