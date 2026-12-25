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

    def test_sample_parcels_are_read_only_examples_not_user_parcels(self):
        import tempfile
        from pathlib import Path
        from unittest import mock
        from app import store
        from app.config import settings

        with tempfile.TemporaryDirectory() as folder:
            with mock.patch.object(type(settings), "data_dir", Path(folder)), mock.patch.object(
                store, "_INITIALISED", False
            ):
                args = ("seed-test", "Seed test", {"type": "Polygon", "coordinates": [[[79.5,17.9],[79.6,17.9],[79.6,18.0],[79.5,18.0],[79.5,17.9]]]}, 1.0, (17.95, 79.55), "")
                store.seed_parcel_once(*args)
                self.assertIn("seed-test", [item["id"] for item in store.list_sample_parcels()])
                self.assertNotIn("seed-test", [item["id"] for item in store.list_parcels("user-a")])
                # idempotent
                store.seed_parcel_once(*args)
                self.assertEqual([p["id"] for p in store.list_sample_parcels()].count("seed-test"), 1)



class _ASGIResponse:
    def __init__(self, status_code: int, body: bytes):
        self.status_code = status_code
        self._body = body

    def json(self):
        import json
        return json.loads(self._body.decode("utf-8"))

    @property
    def text(self):
        return self._body.decode("utf-8", errors="replace")


class _ASGIClient:
    """Tiny ASGI caller so API tests need no extra HTTP client package."""

    def __init__(self, app):
        self.app = app

    def request(self, method: str, path: str, headers: dict | None = None, body: bytes = b"", content_type: str | None = None) -> _ASGIResponse:
        import asyncio, json
        hdrs = dict(headers or {})
        if body and content_type and "content-type" not in {k.lower() for k in hdrs}:
            hdrs["content-type"] = content_type
        raw_headers = [
            (str(k).lower().encode("latin-1"), str(v).encode("latin-1"))
            for k, v in hdrs.items()
        ]
        if "?" in path:
            route, query = path.split("?", 1)
        else:
            route, query = path, ""
        scope = {
            "type": "http",
            "asgi": {"version": "3.0", "spec_version": "2.3"},
            "http_version": "1.1",
            "method": method,
            "scheme": "http",
            "path": route,
            "raw_path": route.encode("latin-1"),
            "query_string": query.encode("latin-1"),
            "root_path": "",
            "headers": raw_headers,
            "client": ("127.0.0.1", 12345),
            "server": ("testserver", 80),
        }
        messages: list[dict] = []
        sent = False

        async def receive():
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": body, "more_body": False}
            return {"type": "http.disconnect"}

        async def send(message):
            messages.append(message)

        asyncio.run(self.app(scope, receive, send))
        status = next(m["status"] for m in messages if m["type"] == "http.response.start")
        chunks = b"".join(m.get("body", b"") for m in messages if m["type"] == "http.response.body")
        return _ASGIResponse(status, chunks)

    def get(self, path, headers=None):
        return self.request("GET", path, headers=headers)

    def post(self, path, json_body=None, headers=None, multipart=None):
        body = b""
        content_type = None
        hdrs = dict(headers or {})
        if multipart is not None:
            filename, content, mime = multipart
            boundary = "----landytestboundary"
            body = (
                f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{filename}"\r\n'
                f"Content-Type: {mime}\r\n\r\n"
            ).encode() + content + f"\r\n--{boundary}--\r\n".encode()
            content_type = f"multipart/form-data; boundary={boundary}"
        elif json_body is not None:
            import json
            body = json.dumps(json_body).encode("utf-8")
            content_type = "application/json"
        return self.request("POST", path, headers=hdrs, body=body, content_type=content_type)

    def patch(self, path, json_body=None, headers=None):
        import json
        return self.request(
            "PATCH", path, headers=headers, body=json.dumps(json_body or {}).encode("utf-8"),
            content_type="application/json",
        )

    def delete(self, path, headers=None):
        return self.request("DELETE", path, headers=headers)


