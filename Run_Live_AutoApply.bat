@echo off
title AI Apply Assistant - Live Desktop Browser Launcher
cd /d "c:\Users\sreer\Desktop\ai-apply-assistant"

echo ====================================================================
echo 🌐 LAUNCHING LIVE DESKTOP MICROSOFT EDGE AUTO-FILL AGENT...
echo ====================================================================

python backend/run_edge_gui_standalone.py scratch/test_input.json scratch/test_output.json

echo.
echo ====================================================================
echo ⏸️ Form filling complete! Review your application in Microsoft Edge.
echo ====================================================================
pause
