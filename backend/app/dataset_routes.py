"""Operator-gated dataset collection, consent, retention, deletion, training & audit routes."""

from __future__ import annotations

import hmac
import logging
from typing import Any

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, ConfigDict, Field

from .dataset.annotations import AnnotationError, AnnotationLedger
from .dataset.consent import ConsentError
from .dataset.sessions import RecordingSessionManager, SessionError
from .dataset.store import DatasetError, validate_safe_identifier
from .dataset.versioning import DatasetVersionManager, VersioningError
from .errors import ApiError, ConflictError, Forbidden, InvalidRequest
from .model_registry import RegistryError
from .privacy_audit import SecurityAuditLog
from .vision.imageops import decode_base64_image, decode_rgb
from training.train_landmark import train_landmark_model

router = APIRouter()
logger = logging.getLogger(__name__)

_LOOPBACK_HOSTS = frozenset({"127.0.0.1", "::1", "localhost", "testclient"})
_PROXY_HEADER_NAMES = (
    "x-forwarded-for",
    "forwarded",
    "x-real-ip",
    "true-client-ip",
    "cf-connecting-ip",
    "x-forwarded-host",
    "x-forwarded-proto",
)


def _get_audit(request: Request) -> SecurityAuditLog:
    service = getattr(request.app.state, "service", None)
    audit = getattr(service, "audit_log", None)
    if audit is None:
        audit = getattr(request.app.state, "_fallback_audit_log", None)
        if audit is None:
            settings = request.app.state.settings
            audit = SecurityAuditLog(
                settings.data_dir,
                hmac_key=settings.audit_hmac_key,
                previous_hmac_keys=settings.audit_hmac_previous_keys,
            )
            request.app.state._fallback_audit_log = audit
    return audit


def require_operator_access(request: Request) -> None:
    """Enforce dataset capture enablement + loopback/anti-proxy or operator token boundary."""
    settings = request.app.state.settings
    client_host = request.client.host if request.client else ""
    path = request.url.path

    if not settings.enable_data_capture:
        # Emit stdout warning only so disabled capture creates zero files under data_dir.
        logger.warning(
            "operator_access_denied_disabled",
            extra={"path": path, "method": request.method, "clientHost": client_host},
        )
        raise Forbidden(
            code="dataset_capture_disabled",
            message="Dataset collection and model administration endpoints are disabled (SIGNARY_ENABLE_DATA_CAPTURE=false).",
        )

    audit = _get_audit(request)
    configured_token = (settings.operator_token or "").strip()

    if configured_token:
        auth = request.headers.get("authorization", "")
        scheme, _, token = auth.partition(" ")
        if scheme.lower() != "bearer" or not hmac.compare_digest(token.strip(), configured_token):
            audit.record(
                event_type="operator_auth",
                outcome="denied_invalid_token",
                actor="unauthenticated",
                client_host=client_host,
                details={"path": path, "method": request.method},
            )
            raise Forbidden(
                code="operator_auth_required",
                message="Valid operator bearer token is required for dataset and model administration.",
                internal=f"rejected host={client_host}",
            )
        audit.record(
            event_type="operator_auth",
            outcome="granted_token",
            actor="operator_token",
            client_host=client_host,
            details={"path": path, "method": request.method},
        )
        return

    # Guard against reverse-proxy loopback spoofing when SIGNARY_OPERATOR_TOKEN is unset.
    present_proxy_headers = [h for h in _PROXY_HEADER_NAMES if request.headers.get(h)]
    if present_proxy_headers:
        audit.record(
            event_type="operator_auth",
            outcome="denied_forwarded_without_token",
            actor="unauthenticated",
            client_host=client_host,
            details={"path": path, "method": request.method, "proxy_headers": present_proxy_headers},
        )
        raise Forbidden(
            code="operator_auth_required",
            message="Proxied requests to dataset and model administration require SIGNARY_OPERATOR_TOKEN.",
            internal=f"rejected forwarded host={client_host}",
        )

    if client_host not in _LOOPBACK_HOSTS:
        audit.record(
            event_type="operator_auth",
            outcome="denied_remote_host",
            actor="unauthenticated",
            client_host=client_host,
            details={"path": path, "method": request.method},
        )
        raise Forbidden(
            code="operator_auth_required",
            message="Non-local access to dataset and model administration requires SIGNARY_OPERATOR_TOKEN.",
            internal=f"rejected remote host={client_host}",
        )

    audit.record(
        event_type="operator_auth",
        outcome="granted_loopback",
        actor="loopback_operator",
        client_host=client_host,
        details={"path": path, "method": request.method},
    )


class SampleCaptureRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dataset_id: str = Field(default="local_custom", min_length=1, max_length=64)
    label: str = Field(min_length=1, max_length=64)
    subject_id: str = Field(default="local_user", min_length=1, max_length=64)
    session_id: str = Field(default="session_1", min_length=1, max_length=64)
    consent_granted: bool = False
    consent_purpose: str = Field(default="landmark_training", min_length=1, max_length=64)
    consent_version: str = Field(default="1.0", min_length=1, max_length=64)
    allow_reconsent: bool = False
    allow_duplicates: bool = False
    data_source: str = Field(default="human", min_length=1, max_length=16)
    lighting: str | None = Field(default=None, max_length=64)
    background: str | None = Field(default=None, max_length=64)
    distance_tag: str | None = Field(default=None, max_length=64)
    image_base64: str = Field(min_length=32)


class SessionCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dataset_id: str = Field(default="local_custom", min_length=1, max_length=64)
    participant_id: str = Field(min_length=1, max_length=64)
    target_label: str = Field(min_length=1, max_length=64)
    purpose: str = Field(default="landmark_training", min_length=1, max_length=64)
    source_mode: str = Field(default="human", min_length=1, max_length=16)
    consent_granted: bool = False
    consent_version: str = Field(default="1.0", min_length=1, max_length=64)
    allow_reconsent: bool = False
    session_id: str | None = Field(default=None, max_length=64)
    camera_metadata: dict[str, Any] | None = None


class SessionTransitionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    new_status: str = Field(min_length=1, max_length=32)
    note: str = Field(default="", max_length=128)


class AnnotationCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dataset_id: str = Field(min_length=1, max_length=64)
    sample_id: str = Field(min_length=1, max_length=64)
    annotator_id: str = Field(min_length=1, max_length=64)
    assigned_label: str | None = Field(default=None, max_length=64)
    annotation_state: str = Field(default="labeled", min_length=1, max_length=32)
    truth_source: str = Field(default="human_annotator", min_length=1, max_length=32)
    confidence_self_report: float | None = Field(default=None, ge=0.0, le=1.0)
    notes: str = Field(default="", max_length=256)
    adjudicated_from_ids: list[str] | None = None


class DatasetVersionPublishRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version_id: str | None = Field(default=None, max_length=64)
    data_source: str = Field(default="human_consented", min_length=1, max_length=32)
    require_annotations: bool = True
    split_seed: int = Field(default=42, ge=0, le=2**31 - 1)
    train_ratio: float = Field(default=0.70, gt=0.0, lt=1.0)
    val_ratio: float = Field(default=0.15, gt=0.0, lt=1.0)
    test_ratio: float = Field(default=0.15, gt=0.0, lt=1.0)
    near_duplicate_threshold: float = Field(default=0.015, ge=0.0, le=1.0)
    require_full_class_coverage: bool = False


class ConsentGrantRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    subject_id: str = Field(min_length=1, max_length=64)
    purpose: str = Field(min_length=1, max_length=64)
    consent_version: str = Field(default="1.0", min_length=1, max_length=64)
    dataset_id: str = Field(default="*", min_length=1, max_length=64)
    consent_granted: bool = True
    allow_reconsent: bool = False


class ConsentWithdrawRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    subject_id: str = Field(min_length=1, max_length=64)
    dataset_id: str | None = Field(default=None, max_length=64)
    purpose: str | None = Field(default=None, max_length=64)
    reason: str = Field(default="participant_request", min_length=1, max_length=128)
    delete_existing_data: bool = True


class RetentionPurgeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    retention_days: int | None = Field(default=None, ge=1, le=3650)
    dataset_id: str | None = Field(default=None, max_length=64)
    dry_run: bool = False


class TrainRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version_id: str | None = Field(default=None, max_length=64)
    min_test_f1: float = Field(default=0.70, ge=0.1, le=1.0)
    auto_promote: bool = False
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    near_duplicate_threshold: float = Field(default=0.0, ge=0.0, le=1.0)


class RollbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    model_family: str = Field(default="landmark_ml", min_length=1, max_length=64)


@router.get("/models", tags=["models"], summary="Inspect model registry and evaluation status")
def list_models(request: Request) -> dict[str, Any]:
    service = request.app.state.service
    return service.registry.as_public_manifest()


@router.get(
    "/dataset",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="List local datasets (operator-gated)",
)
def list_datasets(request: Request) -> dict[str, Any]:
    store = request.app.state.service.dataset_store
    datasets = store.list_datasets()
    _get_audit(request).record(
        event_type="dataset_accessed",
        outcome="listed",
        client_host=request.client.host if request.client else None,
        details={"dataset_count": len(datasets)},
    )
    return {"datasets": datasets}


@router.get(
    "/dataset/{dataset_id}",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Get dataset summary (operator-gated)",
)
def get_dataset(dataset_id: str, request: Request) -> dict[str, Any]:
    store = request.app.state.service.dataset_store
    try:
        summary = store.get_dataset_summary(dataset_id)
    except DatasetError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    _get_audit(request).record(
        event_type="dataset_accessed",
        outcome="summary_read",
        client_host=request.client.host if request.client else None,
        details={"dataset_id": dataset_id, "total_samples": summary.get("total_samples", 0)},
    )
    return summary


@router.post(
    "/dataset/samples",
    status_code=201,
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Capture a consent-gated, hand-validated sample locally",
)
def add_dataset_sample(payload: SampleCaptureRequest, request: Request) -> dict[str, Any]:
    settings = request.app.state.settings
    store = request.app.state.service.dataset_store

    try:
        safe_ds = validate_safe_identifier(payload.dataset_id, "dataset_id")
        safe_label = validate_safe_identifier(payload.label, "label")
        safe_subject = validate_safe_identifier(payload.subject_id, "subject_id")
        safe_session = validate_safe_identifier(payload.session_id, "session_id")
    except DatasetError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc

    if not payload.consent_granted:
        _get_audit(request).record(
            event_type="dataset_capture",
            outcome="denied_missing_consent",
            client_host=request.client.host if request.client else None,
            details={"dataset_id": safe_ds, "subject_id": safe_subject},
        )
        raise Forbidden(
            code="consent_required",
            message="Explicit user consent (consent_granted=true) is required before saving any sample locally.",
        )

    raw_bytes = decode_base64_image(payload.image_base64, max_chars=settings.max_base64_chars)
    rgb, _mime = decode_rgb(
        raw_bytes,
        max_pixels=settings.max_image_pixels,
        allowed_mime=settings.allowed_mime_types,
    )

    sessions_mgr = RecordingSessionManager(settings.data_dir, consent=store.consent)
    try:
        saved = store.add_sample(
            dataset_id=safe_ds,
            label=safe_label,
            rgb=rgb,
            consent_granted=payload.consent_granted,
            subject_id=safe_subject,
            session_id=safe_session,
            allow_duplicates=payload.allow_duplicates,
            lighting=payload.lighting,
            background=payload.background,
            distance_tag=payload.distance_tag,
            consent_purpose=payload.consent_purpose,
            consent_version=payload.consent_version,
            allow_reconsent=payload.allow_reconsent,
            data_source=payload.data_source,
        )
        sessions_mgr.record_capture_outcome(
            safe_session, accepted=True, sample_id=saved["sample_id"]
        )
        _get_audit(request).record(
            event_type="dataset_capture",
            outcome="saved",
            client_host=request.client.host if request.client else None,
            details={
                "dataset_id": saved["dataset_id"],
                "sample_id": saved["sample_id"],
                "subject_id": safe_subject,
                "consent_id": saved.get("consent_id"),
                "consent_purpose": saved.get("consent_purpose"),
            },
        )
        return {"saved": saved}
    except (DatasetError, ConsentError) as exc:
        sessions_mgr.record_capture_outcome(
            safe_session, accepted=False, rejection_code=exc.code
        )
        _get_audit(request).record(
            event_type="dataset_capture",
            outcome=f"rejected_{exc.code}",
            client_host=request.client.host if request.client else None,
            details={"dataset_id": safe_ds, "subject_id": safe_subject, "code": exc.code},
        )
        if exc.status_code == 409:
            raise ConflictError(code=exc.code, message=exc.message) from exc
        raise ApiError(exc.status_code, exc.code, exc.message) from exc


