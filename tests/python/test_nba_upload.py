"""Envío diario desde el PC: cortes de conexión, orden, partidos sin terminar y modo sin ventana."""
import contextlib
import importlib.util
import io
import os
import pathlib
import sys
import tempfile
import types
import unittest
import urllib.error
from unittest import mock

SCRIPT = pathlib.Path(__file__).resolve().parents[2] / "static" / "tools" / "nio_nba_stats.py"
KEY = "k" * 64


def load():
    spec = importlib.util.spec_from_file_location("nio_nba_stats", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def record(game, day, wl="W"):
    stats = dict.fromkeys(("REB", "AST", "FG3M", "FG3A", "FTM", "FTA", "OREB", "DREB", "STL", "BLK", "TOV", "PF"), 0)
    return {"GAME_ID": game, "PLAYER_ID": 1, "MATCHUP": "BOS vs. NYK", "WL": wl, "GAME_DATE": day, "PLAYER_NAME": "Jugador",
            "TEAM_ABBREVIATION": "BOS", "MIN": 10, "PLUS_MINUS": 1, "PTS": 2, "FGM": 1, "FGA": 1, **stats}


class Frame(list):
    empty = False

    def to_dict(self, _):
        return list(self)


def fake_nba_api(records):
    endpoints = types.ModuleType("nba_api.stats.endpoints")
    endpoints.leaguegamelog = types.SimpleNamespace(LeagueGameLog=lambda **_: types.SimpleNamespace(get_data_frames=lambda: [Frame(records)]))
    return {"nba_api": types.ModuleType("nba_api"), "nba_api.stats": types.ModuleType("nba_api.stats"), "nba_api.stats.endpoints": endpoints}


class PostRetries(unittest.TestCase):
    def setUp(self):
        self.nio = load()

    def run_post(self, effects):
        with mock.patch.object(self.nio.urllib.request, "urlopen", side_effect=effects) as opened, \
                mock.patch.object(self.nio.time, "sleep") as slept, contextlib.redirect_stdout(io.StringIO()):
            try:
                return self.nio.post([{}], KEY), opened.call_count, slept.call_count
            except Exception as exc:
                return exc, opened.call_count, slept.call_count

    def test_connection_reset_is_retried(self):
        result, calls, _ = self.run_post([ConnectionResetError(10054, "corte"), urllib.error.URLError("corte"), io.BytesIO(b'{"stored": 1}')])
        self.assertEqual((result, calls), ({"stored": 1}, 3))

    def test_gives_up_after_the_last_wait(self):
        result, calls, slept = self.run_post([ConnectionResetError("corte")] * 9)
        self.assertIsInstance(result, ConnectionResetError)
        self.assertEqual((calls, slept), (len(self.nio.RETRY_WAITS) + 1, len(self.nio.RETRY_WAITS)))

    def test_rejected_key_is_not_retried(self):
        result, calls, _ = self.run_post([urllib.error.HTTPError("u", 401, "no", {}, io.BytesIO())])
        self.assertEqual((result.code, calls), (401, 1))


class UnattendedTask(unittest.TestCase):
    def run_task(self, key):
        nio = load()
        records = [record("1", "2026-12-01"), record("2", "2026-12-23"), record("3", "2026-12-25", wl=None)]
        with tempfile.TemporaryDirectory() as folder:
            if key:
                pathlib.Path(folder, "clave_ingesta.txt").write_text(key + "\n", encoding="utf-8-sig")
            env = {k: v for k, v in os.environ.items() if k != "NIO_INGEST_SECRET"}
            # pythonw deja las salidas y la entrada en None.
            with mock.patch.object(nio, "HERE", folder), mock.patch.object(nio, "post", return_value={"stored": 2}) as post, \
                    mock.patch.object(nio, "send_positions"), mock.patch.dict(sys.modules, fake_nba_api(records)), \
                    mock.patch.dict(os.environ, env, clear=True), mock.patch.object(sys, "argv", ["x", "--tarea"]), \
                    mock.patch.object(sys, "stdin", None), mock.patch.object(sys, "stdout", None), mock.patch.object(sys, "stderr", None):
                code = nio.main()
                sys.stdout.close()
            return code, post, pathlib.Path(folder, "nio_registro.txt").read_text(encoding="utf-8")

    def test_sends_newest_first_without_unfinished_games(self):
        code, post, log = self.run_task(KEY)
        rows, secret = post.call_args.args
        self.assertEqual((code, secret, [r["game_date"] for r in rows]), (0, KEY, ["2026-12-23", "2026-12-01"]))
        self.assertIn("Listo. 2 registros", log)
        self.assertNotIn(KEY, log)

    def test_missing_key_is_logged_and_nothing_is_sent(self):
        code, post, log = self.run_task(None)
        self.assertEqual((code, post.called), (1, False))
        self.assertIn("Falta la clave", log)


if __name__ == "__main__":
    unittest.main()
