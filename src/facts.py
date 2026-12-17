"""Conservative numerical checks on aligned passages. No model calls."""

import re
import unicodedata
from collections import defaultdict
from decimal import Decimal, localcontext

MONTHS = {}
for month, words in enumerate(
    [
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
    ],
    1,
):
    for word in words.split():
        MONTHS[word] = month
MONTH = "(?:" + "|".join(sorted(MONTHS, key=len, reverse=True)) + ")"
NAMED = re.compile(
    rf"(?<!\d)(?:(\d{{1,2}})(?:st|nd|rd|th)?\s+({MONTH})(?![a-z\u0900-\u097f])|({MONTH})\s+(\d{{1,2}})(?:st|nd|rd|th)?)(?:,?\s+(\d{{4}}))?(?!\d)"
)
DATE = re.compile(r"(?<!\d)(\d{1,4})[./-](\d{1,2})[./-](\d{2,4})(?!\d)")
CLOCK = re.compile(
    r"(?<!\d)(?:(शाम|रात्री|रात|सुबह|दोपहर|सायंकाळी|सकाळी|संध्याकाळी|दुपारी)\s*)?(\d{1,2})(?::(\d\d))?\s*(a\.?m\.?|p\.?m\.?|बजे|वाजता|वा\.)(?![a-z])|(?<!\d)(\d{1,2}):(\d\d)(?!\d)"
)
VALUE = re.compile(
    r"(\d+(?:,\d{2,3})*(?:\.\d+)?)(?:\s*(લાખ|લાખો|કરોડ|लाख|करोड़|करोड|lakhs?|lacs?|crores?|million|thousand|हजार|हज़ार))?(?:\s*(%|(?:per cent|percentage|percent)|प्रतिशत|टक्के|ટકા))?"
)
SCALE = {
    "કરોડ": 10**7,
    "करोड़": 10**7,
    "करोड": 10**7,
    "crore": 10**7,
    "million": 10**6,
    "thousand": 1000,
    "हजार": 1000,
    "हज़ार": 1000,
}


def facts(text):
    data = defaultdict(list)
    text = "".join(
        str(unicodedata.decimal(c)) if c.isdecimal() else c for c in text.casefold()
    )

    def named(m):
        day, mo, mo2, day2, yr = m.groups()
        data["Date"].append(
            f"{int(day or day2):02}/{MONTHS[mo or mo2]:02}" + ("/" + yr if yr else "")
        )
        return " "

    def numeric(m):
        day, mo, yr = m.groups()
        if len(day) == 4:
            day, yr = yr, day
        data["Date"].append(f"{int(day):02}/{int(mo):02}/{yr}")
        return " "

    def clock(m):
        part, hr, minute, suffix, h24, m24 = m.groups()
        hour = int(hr or h24)
        if part or (suffix or "").startswith(("a", "p")):
            hour = hour % 12 + (
                12
                if part
                in ("शाम", "रात", "रात्री", "दोपहर", "सायंकाळी", "दुपारी", "संध्याकाळी")
                or (suffix or "").startswith("p")
                else 0
            )
        data["Time"].append(f"{hour:02}:{minute or m24 or '00'}")
        return " "

    text = CLOCK.sub(clock, DATE.sub(numeric, NAMED.sub(named, text)))
    for number, scale, percent in VALUE.findall(text):
        with localcontext() as ctx:
            ctx.prec = len(number) + 10
            amount = Decimal(number.replace(",", "")) * (
                SCALE.get(scale.rstrip("s"), 100000) if scale else 1
            )
        value = format(amount, "f")
        if "." in value:
            value = value.rstrip("0").rstrip(".")
        data["Percentage" if percent else "Number"].append(
            value + ("%" if percent else "")
        )
    return data


def differences(left, right):
    a, b = facts(left), facts(right)
    return [
        {"kind": k, "left": ", ".join(a[k]), "right": ", ".join(b[k])}
        for k in sorted(a.keys() | b.keys())
        if sorted(a[k]) != sorted(b[k])
    ]
