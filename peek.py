import json, sys
nb = json.load(open(sys.argv[1], encoding="utf-8"))
words = ("qwen", "groq", "model_name", "gsk_")
for i, c in enumerate(nb["cells"]):
    t = "".join(c.get("source", []))
    if any(w in t.lower() for w in words):
        t = "".join(l if "gsk_" not in l else "[KEY LINE HIDDEN]\n" for l in t.splitlines(True))
        print(f"--- cell {i} | outputs saved: {bool(c.get('outputs'))}")
        print(t[:500])