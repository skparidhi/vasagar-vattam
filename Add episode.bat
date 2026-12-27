@echo off
rem Opens the window that adds a published episode to vasagar.in
cd /d "%~dp0"
start "" pyw -X utf8 tools\add_episode.py
