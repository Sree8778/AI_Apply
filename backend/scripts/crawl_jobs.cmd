@echo off
rem Refreshes the local job index (python -m job_index crawl).
rem Run by the "EzMatch Job Index Crawl" Windows scheduled task every 6 hours;
rem safe to run by hand. Output goes to backend\data\crawl.log.
setlocal
cd /d "%~dp0.."
if not exist data mkdir data
rem Keep the log small: roll it over past ~5 MB.
for %%F in (data\crawl.log) do if %%~zF GTR 5000000 move /y data\crawl.log data\crawl.log.old >nul
set PYTHONIOENCODING=utf-8
echo ==== %date% %time% >> data\crawl.log
.venv\Scripts\python.exe -m job_index crawl --stale-hours 5 >> data\crawl.log 2>&1
echo exit %errorlevel% >> data\crawl.log