class OwnershipSecurityTests(unittest.TestCase):
    """API-level ownership tests running in production-style HS256 auth mode."""

    TEST_SECRET = "test-only-hs256-secret"
    TEST_ISSUER = "https://example.supabase.co"

    def _client(self):
        import tempfile
        from pathlib import Path
        from unittest import mock
        from app import store
        from app.config import settings
        from app.main import app
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        patch1 = mock.patch.object(type(settings), "data_dir", Path(tmp.name))
        patch1.start()
        self.addCleanup(patch1.stop)
        patch2 = mock.patch.object(type(settings), "upload_dir", Path(tmp.name) / "uploads")
        patch2.start()
        self.addCleanup(patch2.stop)
        patch3 = mock.patch.object(type(settings), "supabase_jwt_secret", self.TEST_SECRET)
        patch3.start()
        self.addCleanup(patch3.stop)
        patch4 = mock.patch.object(type(settings), "supabase_url", self.TEST_ISSUER)
        patch4.start()
        self.addCleanup(patch4.stop)
        store._INITIALISED = False
        store.init_db()
        return _ASGIClient(app)

    def _auth(self, user):
        import base64, hashlib, hmac, json, time
        header = base64.urlsafe_b64encode(json.dumps({"alg": "HS256"}).encode()).rstrip(b"=").decode()
        payload = base64.urlsafe_b64encode(json.dumps({
            "sub": user,
            "iss": f"{self.TEST_ISSUER}/auth/v1",
            "aud": "authenticated",
            "exp": time.time() + 3600,
            "amr": [{"method": "anonymous"}],
        }).encode()).rstrip(b"=").decode()
        signature = hmac.new(
            self.TEST_SECRET.encode(), f"{header}.{payload}".encode(), hashlib.sha256
        ).digest()
        token = f"{header}.{payload}.{base64.urlsafe_b64encode(signature).rstrip(b'=').decode()}"
        return {"Authorization": f"Bearer {token}"}

    def _parcel(self):
        return {
            "name": "My field",
            "geometry": {"type": "Polygon", "coordinates": [[[78.5, 17.4], [78.51, 17.4], [78.51, 17.41], [78.5, 17.41], [78.5, 17.4]]]},
            "notes": "",
            "source": "drawn",
        }

    def test_no_token_cannot_list_or_create_parcels(self):
        client = self._client()
        self.assertEqual(client.get("/api/parcels").status_code, 401)
        self.assertEqual(client.post("/api/parcels", json_body=self._parcel()).status_code, 401)

    def test_bad_token_cannot_access_parcels(self):
        client = self._client()
        self.assertEqual(client.get("/api/parcels", headers={"Authorization": "Bearer bad"}).status_code, 401)
        self.assertEqual(
            client.post("/api/parcels", json_body=self._parcel(), headers={"Authorization": "Bearer bad"}).status_code,
            401,
        )

    def test_hs256_verification_rejects_forged_tokens_and_checks_expiry(self):
        import base64, hashlib, hmac, json, time
        from unittest import mock
        from app.auth import AuthError, verify_bearer_token
        from app.config import settings

        secret = "test-only-secret"

        def make_token(payload, signing_secret=secret):
            head = base64.urlsafe_b64encode(json.dumps({"alg": "HS256"}).encode()).rstrip(b"=").decode()
            body = base64.urlsafe_b64encode(json.dumps(payload).encode()).rstrip(b"=").decode()
            sig = hmac.new(signing_secret.encode(), f"{head}.{body}".encode(), hashlib.sha256).digest()
            return f"{head}.{body}.{base64.urlsafe_b64encode(sig).rstrip(b'=').decode()}"

        with mock.patch.object(type(settings), "supabase_jwt_secret", secret), mock.patch.object(
            type(settings), "supabase_url", "https://example.supabase.co"
        ):
            good = make_token({
                "sub": "user-1",
                "iss": "https://example.supabase.co/auth/v1",
                "aud": "authenticated",
                "exp": time.time() + 3600,
            })
            self.assertEqual(verify_bearer_token(good).id, "user-1")
            forged = make_token({
                "sub": "user-2",
                "iss": "https://example.supabase.co/auth/v1",
                "aud": "authenticated",
                "exp": time.time() + 3600,
            }, "wrong-secret")
            with self.assertRaises(AuthError):
                verify_bearer_token(forged)
            expired = make_token({
                "sub": "user-1",
                "iss": "https://example.supabase.co/auth/v1",
                "aud": "authenticated",
                "exp": time.time() - 10,
            })
            with self.assertRaises(AuthError):
                verify_bearer_token(expired)
            wrong_project = make_token({
                "sub": "user-1",
                "iss": "https://other.supabase.co/auth/v1",
                "aud": "authenticated",
                "exp": time.time() + 3600,
            })
            with self.assertRaises(AuthError):
                verify_bearer_token(wrong_project)

    def test_user_a_cannot_see_change_delete_or_analyze_user_b_parcel(self):
        client = self._client()
        r = client.post("/api/parcels", json_body=self._parcel(), headers=self._auth("user-a"))
        self.assertEqual(r.status_code, 200, r.text)
        parcel_id = r.json()["id"]

        self.assertIn(parcel_id, [p["id"] for p in client.get("/api/parcels", headers=self._auth("user-a")).json()["parcels"]])
        self.assertNotIn(parcel_id, [p["id"] for p in client.get("/api/parcels", headers=self._auth("user-b")).json()["parcels"]])
        self.assertEqual(client.get(f"/api/parcels/{parcel_id}", headers=self._auth("user-b")).status_code, 404)
        self.assertEqual(client.patch(f"/api/parcels/{parcel_id}", json_body={"name": "Hacked"}, headers=self._auth("user-b")).status_code, 404)
        self.assertEqual(client.delete(f"/api/parcels/{parcel_id}", headers=self._auth("user-b")).status_code, 404)
        self.assertEqual(
            client.get(
                f"/api/parcels/{parcel_id}/monitor?start=2025-11-01&end=2026-02-28",
                headers=self._auth("user-b"),
            ).status_code,
            404,
        )
        r = client.get(f"/api/parcels/{parcel_id}", headers=self._auth("user-a"))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["name"], "My field")

    def test_attached_records_and_shared_reports_are_owner_scoped(self):
        client = self._client()
        a = self._auth("user-a")
        b = self._auth("user-b")
        parcel_id = client.post("/api/parcels", json_body=self._parcel(), headers=a).json()["id"]

        note = client.post(
            f"/api/parcels/{parcel_id}/notebook",
            json_body={"entryDate": "2026-01-01", "note": "Private note", "kind": "field_check"},
            headers=a,
        ).json()
        soil = client.post(
            f"/api/parcels/{parcel_id}/soil",
            json_body={"source": "lab", "values": {"ph": 6.5}},
            headers=a,
        ).json()
        photo = client.post(
            f"/api/parcels/{parcel_id}/photos",
            multipart=("leaf.png", b"\x89PNG\r\n\x1a\nfake", "image/png"),
            headers=a,
        ).json()
        action = client.post(
            f"/api/parcels/{parcel_id}/restoration",
            json_body={"title": "Mulch", "actionType": "soil", "startDate": "2026-01-01"},
            headers=a,
        ).json()

        for path in (
            f"/api/parcels/{parcel_id}/notebook",
            f"/api/parcels/{parcel_id}/soil",
            f"/api/parcels/{parcel_id}/photos",
            f"/api/parcels/{parcel_id}/reports",
            f"/api/parcels/{parcel_id}/restoration",
        ):
            self.assertEqual(client.get(path, headers=b).status_code, 404, path)
            self.assertEqual(client.get(path).status_code, 401, path)

        self.assertEqual(client.post(
            f"/api/parcels/{parcel_id}/notebook",
            json_body={"entryDate": "2026-01-02", "note": "Intrusion", "kind": "field_check"},
            headers=b,
        ).status_code, 404)
        self.assertEqual(client.post(
            f"/api/parcels/{parcel_id}/soil",
            json_body={"source": "lab", "values": {"ph": 7.0}},
            headers=b,
        ).status_code, 404)
        self.assertEqual(client.post(
            f"/api/parcels/{parcel_id}/photos",
            multipart=("x.png", b"\x89PNG\r\n\x1a\nfake", "image/png"),
            headers=b,
        ).status_code, 404)
        self.assertEqual(client.post(
            f"/api/parcels/{parcel_id}/restoration",
            json_body={"title": "Hack", "actionType": "soil", "startDate": "2026-01-01"},
            headers=b,
        ).status_code, 404)
        self.assertEqual(client.delete(f"/api/notebook/{note['id']}", headers=b).status_code, 404)
        self.assertEqual(client.delete(f"/api/soil/{soil['id']}", headers=b).status_code, 404)
        self.assertEqual(client.delete(f"/api/photos/{photo['id']}", headers=b).status_code, 404)
        self.assertEqual(client.delete(f"/api/restoration/{action['id']}", headers=b).status_code, 404)

        # Photo bytes: owner can view, other users cannot.
        photo_url = photo["url"]
        self.assertEqual(client.get(photo_url, headers=a).status_code, 200)
        self.assertEqual(client.get(photo_url, headers=b).status_code, 404)
        self.assertEqual(client.get(photo_url).status_code, 404)

        # Shared report link works for link holders, read-only.
        report = client.post(f"/api/parcels/{parcel_id}/reports", json_body={"title": "Shared view"}, headers=a)
        self.assertEqual(report.status_code, 200, report.text)
        token = report.json()["token"]
        shared = client.post("/api/reports/resolve", json_body={"token": token})
        self.assertEqual(shared.status_code, 200)
        self.assertEqual(shared.json()["title"], "Shared view")
        self.assertEqual(client.get(f"/api/reports/{token}").status_code, 200)
        # A photo embedded in the shared report loads for link holders without a token.
        self.assertEqual(client.get(photo_url).status_code, 200)
        self.assertEqual(client.delete(f"/api/reports/{report.json()['id']}", headers=b).status_code, 404)
        self.assertEqual(client.delete(f"/api/reports/{report.json()['id']}").status_code, 401)

        # Sample parcels are read-only examples: readable, never modifiable.
        sample_id = "seed-test"
        from app import store
        store.seed_parcel_once(sample_id, "Example", self._parcel()["geometry"], 1.0, (17.45, 78.5), "")
        self.assertEqual(client.get(f"/api/parcels/{sample_id}", headers=a).status_code, 200)
        self.assertEqual(client.patch(f"/api/parcels/{sample_id}", json_body={"name": "Nope"}, headers=a).status_code, 404)
        self.assertEqual(client.delete(f"/api/parcels/{sample_id}", headers=a).status_code, 404)
        self.assertEqual(client.post(f"/api/parcels/{sample_id}/notebook", json_body={"entryDate": "2026-01-01", "note": "x"}, headers=a).status_code, 404)


if __name__ == "__main__":
    unittest.main()
