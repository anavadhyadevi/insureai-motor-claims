import pandas as pd
d = pd.read_csv("review_output/findings.csv").dropna(subset=["damage_status"])
print(d.groupby(["damage", "damage_status"]).size().unstack(fill_value=0))
print("sent to a person:", d["needs_review"].sum(), "of", len(d))
print(d[d["damage_status"] == "confirmed"][["image", "part", "damage", "damage_confidence"]].to_string(index=False))