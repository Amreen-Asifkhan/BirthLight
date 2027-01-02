# Birthlight

*The light that left a star the day you were born is reaching you tonight.

Live site:  https://amreen-asifkhan.github.io/BirthLight/

## What it does

Enter your birth date and Birthlight finds real stars whose distance in light-years matches your age. Their light left them around the day you were born. Open a star to see its type, distance, known planets and the date its light set off, then download a birthday star card with your own photo.

## How it works

- Light travels one light-year per year, so your age in years is a distance in light-years.
- Distance in light-years = 3261.56 / Gaia parallax (in milliarcseconds).
- The date a star's light left = today minus its distance in years.
- Stars within ±0.5 light-years of your age are shown. If there are too few, the window widens up to ±2.

## Data and credits

- Stars: ESA Gaia Data Release 3. *This work has made use of data from the European Space Agency (ESA) mission Gaia (https://www.cosmos.esa.int/gaia), processed by the Gaia Data Processing and Analysis Consortium (DPAC, https://www.cosmos.esa.int/web/gaia/dpac/consortium).* Credit: ESA/Gaia/DPAC.
- **Planets:** NASA Exoplanet Archive. *This research has made use of the NASA Exoplanet Archive, which is operated by the California Institute of Technology, under contract with the National Aeronautics and Space Administration under the Exoplanet Exploration Program.*

This is an independent project, not affiliated with or endorsed by ESA or NASA.

## Limitations

- Only stars with good Gaia measurements are included, so some very bright stars (for example Alpha Centauri A and B, and Sirius) are missing.
- Some planet hosts are not matched to a star, so a few planets are missing.
- Each date is approximate: distances have error margins, and the search window is half a light-year either side of your age.
- Star types are estimated from colour, and the star pictures are artist's impressions.
- Zero planets means none confirmed yet. Only planet hosts have names; other stars show their Gaia number.

## Run it locally

Serve the folder with `python -m http.server 8000` and open http://localhost:8000. To rebuild the data, run `pip install -r requirements.txt` and then `python fetch_data.py`.