@router.post(
    "/dataset/consent/grant",
    status_code=201,
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Grant explicit purpose-bound, versioned consent",
)
def grant_subject_consent(payload: ConsentGrantRequest, request: Request) -> dict[str, Any]:
    store = request.app.state.service.dataset_store
    try:
        safe_subject = validate_safe_identifier(payload.subject_id, "subject_id")
        safe_ds = "*" if payload.dataset_id == "*" else validate_safe_identifier(payload.dataset_id, "dataset_id")
        event = store.consent.grant_consent(
            subject_id=safe_subject,
            purpose=payload.purpose,
            consent_version=payload.consent_version,
            dataset_id=safe_ds,
            consent_granted=payload.consent_granted,
            allow_reconsent=payload.allow_reconsent,
        )
    except (DatasetError, ConsentError) as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc

    _get_audit(request).record(
        event_type="consent_granted",
        outcome="granted",
        client_host=request.client.host if request.client else None,
        details={
            "subject_id": safe_subject,
            "purpose": event["purpose"],
            "consent_version": event["consent_version"],
            "consent_id": event["consent_id"],
        },
    )
    return {"consent": event}


@router.get(
    "/dataset/consent/{subject_id}",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Inspect purpose consent status for a subject",
)
def get_subject_consent(
    subject_id: str,
    request: Request,
    dataset_id: str | None = Query(default=None),
) -> dict[str, Any]:
    store = request.app.state.service.dataset_store
    try:
        safe_subject = validate_safe_identifier(subject_id, "subject_id")
        safe_ds = validate_safe_identifier(dataset_id, "dataset_id") if dataset_id else None
    except DatasetError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    return store.consent.get_subject_status(safe_subject, dataset_id=safe_ds)


@router.post(
    "/dataset/consent/withdraw",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Withdraw consent for a subject and optionally delete stored samples",
)
def withdraw_consent(payload: ConsentWithdrawRequest, request: Request) -> dict[str, Any]:
    store = request.app.state.service.dataset_store
    try:
        safe_subject = validate_safe_identifier(payload.subject_id, "subject_id")
        safe_ds = validate_safe_identifier(payload.dataset_id, "dataset_id") if payload.dataset_id else None
        event = store.consent.withdraw_consent(
            subject_id=safe_subject,
            dataset_id=safe_ds,
            purpose=payload.purpose,
            reason=payload.reason,
        )
        deletion = (
            store.delete_subject_data(safe_subject, dataset_id=safe_ds)
            if payload.delete_existing_data
            else None
        )
        if payload.delete_existing_data:
            RecordingSessionManager(
                request.app.state.settings.data_dir, consent=store.consent
            ).delete_participant_sessions(safe_subject, dataset_id=safe_ds)
            store.tombstones.record_deletion(
                subject_id=safe_subject,
                dataset_id=safe_ds,
                deleted_samples=deletion["deleted_samples"] if deletion else 0,
                reason="consent_withdrawal",
            )
    except (DatasetError, ConsentError) as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc

    _get_audit(request).record(
        event_type="consent_withdrawn",
        outcome="withdrawn",
        client_host=request.client.host if request.client else None,
        details={
            "subject_id": safe_subject,
            "dataset_id": safe_ds or "*",
            "purpose": payload.purpose or "*",
            "consent_id": event["consent_id"],
            "deleted_samples": deletion["deleted_samples"] if deletion else 0,
        },
    )
    return {"withdrawal": event, "deletion": deletion}


@router.delete(
    "/dataset/{dataset_id}/samples/{sample_id}",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Delete a single sample PNG and its derived manifest landmark record",
)
def delete_dataset_sample(dataset_id: str, sample_id: str, request: Request) -> dict[str, Any]:
    store = request.app.state.service.dataset_store
    try:
        res = store.delete_sample(dataset_id, sample_id)
    except DatasetError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    _get_audit(request).record(
        event_type="dataset_sample_deleted",
        outcome="deleted",
        client_host=request.client.host if request.client else None,
        details=res,
    )
    return {"deleted": res}


