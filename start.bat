@echo off
cd /d "%~dp0"
if not exist .env.local call npm run setup-env
if not exist .next call npm run build
start "" http://localhost:3000
call npm start
