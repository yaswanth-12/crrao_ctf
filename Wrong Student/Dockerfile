FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN python -c "from app import init_db; init_db()"

EXPOSE 5002

CMD ["gunicorn", "-b", "0.0.0.0:5002", "-w", "4", "app:app"]