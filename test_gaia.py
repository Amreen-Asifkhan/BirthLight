# test_gaia.py - a tiny test: ask Gaia for the 10 nearest stars to the Sun.

import pandas as pd
from astroquery.gaia import Gaia

# This is an ADQL query (like SQL, a way of asking a database a question).
# We keep only stars with a big parallax (so they are close) and a
# trustworthy measurement (parallax_over_error > 10).
query = """
SELECT TOP 10
    source_id, ra, dec, parallax, parallax_error, phot_g_mean_mag
FROM gaiadr3.gaia_source
WHERE parallax > 200
  AND parallax_over_error > 10
ORDER BY parallax DESC
"""

print("Asking the Gaia archive... (this can take 10-30 seconds)")
job = Gaia.launch_job(query)
stars = job.get_results().to_pandas()

# Parallax is in milli-arcseconds (mas).
# distance in light-years = 3261.56 / parallax in mas
stars["distance_ly"] = 3261.56 / stars["parallax"]

pd.set_option("display.width", 200)
print(stars[["source_id", "parallax", "distance_ly", "phot_g_mean_mag"]])