"""Khi quá tải, máy chủ từ chối bớt có trật tự thay vì gục."""

import asyncio

import pytest

from app import ratelimit
from app.middleware import MAX_JSON, Gate, Overloaded, TooLarge, read_body


def run(coroutine):
    return asyncio.run(asyncio.wait_for(coroutine, 10))


def test_queue_is_bounded_and_recovers():
    async def scenario():
        gate = Gate(slots=2, reserved=1, queue=3, patience=5)
        release = asyncio.Event()
        served = refused = 0

        async def visit():
            nonlocal served, refused
            try:
                async with gate.enter(exam=False, upload=False):
                    await release.wait()
                    served += 1
            except Overloaded:
                refused += 1

        tasks = [asyncio.create_task(visit()) for _ in range(20)]
        await asyncio.sleep(0.05)
        assert refused == 16  # một người đang được phục vụ, ba người chờ, còn lại được báo bận ngay
        release.set()
        await asyncio.gather(*tasks)
        assert served == 4 and gate.waiting == 0
        async with gate.enter(exam=False, upload=False):
            pass

    run(scenario())


def test_waiting_too_long_is_refused_and_frees_the_place():
    async def scenario():
        gate = Gate(slots=1, reserved=0, queue=5, patience=0.05)
        async with gate.enter(exam=True, upload=False):
            with pytest.raises(Overloaded):
                async with gate.enter(exam=True, upload=False):
                    pass
        async with gate.enter(exam=True, upload=False):
            assert gate.waiting == 0

    run(scenario())


def test_exam_requests_keep_reserved_places():
    async def scenario():
        gate = Gate(slots=3, reserved=1, queue=50, patience=5)
        release = asyncio.Event()

        async def browse():
            async with gate.enter(exam=False, upload=False):
                await release.wait()

        tasks = [asyncio.create_task(browse()) for _ in range(10)]
        await asyncio.sleep(0.02)
        async with asyncio.timeout(0.2):  # dù trang danh sách đang chiếm chỗ, bài làm vẫn được lưu ngay
            async with gate.enter(exam=True, upload=False):
                pass
        release.set()
        await asyncio.gather(*tasks)

    run(scenario())


def test_endless_body_is_cut_off():
    async def flood():
        return {"type": "http.request", "body": b"x" * 65536, "more_body": True}

    with pytest.raises(TooLarge):
        run(read_body(flood))


def test_large_json_is_refused(client):
    response = client.post("/api/auth/register", content=b"x" * (MAX_JSON + 1), headers={"content-type": "application/json"})
    assert response.status_code == 413 and response.json()["code"] == "too_large"


def test_runaway_client_is_slowed_down(client, make_user, monkeypatch):
    noisy, calm = make_user("on@example.com"), make_user("em@example.com")
    monkeypatch.setattr(ratelimit.traffic_by_session, "limit", 5)
    codes = [client.get("/api/auth/me", headers=noisy).status_code for _ in range(7)]
    assert codes[:3] == [200] * 3 and codes[-1] == 429
    assert client.get("/api/auth/me", headers=calm).status_code == 200
    blocked = client.get("/api/auth/me", headers=noisy)
    assert int(blocked.headers["retry-after"]) > 0 and blocked.json()["code"] == "too_many_requests"
