FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DJANGO_SETTINGS_MODULE=config.settings
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home --uid 10001 welth && install -d -m 700 -o welth /data /app/staticfiles
COPY --chown=welth:welth . ./
USER welth
RUN APP_MODE=offline SQLITE_PATH=/tmp/build.sqlite3 DJANGO_SECRET_KEY=$(python -c 'import secrets;print(secrets.token_urlsafe(60))') python manage.py collectstatic --noinput
EXPOSE 8000
CMD ["gunicorn", "-c", "config/gunicorn.py", "config.wsgi:application"]
