# match_test.py - given a birth date, find the stars whose light left
# around the day you were born.

import json
from datetime import date, datetime, timedelta

DAYS_PER_YEAR = 365.25        # one light-year = distance light travels in this many days
WINDOW_LY = 0.5               # we accept stars within +/- 0.5 light-years of your age

# Load the star file we made yesterday.
with open("data/stars.json", encoding="utf-8") as f:
    stars = json.load(f)

# Ask for a birth date.
text = input("Birth date (YYYY-MM-DD), e.g. 2003-03-15: ").strip() or "2003-03-15"
birth = datetime.strptime(text, "%Y-%m-%d").date()

# Today's date is read live from this computer, never typed in.
today = date.today()

# Age in years. Light travels 1 light-year per year, so this is also
# the distance (in light-years) that light has travelled since your birth.
age_ly = (today - birth).days / DAYS_PER_YEAR
print(f"\nToday is {today}. Your age: {age_ly:.2f} years = {age_ly:.2f} light-years")

# Keep only the stars in the window around that distance.
found = [s for s in stars if abs(s["distance_ly"] - age_ly) <= WINDOW_LY]
found.sort(key=lambda s: s["distance_ly"])
print(f"Stars between {age_ly - WINDOW_LY:.2f} and {age_ly + WINDOW_LY:.2f} light-years: {len(found)}\n")

# For each star, work out the day its light left, and show it.
for s in found:
    left = today - timedelta(days=s["distance_ly"] * DAYS_PER_YEAR)
    diff_days = (left - birth).days            # negative = before your birth
    planets = f'{s["n_planets"]} planet(s)' if s["n_planets"] else "no known planets"
    print(f'{s["name"]:<28} {s["distance_ly"]:7.2f} ly  light left {left}  '
          f'({diff_days:+d} days from birthday)  {planets}')