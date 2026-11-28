import json, os, re, glob, sys
HIER=os.path.dirname(os.path.abspath(__file__))
# Gemeinsame Werkzeuge für alle Fach-Skripte im Ordner generator/.
# Ausgabe: daten/ der App neben diesem Ordner (anderer Ordner mit FB_DATEN=…).
# Rohunterlagen (Mitschriften, Skripten, Fotos) gehören nicht ins Repository, siehe README.md.
OUT=os.environ.get('FB_DATEN') or os.path.join(HIER,'..','daten')+os.sep
INHALT=os.path.join(HIER,'inhalt')

def lade_ergaenzung(praefix):
    """Liest inhalt/<praefix>*.txt. Format je Karte:
    @<id>
    F: neue Frage (optional)
    A: Musterantwort, weitere Zeilen gehören dazu (Markdown)
    K: richtige Auswahlantwort (ganzer Satz)
    X: Falle (ganzer Satz, falsch im Detail), mehrfach
    S: Stufe 1–5 (optional)
    V: IDs verwandter Karten, die nie als falsche Antwort erscheinen sollen"""
    daten={}
    for pfad in sorted(glob.glob(os.path.join(INHALT,praefix+'*.txt'))):
        akt=None; feld=None
        for zeile in open(pfad,encoding='utf-8').read().split('\n'):
            if zeile.startswith('@'):
                akt=daten.setdefault(zeile[1:].strip(),{}); feld=None; continue
            if akt is None: continue
            m=re.match(r'^([FAKXSTV]):\s?(.*)$',zeile)
            if m:
                tag,text=m.groups(); feld=None
                if tag=='X': akt.setdefault('fallen',[]).append(text.strip())
                elif tag=='A': akt['antwort']=text; feld='antwort'
                elif tag=='K': akt['kurz']=text.strip()
                elif tag=='F': akt['frage']=text.strip()
                elif tag=='T': akt['thema']=text.strip()
                elif tag=='S': akt['stufe']=int(text)
                elif tag=='V': akt.setdefault('verwandt',[]).extend(re.split(r'[\s,]+',text.strip()))
            elif feld=='antwort':
                akt['antwort']+='\n'+zeile
    for v in daten.values():
        if 'antwort' in v: v['antwort']=v['antwort'].strip()
    return daten

def pruefe(karten):
    """Warnt bei fehlenden oder auffälligen Auswahlantworten.
    Die richtige Antwort darf nicht an der Länge erkennbar sein: mindestens zwei
    Fallen sollen etwa so lang sein wie kurz (ab 90 %)."""
    laengste=0; n=0
    for k in karten:
        if not k.get('kurz'): print('  ohne kurz:',k['id']); continue
        fl=k.get('fallen',[])
        if len(fl)<4: print('  zu wenige Fallen:',k['id'],len(fl))
        lk=len(k['kurz']); n+=1
        for f in fl:
            if not re.search(r'[.!?]$',f): print('  Falle ohne Satzende:',k['id'],f[:60])
            if len(f)>lk*1.6+30 or len(f)<lk*0.5-20: print('  Länge auffällig:',k['id'],lk,len(f),f[:50])
        if fl and lk>max(len(f) for f in fl): laengste+=1
        if sum(1 for f in fl if len(f)>=lk*0.9)<2: print('  kurz verrät sich durch Länge:',k['id'],lk,sorted(len(f) for f in fl))
        if not re.search(r'[.!?]$',k['kurz']): print('  kurz ohne Satzende:',k['id'])
        if k['kurz'] in fl: print('  kurz unter den Fallen:',k['id'])
    if n: print('  richtige Antwort ist die längste: %d von %d (Ziel unter 30 %%)'%(laengste,n))

def pruefe_ids(praefix, karten):
    """Schützt den Lernstand, der an den IDs hängt: Eine vergebene ID behält immer ihre Grundfrage.
    Neue Fragen daher nur hinten anhängen; eine eingeschobene Frage würde alle folgenden IDs verschieben."""
    pfad=os.path.join(HIER,'ids.json')
    alle=json.load(open(pfad,encoding='utf-8')) if os.path.exists(pfad) else {}
    bekannt=alle.get(praefix,{})
    anders=[k['id'] for k in karten if k['id'] in bekannt and bekannt[k['id']]!=k['frage']]
    if anders and not os.environ.get('FB_IDS_NEU'):
        sys.exit('Abbruch, nichts geschrieben: Grundfrage geändert bei '+', '.join(anders[:8])+
                 (' …' if len(anders)>8 else '')+'. Verschobene IDs? Gewollte Änderung mit FB_IDS_NEU=1 bestätigen.')
    bekannt.update({k['id']:k['frage'] for k in karten})
    alle[praefix]=dict(sorted(bekannt.items()))
    json.dump(dict(sorted(alle.items())),open(pfad,'w',encoding='utf-8'),ensure_ascii=False,indent=1)

def schreibe(datei, fach, karten, praefix, schemata=None):
    """Schreibt daten/<datei>. fach: dict mit id, name, untertitel, farbe, pruefung, hinweis.
    karten: Liste aus k(...). schemata: optionale Liste von Schema-IDs aus generator/schemata/."""
    for i,k in enumerate(karten,1):
        k.setdefault('id', f'{praefix}-{i:03d}')
    pruefe_ids(praefix, karten)
    erg=lade_ergaenzung(praefix)
    ids={k['id'] for k in karten}
    for x in erg:
        if x not in ids: print('  unbekannte ID in Ergänzung:',x)
    for k in karten:
        if k['id'] in erg: k.update(erg[k['id']])
    # Feldreihenfolge vereinheitlichen
    ordnung=['id','thema','frage','antwort','kurz','fallen','verwandt','stufe','pruefungsfrage','quelle','datum']
    karten=[{f:k[f] for f in ordnung if f in k} for k in karten]
    fach=dict(fach); fach['karten']=karten
    if schemata:
        from schemata import lade_schemata
        fach['schemata']=lade_schemata(schemata)
    txt='/* Fächerbündel – '+fach['name']+'. Karten-Felder: id, thema, frage, antwort (Markdown), kurz (richtige Auswahlantwort), fallen (falsche Auswahlantworten), verwandt (nie als falsche Antwort zeigen), stufe 1–5, pruefungsfrage, quelle. Diese Datei wird vom Generator geschrieben, nicht von Hand ändern. */\nFB.fach('+json.dumps(fach,ensure_ascii=False,indent=1)+');\n'
    open(OUT+datei,'w',encoding='utf-8').write(txt)
    mit=sum(1 for k in karten if k.get('kurz'))
    print(datei,len(karten),'Karten,',mit,'mit Auswahlantworten')
    pruefe([k for k in karten if k['id'] in erg])
