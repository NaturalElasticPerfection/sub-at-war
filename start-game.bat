@echo off
title Sub at War - local server
cd /d "%~dp0"
start "" http://localhost:8080
node server.js
pause
