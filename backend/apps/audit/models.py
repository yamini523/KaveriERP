from django.conf import settings
from django.db import models


class AuditLog(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    username = models.CharField(max_length=150)
    user_role = models.CharField(max_length=40, blank=True, default="")
    action = models.CharField(max_length=100, db_index=True)
    entity_type = models.CharField(max_length=80, db_index=True)
    entity_id = models.BigIntegerField(null=True, blank=True)
    entity_ref = models.CharField(max_length=120, blank=True, default="")
    old_values = models.JSONField(default=dict, blank=True)
    new_values = models.JSONField(default=dict, blank=True)
    ip_address = models.CharField(max_length=64, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "audit_log"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"[{self.created_at}] {self.username} -> {self.action} ({self.entity_type} {self.entity_ref})"
