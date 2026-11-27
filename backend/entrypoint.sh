#!/bin/sh
set -e

echo "Applying Django database migrations..."
python manage.py makemigrations --noinput || true
python manage.py migrate --noinput

exec "$@"
