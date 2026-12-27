# test_nasa.py - a tiny test: download the NASA planet-host list and look at it.

from astroquery.ipac.nexsci.nasa_exoplanet_archive import NasaExoplanetArchive

# "pscomppars" = one row per confirmed planet, with the best-known values.
# We ask only for the columns we need. If one name is wrong, we get an error
# that tells us exactly which one.
table = NasaExoplanetArchive.query_criteria(
    table="pscomppars",
    select="pl_name,hostname,sy_pnum,sy_dist,ra,dec,gaia_dr3_id",
)
planets = table.to_pandas()

print("Confirmed planets downloaded:", len(planets))
print("Different host stars:", planets["hostname"].nunique())
print()
print(planets.head(10))
print()
print("Host stars closer than 100 light-years (sy_dist < 30.66 pc):",
      planets[planets["sy_dist"] < 30.66]["hostname"].nunique())