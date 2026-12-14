import time
import uuid
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from sqlalchemy import delete

from app.ai.face_engine import cluster_embeddings, l2_normalize
from app.db.models import Album, FaceDetection, Person, Photo, User
from app.db.session import SessionLocal
from app.services.image_utils import process_image_file
from app.services.search_service import match_embedding_to_faces, search_photos_by_persons


def _unit_vec(seed: int, noise_scale: float = 0.02) -> list[float]:
    rng = np.random.default_rng(seed)
    base = np.zeros(512, dtype=np.float32)
    base[seed % 500] = 1.0
    perturbed = base + rng.normal(0.0, noise_scale, size=512).astype(np.float32)
    return l2_normalize(perturbed).tolist()


def test_process_image_file_and_blur(tmp_path: Path) -> None:
    img_path = tmp_path / "sample.jpg"
    thumb_dir = tmp_path / "thumbs"

    img = Image.new("RGB", (640, 480), color=(30, 60, 90))
    draw = ImageDraw.Draw(img)
    draw.rectangle([100, 100, 300, 300], fill=(240, 200, 150))
    img.save(img_path, format="JPEG")

    meta = process_image_file(img_path, thumb_dir, "test_photo_1")
    assert meta["width"] == 640
    assert meta["height"] == 480
    assert len(meta["sha256_hash"]) == 64
    assert meta["perceptual_hash"]
    assert meta["blur_score"] > 0
    assert 0 <= meta["quality_score"] <= 100
    assert Path(meta["thumbnail_path"]).exists()


def test_hdbscan_clustering_separates_people() -> None:
    rng = np.random.default_rng(42)
    person_a_base = l2_normalize(rng.normal(size=512).astype(np.float32))
    person_b_base = l2_normalize(rng.normal(size=512).astype(np.float32))
    outlier = l2_normalize(rng.normal(size=512).astype(np.float32))

    embeddings = []
    for _ in range(4):
        embeddings.append(l2_normalize(person_a_base + rng.normal(0, 0.02, 512).astype(np.float32)).tolist())
    for _ in range(4):
        embeddings.append(l2_normalize(person_b_base + rng.normal(0, 0.02, 512).astype(np.float32)).tolist())
    embeddings.append(outlier.tolist())

    labels = cluster_embeddings(embeddings, min_cluster_size=2, cluster_selection_epsilon=0.75)
    assert len(labels) == 9
    assert len(set(labels[:4])) == 1 and labels[0] != -1
    assert len(set(labels[4:8])) == 1 and labels[4] != -1
    assert labels[0] != labels[4]
    assert labels[8] == -1


def test_multiperson_boolean_and_pgvector_search() -> None:
    db = SessionLocal()
    test_email = f"stage3-test-{uuid.uuid4()}@aiphotofinder.dev"
    user = User(email=test_email, display_name="Stage 3 Test")
    db.add(user)
    db.commit()
    db.refresh(user)

    try:
        album = Album(user_id=user.id, provider="local", source_path_or_id="/tmp/test", name="Test Album")
        db.add(album)
        db.flush()

        p_a = Person(user_id=user.id, name="Alice", is_named=True)
        p_b = Person(user_id=user.id, name="Bob", is_named=True)
        p_c = Person(user_id=user.id, name="Charlie", is_named=True)
        db.add_all([p_a, p_b, p_c])
        db.flush()

        # Photo 1: Alice + Bob
        ph1 = Photo(album_id=album.id, file_name="ab.jpg", source_ref="/tmp/ab.jpg", sha256_hash="h1", quality_score=85.0)
        # Photo 2: Alice + Bob + Charlie
        ph2 = Photo(album_id=album.id, file_name="abc.jpg", source_ref="/tmp/abc.jpg", sha256_hash="h2", quality_score=90.0)
        # Photo 3: Charlie only
        ph3 = Photo(album_id=album.id, file_name="c.jpg", source_ref="/tmp/c.jpg", sha256_hash="h3", quality_score=70.0)
        db.add_all([ph1, ph2, ph3])
        db.flush()

        vec_a = _unit_vec(10)
        vec_b = _unit_vec(100)
        vec_c = _unit_vec(200)

        db.add_all([
            FaceDetection(photo_id=ph1.id, person_id=p_a.id, bbox_x=0.1, bbox_y=0.1, bbox_w=0.2, bbox_h=0.2, det_score=0.95, embedding=vec_a),
            FaceDetection(photo_id=ph1.id, person_id=p_b.id, bbox_x=0.4, bbox_y=0.1, bbox_w=0.2, bbox_h=0.2, det_score=0.92, embedding=vec_b),
            FaceDetection(photo_id=ph2.id, person_id=p_a.id, bbox_x=0.1, bbox_y=0.1, bbox_w=0.2, bbox_h=0.2, det_score=0.94, embedding=vec_a),
            FaceDetection(photo_id=ph2.id, person_id=p_b.id, bbox_x=0.4, bbox_y=0.1, bbox_w=0.2, bbox_h=0.2, det_score=0.91, embedding=vec_b),
            FaceDetection(photo_id=ph2.id, person_id=p_c.id, bbox_x=0.7, bbox_y=0.1, bbox_w=0.2, bbox_h=0.2, det_score=0.89, embedding=vec_c),
            FaceDetection(photo_id=ph3.id, person_id=p_c.id, bbox_x=0.3, bbox_y=0.1, bbox_w=0.2, bbox_h=0.2, det_score=0.96, embedding=vec_c),
        ])
        db.commit()

        # 1. Single person (Alice) -> ph1, ph2
        res_alice = search_photos_by_persons(db, user.id, include_all_ids=[p_a.id])
        assert {r["file_name"] for r in res_alice} == {"ab.jpg", "abc.jpg"}

        # 2. AND + NOT: Alice AND Bob AND NOT Charlie -> ph1 only
        res_ab_not_c = search_photos_by_persons(
            db, user.id, include_all_ids=[p_a.id, p_b.id], exclude_ids=[p_c.id]
        )
        assert [r["file_name"] for r in res_ab_not_c] == ["ab.jpg"]

        # 3. OR query: Bob OR Charlie -> ph1, ph2, ph3
        res_or = search_photos_by_persons(db, user.id, include_any_ids=[p_b.id, p_c.id])
        assert {r["file_name"] for r in res_or} == {"ab.jpg", "abc.jpg", "c.jpg"}

        # 4. pgvector similarity search benchmark
        t0 = time.perf_counter()
        matches = match_embedding_to_faces(db, user.id, vec_a, min_similarity=0.8)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        assert len(matches) == 2
        assert all(m["person_name"] == "Alice" for m in matches)
        assert elapsed_ms < 500.0
    finally:
        db.execute(delete(User).where(User.id == user.id))
        db.commit()
        db.close()