@router.delete(
    "/dataset/subjects/{subject_id}",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Delete all raw images and derived landmarks for one subject",
)
def delete_subject_samples(
    subject_id: str,
    request: Request,
    dataset_id: str | None = Query(default=None),
) -> dict[str, Any]:
    store = request.app.state.service.dataset_store
    try:
        res = store.delete_subject_data(subject_id, dataset_id=dataset_id)
        RecordingSessionManager(
            request.app.state.settings.data_dir, consent=store.consent
        ).delete_participant_sessions(res["subject_id"], dataset_id=dataset_id)
        store.tombstones.record_deletion(
            subject_id=res["subject_id"],
            dataset_id=dataset_id,
            deleted_samples=res["deleted_samples"],
            reason="operator_subject_deletion",
        )
    except DatasetError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    _get_audit(request).record(
        event_type="dataset_subject_deleted",
        outcome="deleted",
        client_host=request.client.host if request.client else None,
        details=res,
    )
    return {"deleted": res}


@router.post(
    "/dataset/retention/purge",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Enforce retention window by deleting expired dataset samples",
)
def purge_retention(payload: RetentionPurgeRequest, request: Request) -> dict[str, Any]:
    store = request.app.state.service.dataset_store
    try:
        res = store.purge_expired_samples(
            retention_days=payload.retention_days,
            dataset_id=payload.dataset_id,
            dry_run=payload.dry_run,
        )
    except DatasetError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    _get_audit(request).record(
        event_type="dataset_retention_purged",
        outcome="dry_run" if payload.dry_run else "purged",
        client_host=request.client.host if request.client else None,
        details=res,
    )
    return res


@router.get(
    "/audit/events",
    tags=["audit"],
    dependencies=[Depends(require_operator_access)],
    summary="Inspect sanitized audit events and verify SHA-256 / HMAC chain integrity",
)
def list_audit_events(
    request: Request,
    limit: int = Query(default=100, ge=1, le=500),
) -> dict[str, Any]:
    audit = _get_audit(request)
    status = audit.verify_chain()
    return {
        "chainIntact": status["chain_intact"],
        "hmacVerified": status["hmac_verified"],
        "hmacMode": status["hmac_mode"],
        "activeKeyId": audit.hmac_key_id,
        "keyIdsSeen": status.get("key_ids_seen", []),
        "totalEvents": status["total_events"],
        "integrityError": status["error"],
        "events": audit.read_events(limit=limit),
    }


@router.post(
    "/dataset/sessions",
    status_code=201,
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Create a consent-bound human or synthetic recording session",
)
def create_recording_session(payload: SessionCreateRequest, request: Request) -> dict[str, Any]:
    settings = request.app.state.settings
    store = request.app.state.service.dataset_store
    mgr = RecordingSessionManager(settings.data_dir, consent=store.consent)
    try:
        sess = mgr.create_session(
            dataset_id=payload.dataset_id,
            participant_id=payload.participant_id,
            target_label=payload.target_label,
            purpose=payload.purpose,
            source_mode=payload.source_mode,
            consent_granted=payload.consent_granted,
            consent_version=payload.consent_version,
            allow_reconsent=payload.allow_reconsent,
            camera_metadata=payload.camera_metadata,
            session_id=payload.session_id,
        )
    except SessionError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    _get_audit(request).record(
        event_type="recording_session_created",
        outcome="created",
        client_host=request.client.host if request.client else None,
        details={
            "session_id": sess["session_id"],
            "dataset_id": sess["dataset_id"],
            "source_mode": sess["source_mode"],
            "consent_id": sess["consent_id"],
        },
    )
    return {"session": sess}


