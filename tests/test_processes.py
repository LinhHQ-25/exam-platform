"""Chạy nhiều tiến trình web cùng lúc: sự kiện trực tiếp, việc nền và bộ đếm phải dùng chung được."""

import os
import time

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.ratelimit import SharedWindow
from app.realtime import Bridge, Hub
from app.worker import Worker

pytestmark = pytest.mark.postgres


@pytest.fixture
def engine():
    engine = create_engine(os.environ["TEST_DATABASE_URL"])
    yield engine
    engine.dispose()


def wait_for(check, seconds=5) -> bool:
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if check():
            return True
        time.sleep(0.02)
    return False


def test_live_events_cross_processes(engine):
    received = {"a": [], "b": []}
    hubs = {name: Hub() for name in received}
    for name, hub in hubs.items():
        hub.deliver = lambda room, message, name=name: received[name].append((room, message))
    bridges = [Bridge(engine, hub) for hub in hubs.values()]
    for bridge in bridges:
        bridge.start()
    try:
        assert all(wait_for(bridge.listening.is_set) for bridge in bridges)
        hubs["a"].publish(7, {"type": "progress", "tên": "Linh"})
        assert wait_for(lambda: received["a"] and received["b"])
        assert received["a"] == received["b"] == [(7, {"type": "progress", "tên": "Linh"})]
    finally:
        for bridge in bridges:
            bridge.stop()
    assert hubs["a"].bridge is None


def test_only_one_process_runs_background_work(engine):
    first, second = (Worker(sessionmaker(bind=engine)) for _ in range(2))
    assert first.leads() and first.leads() and not second.leads()
    first.give_up()
    assert wait_for(second.leads)
    second.give_up()


def test_counters_are_shared(engine):
    Base.metadata.create_all(engine)
    here, there = SharedWindow("thu", 3, 60), SharedWindow("thu", 3, 60)
    session = sessionmaker(bind=engine)
    with session() as a, session() as b:
        here.clear(a, "x")
        for db, window in ((a, here), (b, there), (a, here)):
            assert window.wait(db, "x") == 0
            window.hit(db, "x")
        assert here.wait(a, "x") > 0 and there.wait(b, "x") > 0
        there.clear(b, "x")
        assert here.wait(a, "x") == 0
