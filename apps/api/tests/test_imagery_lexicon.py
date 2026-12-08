from __future__ import annotations

from collections import Counter

from app.services.imagery.lexicon import CATEGORIES, MOODS, TERMS
from app.services.imagery_index import MAX_TERMS_PER_LINE, match_terms

# The only single-character surfaces the lexicon accepts: imagery that is
# stable on its own. Every other entry must be a two-to-four character word.
SINGLE_CHARACTER_TERMS = frozenset("雪月舟灯雁柳梅竹松酒江山风云雨霜客秋春")


def test_lexicon_size_stays_in_the_reviewed_range() -> None:
    assert 180 <= len(TERMS) <= 220


def test_term_surfaces_are_unique() -> None:
    duplicates = [term for term, count in Counter(t.term for t in TERMS).items() if count > 1]

    assert duplicates == []


def test_terms_are_one_to_four_characters() -> None:
    assert all(1 <= len(term.term) <= 4 for term in TERMS)


def test_single_character_terms_follow_the_stable_allow_list() -> None:
    single_characters = {term.term for term in TERMS if len(term.term) == 1}

    assert single_characters <= SINGLE_CHARACTER_TERMS


def test_categories_and_moods_are_known_values() -> None:
    known_moods = set(MOODS)

    for term in TERMS:
        assert term.category in CATEGORIES
        assert set(term.moods) <= known_moods


def test_aliases_are_real_synonyms_that_shadow_nothing() -> None:
    terms = {term.term for term in TERMS}
    aliases = [alias for term in TERMS for alias in term.aliases]

    assert len(aliases) == len(set(aliases))
    for term in TERMS:
        for alias in term.aliases:
            assert alias != term.term
            assert alias not in terms
            assert 1 <= len(alias) <= 4


def test_longest_match_wins_without_overlapping() -> None:
    # 寒江 is a term, so the trailing 江 of 寒江雪 must not match again; the
    # remaining 雪 then matches as its own stable single-character term.
    assert match_terms("寒江雪") == ("寒江", "雪")


def test_matching_prefers_the_longer_surface_and_reads_in_order() -> None:
    # 江天 is a term of its own, so the opening 江 must not be counted twice;
    # 暮雪 leaves 雪 as the stable single-character image, and 孤篷 resolves to
    # its canonical term 孤舟.
    assert match_terms("江天暮雪压孤篷") == ("江天", "雪", "孤舟")


def test_aliases_resolve_to_the_canonical_term() -> None:
    assert match_terms("扁舟") == ("孤舟",)
    assert match_terms("小窗") == ("疏窗",)


def test_matching_is_capped_per_line() -> None:
    assert len(match_terms("雪月风霜雨云江")) == MAX_TERMS_PER_LINE == 6


def test_matching_returns_nothing_for_unlisted_text() -> None:
    assert match_terms("abcdef") == ()
