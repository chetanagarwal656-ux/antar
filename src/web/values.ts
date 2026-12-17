// Matching deterministic checks for the standalone Pages build.
const months = [
  "jan january जनवरी जानेवारी જાન્યુઆરી",
  "feb february फरवरी फ़रवरी फेब्रुवारी ફેબ્રુઆરી",
  "mar march मार्च માર્ચ",
  "apr april अप्रैल एप्रिल એપ્રિલ",
  "may मई मे મે",
  "jun june जून જૂન",
  "jul july जुलाई जुलै જુલાઈ",
  "aug august अगस्त ऑगस्ट ઑગસ્ટ",
  "sep sept september सितंबर सितम्बर सप्टेंबर સપ્ટેમ્બર",
  "oct october अक्टूबर ऑक्टोबर ઑક્ટોબર",
  "nov november नवंबर नवम्बर नोव्हेंबर નવેમ્બર",
  "dec december दिसंबर दिसम्बर डिसेंबर ડિસેમ્બર",
];
const names = new Map<string, number>();
months.forEach((s, i) =>
  s.split(" ").forEach((word) => names.set(word, i + 1)),
);
const month = [...names.keys()].sort((a, b) => b.length - a.length).join("|");
const date = new RegExp(
  "(?<!\\d)(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(" +
    month +
    ")(?![a-z\\u0900-\\u097f])|(" +
    month +
    ")\\s+(\\d{1,2})(?:st|nd|rd|th)?)(?:,?\\s+(\\d{4}))?(?!\\d)",
  "g",
);
const pad = (n: string | number) => String(+n).padStart(2, "0");
function decimal(digit: string) {
  let n = digit.codePointAt(0)!;
  // Unicode decimal digit sets are contiguous blocks of ten.
  let start = n;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String((n - start) % 10);
}
function facts(text: string) {
  const data: Record<string, string[]> = {};
  function add(k: string, s: string) {
    (data[k] ??= []).push(s);
    return " ";
  }
  const normalized = text
    .toLowerCase()
    .replace(/\p{Nd}/gu, decimal)
    .replace(date, (_, a, b, c, d, y) =>
      add(
        "Date",
        pad(a || d) + "/" + pad(names.get(b || c)!) + (y ? "/" + y : ""),
      ),
    )
    .replace(
      /(?<!\d)(\d{1,4})[./-](\d{1,2})[./-](\d{2,4})(?!\d)/g,
      (_, a, b, c) =>
        add(
          "Date",
          a.length === 4
            ? pad(c) + "/" + pad(b) + "/" + a
            : pad(a) + "/" + pad(b) + "/" + c,
        ),
    )
    .replace(
      /(?<!\d)(?:(शाम|रात्री|रात|सुबह|दोपहर|सायंकाळी|सकाळी|संध्याकाळी|दुपारी)\s*)?(\d{1,2})(?::(\d\d))?\s*(a\.?m\.?|p\.?m\.?|बजे|वाजता|वा\.)(?![a-z])|(?<!\d)(\d{1,2}):(\d\d)(?!\d)/g,
      (_, part, h, m, s, x, y) => {
        let hour = +(h || x);
        if (part || /^[ap]/.test(s || ""))
          hour =
            (hour % 12) +
            ((part && !["सुबह", "सकाळी"].includes(part)) || s?.startsWith("p")
              ? 12
              : 0);
        return add("Time", pad(hour) + ":" + (m || y || "00"));
      },
    );
  for (const [, num, scale, pct] of normalized.matchAll(
    /(\d+(?:,\d{2,3})*(?:\.\d+)?)(?:\s*(લાખ|લાખો|કરોડ|लाख|करोड़|करोड|lakhs?|lacs?|crores?|million|thousand|हजार|हज़ार))?(?:\s*(%|per cent|percentage|percent|प्रतिशत|टक्के|ટકા))?/g,
  )) {
    const places = !scale
      ? 0
      : /crore|કરોડ|करोड़|करोड/.test(scale)
        ? 7
        : scale === "million"
          ? 6
          : /thousand|हजार|हज़ार/.test(scale)
            ? 3
            : 5;
    const [whole, fraction = ""] = num.replaceAll(",", "").split(".");
    const digits = (
      whole + fraction.padEnd(places, "0").slice(0, places)
    ).replace(/^0+(?=\d)/, "");
    const frac = fraction.slice(places).replace(/0+$/, "");
    add(
      pct ? "Percentage" : "Number",
      digits + (frac ? "." + frac : "") + (pct ? "%" : ""),
    );
  }
  return data;
}
export function differences(left: string, right: string) {
  const a = facts(left),
    b = facts(right);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .sort()
    .filter(
      (k) =>
        [...(a[k] || [])].sort().join() !== [...(b[k] || [])].sort().join(),
    )
    .map((kind) => ({
      kind,
      left: (a[kind] || []).join(", "),
      right: (b[kind] || []).join(", "),
    }));
}
