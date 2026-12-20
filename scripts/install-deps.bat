@echo off
chcp 65001 >nul
rem Установка зависимостей для запуска ботов, созданных в EmVo TG Bots: Python 3.11+ и aiogram.
rem Для portable-версии (установщик Setup делает то же самое сам). Права администратора не нужны.
setlocal
set "PYVER=3.12.8"
set "PYCMD="

py -3 -c "import sys; sys.exit(0 if sys.version_info>=(3,11) else 1)" >nul 2>&1 && set "PYCMD=py -3"
if not defined PYCMD (
  python -c "import sys; sys.exit(0 if sys.version_info>=(3,11) else 1)" >nul 2>&1 && set "PYCMD=python"
)

if not defined PYCMD (
  echo Python 3.11+ не найден. Скачиваю Python %PYVER% ...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri https://www.python.org/ftp/python/%PYVER%/python-%PYVER%-amd64.exe -OutFile '%TEMP%\emvo-python-setup.exe'"
  if errorlevel 1 goto :fail
  echo Устанавливаю Python ...
  "%TEMP%\emvo-python-setup.exe" /quiet InstallAllUsers=0 PrependPath=1 Include_launcher=1 Include_test=0 Include_doc=0 Shortcuts=0
  if errorlevel 1 goto :fail
  del "%TEMP%\emvo-python-setup.exe" >nul 2>&1
  set "PYCMD=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
)

echo Устанавливаю aiogram ...
"%PYCMD%" -m pip install --upgrade --disable-pip-version-check aiogram 2>nul || %PYCMD% -m pip install --upgrade --disable-pip-version-check aiogram
if errorlevel 1 goto :fail

echo.
echo Готово. Теперь можно запускать ботов: python bot.py
pause
exit /b 0

:fail
echo.
echo Не удалось установить автоматически. Установите Python с https://www.python.org/downloads/
echo (отметьте "Add python.exe to PATH"), затем выполните: pip install aiogram
pause
exit /b 1
