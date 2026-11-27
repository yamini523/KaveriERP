from decimal import Decimal
from .models import AuditLog


def _json_safe(data):
    if data is None:
        return {}
    if isinstance(data, dict):
        return {k: _json_safe(v) for k, v in data.items()}
    if isinstance(data, (list, tuple)):
        return [_json_safe(v) for v in data]
    if isinstance(data, Decimal):
        return str(data)
    return data


def record_audit_log(
    *,
    user,
    action: str,
    entity_type: str,
    entity_id=None,
    entity_ref: str = "",
    old_values=None,
    new_values=None,
    ip_address: str = "",
):
    username = getattr(user, "username", "system") if user else "system"
    user_role = getattr(user, "role", "SYSTEM") if user else "SYSTEM"
    user_obj = user if getattr(user, "is_authenticated", False) else None

    return AuditLog.objects.create(
        user=user_obj,
        username=username,
        user_role=user_role,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        entity_ref=entity_ref,
        old_values=_json_safe(old_values),
        new_values=_json_safe(new_values),
        ip_address=ip_address,
    )
