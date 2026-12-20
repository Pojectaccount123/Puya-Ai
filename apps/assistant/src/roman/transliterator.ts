// Romanised Manipuri -> Meitei Mayek, by the same author: MeiteiMayekTransliterator and getWordOptions
// from github.com/chingkheinganba231005/Romanised-Manipuri-to-Meitei.-Mayek (script.js), with type
// annotations added. The rules are unchanged.

type Table = Record<string, string>;

export class MeiteiMayekTransliterator {
  mapum: Table; lonsum: Table; cheitap: Table; apunIyek: string; middleVowels: Table; initialVowels: Table;
  numbers: Table; customPronunciations: Table; patterns: string[];

  constructor() {
    this.mapum = {
      kh: "ꯈ",
      ng: "ꯉ",
      th: "ꯊ",
      ph: "ꯐ",
      ch: "ꯆ",
      sh: "ꯁ",

      k: "ꯀ",
      s: "ꯁ",
      l: "ꯂ",
      m: "ꯃ",
      p: "ꯄ",
      n: "ꯅ",
      c: "ꯆ",
      t: "ꯇ",
      w: "ꯋ",
      y: "ꯌ",
      h: "ꯍ",
      g: "ꯒ",
      r: "ꯔ",
      b: "ꯕ",
      v: "ꯕ",
      j: "ꯖ",
      z: "ꯖ",
      d: "ꯗ",
      f: "ꯐ",
      q: "ꯀ"
    };

    this.lonsum = {
      k: "ꯛ",
      l: "ꯜ",
      m: "ꯝ",
      p: "ꯞ",
      n: "ꯟ",
      t: "ꯠ",
      ng: "ꯡ"
    };

    this.cheitap = {
      ng: "ꯪ"
    };

    this.apunIyek = "꯭";

    this.middleVowels = {
      aa: "ꯥ",
      ee: "ꯤ",
      ei: "ꯩ",
      ou: "ꯧ",
      oo: "ꯨ",
      ae: "ꯦ",
      a: "",
      e: "ꯦ",
      i: "ꯤ",
      u: "ꯨ",
      o: "ꯣ"
    };

    this.initialVowels = {
      aa: "ꯑꯥ",
      ee: "ꯏ",
      ei: "ꯑꯩ",
      ou: "ꯑꯧ",
      oo: "ꯎ",
      ae: "ꯑꯦ",
      a: "ꯑ",
      e: "ꯏ",
      i: "ꯏ",
      u: "ꯎ",
      o: "ꯑꯣ"
    };

    this.numbers = {
      0: "꯰",
      1: "꯱",
      2: "꯲",
      3: "꯳",
      4: "꯴",
      5: "꯵",
      6: "꯶",
      7: "꯷",
      8: "꯸",
      9: "꯹"
    };

    this.customPronunciations = {
      romy: "romi",
      romey: "romi",
      alex: "aleksa",
      alexa: "aleksa",
      max: "maksa",
      rex: "reksa",
      felix: "feliksa",
      phoenix: "phiniksa",
      xavier: "zavier",
      zavier: "zavier",
      george: "jorj",
      michael: "maikel",
      sarah: "sara"
    };

    this.patterns = [
      ...Object.keys(this.mapum),
      ...Object.keys(this.middleVowels),
      ...Object.keys(this.initialVowels),
      ...Object.keys(this.cheitap)
    ];

    this.patterns = [...new Set(this.patterns)].sort(
      (a, b) => b.length - a.length
    );
  }

  hasOwn(object: object, key: string | null): boolean {
    return Object.prototype.hasOwnProperty.call(object, key as PropertyKey);
  }

  normalizeEnglishPronunciation(word: string): string {
    const original = word;
    let w = word.toLowerCase().trim();

    if (![...w].some((ch) => /[a-z]/.test(ch))) {
      return original.toLowerCase();
    }

    if (this.customPronunciations[w]) {
      return this.customPronunciations[w];
    }

    const replacements = [
      ["ck", "k"],
      ["qu", "kw"],
      ["ph", "f"],
      ["gh", "g"],
      ["tion", "shon"],
      ["sion", "shon"],
      ["cia", "shia"],
      ["cian", "shian"],
      ["ci", "si"],
      ["ce", "se"],
      ["cy", "si"]
    ];

    for (const [oldText, newText] of replacements) {
      w = w.split(oldText).join(newText);
    }

    if (w.length > 1 && w.endsWith("y")) {
      w = w.slice(0, -1) + "i";
    }

    if (w.endsWith("x")) {
      w = w.slice(0, -1) + "ksa";
    } else {
      w = w.split("x").join("ks");
    }

    return w;
  }

