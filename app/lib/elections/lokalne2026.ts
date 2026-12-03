/**
 * Facts about the 2026 local elections that the database does not hold.
 * Sources: Državna volilna komisija (via RTV SLO / STA, 16–20 Nov 2026).
 * First-round shares are only filled in where an outlet reported the final
 * count; partial election-night figures are left out on purpose.
 *
 * Runoff results (29 Nov) are unofficial, from RTV SLO, STA/Mladina and
 * Ptujinfo on election night with 99 % or more of ballots counted. First-round
 * shares the first pass left out come from the STA results table published
 * with the runoff results (Tax-Fin-Lex, 29 Nov).
 *
 * Winners in the other 39 runoff municipalities and runoff turnout: STA via
 * Metropolitan.si and NaDlani.si (29–30 Nov), unofficial.
 */

export const FIRST_ROUND = "2026-11-15";
/** Polls open 7:00–19:00 Slovenian time (CET, UTC+1). */
export const RUNOFF_POLLS_OPEN = "2026-11-29T07:00:00+01:00";
export const RUNOFF_POLLS_CLOSE = "2026-11-29T19:00:00+01:00";
/** Municipal commissions count postal votes the day after. */
export const POSTAL_COUNT_DAY = "2026-11-30";
/** Last day municipal commissions adopt the official result. */
export const OFFICIAL_RESULT_BY = "2026-12-09";
/** After this the page stops being promoted on the home page. */
export const PROMOTE_UNTIL = "2026-12-10T00:00:00+01:00";

/** Election-related coverage is counted from this day on. */
export const COVERAGE_SINCE = "2026-10-25";

export const RESULTS_URL = "https://www.dvk-rs.si/";

export type Candidate = {
  name: string;
  /** Surname as used in headlines, for labels. */
  short: string;
  /**
   * Case-sensitive POSIX regex against headline + deck. Surnames that are also
   * common words (Mesec = month) need the first name or a non-initial position.
   */
  match: string;
  /** Final first-round share, 0..1, where an outlet reported it. */
  firstRound: number | null;
};

export type RunoffResult = {
  /** Index into `candidates`. */
  winner: 0 | 1;
  /** Unofficial shares, 0..1, in `candidates` order. */
  shares: [number, number] | null;
};

export type Race = {
  slug: string;
  municipality: string;
  /**
   * Order as RTV SLO lists the pair. Only where both shares are known does
   * the order say who led the first round.
   */
  candidates: [Candidate, Candidate];
  /**
   * Case-insensitive regex the same headline must also match, so a surname
   * shared with someone outside the race does not count.
   */
  context: string;
  /** Unofficial runoff result; null until polls close. */
  result: RunoffResult | null;
};

const ELECTION_WORDS = "volit|volil|župan|krog|kandidat|soočen";

/** The six urban municipalities that go to a runoff on 29 November. */
export const RACES: Race[] = [
  {
    slug: "ljubljana",
    municipality: "Ljubljana",
    candidates: [
      {
        name: "Zoran Janković",
        short: "Janković",
        match: "Jankovi[cćč]",
        firstRound: 0.35,
      },
      {
        name: "Luka Mesec",
        short: "Mesec",
        match: "Luka Mes(e)?c|.\\mMes(e)?c(a|u|em|om)?\\M",
        firstRound: 0.26,
      },
    ],
    context: `Ljubljan|${ELECTION_WORDS}`,
    result: { winner: 1, shares: [0.4855, 0.5145] },
  },
  {
    slug: "maribor",
    municipality: "Maribor",
    candidates: [
      {
        name: "Matevž Frangež",
        short: "Frangež",
        match: "Frange[žz]",
        firstRound: 0.2817,
      },
      {
        name: "Bor Greiner",
        short: "Greiner",
        match: "Greiner",
        firstRound: 0.2285,
      },
    ],
    context: `Maribor|${ELECTION_WORDS}`,
    result: { winner: 0, shares: [0.5205, 0.4795] },
  },
  {
    slug: "koper",
    municipality: "Koper",
    candidates: [
      { name: "Aleš Bržan", short: "Bržan", match: "Bržan", firstRound: 0.47 },
      {
        name: "Nik Popovič",
        short: "Popovič",
        match: "Nik(om|a|u)? Popovi[čc]",
        firstRound: 0.3166,
      },
    ],
    context: `Koper|Kopr|${ELECTION_WORDS}`,
    result: { winner: 0, shares: [0.6538, 0.3462] },
  },
  {
    slug: "kranj",
    municipality: "Kranj",
    candidates: [
      {
        name: "Janez Černe",
        short: "Černe",
        match: "Černe",
        firstRound: 0.2818,
      },
      {
        name: "Irena Dolenc",
        short: "Dolenc",
        match: "Dolenc",
        firstRound: 0.2527,
      },
    ],
    // Both surnames are common; only count headlines that name the town.
    context: "Kranj",
    result: { winner: 1, shares: [0.4069, 0.5931] },
  },
  {
    slug: "nova-gorica",
    municipality: "Nova Gorica",
    candidates: [
      {
        name: "Samo Turel",
        short: "Turel",
        match: "Turel",
        firstRound: 0.3347,
      },
      {
        name: "Bogdan Česnik",
        short: "Česnik",
        match: "Česnik",
        firstRound: 0.2371,
      },
    ],
    context: `Goric|Gorišk|${ELECTION_WORDS}`,
    result: { winner: 1, shares: [0.4798, 0.5202] },
  },
  {
    slug: "ptuj",
    municipality: "Ptuj",
    candidates: [
      {
        name: "Nuška Gajšek",
        short: "Gajšek",
        match: "Gajšek",
        firstRound: 0.4493,
      },
      {
        name: "Janko Širec",
        short: "Širec",
        match: "Širec",
        firstRound: 0.245,
      },
    ],
    context: `Ptuj|${ELECTION_WORDS}`,
    result: { winner: 0, shares: [0.6033, 0.3967] },
  },
];

