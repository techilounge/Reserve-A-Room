export const IMPORT_LIMIT = 100;
export const IMPORT_MAX_BYTES = 650_000;

const columns = {
  key: "Event ID",
  title: "Event title",
  ministry: "Ministry",
  start_date: "Start date",
  end_date: "End date",
  all_day: "All day",
  start_time: "Start time",
  end_time: "End time",
  location_type: "Location type",
  location: "Offsite location",
  rooms: "Rooms",
  attendance: "Estimated attendance",
  visibility: "Visibility",
  description: "Staff description",
  public_description: "Public description",
} as const;

type Column = keyof typeof columns;
export type ImportSourceRow = Partial<Record<Column, string>> & { row: number };

// CSV records can span physical lines when someone enters a multiline description in Excel.
function records(input: string) {
  const result: { row: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let field = "";
  let state: "field" | "quoted" | "closed" = "field";
  let line = 1;
  let row = 1;
  const finish = () => {
    result.push({ row, cells: [...cells, field.trim()] });
    cells = [];
    field = "";
    state = "field";
  };

  input = input.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    const newline = char === "\n" || char === "\r";
    if (newline && char === "\r" && input[i + 1] === "\n") i++;
    if (state === "quoted") {
      if (char === '"' && input[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') state = "closed";
      else field += newline ? "\n" : char;
    } else if (newline) {
      finish();
      row = line + 1;
    } else if (char === ",") {
      cells.push(field.trim());
      field = "";
      state = "field";
    } else if (char === '"' && !field && state === "field") {
      state = "quoted";
    } else if (char === '"' || state === "closed") {
      throw new Error(`Row ${row} has an unexpected quotation mark. Check the cells on that row and save the file as CSV again.`);
    } else {
      field += char;
    }
    if (newline) line++;
  }
  if (state === "quoted") throw new Error(`Row ${row} has a cell with an unclosed quotation mark.`);
  if (field || cells.length) finish();
  return result;
}

function normalizeDate(value: string) {
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  return us ? `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}` : value;
}

function normalizeTime(value: string) {
  const match = /^(\d{1,2}):(\d{2})(?::00)?\s*(am|pm)?$/i.exec(value);
  if (!match) return value;
  const hours = Number(match[1]);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem && (hours < 1 || hours > 12)) return value;
  const hour24 = meridiem ? (hours % 12) + (meridiem === "pm" ? 12 : 0) : hours;
  return `${String(hour24).padStart(2, "0")}:${match[2]}`;
}

export function parseCalendarCsv(input: string): ImportSourceRow[] {
  if (input.includes("\u0000")) throw new Error("Save your spreadsheet as CSV UTF-8 and try again.");
  const rows = records(input).filter(record => record.cells.some(Boolean) && !["# Instructions", "# Example"].includes(record.cells[0]));
  if (!rows.length) throw new Error("The CSV is empty. Download the template and add at least one event.");

  const [, ...data] = rows;
  const byName = new Map(Object.entries(columns).map(([key, label]) => [label.toLowerCase(), key as Column]));
  const header = rows[0].cells.map(label => byName.get(label.toLowerCase()));
  if (header.some(key => !key) || new Set(header).size !== header.length) {
    throw new Error("The column headings don’t match the template. Keep the original headings and save as a comma-separated CSV.");
  }
  for (const key of ["key", "title", "ministry", "start_date", "location_type"] as const) {
    if (!header.includes(key)) throw new Error(`The CSV is missing the “${columns[key]}” column.`);
  }
  if (!data.length) throw new Error("Add at least one event below the column headings. The two example rows are ignored.");
  if (data.length > IMPORT_LIMIT) throw new Error(`Import up to ${IMPORT_LIMIT} events at a time. Split this file into smaller files and keep the headings in each.`);

  return data.map(({ row, cells }) => {
    if (cells.slice(header.length).some(Boolean)) throw new Error(`Row ${row} has extra columns. Put text with commas in one cell and save the file again.`);
    const event: ImportSourceRow = { row };
    header.forEach((key, index) => {
      const value = cells[index];
      if (!key || !value) return;
      event[key] = key.endsWith("_date") ? normalizeDate(value) : key.endsWith("_time") ? normalizeTime(value) : value;
    });
    return event;
  });
}

export function calendarCsvTemplate(year: number) {
  const lines = [
    ["# Instructions", "Enter one event per row below the headings. Multi-day events use one row. Enter separate rows and different IDs for repeat dates."],
    ["# Instructions", "Keep the Event ID, Event title, Ministry, Start date and Location type columns. Replace the sample rows or leave them marked # Example so they are ignored."],
    ["# Instructions", "Use a consistent Event ID such as outreach-01. To revise an imported event, keep that ID and ministry and fill out the complete row. Dates use YYYY-MM-DD or M/D/YYYY. End date is the last day of the event and may be blank for one day."],
    ["# Instructions", "For all-day events, enter Yes and leave times blank. Other events need both times in church time, such as 10:30 AM or 10:30."],
    ["# Instructions", "For Location type, choose Church, Offsite, Online, or To be decided. Enter an offsite location for Offsite. For church events, enter room names separated by semicolons and attendance when requesting rooms."],
    ["# Instructions", "Visibility defaults to Internal. Choose Public to request publication after approval. Use Public description for details anyone can read. Save as CSV UTF-8 and upload for review."],
    Object.values(columns),
    ["# Example", "Community food drive", "Example Outreach Ministry", `${year}-04-12`, "", "No", "10:00 AM", "12:00 PM", "Church", "", "Example Fellowship Hall", "25", "Public", "Bring donation boxes.", "Bring nonperishable food donations."],
    ["# Example", "Ministry retreat", "Example Youth Ministry", `${year}-07-17`, `${year}-07-19`, "Yes", "", "", "Offsite", "Example Retreat Center", "", "", "Internal", "Church staff will confirm transportation.", ""],
  ];
  return "\uFEFF" + lines.map(line => line.map(value => `"${value.replaceAll('"', '""')}"`).join(",")).join("\r\n") + "\r\n";
}
