@echo off
setlocal
cd /d "%~dp0"
set "DEOBF_PYTHON=python"
python --version >nul 2>&1
if errorlevel 1 set "DEOBF_PYTHON=py -3"
%DEOBF_PYTHON% --version >nul 2>&1
if errorlevel 1 goto missing_python
%DEOBF_PYTHON% -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1
if errorlevel 1 goto missing_python
%DEOBF_PYTHON% -c "import lupa.lua54, luaparser" >nul 2>&1
if errorlevel 1 (
 echo Installing dependencies...
 %DEOBF_PYTHON% -m pip install -r "%~dp0requirements.txt"
 if errorlevel 1 goto install_failed
)
%DEOBF_PYTHON% "%~dp0deobf.py" %*
set "DEOBF_RESULT=%errorlevel%"
if not "%DEOBF_RESULT%"=="0" pause
exit /b %DEOBF_RESULT%
:missing_python
echo Python 3.10 or newer is required. Install Python and run this file again.
pause
exit /b 1
:install_failed
echo Could not install the dependencies. See the error above.
pause
exit /b 1