/** All 45 municipalities with a mayoral runoff on 29 November (DVK, 19 Nov). */
export const RUNOFF_MUNICIPALITIES = [
  "Bohinj",
  "Bovec",
  "Cerknica",
  "Cerkno",
  "Črenšovci",
  "Divača",
  "Dolenjske Toplice",
  "Gorišnica",
  "Grad",
  "Horjul",
  "Hrastnik",
  "Idrija",
  "Izola",
  "Kamnik",
  "Kidričevo",
  "Kobarid",
  "Komen",
  "Koper",
  "Kostanjevica na Krki",
  "Kranj",
  "Lendava",
  "Litija",
  "Ljubljana",
  "Ljubno",
  "Makole",
  "Maribor",
  "Moravče",
  "Moravske Toplice",
  "Nova Gorica",
  "Postojna",
  "Ptuj",
  "Radovljica",
  "Renče - Vogrsko",
  "Rogatec",
  "Ruše",
  "Selnica ob Dravi",
  "Sevnica",
  "Slovenske Konjice",
  "Sveti Jurij v Slovenskih goricah",
  "Šempeter - Vrtojba",
  "Šentilj",
  "Šmartno ob Paki",
  "Tišina",
  "Zavrč",
  "Žužemberk",
] as const;

export type RunoffMunicipality = (typeof RUNOFF_MUNICIPALITIES)[number];

/**
 * Case-sensitive PG regex per smaller runoff municipality, matched against
 * election headlines (title + deck). Stems cover the usual case endings
 * ("v Kamniku", "kamniški"); names that are also common words (Tišina,
 * Grad) need a non-initial position or the word "občina". The six urban
 * races are matched by candidate instead, see RACES.
 */
export const LOCAL_MATCH: Partial<Record<RunoffMunicipality, string>> = {
  Bohinj: "Bohinj",
  Bovec: "Bov(e)?c|Bovšk",
  Cerknica: "Cerknic",
  Cerkno: "Cerkn(o|em|u|a)\\M|Cerkljansk",
  Črenšovci: "Črenšov",
  Divača: "Divač",
  "Dolenjske Toplice": "Dolenjsk\\w* Toplic",
  Gorišnica: "Gorišnic",
  Grad: "[Oo]bčin\\w* Grad\\M",
  Horjul: "Horjul",
  Hrastnik: "Hrastni[kcš]",
  Idrija: "Idrij",
  Izola: "Izol",
  Kamnik: "Kamni[kcš]",
  Kidričevo: "Kidričev(o|em|u)\\M",
  Kobarid: "Kobarid",
  Komen: "\\mKomn(u|a|om)\\M|\\mKomen\\M",
  "Kostanjevica na Krki": "Kostanjevic\\w* na Krki",
  Lendava: "Lendav",
  Litija: "Litij",
  Ljubno: "Ljubn(o|em|u)\\M",
  Makole: "Makol",
  Moravče: "Moravč",
  "Moravske Toplice": "Moravsk\\w* Toplic",
  Postojna: "Postojn",
  Radovljica: "Radovljic",
  "Renče - Vogrsko": "Renč|Vogrsk",
  Rogatec: "Rogat(e)?c",
  Ruše: "Ruš(e|ah|ami)\\M",
  "Selnica ob Dravi": "Selnic",
  Sevnica: "Sevnic",
  "Slovenske Konjice": "Konjic",
  "Sveti Jurij v Slovenskih goricah": "Jurij\\w* v Slov",
  "Šempeter - Vrtojba": "Šempeter|Vrtojb",
  Šentilj: "Šentilj",
  "Šmartno ob Paki": "Šmartn\\w* ob Paki",
  Tišina: ".\\mTišin",
  Zavrč: "Zavrč",
  Žužemberk: "Žužemberk",
};

/**
 * Unofficial runoff winners outside the six urban races (those are in RACES).
 * `share` is the winner's share at 20:40 on election night; null where not all
 * ballots had been counted by then.
 */
export const RUNOFF_WINNERS: Partial<
  Record<RunoffMunicipality, { mayor: string; share: number | null }>
