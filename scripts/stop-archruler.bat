@echo off
chcp 65001 >nul
set "PID="
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /R /C:"127.0.0.1:4173 .*LISTENING" /C:"0.0.0.0:4173 .*LISTENING"') do set "PID=%%p"
if not defined PID (
  echo ArchRuler çalışmıyor.
  goto :eof
)
tasklist /FI "PID eq %PID%" /NH | findstr /I /B "node.exe" >nul
if errorlevel 1 (
  echo 4173 portu node dışı bir süreçte, dokunulmadı.
  goto :eof
)
taskkill /PID %PID% /F