@router.get(
    "/dataset/sessions",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="List recording sessions (operator-gated)",
)
def list_recording_sessions(
    request: Request,
    dataset_id: str | None = Query(default=None),
    participant_id: str | None = Query(default=None),
) -> dict[str, Any]:
    settings = request.app.state.settings
    store = request.app.state.service.dataset_store
    try:
        safe_ds = validate_safe_identifier(dataset_id, "dataset_id") if dataset_id else None
        safe_part = (
            validate_safe_identifier(participant_id, "participant_id") if participant_id else None
        )
    except DatasetError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    mgr = RecordingSessionManager(settings.data_dir, consent=store.consent)
    return {"sessions": mgr.list_sessions(dataset_id=safe_ds, participant_id=safe_part)}


@router.post(
    "/dataset/sessions/{session_id}/transition",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Transition a recording session lifecycle state",
)
def transition_recording_session(
    session_id: str, payload: SessionTransitionRequest, request: Request
) -> dict[str, Any]:
    settings = request.app.state.settings
    store = request.app.state.service.dataset_store
    mgr = RecordingSessionManager(settings.data_dir, consent=store.consent)
    try:
        sess = mgr.transition_session(
            session_id, new_status=payload.new_status, note=payload.note
        )
    except SessionError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    return {"session": sess}


@router.post(
    "/dataset/annotations",
    status_code=201,
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Append a human ground-truth annotation or adjudication revision",
)
def add_sample_annotation(payload: AnnotationCreateRequest, request: Request) -> dict[str, Any]:
    settings = request.app.state.settings
    ledger = AnnotationLedger(settings.data_dir)
    try:
        entry = ledger.add_annotation(
            dataset_id=payload.dataset_id,
            sample_id=payload.sample_id,
            annotator_id=payload.annotator_id,
            assigned_label=payload.assigned_label,
            annotation_state=payload.annotation_state,
            truth_source=payload.truth_source,
            confidence_self_report=payload.confidence_self_report,
            notes=payload.notes,
            adjudicated_from_ids=payload.adjudicated_from_ids,
        )
    except AnnotationError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    _get_audit(request).record(
        event_type="dataset_annotation_added",
        outcome="recorded",
        client_host=request.client.host if request.client else None,
        details={
            "dataset_id": entry["dataset_id"],
            "sample_id": entry["sample_id"],
            "annotation_version": entry["annotation_version"],
            "truth_source": entry["truth_source"],
        },
    )
    return {"annotation": entry}


@router.get(
    "/dataset/{dataset_id}/annotations",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Inspect dataset annotation resolution, disagreements, and kappa agreement metrics",
)
def summarize_dataset_annotations(dataset_id: str, request: Request) -> dict[str, Any]:
    settings = request.app.state.settings
    ledger = AnnotationLedger(settings.data_dir)
    try:
        summary = ledger.summarize_dataset(dataset_id)
        summary["agreement"] = ledger.compute_inter_annotator_agreement(dataset_id)
        return summary
    except AnnotationError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc


@router.get(
    "/dataset/{dataset_id}/annotations/{sample_id}/history",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Inspect append-only annotation history for one sample",
)
def get_sample_annotation_history(
    dataset_id: str, sample_id: str, request: Request
) -> dict[str, Any]:
    settings = request.app.state.settings
    ledger = AnnotationLedger(settings.data_dir)
    try:
        history = ledger.get_sample_history(dataset_id, sample_id)
    except (AnnotationError, DatasetError) as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    return {"dataset_id": dataset_id, "sample_id": sample_id, "history": history}


@router.post(
    "/dataset/{dataset_id}/versions",
    status_code=201,
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Publish an immutable, hash-verified dataset version with participant-independent splits",
)
def publish_dataset_version(
    dataset_id: str, payload: DatasetVersionPublishRequest, request: Request
) -> dict[str, Any]:
    settings = request.app.state.settings
    store = request.app.state.service.dataset_store
    vm = DatasetVersionManager(settings.data_dir)
    try:
        version = vm.publish_version(
            store=store,
            dataset_id=dataset_id,
            version_id=payload.version_id,
            data_source=payload.data_source,
            require_annotations=payload.require_annotations,
            split_seed=payload.split_seed,
            train_ratio=payload.train_ratio,
            val_ratio=payload.val_ratio,
            test_ratio=payload.test_ratio,
            near_duplicate_threshold=payload.near_duplicate_threshold,
            require_full_class_coverage=payload.require_full_class_coverage,
        )
    except (VersioningError, DatasetError) as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    _get_audit(request).record(
        event_type="dataset_version_published",
        outcome="published",
        client_host=request.client.host if request.client else None,
        details={
            "dataset_id": dataset_id,
            "dataset_version_id": version["dataset_version_id"],
            "included_sample_count": version["included_sample_count"],
            "excluded_count": version["excluded_count"],
            "manifest_sha256": version["manifest_sha256"],
        },
    )
    return {"version": version}