  normalizeTextingShortcuts(word: string): string {
    let w = word.toLowerCase();

    /*
      Texting shortcut:
      aw / aww is used like aou.

      aw  -> aou
      aww -> aou
    */
    w = w.replace(/aww/g, "aou");
    w = w.replace(/aw/g, "aou");

    return w;
  }

  tokenizeWord(word: string): string[] {
    word = word.toLowerCase().trim();
    const tokens: string[] = [];
    let i = 0;

    while (i < word.length) {
      const current = word[i];

      if (/[0-9]/.test(current)) {
        tokens.push(current);
        i++;
        continue;
      }

      if (!/[a-z0-9]/.test(current)) {
        tokens.push(current);
        i++;
        continue;
      }

      let matched = false;

      for (const pattern of this.patterns) {
        if (word.startsWith(pattern, i)) {
          tokens.push(pattern);
          i += pattern.length;
          matched = true;
          break;
        }
      }

      if (!matched) {
        tokens.push(current);
        i++;
      }
    }

    return tokens;
  }

  isConsonant(token: string | null): boolean {
    return this.hasOwn(this.mapum, token);
  }

  isVowel(token: string | null): boolean {
    return (
      this.hasOwn(this.initialVowels, token) ||
      this.hasOwn(this.middleVowels, token)
    );
  }

  previousTokenIsMapumConsonant(tokens: string[], index: number): boolean {
    if (index === 0) {
      return false;
    }

    return this.hasOwn(this.mapum, tokens[index - 1]);
  }

  shouldUseCheitapNg(tokens: string[], index: number): boolean {
    const token = tokens[index];

    if (token !== "ng") {
      return false;
    }

    return this.previousTokenIsMapumConsonant(tokens, index);
  }

  shouldUseApunIyekBeforeCluster(tokens: string[], index: number): boolean {
    const token = tokens[index];
    const nextToken = index < tokens.length - 1 ? tokens[index + 1] : null;
    const afterNextToken = index < tokens.length - 2 ? tokens[index + 2] : null;

    /*
      Apun Iyek joins consonant clusters inside one syllable.

      Rule 1:
      C + r is one onset cluster.
      dra  -> ꯗ꯭ꯔ
      draa -> ꯗ꯭ꯔꯥ

      Rule 2:
      C + w + vowel is also one onset cluster.
      kwa    -> ꯀ꯭ꯋ
      kwaa   -> ꯀ꯭ꯋꯥ
      kwi    -> ꯀ꯭ꯋꯤ
      twa    -> ꯇ꯭ꯋ
      thwaai -> ꯊ꯭ꯋꯥꯏ

      Important:
      Final w after a consonant still works as texting shortcut for ou.
      tw -> ꯇꯧ
      kw -> ꯀꯧ
    */
    if (!this.isConsonant(token)) {
      return false;
    }

    if (token === "r" || token === "w") {
      return false;
    }

    if (nextToken === "r") {
      return true;
    }

    if (nextToken === "w" && afterNextToken && this.isVowel(afterNextToken)) {
      return true;
    }

    return false;
  }

  shouldUseCheitapAForAiAo(tokens: string[], index: number): boolean {
    const token = tokens[index];

    if (token !== "a") {
      return false;
    }

    const previousToken = index > 0 ? tokens[index - 1] : null;
    const nextToken = index < tokens.length - 1 ? tokens[index + 1] : null;

    if (!previousToken || !this.isConsonant(previousToken)) {
      return false;
    }

    /*
      ai / ay / ao after consonant.

      This must work even when ai/ao is word-final:

      hai   -> ꯍꯥꯏ
      haiba -> ꯍꯥꯏꯕ
      mai   -> ꯃꯥꯏ
      lai   -> ꯂꯥꯏ
      hao   -> ꯍꯥꯎ
    */
    return nextToken === "i" || nextToken === "y" || nextToken === "o";
  }

