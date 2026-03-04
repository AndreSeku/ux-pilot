#!/bin/bash
# Start UX Pilot Backend

cd "$(dirname "$0")/backend"

if [ ! -d "venv" ]; then
  echo "Creating Python virtual environment..."
  python3 -m venv venv
  source venv/bin/activate
  pip install -r requirements.txt
else
  source venv/bin/activate
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  echo "No .env found, copying .env.example..."
  cp .env.example .env
  echo "Please edit backend/.env and set your API key!"
fi

echo "Starting uxiiimon backend on http://localhost:8000"
python main.py
