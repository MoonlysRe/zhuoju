from app.services.similarity_service import classify_similarity


def test_classifies_exact_one_character_high_and_unrelated_text() -> None:
    assert classify_similarity("秋色满江天欲暮", "秋色满江天欲暮") == ("exact", 1.0)
    assert classify_similarity("秋色满江天欲暮", "秋色满江天欲晓")[0] == "one_char"
    assert classify_similarity("秋色满江天欲暮", "秋色满江晚晓暮")[0] == "one_char"
    assert classify_similarity("秋色满江天欲暮", "秋色满江暮云低")[0] == "high"
    assert classify_similarity("秋色满江天欲暮", "完全无关的一句") is None


def test_short_inputs_do_not_trigger_thematic_guess() -> None:
    assert classify_similarity("秋", "秋色满江天欲暮") is None
