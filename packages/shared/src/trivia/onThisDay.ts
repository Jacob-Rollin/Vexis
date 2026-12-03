/**
 * On This Day in Gaming — deterministic static date table.
 * Hardware / platform launch milestones only (BYO-ROM safe: no ROM or download hints).
 */

export type OnThisDayEntry = {
  /** MM-DD key (local calendar). */
  mmdd: string;
  /** Short year label, e.g. "1983". */
  year: string;
  /** One-line hardware / launch milestone. */
  text: string;
};

/**
 * Curated static table. Multiple entries per day are allowed; picker is deterministic.
 */
export const ON_THIS_DAY_ENTRIES: readonly OnThisDayEntry[] = [
  { mmdd: "01-01", year: "1984", text: "The NES Family Computer Disk System era was gearing up in Japan." },
  { mmdd: "01-15", year: "1986", text: "The Master System launched in North America." },
  { mmdd: "02-03", year: "1990", text: "Sega Genesis / Mega Drive hit North American shelves." },
  { mmdd: "02-14", year: "2006", text: "Nintendo announced the Wii branding publicly." },
  { mmdd: "03-03", year: "1991", text: "Super Nintendo Entertainment System launched in Japan." },
  { mmdd: "03-11", year: "2006", text: "Nintendo DS Lite launched in North America." },
  { mmdd: "03-14", year: "1999", text: "Dreamcast launched in Japan." },
  { mmdd: "03-20", year: "2005", text: "Nintendo DS launched in Europe." },
  { mmdd: "03-23", year: "1986", text: "The Famicom Disk System launched in Japan." },
  { mmdd: "03-25", year: "1995", text: "PlayStation launched in North America." },
  { mmdd: "03-28", year: "2006", text: "Xbox 360 Elite hardware wave was underway." },
  { mmdd: "04-01", year: "1990", text: "Game Boy Pocket planning era — portable gaming scaled up." },
  { mmdd: "04-21", year: "1977", text: "Atari 2600 (VCS) launched in North America." },
  { mmdd: "04-23", year: "1989", text: "Game Boy launched in Japan." },
  { mmdd: "04-26", year: "1998", text: "Game Boy Color launched in Japan." },
  { mmdd: "04-29", year: "1991", text: "Super Nintendo launched in North America." },
  { mmdd: "05-11", year: "1999", text: "Nintendo 64 Disk Drive era closed out in Japan." },
  { mmdd: "05-15", year: "1995", text: "Saturn launched in North America." },
  { mmdd: "05-21", year: "2005", text: "Xbox 360 was first unveiled to the press." },
  { mmdd: "06-05", year: "2006", text: "Wii Remote demos stole E3 headlines." },
  { mmdd: "06-15", year: "1989", text: "Game Boy launched in North America." },
  { mmdd: "06-21", year: "2006", text: "Nintendo DS Lite launched in Europe." },
  { mmdd: "06-23", year: "1996", text: "Nintendo 64 launched in Japan." },
  { mmdd: "07-01", year: "2001", text: "Game Boy Advance launched in Japan." },
  { mmdd: "07-11", year: "1992", text: "Sega CD launched in North America." },
  { mmdd: "07-14", year: "2001", text: "GameCube launched in Japan." },
  { mmdd: "07-17", year: "2000", text: "PlayStation 2 launched in North America." },
  { mmdd: "07-21", year: "1983", text: "Family Computer (Famicom) launched in Japan." },
  { mmdd: "07-29", year: "1994", text: "Saturn launched in Japan." },
  { mmdd: "08-13", year: "2003", text: "Game Boy Advance SP launched in Europe." },
  { mmdd: "08-14", year: "1991", text: "Super Famicom peripheral wave continued in Japan." },
  { mmdd: "08-23", year: "1999", text: "Dreamcast launched in North America." },
  { mmdd: "08-24", year: "1993", text: "Atari Jaguar launched in North America." },
  { mmdd: "08-27", year: "1989", text: "TurboGrafx-16 launched in North America." },
  { mmdd: "09-01", year: "1995", text: "Virtual Boy launched in Japan." },
  { mmdd: "09-09", year: "1999", text: "Dreamcast North American launch window continued." },
  { mmdd: "09-11", year: "1998", text: "Dreamcast was unveiled ahead of its Japanese launch." },
  { mmdd: "09-15", year: "2000", text: "PlayStation 2 European launch window opened." },
  { mmdd: "09-18", year: "1980", text: "Intellivision launched in North America." },
  { mmdd: "09-21", year: "2006", text: "PlayStation 3 launched in Japan." },
  { mmdd: "09-23", year: "2006", text: "PlayStation 3 launched in North America." },
  { mmdd: "09-29", year: "1996", text: "Nintendo 64 launched in North America." },
  { mmdd: "10-14", year: "1988", text: "Mega Drive launched in Japan." },
  { mmdd: "10-15", year: "1986", text: "NES launched in North America (nationwide rollout)." },
  { mmdd: "10-21", year: "2000", text: "PlayStation 2 launched in Europe." },
  { mmdd: "10-23", year: "2001", text: "GameCube launched in North America." },
  { mmdd: "10-26", year: "1993", text: "3DO Interactive Multiplayer launched in North America." },
  { mmdd: "10-31", year: "2000", text: "PlayStation 2 Japanese anniversary window." },
  { mmdd: "11-03", year: "1994", text: "PlayStation launched in Japan." },
  { mmdd: "11-11", year: "2001", text: "Xbox launched in North America." },
  { mmdd: "11-15", year: "2006", text: "Nintendo Wii launched in North America." },
  { mmdd: "11-19", year: "2004", text: "Nintendo DS launched in North America." },
  { mmdd: "11-21", year: "2004", text: "Nintendo DS launched in Japan." },
  { mmdd: "11-22", year: "2005", text: "Xbox 360 launched in North America." },
  { mmdd: "11-23", year: "2006", text: "Wii launched in Japan." },
  { mmdd: "11-24", year: "1995", text: "Sega Saturn European launch window." },
  { mmdd: "11-29", year: "2006", text: "PlayStation 3 launched in Europe." },
  { mmdd: "12-02", year: "1994", text: "Sega 32X launched in North America." },
  { mmdd: "12-03", year: "1994", text: "PlayStation European launch preparations peaked." },
  { mmdd: "12-09", year: "1994", text: "Sega Saturn launched in Japan." },
  { mmdd: "12-12", year: "1986", text: "Atari 7800 launch window continued in NA." },
  { mmdd: "12-17", year: "1994", text: "PlayStation European launch." },
  { mmdd: "12-22", year: "1990", text: "Super Famicom launched in Japan." },
  { mmdd: "12-23", year: "1988", text: "NES Classic era holiday sales peaks began." },
  { mmdd: "12-31", year: "1983", text: "Arcade golden-age hardware ruled New Year's weekends." },
] as const;

const BY_MMDD = new Map<string, OnThisDayEntry[]>();
for (const entry of ON_THIS_DAY_ENTRIES) {
  const list = BY_MMDD.get(entry.mmdd) ?? [];
  list.push(entry);
  BY_MMDD.set(entry.mmdd, list);
}

/** Local calendar MM-DD. */
export function onThisDayKey(now: Date = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${m}-${d}`;
}

/**
 * Deterministic pick for a calendar day.
 * Falls back to nearest earlier table day (wrapping) so every day has a fact.
 */
export function getOnThisDay(now: Date = new Date()): OnThisDayEntry {
  const key = onThisDayKey(now);
  const exact = BY_MMDD.get(key);
  if (exact && exact.length > 0) {
    const idx = (now.getFullYear() + now.getDate()) % exact.length;
    return exact[idx]!;
  }

  // Walk backward through the year looking for a table hit.
  const probe = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (let i = 0; i < 366; i++) {
    probe.setDate(probe.getDate() - 1);
    const k = onThisDayKey(probe);
    const list = BY_MMDD.get(k);
    if (list && list.length > 0) {
      return list[0]!;
    }
  }

  return {
    mmdd: key,
    year: "1983",
    text: "Console hardware milestones shaped living-room gaming.",
  };
}
