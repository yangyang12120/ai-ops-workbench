FROM python:3.12-slim

WORKDIR /app

COPY . /app

EXPOSE 8765

CMD ["sh", "-c", "python tools/build_dashboard.py --root /app && python -m http.server 8765 --bind 0.0.0.0 --directory /app"]
