"""Pure-logic checks that do not require Earth Engine credentials."""

import unittest
from datetime import date

from app import anomaly, dates, geo


class DateTests(unittest.TestCase):
    def test_months_in_range(self):
        self.assertEqual(
            dates.months_in_range(date(2025, 11, 20), date(2026, 2, 4)),
            [1, 2, 11, 12],
        )

    def test_compare_months_uses_same_months_each_year(self):
        pairs = dates.compare_months(date(2024, 6, 1), date(2024, 9, 30))
        self.assertTrue(all(month in (6, 7, 8, 9) for _, month in pairs))
        self.assertIn((2022, 7), pairs)

    def test_compare_months_can_limit_history_for_large_areas(self):
        pairs = dates.compare_months(
            date(2025, 6, 1), date(2025, 9, 30), max_previous_years=1
        )
        years = {year for year, _ in pairs}
        self.assertIn(2025, years)
        self.assertIn(2024, years)
        self.assertNotIn(2023, years)
        self.assertTrue(all(month in (6, 7, 8, 9) for _, month in pairs))

    def test_partial_month(self):
        self.assertTrue(dates.is_partial_month(2025, 9, date(2025, 9, 15)))
        self.assertFalse(dates.is_partial_month(2025, 9, date(2025, 9, 30)))

    def test_clamp_to_sentinel_start(self):
        start, end, notes = dates.clamp_range(date(2010, 1, 1), date(2018, 1, 1))
        self.assertEqual(start, date(2017, 1, 1))
        self.assertTrue(notes)


class GeometryTests(unittest.TestCase):
    def test_area_and_centroid(self):
        geometry = {
            "type": "Polygon",
            "coordinates": [
                [
                    [78.4, 17.3],
                    [78.5, 17.3],
                    [78.5, 17.4],
                    [78.4, 17.4],
                    [78.4, 17.3],
                ]
            ],
        }
        area = geo.approximate_area_ha(geometry)
        self.assertGreater(area, 9_000)
        self.assertLess(area, 14_000)
        lon, lat = geo.centroid_latlon(geometry)
        self.assertAlmostEqual(lon, 78.45, places=3)
        self.assertAlmostEqual(lat, 17.35, places=3)

    def test_invalid_geometry(self):
        with self.assertRaises(Exception):
            geo.validate_geometry({"type": "Point", "coordinates": [78, 17]})

    def test_geometry_collection_is_reduced_to_polygons(self):
        geometry = {
            "type": "GeometryCollection",
            "geometries": [
                {"type": "LineString", "coordinates": [[78.0, 17.0], [78.1, 17.1]]},
                {
                    "type": "Polygon",
                    "coordinates": [
                        [
                            [78.4, 17.3],
                            [78.5, 17.3],
                            [78.5, 17.4],
                            [78.4, 17.3],
                        ]
                    ],
                },
                {
                    "type": "MultiPolygon",
                    "coordinates": [
                        [
                            [
                                [78.6, 17.3],
                                [78.7, 17.3],
                                [78.7, 17.4],
                                [78.6, 17.3],
                            ]
                        ]
                    ],
                },
            ],
        }
        shape = geo.polygonal_geometry(geometry)
        self.assertIsNotNone(shape)
        self.assertEqual(shape["type"], "MultiPolygon")
        self.assertEqual(len(shape["coordinates"]), 2)
        self.assertGreater(geo.approximate_area_ha(shape), 0)

        lines_only = {
            "type": "GeometryCollection",
            "geometries": [{"type": "LineString", "coordinates": [[78.0, 17.0], [78.1, 17.1]]}],
        }
        self.assertIsNone(geo.polygonal_geometry(lines_only))


class AnomalyTests(unittest.TestCase):
    def test_insufficient_data_never_produces_a_label(self):
        rows = [
            {
                "year": 2025,
                "month": 6,
                "is_current": True,
                "ndvi": 0.3,
                "evi": 0.4,
                "rainfall_mm": 100,
                "valid_fraction": 0.5,
                "ndvi_z": None,
                "evi_z": None,
                "trend_slope": None,
                "rainfall_z": None,
            }
        ]
        result = anomaly.evaluate(rows)
        self.assertEqual(result["level"], "insufficient")
        self.assertEqual(result["label"], "Insufficient data")
        self.assertIn("at least", result["explanation"])



