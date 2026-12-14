import uuid
from datetime import datetime, timedelta, timezone

import numpy as np
from sqlalchemy import delete

from app.ai.face_engine import l2_normalize
from app.db.models import Album, FaceDetection, ImageEmbedding, Person, Photo, User
from app.db.session import SessionLocal
from app.services.event_service import group_photos_into_events
from app.services.hybrid_search import hybrid_visual_search


def _unit_vec(seed: int) -> list[float]:
    rng = np.random.default_rng(seed)
    return l2_normalize(rng.normal(size=512).astype(np.float32)).tolist()


def test_hybrid_visual_search_and_event_grouping() -> None:
    db = SessionLocal()
    user = User(email=f"stage6-{uuid.uuid4()}@aiphotofinder.dev", display_name="Stage 6 Test")
    db.add(user)
    db.commit()
    db.refresh(user)

    try:
        album = Album(user_id=user.id, provider="local", source_path_or_id="/tmp/s6", name="S6 Album")
        db.add(album)
        db.flush()

        alice = Person(user_id=user.id, name="Alice", is_named=True)
        db.add(alice)
        db.flush()

        t0 = datetime(2026, 5, 1, 10, 0, tzinfo=timezone.utc)
        ph1 = Photo(
            album_id=album.id,
            file_name="beach_alice.jpg",
            source_ref="/tmp/1.jpg",
            sha256_hash="s6_1",
            taken_at=t0,
            quality_score=88.0,
        )
        ph2 = Photo(
            album_id=album.id,
            file_name="beach_empty.jpg",
            source_ref="/tmp/2.jpg",
            sha256_hash="s6_2",
            taken_at=t0 + timedelta(hours=1),
            quality_score=75.0,
        )
        ph3 = Photo(
            album_id=album.id,
            file_name="dinner_later.jpg",
            source_ref="/tmp/3.jpg",
            sha256_hash="s6_3",
            taken_at=t0 + timedelta(hours=12),
            quality_score=92.0,
        )
        db.add_all([ph1, ph2, ph3])
        db.flush()

        beach_vec = _unit_vec(1)
        dinner_vec = _unit_vec(2)
        db.add_all([
            ImageEmbedding(photo_id=ph1.id, embedding=beach_vec),
            ImageEmbedding(photo_id=ph2.id, embedding=beach_vec),
            ImageEmbedding(photo_id=ph3.id, embedding=dinner_vec),
            FaceDetection(
                photo_id=ph1.id,
                person_id=alice.id,
                bbox_x=0.1,
                bbox_y=0.1,
                bbox_w=0.2,
                bbox_h=0.2,
                det_score=0.95,
                embedding=_unit_vec(99),
            ),
        ])
        db.commit()

        # Hybrid search: beach_vec + Alice -> only ph1
        results = hybrid_visual_search(
            db=db,
            user_id=user.id,
            query_embedding=beach_vec,
            include_person_ids=[alice.id],
            min_similarity=0.8,
        )
        assert [r["file_name"] for r in results] == ["beach_alice.jpg"]

        # Event grouping: 12-hour gap splits into 2 events
        events = group_photos_into_events(db=db, user_id=user.id, max_gap_hours=6.0)
        assert len(events) == 2
        assert events[0]["photo_count"] == 2
        assert events[1]["photo_count"] == 1
    finally:
        db.execute(delete(User).where(User.id == user.id))
        db.commit()
        db.close()