  shouldUseMapumIResubstitution(tokens: string[], index: number): boolean {
    const token = tokens[index];

    if (token !== "y" && token !== "i") {
      return false;
    }

    const previousToken = index > 0 ? tokens[index - 1] : null;
    const previousPreviousToken = index > 1 ? tokens[index - 2] : null;
    const nextToken = index < tokens.length - 1 ? tokens[index + 1] : null;

    /*
      Main ai / ay rule:

      C + a + i/y should become:
      C + ꯥ + ꯏ

      This works both word-finally and before consonants:

      hai   -> ꯍꯥꯏ
      haiba -> ꯍꯥꯏꯕ
      mai   -> ꯃꯥꯏ
      laik  -> ꯂꯥꯏꯛ
    */
    if (
      previousToken === "a" &&
      previousPreviousToken &&
      this.isConsonant(previousPreviousToken)
    ) {
      if (nextToken === null || this.isConsonant(nextToken)) {
        return true;
      }
    }

    /*
      General vowel + i/y ending rule.
      This keeps older behaviour for vowel sequences where i/y
      should become independent Mapum I.
    */
    if (previousToken && this.isVowel(previousToken)) {
      if (nextToken === null || this.isConsonant(nextToken)) {
        return true;
      }
    }

    return false;
  }

  shouldUseMapumUResubstitution(tokens: string[], index: number): boolean {
    const token = tokens[index];

    if (token !== "o") {
      return false;
    }

    const previousToken = index > 0 ? tokens[index - 1] : null;
    const previousPreviousToken = index > 1 ? tokens[index - 2] : null;
    const nextToken = index < tokens.length - 1 ? tokens[index + 1] : null;

    if (
      previousToken === "a" &&
      previousPreviousToken &&
      this.isConsonant(previousPreviousToken)
    ) {
      if (nextToken === null || this.isConsonant(nextToken)) {
        return true;
      }
    }

    return false;
  }

  shouldUseWAsOu(tokens: string[], index: number): boolean {
    const token = tokens[index];

    /*
      Texting shortcut:
      final/syllable-final w after consonant behaves like ou.

      tw -> tou -> ꯇꯧ
      kw -> kou -> ꯀꯧ

      But w before vowel is real consonantal w/ꯋ with Apun Iyek:

      twa    -> ꯇ꯭ꯋ
      kwa    -> ꯀ꯭ꯋ
      kwi    -> ꯀ꯭ꯋꯤ
      thwaai -> ꯊ꯭ꯋꯥꯏ
    */
    if (token !== "w") {
      return false;
    }

    const previousToken = index > 0 ? tokens[index - 1] : null;
    const nextToken = index < tokens.length - 1 ? tokens[index + 1] : null;

    if (!previousToken || !this.isConsonant(previousToken)) {
      return false;
    }

    if (this.shouldUseApunIyekBeforeCluster(tokens, index - 1)) {
      return false;
    }

    if (nextToken && this.isVowel(nextToken)) {
      return false;
    }

    return true;
  }

  shouldExpandInitialNgToNang(tokens: string[], index: number): boolean {
    const token = tokens[index];
    const nextToken = index < tokens.length - 1 ? tokens[index + 1] : null;

    /*
      If ng begins a word/syllable and is followed by a consonant,
      treat it as explicit nang, not naang.

      nglei   -> nanglei
      ngkhong -> nangkhong
    */
    if (token !== "ng") {
      return false;
    }

    if (index !== 0) {
      return false;
    }

    if (!nextToken) {
      return false;
    }

    return this.isConsonant(nextToken);
  }

  shouldUseLonsum(tokens: string[], index: number): boolean {
    const token = tokens[index];

    if (!this.hasOwn(this.lonsum, token)) {
      return false;
    }

    const previousToken = index > 0 ? tokens[index - 1] : null;
    const nextToken = index < tokens.length - 1 ? tokens[index + 1] : null;

    if (previousToken === null) {
      return false;
    }

    if (index === 1 && this.hasOwn(this.initialVowels, previousToken)) {
      return false;
    }

    if (!this.hasOwn(this.middleVowels, previousToken)) {
      return false;
    }

    if (nextToken === null) {
      return true;
    }

    if (this.isConsonant(nextToken)) {
      return true;
    }

    return false;
  }

  shouldGenerateACombinations(rawWord: string): boolean {
    const word = rawWord.toLowerCase().trim();

    if (!/[a-z]/.test(word)) {
      return false;
    }

    if (word.includes("aa")) {
      return false;
    }

    if (!word.includes("a")) {
      return false;
    }

    const tokens = this.tokenizeWord(word);

    for (let i = 1; i < tokens.length; i++) {
      if (tokens[i] === "a" && this.isConsonant(tokens[i - 1])) {
        return true;
      }
    }

    return false;
  }

