from django.urls import path
from .views import ReportView

urlpatterns = [
    path("<str:report_key>/", ReportView.as_view(), name="erp-report"),
]
