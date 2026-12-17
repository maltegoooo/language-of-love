@echo off
cd /d "%~dp0"
echo.
echo  Language_of_Love - starting on your local network
echo  Keep this window open while you use the phone.
echo.
echo  Open one of these on your phone (same Wi-Fi):
powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' } | ForEach-Object { Write-Host ('   http://' + $_.IPAddress + ':5173') }"
echo.
echo  Windows may ask to allow Python through the firewall - click Allow.
echo.
python -m http.server 5173 --bind 0.0.0.0