  generateACombinationWords(rawWord: string): string[] {
    const word = rawWord.toLowerCase().trim();
    const tokens = this.tokenizeWord(word);

    const aPositions: number[] = [];

    for (let i = 1; i < tokens.length; i++) {
      if (tokens[i] === "a" && this.isConsonant(tokens[i - 1])) {
        aPositions.push(i);
      }
    }

    const total = Math.pow(2, aPositions.length);
    const variants: string[] = [];

    for (let mask = 0; mask < total; mask++) {
      const newTokens = [...tokens];

      for (let bit = 0; bit < aPositions.length; bit++) {
        const position = aPositions[bit];

        if ((mask & (1 << bit)) !== 0) {
          newTokens[position] = "aa";
        }
      }

      variants.push(newTokens.join(""));
    }

    return variants;
  }

  transliterateWord(word: string, normalizeEnglish = true): string {
    if (normalizeEnglish) {
      word = this.normalizeEnglishPronunciation(word);
    }

    word = this.normalizeTextingShortcuts(word);

    const tokens = this.tokenizeWord(word);
    let result = "";

    for (let index = 0; index < tokens.length; index++) {
      const token = tokens[index];
      const isFirst = index === 0;

      if (this.hasOwn(this.numbers, token)) {
        result += this.numbers[token];
        continue;
      }

      if (!/^[a-z0-9]+$/.test(token)) {
        result += token;
        continue;
      }

      if (isFirst && this.hasOwn(this.initialVowels, token)) {
        result += this.initialVowels[token];
        continue;
      }

      /*
        IMPORTANT ORDER:
        ai / ao special rules must run BEFORE normal middle-vowel rules.
        Otherwise:
        hai would become ꯍꯥꯤ instead of ꯍꯥꯏ.
      */
      if (this.shouldUseCheitapAForAiAo(tokens, index)) {
        result += "ꯥ";
        continue;
      }

      if (this.shouldUseMapumIResubstitution(tokens, index)) {
        result += "ꯏ";
        continue;
      }

      if (this.shouldUseMapumUResubstitution(tokens, index)) {
        result += "ꯎ";
        continue;
      }

      if (this.hasOwn(this.middleVowels, token)) {
        result += this.middleVowels[token];
        continue;
      }

      if (this.shouldUseWAsOu(tokens, index)) {
        result += this.middleVowels["ou"];
        continue;
      }

      if (this.shouldExpandInitialNgToNang(tokens, index)) {
        result += this.mapum["n"] + this.cheitap["ng"];
        continue;
      }

      /*
        Special short-a + ng rule:
        kang  -> ꯀꯪ
        kaang -> ꯀꯥꯡ
      */
      if (token === "ng") {
        const previousToken = index > 0 ? tokens[index - 1] : null;

        if (previousToken === "a") {
          result += this.cheitap.ng;
          continue;
        }
      }

      if (this.shouldUseCheitapNg(tokens, index)) {
        result += this.cheitap.ng;
        continue;
      }

      if (this.shouldUseLonsum(tokens, index)) {
        result += this.lonsum[token];
        continue;
      }

      if (this.hasOwn(this.mapum, token)) {
        result += this.mapum[token];

        if (this.shouldUseApunIyekBeforeCluster(tokens, index)) {
          result += this.apunIyek;
        }

        continue;
      }

      result += token;
    }

    return result;
  }

  transliterateSentence(text: string, normalizeEnglish = true): string {
    return text
      .split(" ")
      .map((word) => this.transliterateWord(word, normalizeEnglish))
      .join(" ");
  }
}

export const transliterator = new MeiteiMayekTransliterator();

export type WordOption = { roman: string; mayek: string };

export function getWordOptions(word: string): WordOption[] {
  let normalizedWord = transliterator.normalizeEnglishPronunciation(word);
  normalizedWord = transliterator.normalizeTextingShortcuts(normalizedWord);

  if (transliterator.shouldGenerateACombinations(normalizedWord)) {
    const variants = transliterator.generateACombinationWords(normalizedWord);

    const options = variants.map((variant) => {
      return {
        roman: variant,
        mayek: transliterator.transliterateWord(variant, false)
      };
    });

    const uniqueOptions: WordOption[] = [];
    const seenMayek = new Set();

    for (const option of options) {
      if (!seenMayek.has(option.mayek)) {
        uniqueOptions.push(option);
        seenMayek.add(option.mayek);
      }
    }

    return uniqueOptions;
  }

  return [
    {
      roman: normalizedWord,
      mayek: transliterator.transliterateWord(word, true)
    }
  ];
}
