@echo off
setlocal
cd /d "%~dp0"

where py >nul 2>nul
if errorlevel 1 goto try_python
py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if errorlevel 1 goto try_python
py -3 park.py %*
goto finished

:try_python
where python >nul 2>nul
if errorlevel 1 goto missing_python
python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if errorlevel 1 goto missing_python
python park.py %*
goto finished

:missing_python
echo Pocket Park needs Python 3.10 or later. Get Python at https://www.python.org/downloads/windows/
echo.
pause
exit /b 1

:finished
if not errorlevel 1 exit /b 0
echo.
pause
exit /b 1
