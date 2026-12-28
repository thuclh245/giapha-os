import { Person, Relationship } from "@/types";
import JSZip from "jszip";
import Papa from "papaparse";

const UTF8_BOM = "\uFEFF";


interface PersonDetailsPrivateRow {
  person_id: string;
  phone_number: string | null;
  occupation: string | null;
  current_residence: string | null;
}

interface CustomEventRow {
  id: string;
  name: string;
  content: string | null;
  event_date: string;
  location: string | null;
  created_by: string | null;
}

// Thêm dấu ' trước ô giống công thức để Excel không chạy, đọc lại thì bỏ đi.
const taoCsv = (rows: object[]) => Papa.unparse(rows, { escapeFormulae: true });

export async function exportToCsvZip(data: {
  persons: Partial<Person>[];
  relationships: Partial<Relationship>[];
  person_details_private?: PersonDetailsPrivateRow[];
  custom_events?: CustomEventRow[];
}): Promise<Blob> {
  const personsCsv = UTF8_BOM + taoCsv(data.persons);
  const relationshipsCsv = UTF8_BOM + taoCsv(data.relationships);

  const zip = new JSZip();
  zip.file("persons.csv", personsCsv);
  zip.file("relationships.csv", relationshipsCsv);

  if (data.person_details_private && data.person_details_private.length > 0) {
    zip.file(
      "person_details_private.csv",
      UTF8_BOM + taoCsv(data.person_details_private),
    );
  }

  if (data.custom_events && data.custom_events.length > 0) {
    zip.file("custom_events.csv", UTF8_BOM + taoCsv(data.custom_events));
  }

  const zipBlob = await zip.generateAsync({ type: "blob" });
  return zipBlob;
}

export async function parseCsvZip(zipBlob: Blob): Promise<{
  persons: Partial<Person>[];
  relationships: Partial<Relationship>[];
  person_details_private?: PersonDetailsPrivateRow[];
  custom_events?: CustomEventRow[];
}> {
  const zip = new JSZip();
  const loadedZip = await zip.loadAsync(zipBlob, { checkCRC32: true });

  const personsFile = loadedZip.file("persons.csv");
  const relationshipsFile = loadedZip.file("relationships.csv");

  if (!personsFile || !relationshipsFile) {
    throw new Error(
      "File ZIP không hợp lệ: thiếu persons.csv hoặc relationships.csv.",
    );
  }

  const personsCsvRaw = await personsFile.async("text");
  const relationshipsCsvRaw = await relationshipsFile.async("text");

  const personsCsvStr = personsCsvRaw.startsWith(UTF8_BOM)
    ? personsCsvRaw.slice(1)
    : personsCsvRaw;
  const relationshipsCsvStr = relationshipsCsvRaw.startsWith(UTF8_BOM)
    ? relationshipsCsvRaw.slice(1)
    : relationshipsCsvRaw;

  function parse<T>(text: string): T[] {
    if (!text.trim()) return []; // Tệp quan hệ trống khi chưa có quan hệ.
    const parsed = Papa.parse<T>(text, {
      header: true,
      skipEmptyLines: true,
      transform: (value) => value === "" ? null : value.replace(/^'(?=[=+\-@\t\r])/, ""),
      // Giữ nguyên số điện thoại, mã và các trường văn bản có số 0 ở đầu.
      dynamicTyping: (field) =>
        /^(birth_(day|month|year|order)|death_(lunar_)?(day|month|year)|generation|is_deceased|is_in_law)$/.test(String(field)),
    });
    if (parsed.errors.length) throw new Error("Tệp CSV không hợp lệ.");
    return parsed.data;
  }

  const result: {
    persons: Partial<Person>[];
    relationships: Partial<Relationship>[];
    person_details_private?: PersonDetailsPrivateRow[];
    custom_events?: CustomEventRow[];
  } = {
    persons: parse<Partial<Person>>(personsCsvStr),
    relationships: parse<Partial<Relationship>>(relationshipsCsvStr),
  };

  // Parse person_details_private.csv (optional, backward compat)
  const privateFile = loadedZip.file("person_details_private.csv");
  if (privateFile) {
    const raw = await privateFile.async("text");
    const privateCsvStr = raw.startsWith(UTF8_BOM) ? raw.slice(1) : raw;
    result.person_details_private = parse<PersonDetailsPrivateRow>(privateCsvStr);
  }

  // Parse custom_events.csv (optional, backward compat)
  const eventsFile = loadedZip.file("custom_events.csv");
  if (eventsFile) {
    const raw = await eventsFile.async("text");
    const eventsCsvStr = raw.startsWith(UTF8_BOM) ? raw.slice(1) : raw;
    result.custom_events = parse<CustomEventRow>(eventsCsvStr);
  }

  return result;
}
