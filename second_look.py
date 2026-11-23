import pandas as pd
d = pd.read_csv("review_output/findings.csv")
s = d[d["note"].fillna("").str.contains("zoomed second look")]
print(s[["image", "part", "damage", "confidence"]].to_string(index=False))
print(len(s), "findings came from the second look")