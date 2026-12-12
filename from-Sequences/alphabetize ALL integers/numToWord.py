#conway-wechsler number system

ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"]
teens = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]


def numToWord(s: str) -> str:
    if s == "0": return "zero"
    if not s.isdigit(): return ""
    while len(s) % 3 != 0:
        s = "0" + s
    prefixes = [threeDigitNumberToWord(int(s[i:i+3])) for i in range(0, len(s), 3)]
    word = ""
    for i in range(len(prefixes)):
        if prefixes[i] != "":
            word += prefixes[i] + " " + threeDigitIllionToWord(len(prefixes)-i-2) + " "
    return word.strip()

def threeDigitNumberToWord(n: int) -> str:
    global ones, teens, tens
    if n == 0:
        return ""    
    word = ""
    if ones[n // 100] != "":
        word += ones[n // 100] + " hundred"
        n %= 100
    if 19 >= n and n >= 10:
        if len(word) > 0:
            word += " "
        word += teens[n - 10]
    else:
        if len(word) > 0 and tens[n // 10] != "":
            word += " "
        word += tens[n // 10]
        n %= 10
        if len(word) > 0 and ones[n] != "":
            word += " "
        word += ones[n]
    return word

small_illions = ["", "thousand", "million", "billion", "trillion", "quadrillion", "quintillion", "sextillion", "septillion", "octillion", "nonillion"]
one_illions = ["", "un", "duo", "tre", "quattuor", "quin", "se", "septe", "octo", "nove"]
ten_illions = ["", "deci", "viginti", "triginta", "quadraginta", "quinquaginta", "sexaginta", "septuaginta", "octoginta", "nonaginta"]
hundred_illions = ["", "centi", "ducenti", "trecenti", "quadringenti", "quingenti", "sescenti", "septingenti", "octingenti", "nongenti"]

one_illion_joins = ["", "", "", "", "", "", "sx", "mn", "", "mn"]
ten_illion_joins = ["", "n", "ms", "ns", "ns", "ns", "n", "n", "mx", ""]
hundred_illion_joins = ["", "nx", "n", "ns", "ns", "ns", "n", "n", "mx", ""]

vowels = "aeiou"

#Note: n = -1 returns "", n = 0 returns "thousand"
def threeDigitIllionToWord(n: int) -> str:
    global small_illions, one_illions, ten_illions, hundred_illions, one_illion_joins, ten_illion_joins, hundred_illion_joins, vowels
    if n < 10: return small_illions[n+1]
    if n >= 1000:
        suffix = "nillion"
        if n % 1000 != 0:
            suffix = threeDigitIllionToWord(n % 1000)
        return threeDigitIllionToWord(n // 1000)[:-2] + suffix
    word = ""
    o = n % 10
    n //= 10
    t = n % 10
    n //= 10
    h = n % 10
    word += one_illions[o]
    for c in one_illion_joins[o]:
        if c in ten_illion_joins[t]:
            word += c
            break
    if o == 3 and ("x" in ten_illion_joins[t] or "s" in ten_illion_joins[t]):
        word += "s" # tre -> tres
    word += ten_illions[t]
    if t == 0:
        for c in one_illion_joins[o]:
            if c in hundred_illion_joins[h]:
                word += c
                break
    if t == 0 and o == 3 and ("x" in hundred_illion_joins[h] or "s" in hundred_illion_joins[h]):
        word += "s" # tre -> tres
    word += hundred_illions[h]
    while word[-1] in vowels:
        word = word[:-1]
    word += "illion"
    return word

s = "\"nilli, \""
for i in range(2, 1002):
    s += "\"" + numToWord(str(10 ** (3*i)))[4:-2] + "\", "
print(s)