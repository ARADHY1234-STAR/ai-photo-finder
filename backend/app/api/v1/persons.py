import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import FaceDetection, Person, User
from app.db.session import get_db
from app.services.local_ingestion import cluster_user_faces, get_current_user


router = APIRouter(prefix="/persons", tags=["persons"])


class ClusterRequest(BaseModel):
    min_cluster_size: int = 2
    cluster_selection_epsilon: float = 0.75


class RenamePersonRequest(BaseModel):
    name: str


class ReassignFaceRequest(BaseModel):
    face_id: uuid.UUID
    person_id: uuid.UUID


@router.post("/cluster")
def cluster_faces(
    req: ClusterRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, int]:
    return cluster_user_faces(
        db=db,
        user_id=user.id,
        min_cluster_size=req.min_cluster_size,
        cluster_selection_epsilon=req.cluster_selection_epsilon,
    )


@router.get("")
def list_persons(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict[str, object]]:
    rows = db.execute(
        select(Person, func.count(FaceDetection.id).label("face_count"))
        .outerjoin(FaceDetection, FaceDetection.person_id == Person.id)
        .where(Person.user_id == user.id)
        .group_by(Person.id)
        .order_by(func.count(FaceDetection.id).desc())
    ).all()
    return [
        {
            "id": str(person.id),
            "name": person.name,
            "is_named": person.is_named,
            "cover_face_id": str(person.cover_face_id) if person.cover_face_id else None,
            "face_count": int(face_count),
        }
        for person, face_count in rows
    ]


@router.patch("/{person_id}")
def rename_person(
    person_id: uuid.UUID,
    req: RenamePersonRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    person = db.execute(
        select(Person).where(Person.id == person_id, Person.user_id == user.id)
    ).scalar_one_or_none()
    if person is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Person not found")

    clean_name = req.name.strip()
    if not clean_name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Name cannot be empty")

    # Prevent duplicate person names by merging into existing named person
    existing_same_name = db.execute(
        select(Person).where(
            Person.user_id == user.id,
            Person.id != person.id,
            func.lower(Person.name) == clean_name.lower(),
        )
    ).scalar_one_or_none()

    if existing_same_name is not None:
        faces_to_move = db.execute(
            select(FaceDetection).where(FaceDetection.person_id == person.id)
        ).scalars().all()
        for f in faces_to_move:
            f.person_id = existing_same_name.id
        existing_same_name.is_named = True
        db.delete(person)
        db.commit()
        db.refresh(existing_same_name)
        return {
            "id": str(existing_same_name.id),
            "name": existing_same_name.name,
            "is_named": existing_same_name.is_named,
            "merged": True,
        }

    person.name = clean_name
    person.is_named = True
    db.commit()
    db.refresh(person)
    return {"id": str(person.id), "name": person.name, "is_named": person.is_named, "merged": False}


@router.delete("/{person_id}")
def delete_person(
    person_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    person = db.execute(
        select(Person).where(Person.id == person_id, Person.user_id == user.id)
    ).scalar_one_or_none()
    if person is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Person not found")

    faces = db.execute(select(FaceDetection).where(FaceDetection.person_id == person.id)).scalars().all()
    for f in faces:
        f.person_id = None
        f.cluster_id = None
        f.is_manual_override = False

    db.delete(person)
    db.commit()
    return {"status": "deleted", "person_id": str(person_id)}


@router.post("/reassign-face")
def reassign_face(
    req: ReassignFaceRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    face = db.get(FaceDetection, req.face_id)
    person = db.execute(
        select(Person).where(Person.id == req.person_id, Person.user_id == user.id)
    ).scalar_one_or_none()
    if face is None or person is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Face or person not found")
    face.person_id = person.id
    face.is_manual_override = True
    db.commit()
    return {"face_id": str(face.id), "person_id": str(person.id), "is_manual_override": True}
