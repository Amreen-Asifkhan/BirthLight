# count_test.py - how many stars does each age give?

import json

WINDOW_LY = 0.5

with open("data/stars.json", encoding="utf-8") as f:
    stars = json.load(f)

print("Age (years) | stars in window | of those, with planets")
print("-" * 52)
for age in [16, 18, 20, 25, 30, 35, 40, 50, 60, 70, 80, 90, 99]:
    found = [s for s in stars if abs(s["distance_ly"] - age) <= WINDOW_LY]
    with_planets = sum(1 for s in found if s["n_planets"] > 0)
    print(f"{age:>11} | {len(found):>15} | {with_planets:>6}")