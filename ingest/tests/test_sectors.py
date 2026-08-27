from ingest.common.sectors import classify


def test_cpv_prefix_matches_sector():
    sectors, _ = classify("Terminal works", None, ["63420000"])
    assert "aviation" in sectors


def test_keyword_matches_sector_and_discipline():
    sectors, disciplines = classify(
        "Architectural services for a new hospital ward", None, [])
    assert "healthcare" in sectors
    assert "architecture" in disciplines


def test_multiple_sectors():
    sectors, _ = classify(
        "Masterplan for station quarter regeneration including housing", None, [])
    assert "rail" in sectors
    assert "housing" in sectors


def test_no_match_is_empty():
    sectors, disciplines = classify("Supply of stationery", None, ["30192000"])
    assert sectors == []
    assert disciplines == []