> = {
  Bohinj: { mayor: "Tomaž Medja", share: 0.7294 },
  Bovec: { mayor: "Damir Čopi", share: 0.5294 },
  Cerknica: { mayor: "Marko Rupar", share: 0.5332 },
  Cerkno: { mayor: "Urška Lahajnar", share: 0.6631 },
  Črenšovci: { mayor: "Vera Markoja", share: 0.5205 },
  Divača: { mayor: "Ivan Kovačič", share: null },
  "Dolenjske Toplice": { mayor: "Tanja Strniša", share: null },
  Gorišnica: { mayor: "Borut Kolar", share: 0.5814 },
  Grad: { mayor: "Silvo Šarkanj", share: null },
  Horjul: { mayor: "Anže Gabrovšek", share: 0.6481 },
  Hrastnik: { mayor: "Marko Funkl", share: 0.5487 },
  Idrija: { mayor: "Matevž Straus", share: 0.6053 },
  Izola: { mayor: "Daniel Radešić", share: null },
  Kamnik: { mayor: "Matej Slapar", share: null },
  Kidričevo: { mayor: "Damjan Napast", share: 0.5978 },
  Kobarid: { mayor: "Marko Matajurc", share: 0.5183 },
  Komen: { mayor: "Erik Modic", share: 0.5921 },
  "Kostanjevica na Krki": { mayor: "Alen Lenič", share: 0.6037 },
  Lendava: { mayor: "Janez Magyar", share: null },
  Litija: { mayor: "Iztok Izlakar", share: null },
  Ljubno: { mayor: "Ivica Orešnik", share: 0.5922 },
  Makole: { mayor: "Boštjan Plaznik", share: 0.6337 },
  Moravče: { mayor: "Nataša Lipovec", share: 0.5521 },
  "Moravske Toplice": { mayor: "Tomaž Gregorec", share: 0.5457 },
  Postojna: { mayor: "Igor Marentič", share: 0.6271 },
  Radovljica: { mayor: "Uroš Mencinger", share: null },
  "Renče - Vogrsko": { mayor: "Andraž Furlan", share: null },
  Rogatec: { mayor: "Vlado Pušaver", share: 0.5385 },
  Ruše: { mayor: "Urška Repolusk", share: 0.5319 },
  "Selnica ob Dravi": { mayor: "Vlasta Krmelj", share: 0.5447 },
  Sevnica: { mayor: "Mitja Udovč", share: 0.5354 },
  "Slovenske Konjice": { mayor: "Irena Vozlič Stjepčević", share: 0.575 },
  "Sveti Jurij v Slovenskih goricah": { mayor: "Simona Bauman", share: 0.5971 },
  "Šempeter - Vrtojba": { mayor: "Dejan Koglot", share: 0.5427 },
  Šentilj: { mayor: "Petra Pucko", share: 0.5816 },
  "Šmartno ob Paki": { mayor: "Peter Rosenstein", share: 0.6159 },
  Tišina: { mayor: "Simon Detellbach", share: 0.5827 },
  Zavrč: { mayor: "Slavko Pravdič", share: 0.581 },
  Žužemberk: { mayor: "Franc Škufca", share: null },
};

/** Unofficial runoff winner in a smaller municipality, by name. */
export function runoffWinner(municipality: string) {
  return Object.entries(RUNOFF_WINNERS).find(([m]) => m === municipality)?.[1];
}

/** "Dobrih 47 odstotkov" (RTV SLO); 47,67 % at 20:40 (STA). */
export const RUNOFF_TURNOUT_APPROX = 0.47;

/** Urban municipalities that elected a mayor in the first round. */
export const DECIDED_URBAN: { municipality: string; mayor: string }[] = [
  { municipality: "Celje", mayor: "Matija Kovač" },
  { municipality: "Velenje", mayor: "Peter Dermol" },
  { municipality: "Novo mesto", mayor: "Gregor Macedoni" },
];

export const FIRST_ROUND_FACTS = {
  decidedMunicipalities: 167,
  runoffMunicipalities: RUNOFF_MUNICIPALITIES.length,
  /** "skoraj 54 od 100 volivcev" (RTV SLO). */
  turnoutApprox: 0.54,
};

/** Runoff result for a race, by slug. */
export function raceResult(slug: string): RunoffResult | null {
  return RACES.find((r) => r.slug === slug)?.result ?? null;
}

export type ElectionPhase = "before" | "voting" | "counting" | "official";

export function electionPhase(now: Date): ElectionPhase {
  const t = now.getTime();
  if (t < Date.parse(RUNOFF_POLLS_OPEN)) return "before";
  if (t < Date.parse(RUNOFF_POLLS_CLOSE)) return "voting";
  if (t < Date.parse(`${OFFICIAL_RESULT_BY}T23:59:59+01:00`)) return "counting";
  return "official";
}

/** Case-insensitive, diacritics-insensitive match for the municipality finder. */
export function normalizeName(value: string) {
  return value
    .toLocaleLowerCase("sl-SI")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s*-\s*/g, " ")
    .trim();
}
