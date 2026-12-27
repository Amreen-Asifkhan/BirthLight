# fetch_data.py
# Downloads nearby stars (Gaia) and planet hosts (NASA), matches them,
# and saves one small clean file for the website: data/stars.json

import os
import numpy as np
import pandas as pd
from astropy import units as u
from astropy.coordinates import SkyCoord
from astroquery.gaia import Gaia
from astroquery.ipac.nexsci.nasa_exoplanet_archive import NasaExoplanetArchive

LY_PER_PC = 3.26156                      # 1 parsec = 3.26156 light-years
MAX_DISTANCE_LY = 100
MIN_PARALLAX_MAS = 3261.56 / MAX_DISTANCE_LY
SKY_TOLERANCE_ARCSEC = 300               # generous: nearby stars move fast

os.makedirs("data", exist_ok=True)

# ---------------------------------------------------------------
# PART 1: stars from Gaia (skipped if we already downloaded them)
# ---------------------------------------------------------------
GAIA_FILE = "data/gaia_stars.csv"
if os.path.exists(GAIA_FILE):
    print("Found saved Gaia file, skipping download.")
    stars = pd.read_csv(GAIA_FILE)
else:
    query = f"""
    SELECT source_id, ra, dec, parallax, parallax_error,
           pmra, pmdec, phot_g_mean_mag, bp_rp, ruwe
    FROM gaiadr3.gaia_source
    WHERE parallax >= {MIN_PARALLAX_MAS}
      AND parallax_over_error > 10
      AND ruwe < 1.4
    """
    print("Asking Gaia for stars within 100 light-years (30-90 seconds)...")
    stars = Gaia.launch_job_async(query).get_results().to_pandas()
    stars.to_csv(GAIA_FILE, index=False)

# Parallax (mas) -> distance (light-years), plus its error margin.
stars["distance_ly"] = 3261.56 / stars["parallax"]
stars["distance_err_ly"] = stars["distance_ly"] * stars["parallax_error"] / stars["parallax"]
# Keep the Gaia ID as TEXT: JavaScript cannot store such big numbers exactly.
stars["source_id_str"] = stars["source_id"].astype(str)
print(f"Gaia stars: {len(stars)}")

# ---------------------------------------------------------------
# PART 2: planets from NASA (also saved after the first download)
# ---------------------------------------------------------------
NASA_FILE = "data/nasa_planets.csv"
if os.path.exists(NASA_FILE):
    print("Found saved NASA file, skipping download.")
    planets = pd.read_csv(NASA_FILE)
else:
    print("Downloading NASA confirmed planets...")
    table = NasaExoplanetArchive.query_criteria(
        table="pscomppars",
        select="pl_name,hostname,sy_pnum,sy_dist,ra,dec,gaia_dr3_id",
    )
    planets = table.to_pandas()
    planets.to_csv(NASA_FILE, index=False)

# Use the numeric sky-position columns we saw in the test.
ra_col = "sky_coord.ra" if "sky_coord.ra" in planets.columns else "ra"
dec_col = "sky_coord.dec" if "sky_coord.dec" in planets.columns else "dec"
planets = planets.rename(columns={ra_col: "host_ra", dec_col: "host_dec"})

# Keep only planet hosts that are near enough (with a small safety margin).
planets["host_dist_ly"] = planets["sy_dist"] * LY_PER_PC
planets = planets[planets["host_dist_ly"] < MAX_DISTANCE_LY + 15]

# NASA has one row per planet. Make it one row per host star.
hosts = planets.groupby("hostname").agg(
    host_ra=("host_ra", "first"),
    host_dec=("host_dec", "first"),
    host_dist_ly=("host_dist_ly", "first"),
    n_planets=("sy_pnum", "max"),
    planet_names=("pl_name", lambda s: "; ".join(s)),
    gaia_dr3_id=("gaia_dr3_id", "first"),
).reset_index()
print(f"NASA planet hosts within about 100 light-years: {len(hosts)}")

# ---------------------------------------------------------------
# PART 3: match planet hosts to Gaia stars
# ---------------------------------------------------------------
# 3a) Exact match by Gaia ID (take the digits at the end of "Gaia DR3 123...").
hosts["gaia_id"] = hosts["gaia_dr3_id"].astype(str).str.extract(r"(\d+)\s*$")[0]
id_to_row = dict(zip(stars["source_id_str"], stars.index))
hosts["star_index"] = hosts["gaia_id"].map(id_to_row)
matched_by_id = int(hosts["star_index"].notna().sum())

# 3b) For the rest: match by sky position, and double-check the distance.
star_sky = SkyCoord(stars["ra"].values * u.deg, stars["dec"].values * u.deg)
matched_by_position = 0
todo = hosts[hosts["star_index"].isna() & hosts["host_ra"].notna()]
for i, row in todo.iterrows():
    host_sky = SkyCoord(row["host_ra"] * u.deg, row["host_dec"] * u.deg)
    sep = host_sky.separation(star_sky).arcsec          # distance to every star
    close = np.where(sep < SKY_TOLERANCE_ARCSEC)[0]      # generous circle
    if len(close) == 0:
        continue
    # Among the close ones, pick the star whose distance agrees best.
    diff = np.abs(stars["distance_ly"].values[close] - row["host_dist_ly"])
    allowed = max(1.0, 0.05 * row["host_dist_ly"])        # 1 ly or 5%
    if diff.min() < allowed:
        hosts.loc[i, "star_index"] = close[np.argmin(diff)]
        matched_by_position += 1

print(f"Matched by Gaia ID: {matched_by_id}")
print(f"Matched by sky position: {matched_by_position}")

# Attach the planet info to the star table.
matched = hosts.dropna(subset=["star_index"]).copy()
matched["star_index"] = matched["star_index"].astype(int)
by_star = matched.groupby("star_index").agg(
    host_name=("hostname", "first"),
    n_planets=("n_planets", "sum"),
    planet_names=("planet_names", lambda s: "; ".join(s)),
)
stars = stars.join(by_star)
stars["n_planets"] = stars["n_planets"].fillna(0).astype(int)
stars["planet_names"] = stars["planet_names"].fillna("")
stars["name"] = stars["host_name"].fillna("Gaia " + stars["source_id_str"])

# ---------------------------------------------------------------
# PART 4: save one small clean file for the website
# ---------------------------------------------------------------
out = pd.DataFrame({
    "id": stars["source_id_str"],
    "name": stars["name"],
    "ra": stars["ra"].round(5),
    "dec": stars["dec"].round(5),
    "distance_ly": stars["distance_ly"].round(3),
    "distance_err_ly": stars["distance_err_ly"].round(4),
    "g_mag": stars["phot_g_mean_mag"].round(2),
    "bp_rp": stars["bp_rp"].round(3),
    "n_planets": stars["n_planets"],
    "planets": stars["planet_names"],
}).sort_values("distance_ly")

out.to_json("data/stars.json", orient="records")
size_kb = os.path.getsize("data/stars.json") / 1024
print(f"Saved data/stars.json ({len(out)} stars, {size_kb:.0f} KB)")
print(f"Stars with known planets: {(out['n_planets'] > 0).sum()}")
print()
print(out[out["n_planets"] > 0][["name", "distance_ly", "n_planets"]].head(8))