@router.get(
    "/dataset/{dataset_id}/versions",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="List published dataset versions",
)
def list_dataset_versions(dataset_id: str, request: Request) -> dict[str, Any]:
    vm = DatasetVersionManager(request.app.state.settings.data_dir)
    try:
        return {"dataset_id": dataset_id, "versions": vm.list_versions(dataset_id)}
    except (VersioningError, DatasetError) as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc


@router.get(
    "/dataset/{dataset_id}/versions/{version_id}/verify",
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Verify published dataset version manifest SHA-256, splits, and artifact digests",
)
def verify_dataset_version(dataset_id: str, version_id: str, request: Request) -> dict[str, Any]:
    settings = request.app.state.settings
    store = request.app.state.service.dataset_store
    vm = DatasetVersionManager(settings.data_dir)
    try:
        return vm.verify_version(dataset_id, version_id, store=store, verify_disk_files=True)
    except (VersioningError, DatasetError) as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc


@router.post(
    "/dataset/{dataset_id}/train",
    status_code=201,
    tags=["dataset"],
    dependencies=[Depends(require_operator_access)],
    summary="Train and evaluate a landmark ML model on a local dataset or immutable version",
)
def train_dataset(dataset_id: str, payload: TrainRequest, request: Request) -> dict[str, Any]:
    service = request.app.state.service
    settings = request.app.state.settings
    try:
        service.dataset_store.get_dataset_summary(dataset_id)
        outcome = train_landmark_model(
            settings=settings,
            store=service.dataset_store,
            registry=service.registry,
            dataset_id=dataset_id,
            version_id=payload.version_id,
            min_test_f1=payload.min_test_f1,
            auto_promote=payload.auto_promote,
            seed=payload.seed,
            near_duplicate_threshold=payload.near_duplicate_threshold,
        )
        if outcome.get("auto_promoted"):
            service.refresh_registry()
        _get_audit(request).record(
            event_type="model_trained",
            outcome="validated" if outcome.get("validated") else "rejected_gate",
            client_host=request.client.host if request.client else None,
            details={
                "dataset_id": dataset_id,
                "model_id": outcome["model"]["id"],
                "auto_promoted": outcome.get("auto_promoted"),
            },
        )
        return outcome
    except DatasetError as exc:
        raise ApiError(exc.status_code, exc.code, exc.message) from exc
    except (ValueError, RegistryError) as exc:
        raise InvalidRequest(str(exc)) from exc


@router.post(
    "/models/{model_id}/promote",
    tags=["models"],
    dependencies=[Depends(require_operator_access)],
    summary="Promote a validated model version (refuses unusable/failed models)",
)
def promote_model(model_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.service
    try:
        promoted = service.registry.promote(model_id)
        service.refresh_registry()
    except RegistryError as exc:
        raise InvalidRequest(str(exc)) from exc
    _get_audit(request).record(
        event_type="model_promoted",
        outcome="promoted",
        client_host=request.client.host if request.client else None,
        details={"model_id": promoted.id, "model_family": promoted.model_family},
    )
    return {"promoted": promoted.public_info()}


@router.post(
    "/models/rollback",
    tags=["models"],
    dependencies=[Depends(require_operator_access)],
    summary="Roll back a model family to its prior validated version",
)
def rollback_model(payload: RollbackRequest, request: Request) -> dict[str, Any]:
    service = request.app.state.service
    try:
        rolled = service.registry.rollback(payload.model_family)
        service.refresh_registry()
    except RegistryError as exc:
        raise InvalidRequest(str(exc)) from exc
    _get_audit(request).record(
        event_type="model_rolled_back",
        outcome="rolled_back",
        client_host=request.client.host if request.client else None,
        details={"model_family": payload.model_family, "active_model": rolled.id},
    )
    return {"active": rolled.public_info()}
