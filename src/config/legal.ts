/**
 * Facts the legal pages depend on. Change them here, never in the page text.
 * Set `contactEmail` to null to point the pages at the /contact form only.
 */
export const legal = {
  operator: "Automata Devs",
  contactEmail: "automatadevs@gmail.com" as string | null,
  governingLaw: "the Netherlands",
  supervisoryAuthority: {
    name: "Autoriteit Persoonsgegevens",
    url: "https://autoriteitpersoonsgegevens.nl",
  },
  minimumAge: 16,
  lastUpdated: "18 December 2026",
} as const;
