"""Switch a screen to the dark colorway: theme import -> dark, light hex tints -> dark ones. Usage: python3 tools/darken.py file..."""
import re, sys
MAP = {
  "'#e9f6ef'": "'#123322'", "'#e7f6ee'": "'#123322'", "'#e5f3ec'": "'#123322'", "'#cfe8da'": "'#1d4a33'", "'#e7f6ec'": "'#123322'",
  "'#fdecea'": "'#2a1715'", "'#fff7f6'": "'#2a1715'", "'#fff3da'": "'#2a2110'", "'#f1c7c3'": "'#5a2622'", "'#f4c9c5'": "'#5a2622'",
  "'#eef0f4'": "'#1a1d24'", "'#eceef3'": "'#191c24'", "'#e9ebf1'": "'#191c24'", "'#e8eaf0'": "'#1a1d24'", "'#e6e8ef'": "'#191c24'",
  "'#e3e6ee'": "'#191c24'", "'#dfe2ea'": "'#262a34'", "'#d5d9e3'": "'#262a34'", "'#c9ced9'": "'#3a3f4d'", "'#cfcbc2'": "'#3a3f4d'",
  "'#e7e3da'": "'#1a1d24'", "'#dcd9d1'": "'#1a1d24'", "'#e2ded4'": "'#1a1d24'", "'#f5f6f9'": "'#0e1015'", "'#f3f4f8'": "'#000000'",
  "'#eef1f8'": "'#1a1d24'", "'#f7f8fb'": "'#0e1015'", "'#fafbfc'": "'#0e1015'", "'#f0f2f6'": "'#1a1d24'", "'#edf0f5'": "'#1a1d24'",
  "'#141c33'": "'#ffffff'", "'#141c3366'": "'#ffffff55'", "'#8a5a00'": "'#f5c542'", "'#b9b4a8'": "'#3b4050'", "'#d9d5cb'": "'#262a34'",
  "'rgba(10,14,30,0.45)'": "'rgba(0,0,0,0.65)'", "'#cfd4de'": "'#3a3f4d'", "'#f1f3f7'": "'#0e1015'", "'#fdeceb'": "'#2a1715'", "'#fdf3dc'": "'#2a2110'", "'#cfe9db'": "'#1d4a33'", "'#12804f'": "'#2fd17f'", "'#d0362f'": "'#ff5a4f'",
}
for p in sys.argv[1:]:
    s = open(p).read()
    s = re.sub(r"'rgba\((?:27,36,64|20,28,51),\s*(0?\.\d+)\)'", lambda m: f"'rgba(255,255,255,{min(0.75, float(m.group(1)))})'", s)
    s = re.sub(r"from '((?:\.\./)+)(src/)?lib/theme'", lambda m: f"from '{m.group(1)}{m.group(2) or ''}lib/dark'", s)
    for a, b in MAP.items():
        s = s.replace(a, b).replace(a.replace("'", '"'), b.replace("'", '"'))
    open(p, 'w').write(s)
    bad = re.findall(r".*backgroundColor: (?:C|E)\.ink.*", s)
    print(p, 'ink-bg lines:', len(bad))
    for b in bad: print('   ', b.strip()[:140])
