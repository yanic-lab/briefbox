FROM python:3.12-alpine

LABEL org.opencontainers.image.title="BriefBox" \
      org.opencontainers.image.description="Personal Intelligence Center & NetNewsWire-inspired 3-pane RSS reader (Standalone + Glance integration)" \
      org.opencontainers.image.source="https://github.com/yanic-lab/briefbox" \
      org.opencontainers.image.licenses="AGPL-3.0-only"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    EDITION=community \
    PORT=8092 \
    CONFIG_DIR=/app/config \
    DATA_DIR=/app/data

WORKDIR /app

COPY app/ /app/

VOLUME ["/app/config", "/app/data"]
EXPOSE 8092

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8092/health', timeout=3)" || exit 1

ENTRYPOINT ["python3", "-u", "/app/briefbox_service.py"]
