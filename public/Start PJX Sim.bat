@echo off
rem Double-click to run PJX Sim on Windows. Keep the window open while you use the app; close it to stop.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve-windows.ps1"
if errorlevel 1 pause
