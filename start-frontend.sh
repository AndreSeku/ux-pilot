#!/bin/bash
# Start UX Pilot Frontend

cd "$(dirname "$0")/frontend"
echo "Starting UX Pilot frontend on http://localhost:3000"
npm run dev
