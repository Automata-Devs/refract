/**
 * CSV for spreadsheets. Cells that a spreadsheet would run as a formula (starting with =, +, -,
 * @, a tab or a carriage return) get a leading apostrophe, because link titles are typed by
 * anyone; numbers are written as they are.
 */
const cell = (v: string | number) => {
  if (typeof v === "number") return String(v);
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

export const toCsv = (rows: (string | number)[][]) =>
  // The byte-order mark makes Excel read the file as UTF-8.
  "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
