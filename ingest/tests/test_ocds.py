from ingest.common.ocds import _cpvs, _dt, _num, _stage


def test_stage_tender_default():
    assert _stage({"tag": ["tender"]}) == ("tender", False)


def test_stage_planning_is_pipeline():
    assert _stage({"tag": ["planning"]}) == ("planning", True)


def test_stage_award():
    assert _stage({"tag": ["award"]}) == ("award", False)


def test_cpvs_deduped_from_items():
    tender = {"items": [
        {"classification": {"id": "71200000"},
         "additionalClassifications": [{"id": "71400000"}]},
        {"classification": {"id": "71200000"}},
    ]}
    assert _cpvs(tender) == ["71200000", "71400000"]


def test_dt_parses_iso_and_rejects_junk():
    assert _dt("2026-08-01T10:00:00Z").year == 2026
    assert _dt("not a date") is None
    assert _dt(None) is None


def test_num():
    assert _num("1500000") == 1500000.0
    assert _num(None) is None
    assert _num("n/a") is None
