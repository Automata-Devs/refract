/**
 * Facts the legal pages depend on. Change them here, never in the page text.
 * `contactEmail` stays null until a public mailbox exists; the pages then point to /contact.
 */
export const legal = {
  operator: "Automata Devs",
  contactEmail: null as string | null,
  governingLaw: "the Netherlands",
  supervisoryAuthority: {
    name: "Autoriteit Persoonsgegevens",
    url: "https://autoriteitpersoonsgegevens.nl",
  },
  minimumAge: 16,
  lastUpdated: "17 December 2026",
} as const;
