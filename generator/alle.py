"""Baut alle Fächer neu: führt jedes Fach-Skript in diesem Ordner aus.
Aufruf im Ordner generator/:  python3 alle.py"""
import glob, os, subprocess, sys
HIER = os.path.dirname(os.path.abspath(__file__))
NICHT = {'common.py', 'schemata.py', 'alle.py', 'neues_fach_vorlage.py', 'termine.py'}
fehler = 0
for p in sorted(glob.glob(os.path.join(HIER, '*.py'))):
    if os.path.basename(p) in NICHT:
        continue
    print('==', os.path.basename(p))
    fehler += subprocess.call([sys.executable, p], cwd=HIER) != 0
sys.exit(1 if fehler else 0)
