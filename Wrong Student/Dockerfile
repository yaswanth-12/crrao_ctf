FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Build the (fresh) sqlite database at image build time so every
# container instance starts from the same known state.
RUN python -c "from app import init_db; init_db()"

EXPOSE 5000

CMD ["python", "app.py"]