class CrossYearAndPinTests(unittest.TestCase):
    def test_state_scan_across_new_year_uses_only_the_selected_season(self):
        from datetime import date
        from app.dates import compare_months

        end = date(2025, 2, 28)
        months = [m for m in compare_months(date(2024, 11, 1), end, 0) if m <= (2025, 2)]
        self.assertEqual(months, [(2024, 11), (2024, 12), (2025, 1), (2025, 2)])

    def test_district_scan_across_new_year_uses_one_earlier_season(self):
        from datetime import date
        from app.dates import compare_months

        end = date(2025, 2, 28)
        months = [m for m in compare_months(date(2024, 11, 1), end, 1) if m <= (2025, 2)]
        self.assertEqual(
            months,
            [(2023, 11), (2023, 12), (2024, 1), (2024, 2),
             (2024, 11), (2024, 12), (2025, 1), (2025, 2)],
        )

    def test_pin_uses_largest_polygon(self):
        from app.geo import centroid_latlon

        def square(x, y, size):
            return [[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]]

        geometry = {
            "type": "MultiPolygon",
            "coordinates": [[square(78.83, 19.75, 0.02)], [square(78, 16, 2)]],
        }
        lon, lat = centroid_latlon(geometry)
        self.assertAlmostEqual(lon, 79.0, places=3)
        self.assertAlmostEqual(lat, 17.0, places=3)

    def test_pin_stays_inside_a_u_shaped_field(self):
        from app.geo import centroid_latlon

        ring = [[0, 0], [10, 0], [10, 10], [8, 10], [8, 2], [2, 2], [2, 10], [0, 10], [0, 0]]
        lon, lat = centroid_latlon({"type": "Polygon", "coordinates": [ring]})
        self.assertTrue(0 < lon < 2 or 8 < lon < 10 or lat < 2, (lon, lat))



class AdminKeyTests(unittest.TestCase):
    def test_nothing_changes_without_a_key(self):
        from app.admin import is_allowed

        self.assertTrue(is_allowed("DELETE", "/api/parcels/abc", "", ""))

    def test_writes_need_the_right_key(self):
        from app.admin import is_allowed

        for method, path in (
            ("POST", "/api/parcels"),
            ("POST", "/api/parcels/import"),
            ("PATCH", "/api/parcels/abc"),
            ("DELETE", "/api/parcels/abc"),
            ("POST", "/api/parcels/abc/photos"),
            ("DELETE", "/api/notebook/abc"),
            ("POST", "/api/restoration/abc/entries"),
        ):
            self.assertFalse(is_allowed(method, path, "", "secret"), (method, path))
            self.assertFalse(is_allowed(method, path, "wrong", "secret"), (method, path))
            self.assertTrue(is_allowed(method, path, "secret", "secret"), (method, path))

    def test_visitors_can_still_view_and_analyze(self):
        from app.admin import is_allowed

        self.assertTrue(is_allowed("GET", "/api/parcels", "", "secret"))
        self.assertTrue(is_allowed("POST", "/api/analyze", "", "secret"))
        self.assertTrue(is_allowed("POST", "/api/reports/resolve", "", "secret"))
        self.assertFalse(is_allowed("DELETE", "/api/analyze", "", "secret"))



class SampleParcelTests(unittest.TestCase):
    def test_every_sample_parcel_builds_labelled_sample_data(self):
        from datetime import date
        from app import sample

        self.assertEqual(len(sample.SAMPLE_PARCELS), 4)
        soils = set()
        for parcel in sample.SAMPLE_PARCELS:
            result = sample.build_sample_monitor(
                sample.sample_parcel_geometry(parcel), date(2025, 11, 1), date(2026, 2, 28), parcel["name"]
            )
            self.assertTrue(result["sample"], parcel["name"])
            current = [row for row in result["measured"]["records"] if row["is_current"]]
            self.assertTrue(any(row["ndvi"] is not None for row in current), parcel["name"])
            total = sum(item["fraction"] for item in result["landcover"]["classes"])
            self.assertAlmostEqual(total, 1.0, places=2, msg=parcel["name"])
            soils.add(str(result["soil"]["properties"]))
        self.assertEqual(len(soils), 4)

    def test_a_deleted_sample_parcel_stays_deleted(self):
        import tempfile
        from pathlib import Path
        from unittest import mock
        from app import store
        from app.config import settings

        with tempfile.TemporaryDirectory() as folder:
            with mock.patch.object(type(settings), "data_dir", Path(folder)), mock.patch.object(
                store, "_INITIALISED", False
            ):
                args = ("seed-test", "Seed test", {"type": "Polygon", "coordinates": []}, 1.0, (1.0, 2.0), "")
                store.seed_parcel_once(*args)
                self.assertIn("seed-test", [item["id"] for item in store.list_parcels()])
                store.delete_parcel("seed-test")
                store.seed_parcel_once(*args)
                self.assertNotIn("seed-test", [item["id"] for item in store.list_parcels()])


if __name__ == "__main__":
    unittest.main()
