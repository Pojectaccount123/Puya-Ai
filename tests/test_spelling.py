import collections

from data_pipeline.spelling import Speller


def _speller():
    counts = collections.Counter({"ꯍꯥꯏ": 500, "ꯉꯝꯍꯜꯂꯤ": 300, "ꯑꯗꯣꯝꯒꯤ": 200, "ꯑꯩꯈꯣꯏ": 400, "ꯃꯍꯥꯛꯅ": 900,
                                  "ꯀꯔꯤ": 800, "ꯑꯃ": 900, "ꯂꯩꯃꯥꯏ": 50, "ꯂꯩꯃꯥꯌ": 1})
    return Speller(counts)


def test_fixes_full_consonants_and_yang():
    sp = _speller()
    assert sp.fix_word("ꯍꯥꯌ") == "ꯍꯥꯏ"          # ꯌ for ꯏ
    assert sp.fix_word("ꯉꯃꯍꯜꯂꯤ") == "ꯉꯝꯍꯜꯂꯤ"    # ꯃ for ꯝ before a consonant
    assert sp.fix_word("ꯑꯗꯣꯃꯒꯤ") == "ꯑꯗꯣꯝꯒꯤ"
    assert sp.fix_word("ꯑꯩꯈꯣꯌ") == "ꯑꯩꯈꯣꯏ"
    assert sp.fix_word("ꯂꯩꯃꯥꯌ") == "ꯂꯩꯃꯥꯏ"       # seen once: still rare


def test_leaves_correct_words_alone():
    sp = _speller()
    for w in ("ꯃꯍꯥꯛꯅ", "ꯀꯔꯤ", "ꯑꯃ", "ꯍꯥꯏ", "ꯑꯅꯧꯕ"):   # common, or no common word to turn into
        assert sp.fix_word(w) is None
    assert sp.fix_word("ꯀꯔꯤ") is None                 # ꯀ before a vowel sign is never final


def test_fix_text_and_errors():
    sp = _speller()
    text, n = sp.fix_text("ꯑꯩꯈꯣꯌ ꯍꯥꯌ ꯍꯥꯌꯔꯤ, ꯃꯍꯥꯛꯅ ꯉꯃꯍꯜꯂꯤ꯫ Hello")
    assert text == "ꯑꯩꯈꯣꯏ ꯍꯥꯏ ꯍꯥꯌꯔꯤ, ꯃꯍꯥꯛꯅ ꯉꯝꯍꯜꯂꯤ꯫ Hello" and n == 3
    words, errs = sp.errors(["ꯑꯩꯈꯣꯌ ꯃꯍꯥꯛꯅ", "ꯀꯔꯤ"])
    assert words == 3 and errs == [("ꯑꯩꯈꯣꯌ", "ꯑꯩꯈꯣꯏ")]
