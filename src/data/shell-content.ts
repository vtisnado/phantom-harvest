export type SelectStatus = 'live' | 'soon';

export interface SelectItem {
  id: string;
  emoji: string;
  name: string;
  status: SelectStatus;
  /** Extra search terms, lowercase. */
  keywords: string[];
}

export interface NavLink {
  id: string;
  label: string;
}

export type SectionIcon = 'flask' | 'pipette' | 'pulse' | 'plug';

export interface SectionMeta {
  id: string;
  icon: SectionIcon;
  eyebrow: string;
  title: string;
  count: string;
}

// Scope: only Corn and Story County, IA are live. Every other entry is a
// disabled "Coming soon" item with no data behind it.
export const crops: SelectItem[] = [
  { id: 'corn', emoji: '🌽', name: 'Corn', status: 'live', keywords: ['maize'] },
  { id: 'soybeans', emoji: '🫘', name: 'Soybeans', status: 'soon', keywords: ['soy', 'beans'] },
  { id: 'wheat', emoji: '🌾', name: 'Wheat', status: 'soon', keywords: [] },
  { id: 'cotton', emoji: '🧶', name: 'Cotton', status: 'soon', keywords: [] },
  { id: 'rice', emoji: '🍚', name: 'Rice', status: 'soon', keywords: [] },
  { id: 'sorghum', emoji: '🌿', name: 'Sorghum', status: 'soon', keywords: ['milo'] },
  { id: 'barley', emoji: '🌾', name: 'Barley', status: 'soon', keywords: [] },
  { id: 'oats', emoji: '🌾', name: 'Oats', status: 'soon', keywords: [] },
];

export const zones: SelectItem[] = [
  { id: 'story-ia', emoji: '📍', name: 'Story County, IA', status: 'live', keywords: ['iowa', 'ia', 'ames'] },
  { id: 'boone-ia', emoji: '📍', name: 'Boone County, IA', status: 'soon', keywords: ['iowa', 'ia'] },
  { id: 'polk-ia', emoji: '📍', name: 'Polk County, IA', status: 'soon', keywords: ['iowa', 'ia', 'des moines'] },
  { id: 'linn-ia', emoji: '📍', name: 'Linn County, IA', status: 'soon', keywords: ['iowa', 'ia', 'cedar rapids'] },
  { id: 'blackhawk-ia', emoji: '📍', name: 'Black Hawk County, IA', status: 'soon', keywords: ['iowa', 'ia', 'waterloo'] },
  { id: 'dallas-ia', emoji: '📍', name: 'Dallas County, IA', status: 'soon', keywords: ['iowa', 'ia'] },
  { id: 'il', emoji: '🗺️', name: 'Illinois', status: 'soon', keywords: ['il'] },
  { id: 'ne', emoji: '🗺️', name: 'Nebraska', status: 'soon', keywords: ['ne'] },
  { id: 'ks', emoji: '🗺️', name: 'Kansas', status: 'soon', keywords: ['ks'] },
  { id: 'mn', emoji: '🗺️', name: 'Minnesota', status: 'soon', keywords: ['mn'] },
];

/** Short label for the live zone below 700px. */
export const zoneShortName = 'Story Co.';

export const navLinks: NavLink[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'why', label: 'Why' },
  { id: 'actions', label: 'Actions' },
  { id: 'history', label: 'History' },
  { id: 'sources', label: 'Sources' },
];

// PLACEHOLDER: section counts are fixed text for round 1. Round 2 replaces
// them with values derived from the data file.
export const sectionMeta: Record<'why' | 'actions' | 'history' | 'sources', SectionMeta> = {
  why: { id: 'why', icon: 'flask', eyebrow: 'EXP. 02 / OBSERVATIONS', title: 'Why we say this', count: '4 observations' },
  actions: { id: 'actions', icon: 'pipette', eyebrow: 'EXP. 03 / PROCEDURE', title: 'What to do this week', count: '4 actions' },
  history: { id: 'history', icon: 'pulse', eyebrow: 'EXP. 04 / READINGS', title: 'This year vs. past years', count: '2012 to 2026 · hover a bar' },
  sources: { id: 'sources', icon: 'plug', eyebrow: 'EXP. 05 / POWER SUPPLY', title: 'Where the facts came from', count: '3 sources' },
};

// PLACEHOLDER: fixed timestamp for round 1. Round 2 replaces it with the
// generation time from the data file.
export const updatedLabel = 'Updated Jul 15, 2026 · 6:00 AM';
