# Runs on a laptop (amd64) or a Raspberry Pi (arm64) without changes.
FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY simulator.py .

# Run as a non-root user
RUN useradd --create-home sensor
USER sensor

CMD ["python", "-u", "simulator.py"]
