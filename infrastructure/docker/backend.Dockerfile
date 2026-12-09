# Django API + notifications worker (same image, different command).
FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

COPY backend/requirements.txt .
RUN pip install -r requirements.txt

RUN useradd --system --uid 10001 --home /app app \
    && mkdir -p /app/media \
    && chown app:app /app/media

COPY --chown=app:app backend/ .
COPY --chmod=0755 infrastructure/docker/backend-entrypoint.sh /usr/local/bin/entrypoint

USER app
EXPOSE 8000

ENTRYPOINT ["entrypoint"]
CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3", "--timeout", "60", "--access-logfile", "-"]
