@echo off
setlocal enabledelayedexpansion

set "DB_SOURCE=D:\www\wechat-mp-rpa\workspace\private-web.sqlite"
set "DB_BACKUP=D:\www\shared\database-backup\private-web-%date:~0,4%%date:~5,2%%date:~8,2%.sqlite"
set "GIT_DIR=D:\www\shared"

REM 备份 SQLite 数据库
if exist "%DB_SOURCE%" (
    copy /Y "%DB_SOURCE%" "%DB_BACKUP%" >nul
    echo Database backed up to %DB_BACKUP%
)

REM Git 提交推送
cd /d "%GIT_DIR%"
git add -A
git diff --quiet --cached && GIT_CHANGES=0 || set GIT_CHANGES=1
if %GIT_CHANGES%==1 (
    git commit -m "Auto backup %date% %time%"
    git push origin master
    echo Git pushed
) else (
    echo No git changes
)
