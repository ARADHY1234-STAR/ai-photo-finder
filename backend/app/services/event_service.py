import math
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.models import Album, Event, Photo


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def group_photos_into_events(
    db: Session,
    user_id: uuid.UUID,
    max_gap_hours: float = 6.0,
    max_distance_km: float = 50.0,
) -> list[dict[str, Any]]:
    """Group user photos into timeline events using EXIF timestamp gaps and GPS distance."""
    photos = (
        db.execute(
            select(Photo)
            .join(Album, Photo.album_id == Album.id)
            .where(Album.user_id == user_id)
            .order_by(Photo.taken_at.asc().nulls_last(), Photo.created_at.asc())
        )
        .scalars()
        .all()
    )

    if not photos:
        return []

    # Reset existing events for user
    for p in photos:
        p.event_id = None
    db.execute(delete(Event).where(Event.user_id == user_id))
    db.flush()

    groups: list[list[Photo]] = []
    current_group: list[Photo] = [photos[0]]

    for prev, curr in zip(photos, photos[1:], strict=False):
        prev_time: datetime = prev.taken_at or prev.created_at
        curr_time: datetime = curr.taken_at or curr.created_at
        gap_hours = abs((curr_time - prev_time).total_seconds()) / 3600.0

        far_gps = False
        if (
            prev.gps_lat is not None
            and prev.gps_lon is not None
            and curr.gps_lat is not None
            and curr.gps_lon is not None
        ):
            far_gps = _haversine_km(prev.gps_lat, prev.gps_lon, curr.gps_lat, curr.gps_lon) > max_distance_km

        if gap_hours > max_gap_hours or far_gps:
            groups.append(current_group)
            current_group = [curr]
        else:
            current_group.append(curr)

    groups.append(current_group)

    created_events: list[dict[str, Any]] = []
    for idx, grp in enumerate(groups, start=1):
        start_t = grp[0].taken_at or grp[0].created_at
        end_t = grp[-1].taken_at or grp[-1].created_at
        event = Event(
            user_id=user_id,
            name=f"Event #{idx} ({start_t.strftime('%b %d, %Y')})",
            start_time=start_t,
            end_time=end_t,
            photo_count=len(grp),
        )
        db.add(event)
        db.flush()
        for p in grp:
            p.event_id = event.id
        created_events.append(
            {
                "id": str(event.id),
                "name": event.name,
                "start_time": start_t.isoformat(),
                "end_time": end_t.isoformat(),
                "photo_count": len(grp),
            }
        )

    db.commit()
    return created_events
